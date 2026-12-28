(() => {
  if (window.BarStockMargen) return;

  // ── El margen que aprende (opción 2, Axel, 2026-12-28) ───────────────
  //
  // "Siento que las sugerencias están muy infladas… debemos tener un plan
  // y sistema correcto". Eligió la opción 2 del plan (docs/plan-margen.md):
  // UN margen por producto, que sale de cuánto falló la app con él, en vez
  // de sumar el colchón, la reserva de más y lo que sube.
  //
  // ESTÁ ESCONDIDO. No cambia ninguna cantidad ni sale en ninguna pantalla:
  // se calcula al lado de la sugerencia de siempre (sugerido.js), se guarda
  // con cada orden (sugerido-guardado.js) y al cerrar cada conteo se mira
  // cuál acertó. Después de 4 lunes con conteo se decide (decidir), y lo
  // enciende Axel, no la app.
  //
  // Aquí sólo están las cuentas: no lee ni escribe nada.
  //
  // ── La cuenta ────────────────────────────────────────────────────────
  //
  // La de siempre (pedido.cuantoPedir: lo que se va a usar + margen − lo
  // que hay), con dos cosas distintas:
  //   · Lo de una semana: la media que pesa lo reciente (EWMA 0.3, la de
  //     Pour·IQ) de los CONTEOS. Con Toast, la mitad es la misma media de
  //     lo vendido. Hoy es lo MAYOR de los dos, que siempre tira arriba.
  //   · El margen: cuánto falló esa media cada semana, en las últimas 13.
  //     Con pocas semanas manda lo típico de un producto que usa eso
  //     (LEY), y a medida que hay más mandan las suyas. Una semana loca
  //     (TOPE veces lo típico) cuenta como mucho eso: sin el tope, la
  //     semana de 151 Nino Prosecco del 3 de agosto le ponía 33 botellas de
  //     margen durante trece semanas.
  // Los eventos y las Busy weeks van igual que en la de hoy. La reserva de
  // más y lo que sube, no: es lo que el margen sustituye.
  //
  // Los números salen de probarlos con Crown (28 sep – 27 dic 2026, 160
  // productos), contra la cuenta de hoy con la reserva ya arreglada:
  // 447 botellas de media en la estantería y 67 faltas, contra 474 y 72.
  // Sólo con conteos, con Z_SIN: 470 y 65 contra 480 y 75. Son
  // simulaciones con los mismos datos con los que se eligieron, y no gana
  // en todos los productos: por eso corre al lado antes de mandar.

  const ALFA = 0.3;
  const VENTANA = 13;                    // semanas de error que cuentan
  const PESO = 8;                        // cuánto pesa lo típico: como 8 semanas
  const LEY = { a: 0.57, b: 0.58 };      // error típico de quien usa L: a · L^b
  const TOPE = 3;                        // una semana loca, como mucho 3 × lo típico
  const Z = 1.3, Z_SIN = 1.1;            // con Toast, sin Toast
  const MIN_SEMANAS = 4;
  const num = (x) => Number(x) || 0;
  const P = () => window.BarStockPedido;

  function media(xs) {
    let m = num(xs[0]);
    for (let i = 1; i < xs.length; i++) m = ALFA * num(xs[i]) + (1 - ALFA) * m;
    return m;
  }
  // Cuánto falló cada semana la media de las de antes, mezclado con lo típico.
  const tipico = (L) => LEY.a * Math.pow(Math.max(L, 0.1), LEY.b);
  function error(xs, L) {
    const ley = tipico(L), desde = Math.max(1, xs.length - VENTANA);
    let m = num(xs[0]), v = 0, n = 0;
    for (let i = 1; i < xs.length; i++) {
      const t = TOPE * tipico(m), d = Math.max(-t, Math.min(t, num(xs[i]) - m));
      if (i >= desde) { v += d * d; n++; }
      m += ALFA * d;
    }
    return Math.sqrt((v + PESO * ley * ley) / (n + PESO));
  }

  // usos:    lo usado por semana según los conteos, de vieja a nueva
  // totales: lo de Toast por semana entera (pedido.demanda.totales)
  // forma:   qué parte de la semana se va cada día (domingo = 0), o null
  // → { semanal, sigma, porDia, semanas, fuente } o null (no hay de qué
  //   aprender todavía).
  function demanda({ usos, totales, forma }) {
    const u = usos || [], t = (totales || []).slice(-VENTANA);
    const hayU = u.length >= MIN_SEMANAS, hayT = t.length >= MIN_SEMANAS && t.some(x => num(x) > 0);
    if (!hayU && !hayT) return null;
    const semanal = hayU && hayT ? (media(u) + media(t)) / 2 : media(hayU ? u : t);
    if (!(semanal > 0)) return null;
    const f = forma && forma.length === 7 && forma.some(x => x > 0) ? forma : Array(7).fill(1 / 7);
    return { semanal, sigma: error(hayU ? u : t, semanal), porDia: f.map(x => x * semanal), semanas: hayU ? u.length : t.length,
      fuente: hayU && hayT ? 'conteos+toast' : hayU ? 'conteos' : 'toast' };
  }

  // Cuánto pediría. vuelta: la de sugerencia.entrada (lo mismo que usa la
  // de hoy). extras: { eventos, fiestas } en botellas; lo que sobra en la
  // estantería los cubre primero, como en sugerido.de.
  function pedir(dem, vuelta, extras, hayToast) {
    if (!dem || !P()) return null;
    const c = P().cuantoPedir(Object.assign({ dem }, vuelta, { z: hayToast ? Z : Z_SIN }));
    const p = { fiestas: Math.max(0, num(extras && extras.fiestas)), eventos: Math.max(0, num(extras && extras.eventos)) };
    let sobra = c.pedir > 0 ? 0 : Math.floor(num(c.sobra) + 1e-6);
    for (const k of ['fiestas', 'eventos']) { const q = Math.min(sobra, p[k]); p[k] -= q; sobra -= q; }
    return { total: c.pedir + p.fiestas + p.eventos, base: c.pedir, margen: c.colchon, fiestas: p.fiestas, eventos: p.eventos };
  }

  // ── De qué semanas se puede aprender ─────────────────────────────────
  //
  // Lo usado es de conteo a conteo, así que una fila sólo es UNA semana si
  // el conteo siguiente fue justo a los siete días. Will's & Bill's se
  // saltó el del 26 de octubre sin marcarlo, y su fila del 19 lleva dos
  // semanas como si fuera una; la del 2 de noviembre suma −326 botellas
  // (un conteo mal hecho). Con eso no se aprende ni se juzga.
  //
  // semanas: [{ ws, used }] las cerradas de toda la locación, también las
  // marcadas de evento o saltadas (que ya no llegan a `usos`); abierta: el
  // lunes de la que está abierta. → Set de lunes buenos.
  const mas = (d, n) => new Date(Date.parse(String(d).slice(0, 10) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  function limpias(semanas, abierta) {
    const hay = new Set((semanas || []).map(x => String(x.ws).slice(0, 10)));
    if (abierta) hay.add(String(abierta).slice(0, 10));
    return new Set((semanas || []).filter(x => num(x.used) > 0 && hay.has(mas(x.ws, 7))).map(x => String(x.ws).slice(0, 10)));
  }

  // ── ¿Quedó corto, justo o de más? ────────────────────────────────────
  //
  // Con lo que se usó DE VERDAD según los conteos, cuánto habría quedado
  // justo antes de que llegara la orden siguiente si se hubiera pedido `q`.
  // Lo comprado en la tienda ya va en lo usado (inicio + pedido − final),
  // así que una falta que se tapó con una compra sale igual.
  //
  //   corto  no llegaba (con lo que se va al ojo en un conteo, OJO)
  //   mas    se pidió y sobró para otra vuelta entera, y al menos 1
  //   justo  lo demás
  //
  // l: { h, v1, v2, a0, a1, z }: lo que había al pedir, lo que ya venía
  // antes y después de esta entrega, y las partes de la semana que van
  // desde la orden hasta que llega (a0), del lunes hasta que llega (a1) y
  // del último domingo hasta la siguiente entrega (z). Los conteos son de
  // domingo y las entregas no: esos días sueltos van con la forma de su
  // semana. usos: lo usado en cada semana de la vuelta (dos, si se le pide
  // cada dos).
  const OJO = 0.15;
  function juzgar(l, q, usos) {
    const u = usos.map(x => Math.max(0, num(x))), u1 = u[0], ult = u[u.length - 1];
    const queda = Math.max(0, Math.max(0, num(l.h)) + num(l.v1) - num(l.a0) * u1);
    const uso = Math.max(0, u.reduce((a, b) => a + b, 0) - num(l.a1) * u1 + num(l.z) * ult);
    const sobra = queda + num(l.v2) + num(q) - uso;
    return { v: sobra < -OJO ? 'corto' : num(q) > 0 && sobra >= Math.max(1, uso) ? 'mas' : 'justo', uso, sobra };
  }

  // ── La decisión, después de 4 lunes ──────────────────────────────────
  //
  // Gana la nueva si se queda corta las mismas veces o menos Y pide menos
  // botellas. Las dos cosas: con sólo lo primero ganaría pedir de más.
  // Los lunes sin conteo no cuentan (resultado.estado 'sin_conteo'), y de
  // dos órdenes al mismo proveedor para la misma entrega (se reabrió y se
  // mandó otra vez) vale la primera, que es la que se decidió con la
  // estantería entera.
  //
  // ordenes: filas de order_suggestions. → { lunes, faltanLunes, hoy, nueva,
  // gana } con { corto, justo, mas, botellas } de cada una. gana es null
  // mientras no haya 4 lunes. No enciende nada.
  const MIN_LUNES = 4;
  function decidir(ordenes) {
    const buenas = new Map();
    for (const o of (ordenes || []).slice().sort((a, b) => (String(a.ordered_at) < String(b.ordered_at) ? -1 : 1))) {
      if (!o || !o.result || o.result.estado !== 'ok') continue;
      const k = String(o.vendor || '').toUpperCase() + '|' + String(o.arrives_at || '').slice(0, 10);
      if (!buenas.has(k)) buenas.set(k, o);
    }
    const cero = () => ({ corto: 0, justo: 0, mas: 0, botellas: 0 });
    const hoy = cero(), nueva = cero(), lunes = new Set();
    for (const o of buenas.values()) {
      lunes.add(String(o.week_start).slice(0, 10));
      for (const k of Object.keys(hoy)) { hoy[k] += num(o.result.hoy && o.result.hoy[k]); nueva[k] += num(o.result.nueva && o.result.nueva[k]); }
    }
    return { lunes: lunes.size, faltanLunes: Math.max(0, MIN_LUNES - lunes.size), hoy, nueva,
      gana: lunes.size < MIN_LUNES ? null : nueva.corto <= hoy.corto && nueva.botellas < hoy.botellas };
  }

  window.BarStockMargen = { demanda, pedir, limpias, juzgar, decidir, mas, Z, Z_SIN, MIN_SEMANAS, MIN_LUNES };
})();
