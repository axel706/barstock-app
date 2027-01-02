(() => {
  if (window.BarStockHomeOrden) return;

  // ── Qué tarjeta del carrusel va primera, según la semana ─────────────
  //
  // Axel, 2026-11-13: el carrusel sigue la semana de trabajo.
  //
  //   · Desde el domingo a las 4:00 PM (Nueva York), mientras no se
  //     cierre un conteo después de esa hora: el CICLO. Es la hora de
  //     contar.
  //   · Cerrado el conteo, con órdenes sin colocar: las ÓRDENES.
  //   · Colocadas (o si el conteo no dejó ninguna): RUNNING OUT, el resto
  //     de la semana, hasta el domingo siguiente a las 4 PM.
  //
  // Los casos que la regla no decía, acordados con él:
  //   · Sin nada que se acabe no hay tarjeta de Running out: va el ciclo.
  //   · Un conteo que se hace otro día (el lunes, porque el domingo no se
  //     pudo) cuenta igual: el ciclo sigue primero desde el domingo a las
  //     4 hasta que se cierra, y al cerrarlo siguen las órdenes.
  //   · Un conteo a medias va primero (mobile-home, por `foco`), y la
  //     tarjeta de la versión nueva va delante de todo, siempre.
  //
  // "Cerrado" es que el ciclo se abrió (resetAt de weekly-cycle, el
  // momento en que se cerró el conteo) en o después del último domingo a
  // las 4 PM. Aquí no se lee nada: recibe los datos y decide, para poder
  // probarlo con cualquier hora.

  const ZONA = 'America/New_York';
  const HORA = 16;

  // Las piezas de una fecha en Nueva York.
  let _fmt = null;
  function partes(ms) {
    const p = {};
    // El formateador se hace UNA vez (2026-12-10): se construía en cada
    // llamada, y partes() se llama varias veces por cada pregunta sobre
    // el ciclo (finCiclo, corte, nyAUtc, atraso): ~150 construcciones al
    // arrancar la app, y construirlo con zona horaria es lo caro.
    if (!_fmt) _fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: ZONA, hourCycle: 'h23', weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    for (const x of _fmt.formatToParts(new Date(ms))) p[x.type] = x.value;
    const dias = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, s: +p.second, dow: dias[p.weekday] };
  }

  // Una hora de Nueva York (y, m, d, h) en milisegundos UTC. El desfase se
  // mide en esa fecha, no se supone: cambia con el horario de verano.
  function nyAUtc(y, m, d, h) {
    const guess = Date.UTC(y, m - 1, d, h);
    const p = partes(guess);
    const comoUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
    return guess - (comoUtc - guess);
  }

  // El último domingo a las 4 PM de Nueva York en o antes de `ahora`.
  function corte(ahora) {
    const p = partes(ahora);
    // El domingo de esta semana, en el calendario de Nueva York.
    const base = new Date(Date.UTC(p.y, p.m - 1, p.d) - p.dow * 864e5);
    let c = nyAUtc(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), HORA);
    if (c > ahora) {
      const ant = new Date(base.getTime() - 7 * 864e5);
      c = nyAUtc(ant.getUTCFullYear(), ant.getUTCMonth() + 1, ant.getUTCDate(), HORA);
    }
    return c;
  }

  // o = { ahora (ms), resetAt (ISO o null), hayOrdenes, hayAgota }
  // → 'ciclo' | 'ordenes' | 'agota'
  // ── Un conteo cerrado es un conteo cerrado (Axel, 2026-12-17) ───────
  //
  // Antes "cerrado" era cerrarlo en o después del domingo a las 4 PM. En
  // Will's & Bill's el conteo del domingo 13 se cerró a la 1:20 PM y el
  // ciclo se quedó primero TODA la semana, como si no se hubiera contado.
  // Sus palabras: "un conteo que se cierra a cualquier hora es un conteo
  // cerrado... ese día de cerrar no debe ser forzosamente el domingo".
  //
  // Ahora el ciclo está al día hasta el domingo que le toca contar (el
  // PRIMERO estrictamente después del día en que se abrió, la misma
  // cuenta que atraso()) a las 4 PM. Da igual a qué hora o qué día se
  // cerró el conteo: empezado el domingo y cerrado el miércoles, o hecho
  // entero un martes, deja el ciclo al día hasta ese domingo.
  function debiaDe(r) {
    const pr = partes(r);
    const d = new Date(Date.UTC(pr.y, pr.m - 1, pr.d) + (7 - pr.dow) * 864e5);
    return { ymd: d.toISOString().slice(0, 10), ms: nyAUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), HORA) };
  }
  function alDia(o) {
    const r = o.resetAt ? new Date(o.resetAt).getTime() : NaN;
    if (isNaN(r)) return null;
    const deb = debiaDe(r);
    return o.ahora < deb.ms ? deb : null;
  }

  // ── Y sin domingo (Axel, 2026-12-17, en la misma llamada) ───────────
  //
  // "Otra locación que no hace sus conteos los domingos": para qué tarjeta
  // va primera, el domingo no cuenta para nada. Un conteo cerrado deja el
  // ciclo al día siete días: hasta las 4 PM del mismo día de la semana en
  // que se cerró. Quien cuenta los domingos ve lo de siempre (el domingo
  // siguiente a las 4); quien cuenta los martes, el martes siguiente.
  function cicloAlDia(o) {
    const r = o.resetAt ? new Date(o.resetAt).getTime() : NaN;
    if (isNaN(r)) return false;
    const pr = partes(r);
    const d = new Date(Date.UTC(pr.y, pr.m - 1, pr.d) + 7 * 864e5);
    return o.ahora < nyAUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), HORA);
  }

  function primera(o) {
    const cerrado = cicloAlDia(o);
    if (!cerrado) return 'ciclo';
    if (o.hayOrdenes) return 'ordenes';
    if (o.hayAgota) return 'agota';
    return 'ciclo';
  }

  // ── Hasta cuándo es "esta semana" (Axel, 2026-11-19) ────────────────
  //
  // Running out decía "10 run out this week" un jueves, y todos se
  // acababan el martes o el miércoles de la semana SIGUIENTE: contaba los
  // próximos 7 días desde hoy, no la semana del ciclo. Lo que se acaba
  // después del conteo del domingo es cosa del pedido que se hace al
  // abrir el ciclo, no de "esta semana".
  //
  // → 'AAAA-MM-DD', el domingo en que se cierra el ciclo de ahora:
  //   · cerrado el conteo de este domingo (resetAt en o después del
  //     corte), el domingo SIGUIENTE: desde el domingo por la noche ya se
  //     ve la semana nueva (Axel eligió eso al lunes: es cuando se piensa
  //     el pedido);
  //   · el domingo después de las 4 PM sin cerrar, ese mismo domingo;
  //   · cualquier otro día, el domingo que viene (un conteo que se
  //     retrasa al lunes no deja la lista vacía).
  //   (2026-12-17) Con el ciclo al día (alDia), el domingo en que le toca
  //   contar, a cualquier hora que se cerrara el conteo.
  function finCiclo(o) {
    const ad = alDia(o);
    if (ad) return ad.ymd;
    const c = corte(o.ahora);
    const pc = partes(c), ph = partes(o.ahora);
    const ymd = (p) => Date.UTC(p.y, p.m - 1, p.d);
    const domingo = ymd(pc);
    const fin = ymd(ph) === domingo ? domingo : domingo + 7 * 864e5;
    return new Date(fin).toISOString().slice(0, 10);
  }
  // ── El conteo atrasado (Axel, 2026-12-07, lámina "Cycle card · count
  // overdue", opción C) ──────────────────────────────────────────────
  //
  // En Will's & Bill's no se cerró el conteo del domingo 6 y la tarjeta
  // del ciclo del escritorio pintó del 29 de noviembre al 13 de diciembre
  // (finCiclo salta al domingo siguiente: es lo que quiere Running out),
  // quince renglones en el alto de siete, con "Day 1 of 7" y "Count Sun
  // 13". Un ciclo atrasado no tiene "semana": tiene un domingo que pasó.
  //
  // → null a tiempo, o { debia: 'AAAA-MM-DD' (el domingo que tocaba),
  //   dias: cuántos días van desde él }.
  // El domingo que tocaba es el PRIMERO estrictamente después del día en
  // que se abrió el ciclo: un ciclo abierto el domingo (el conteo de ese
  // domingo, antes o después de las 4) cuenta el siguiente; uno abierto
  // el lunes (el conteo que se hizo tarde), el domingo de esa semana. El
  // domingo mismo no es atraso: es el día de contar. Desde el lunes, sí.
  function atraso(o) {
    const r = o.resetAt ? new Date(o.resetAt).getTime() : NaN;
    if (isNaN(r)) return null;
    const pr = partes(r), ph = partes(o.ahora);
    const debia = Date.UTC(pr.y, pr.m - 1, pr.d) + (7 - pr.dow) * 864e5;
    const dias = Math.round((Date.UTC(ph.y, ph.m - 1, ph.d) - debia) / 864e5);
    if (dias < 1) return null;
    return { debia: new Date(debia).toISOString().slice(0, 10), dias };
  }

  // El de ahora, con el resetAt del ciclo. null sin el módulo del ciclo:
  // quien llama sigue como antes (los siete días).
  function finCicloAhora() {
    const W = window.BarStockWeeklyCycle;
    if (!W || !W.resetAt) return null;
    return finCiclo({ ahora: Date.now(), resetAt: W.resetAt() });
  }

  window.BarStockHomeOrden = { primera, corte, finCiclo, finCicloAhora, atraso, cicloAlDia, HORA };
})();
