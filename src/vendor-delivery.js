(() => {
  if (window.BarStockVendorDelivery) return;

  // ── El horario de entrega de cada proveedor ──────────────────────────
  //
  // Cuándo llega el pedido de cada proveedor (vendor_defaults.delivery_day
  // y delivery_time, migración 032). Lo ponen Settings → Delivery y, más
  // adelante, lo leen el envío de un pedido (su fecha de llegada) y el
  // LIVE. Los nombres de los días y el formato de la hora viven aquí para
  // que la lista de Settings y la leyenda de un pedido digan lo mismo.

  const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Cada media hora, todo el día: "07:00", "07:30"…
  const HORAS = [];
  for (let m = 0; m < 24 * 60; m += 30) {
    HORAS.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
  }

  // "07:00:00" (como lo devuelve PostgREST) o "07:00" → "7:00 AM".
  function hora(t) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
    if (!m) return '';
    const h = Number(m[1]);
    return ((h % 12) || 12) + ':' + m[2] + (h < 12 ? ' AM' : ' PM');
  }

  // "07:00:00" → "07:00", para comparar con HORAS.
  const corta = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? m[1].padStart(2, '0') + ':' + m[2] : ''; };

  // Una fila de vendor_defaults → "Tue · 7:00 AM", o '' si no tiene día.
  // Sin hora no hay horario: medio horario sería inventar la otra mitad.
  function texto(fila) {
    if (!fila || fila.delivery_day == null || !fila.delivery_time) return '';
    const d = DIAS[Number(fila.delivery_day)];
    return d ? d + ' · ' + hora(fila.delivery_time) : '';
  }

  // ── La fecha de llegada de un pedido ─────────────────────────────────
  //
  // Axel, 2026-11-11: cada pedido pertenece al ciclo en el que LLEGA, y
  // cuenta en el LIVE desde esa hora. La llegada es la siguiente vez que
  // toca el día y la hora de su proveedor DESPUÉS de colocarlo: Breakthru
  // (martes 4 PM) pedido el miércoles llega el martes siguiente; LOOP
  // (martes 7 AM) pedido el domingo, ese martes.
  //
  // Todo en hora de Nueva York, que es la de las locaciones, y no la del
  // teléfono: un pedido hecho de viaje no puede cambiar de día.
  const ZONA = 'America/New_York';
  const _fmt = new Intl.DateTimeFormat('en-US', { timeZone: ZONA, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' });
  const SEMANA = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  function partes(t) {
    const o = {};
    for (const x of _fmt.formatToParts(new Date(t))) o[x.type] = x.value;
    return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, dia: SEMANA[o.weekday] };
  }

  // Una hora de reloj en Nueva York → el instante. Dos vueltas bastan para
  // caer bien también los días de cambio de horario.
  function instante(y, mo, d, h, mi) {
    const reloj = Date.UTC(y, mo - 1, d, h, mi);
    let t = reloj;
    for (let i = 0; i < 2; i++) {
      const p = partes(t);
      t = reloj - (Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(t / 1000) * 1000);
    }
    return t;
  }

  // La fila de vendor_defaults y el momento en que se colocó → la llegada
  // en ISO, o null si el proveedor no tiene horario. Null no es "ahora":
  // es "no se sabe", y quien la lea lo tiene que tratar así.
  function siguienteEntrega(fila, desde) {
    if (!fila || fila.delivery_day == null || !fila.delivery_time) return null;
    const m = /^(\d{1,2}):(\d{2})/.exec(String(fila.delivery_time));
    if (!m) return null;
    const t0 = new Date(desde == null ? Date.now() : desde).getTime();
    if (isNaN(t0)) return null;
    const dia = Number(fila.delivery_day);
    for (let k = 0; k <= 7; k++) {
      const p = partes(t0 + k * 864e5);
      if (p.dia !== dia) continue;
      const t = instante(p.y, p.mo, p.d, Number(m[1]), Number(m[2]));
      if (t > t0) return new Date(t).toISOString();
    }
    return null;
  }

  // Lo mismo leyendo el horario del proveedor en la nube. Se pide cada vez:
  // es una petición al colocar un pedido, y así un horario recién cambiado
  // en Settings vale ya.
  async function llegadaDe(vendor, desde) {
    const V = window.BarStockVendorDefaults;
    if (!V || !V.getDefaults || !vendor) return null;
    return siguienteEntrega(await V.getDefaults(vendor), desde);
  }

  // "Thu Nov 19 · 4:00 PM", en hora de Nueva York.
  function fecha(iso) {
    if (!iso) return '';
    const p = partes(new Date(iso).getTime());
    const mes = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][p.mo - 1];
    return DIAS[p.dia] + ' ' + mes + ' ' + p.d + ' · ' + hora(String(p.h).padStart(2, '0') + ':' + String(p.mi).padStart(2, '0'));
  }

  // ── Un horario nuevo mueve lo que está en camino ───────────────────
  // Axel, 2026-11-25: "cambiar la fecha y hora de entrega de un vendor no
  // lo cambia en la tarjeta running out ni en la de pedidos". La llegada
  // se fijaba al enviar el pedido y no volvía a mirarse. Ahora, al guardar
  // un horario, los pedidos de ese proveedor que TODAVÍA NO HAN LLEGADO se
  // recalculan con él, desde la hora en que se enviaron (un pedido
  // colocado tarde sigue yendo a la entrega de la semana siguiente).
  //
  // Puro: recibe los pedidos ({ id, vendor, created_at, arrives_at }), la
  // fila del horario y la hora, y dice cuáles cambian y a qué. No se toca:
  // lo que ya llegó (el pasado no se mueve; incluye el quick order que se
  // dio por llegado al enviarlo), lo de otro proveedor, lo que ya está en
  // la llegada nueva, y nada si el proveedor se quedó sin horario
  // (siguienteEntrega da null: "no se sabe" no es una llegada).
  function reprogramar(ordenes, fila, ahora) {
    const yo = String((fila && fila.vendor) || '').trim().toUpperCase();
    const t = Number(ahora == null ? Date.now() : ahora);
    const salen = [];
    for (const o of ordenes || []) {
      if (!o || String(o.vendor || '').trim().toUpperCase() !== yo) continue;
      const llega = o.arrives_at ? new Date(o.arrives_at).getTime() : NaN;
      if (!(llega > t)) continue;
      const nueva = siguienteEntrega(fila, o.created_at);
      if (!nueva || new Date(nueva).getTime() === llega) continue;
      salen.push({ id: o.id, antes: o.arrives_at, despues: nueva });
    }
    return salen;
  }

  // ── Cada cuántas semanas se le pide (Axel, 2026-12-11) ───────────────
  //
  // "Southern, por el momento solamente para Crown […] una opción donde
  // decidas qué tan frecuente es el ciclo, 1, 2, 3, 4, 5, 6 semanas […]
  // para que se ajuste a cada usuario y no haya que ajustar el código".
  // Crown pide Southern cada dos lunes (2, 16 y 30 de noviembre) y la
  // sugerencia contaba sólo hasta la entrega de la semana siguiente: el
  // Kamora (8 a 9 a la semana) venía de 12 en 12 cada dos semanas y se
  // acabó (LOOP, 9 de diciembre).
  //
  // vendor_defaults.order_cycle_weeks (migración 056), 1 a 6. Vacío o
  // fuera de rango = 1, lo de siempre: sin la columna (056 sin correr)
  // todo sigue igual. Sólo cambia HASTA DÓNDE cubre una orden; la
  // llegada de cada pedido (siguienteEntrega) no se toca.
  const CICLOS = [1, 2, 3, 4, 5, 6];
  function ciclo(fila) {
    const n = Math.round(Number(fila && fila.order_cycle_weeks));
    return n >= 1 && n <= 6 ? n : 1;
  }
  // "Every week", "Every 2 weeks"…
  const cicloTexto = (n) => (n > 1 ? 'Every ' + n + ' weeks' : 'Every week');

  // La entrega de la SIGUIENTE orden a este proveedor, si la de esta llega
  // en `llegada` (ISO): una semana después con ciclo 1 (lo de siempre),
  // dos con ciclo 2… Siempre a su día y su hora: se busca la siguiente
  // entrega desde (ciclo − 1) semanas después de esta, así que el cambio
  // de horario no la mueve. → ISO, o null sin horario.
  function entregaTrasCiclo(fila, llegada) {
    const a = Date.parse(llegada);
    if (isNaN(a)) return null;
    return siguienteEntrega(fila, a + (ciclo(fila) - 1) * 7 * 864e5 + 60000);
  }

  window.BarStockVendorDelivery = { DIAS, HORAS, hora, corta, texto, siguienteEntrega, llegadaDe, fecha, ZONA, reprogramar,
    CICLOS, ciclo, cicloTexto, entregaTrasCiclo };
})();
