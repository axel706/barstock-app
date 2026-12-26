(() => {
  if (window.BarStockUsoLimpio) return;

  // ── Lo que un producto usa de verdad, sin fiestas ni semanas sueltas ──
  //
  // Axel, 2026-12-26: "Pour·IQ … me podía estar sugiriendo 19 porque tuve
  // muchas fiestas", y no es venta continua. Con su ejemplo: par 12, la app
  // suma 6 por las fiestas y él pide 2 más. Usó 20, menos 6 de fiestas: lo
  // normal fue 14. Esas 2 sí son consumo suyo y suben el par; las 6, no.
  // Y su condición: "construye motores que aprendan sin la necesidad de
  // integraciones".
  //
  // Dos pasos, en este orden, sobre las semanas de un producto:
  //
  //   1. Si hay TripleSeat, a cada semana se le resta lo que se llevaron
  //      sus fiestas POR ENCIMA de una semana típica de eventos: la misma
  //      cuenta con la que la orden suma las que vienen
  //      (eventos-pedido.extra). Así no se cuentan dos veces: lo típico
  //      vive en el promedio, lo de más sólo en la orden. Nunca bajo cero.
  //   2. Siempre, sólo con conteos y compras: una semana MUY ALTA no
  //      cuenta entera hasta que se repite.
  //
  // ── Los números del paso 2, medidos ─────────────────────────────────
  //
  // Muy alta: por encima de las 8 semanas de antes (de TODAS), y además de
  // 1.5× su mediana y de su mediana + 2 botellas. Lo primero respeta al
  // producto que va a saltos; lo último, no llama alta a una semana de 2
  // en algo que usa 1. Con menos de 4 semanas de antes no se juzga.
  //
  // Se repite: la semana de antes o la de después también fue muy alta.
  // Entonces las dos cuentan enteras: eso es una subida.
  //
  // Sola y recién cerrada, espera: no entra en el promedio hasta que la
  // siguiente diga. Sola y ya pasada, cuenta sólo hasta el tope.
  //
  // Probado hacia atrás con 163 productos y 27 semanas de Crown (jun–dic
  // 2026; el par de cada semana con lo que se sabía la anterior): de 86
  // semanas muy altas se repitieron 15. Antes, 84 de las 86 subían la meta
  // enseguida; ahora, 9. El par medio baja de 3.72 a 3.31 y lo que sobra
  // en el estante, un 19 %; las semanas en que no alcanza pasan del 6.2 %
  // al 7.0 %. Woodford (1.0, 3.6, 6.8) sigue subiendo.
  //
  // También se probó descontar lo que creció la casa entera cuando sube
  // todo a la vez. No se usa: dejaba corto el 7.7 % en Crown y el 13 % en
  // Will's & Bill's, y le quitaba la subida a Woodford. Por eso, SIN
  // TripleSeat, dos semanas seguidas de fiestas cuentan como una subida.
  //
  // No es Realtime y no escribe nada.

  const ANTES = 8, MINIMO = 4;      // con cuántas de antes se compara
  const VECES = 1.5, MAS = 2;       // 1.5× la mediana, y dos botellas
  const SEMANAS_FIESTA = 12;        // más atrás ya casi no pesa (0.7^12 = 1 %)
  const VIDA = 12 * 3600e3;         // lo ya pasado cambia poco
  const ESPERA = 6000;              // ms: un par no se queda esperando la red
  const LS = 'barstock.fiestasPasadas.v1';

  const masDias = (d, n) => new Date(Date.parse(String(d).slice(0, 10) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const dos = (n) => Math.round((Number(n) || 0) * 100) / 100;
  function mediana(xs) {
    if (!xs.length) return 0;
    const o = xs.slice().sort((a, b) => a - b), m = o.length >> 1;
    return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
  }

  // ── Las fiestas que ya pasaron ──────────────────────────────────────
  const nombreLoc = () => (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
  const tsLoc = () => {
    const B = window.BarStockBarPackages;
    return B && B.locacionDe ? B.locacionDe(nombreLoc()) : null;
  };
  let _de = null, _eventos = [], _pidiendo = null, _t = 0;
  const _memo = new Map();

  // Lee las de las últimas semanas, una vez. Sin TripleSeat, o si falla la
  // lectura, no hay nada que restar y queda la regla de los conteos.
  // Devuelve cuántas hay; nunca lanza ni se queda esperando.
  //
  // eventos-pedido se carga más abajo en index.html: si el par se pide
  // mientras la página aún llega, se espera a que esté todo.
  function preparar(hoy) {
    const d = window.document;
    if (!window.BarStockEventosPedido && d && d.readyState === 'loading') {
      return new Promise(s => d.addEventListener('DOMContentLoaded', () => s(leer(hoy)), { once: true }));
    }
    return leer(hoy);
  }
  function leer(hoy) {
    let reloj;
    return Promise.race([pedir(hoy), new Promise(s => { reloj = setTimeout(() => s(0), ESPERA); })])
      .finally(() => clearTimeout(reloj));
  }
  function pedir(hoy) {
    const loc = tsLoc(), EP = window.BarStockEventosPedido;
    if (!loc || !EP || !EP.pasados) { _de = nombreLoc(); _eventos = []; _memo.clear(); return Promise.resolve(0); }
    if (_de === nombreLoc() && Date.now() - _t < VIDA) return Promise.resolve(_eventos.length);
    if (_pidiendo && _pidiendo.de === nombreLoc()) return _pidiendo.p;
    const de = nombreLoc();
    const hasta = hoy || new Date().toISOString().slice(0, 10), desde = masDias(hasta, -7 * SEMANAS_FIESTA);
    const p = (async () => {
      let evs = null;
      try {
        const g = JSON.parse(localStorage.getItem(LS) || 'null');
        if (g && g.loc === loc && g.hasta === hasta && Date.now() - g.t < VIDA && Array.isArray(g.evs)) evs = g.evs;
      } catch (e) { /* el servidor no tiene localStorage */ }
      if (!evs) {
        try {
          evs = await EP.pasados({ locacion: loc, desde, hasta });
          try { localStorage.setItem(LS, JSON.stringify({ loc, hasta, t: Date.now(), evs })); } catch (e) { /* lleno */ }
        } catch (e) { console.warn('[uso-limpio] fiestas pasadas:', (e && e.message) || e); }
      }
      _pidiendo = null;
      if (nombreLoc() !== de) return 0;             // cambió de restaurante
      _de = de; _eventos = evs || []; _memo.clear();
      _t = evs ? Date.now() : 0;                    // si falló, se reintenta
      return _eventos.length;
    })();
    _pidiendo = { de, p };
    return p;
  }

  // Botellas de más que se llevaron las fiestas de [desde, hasta).
  function fiestasDe(producto, desde, hasta) {
    const loc = tsLoc(), EP = window.BarStockEventosPedido;
    if (!loc || !EP || !_eventos.length || _de !== nombreLoc()) return 0;
    const k = desde + '|' + hasta;
    let m = _memo.get(k);
    if (!m) {
      const x = EP.extra({ locacion: loc, desde, hasta, eventos: _eventos });
      m = new Map((x.productos || []).map(p => [p.producto, p.extra]));
      _memo.set(k, m);
    }
    return m.get(producto) || 0;
  }

  // Las de los lunes dados, para lo reciente de Toast (pedido.demanda).
  function fiestasPorLunes(producto, lunes) {
    const o = {};
    for (const l of lunes || []) { const n = fiestasDe(producto, l, masDias(l, 7)); if (n > 0) o[l] = n; }
    return o;
  }

  // ── Las semanas de un producto, limpias ─────────────────────────────
  //
  // porSemana: Map(lunes → usado), en cualquier orden.
  // Cada semana llega 7 días: la que cubre dos porque se saltó un conteo
  // ya viene marcada (is_event_week) y quien llama no la trae.
  // → { semanas: Map(lunes → lo que cuenta), notas: [{ semana, usado,
  //     cuenta (null si espera), fiestas, por }] }
  function limpiar(porSemana, op) {
    op = op || {};
    const ks = Array.from(porSemana.keys()).sort();
    const crudo = ks.map(k => Math.max(0, Number(porSemana.get(k)) || 0));
    const fiestas = ks.map(k => op.producto ? fiestasDe(op.producto, k, masDias(k, 7)) : 0);
    const w = crudo.map((x, i) => Math.max(0, x - fiestas[i]));

    const topes = w.map((x, i) => {
      const a = w.slice(Math.max(0, i - ANTES), i);
      if (a.length < MINIMO) return Infinity;
      const m = mediana(a);
      return Math.max(m * VECES, m + MAS, ...a);
    });
    const alta = w.map((x, i) => x > topes[i] + 1e-9);

    const out = new Map(), notas = [];
    ks.forEach((k, i) => {
      let cuenta = w[i], por = fiestas[i] > 0 ? 'fiestas' : null;
      const seRepite = alta[i] && ((i > 0 && alta[i - 1]) || (i + 1 < w.length && w[i + 1] > topes[i] + 1e-9));
      if (alta[i] && !seRepite) {
        if (i === w.length - 1) { cuenta = null; por = 'espera'; }
        else { cuenta = topes[i]; por = 'sola'; }
      }
      if (cuenta !== null) out.set(k, cuenta);
      if (por) notas.push({ semana: k, usado: dos(crudo[i]), cuenta: cuenta === null ? null : dos(cuenta), fiestas: dos(fiestas[i]), por });
    });
    return { semanas: out, notas };
  }

  window.BarStockUsoLimpio = { preparar, fiestasDe, fiestasPorLunes, limpiar, ANTES, MINIMO, VECES, MAS, SEMANAS_FIESTA,
    _olvidar: () => { _de = null; _eventos = []; _t = 0; _pidiendo = null; _memo.clear(); } };
})();
