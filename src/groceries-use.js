(() => {
  if (window.BarStockGroceriesUse) return;

  // ── Cuánto se usa de Groceries ───────────────────────────────────────
  //
  // Axel, 2027-01-01: "que vaya aprendiendo tendencias de uso, ejem conté
  // 1, pedí 4, siguiente conteo encontré 2, entonces sabe que usé 3".
  //
  //   lo que había + lo que entró − lo que se encuentra = lo que se usó
  //
  // Ni Toast ni facturas: sólo los conteos, y lo que entró entre ellos.
  // Aquí no se guarda nada; las pantallas (el teclado, el conteo cerrado,
  // la orden, Usage) preguntan y siempre oyen el mismo número.
  //
  // Lo que entró lo dice quien cuenta (groceries_arrivals). Si no lo dijo,
  // lo pedido en las órdenes de esos días. Lo que nunca llegó no cuenta
  // como uso: es la regla de Axel para el bar (2026-12-28).
  //
  // Un producto que no se contó espera: su uso sale al siguiente número y
  // se reparte entre esas semanas.

  const r2 = (n) => Math.round(n * 100) / 100;
  const ms = (t) => Date.parse(t);

  // Una por categoría: ver `crear` en groceries.js.
  function crear(de) {
  const C = () => de.kit.c();
  const O = () => de.kit.o();
  const G = () => de.kit.g();

  // Lo pedido de un producto entre dos momentos. Una orden hecha en el
  // mismo instante del cierre ya es de la semana que empieza.
  function pedido(id, desde, hasta) {
    if (!O()) return 0;
    return r2(O().estado().pedidas.reduce((t, o) => {
      const d = ms(o.createdAt);
      if (d < ms(desde) || (hasta && d >= ms(hasta))) return t;
      const l = o.lines.find(x => x.id === id);
      return t + (l ? l.qty : 0);
    }, 0));
  }
  // Lo que se supone que entró desde su último número, para el conteo que
  // se está haciendo. null si nunca se ha contado.
  function porLlegar(id) {
    const u = C().ultimo(id);
    return u ? pedido(id, u.conteo.closedAt) : null;
  }

  // ── De un número al siguiente ───────────────────────────────────────
  //
  // Del más nuevo al más viejo: { conteo, desde, habia, entro, hay, uso,
  // semanas, sobra, vacio }. `uso` en null es que no se sabe:
  //   sobra  se encontró más de lo que podía haber (algo entró y no se
  //          apuntó, o el número de antes estaba mal);
  //   vacio  no había, no entró y no hay: sin producto no hay uso, y
  //          contarlo como cero diría que a nadie le hace falta.
  function periodos(id) {
    const e = C().estado();
    const cs = e.cerrados.filter(c => (e.nums[c.id] || {})[id] != null);
    return cs.slice(0, -1).map((c, k) => {
      const a = cs[k + 1], habia = e.nums[a.id][id], hay = e.nums[c.id][id];
      const dicho = (e.ent[c.id] || {})[id], entro = dicho != null ? dicho : pedido(id, a.closedAt, c.closedAt);
      const n = r2(habia + entro - hay), vacio = habia === 0 && entro === 0 && hay === 0;
      return { conteo: c, desde: a, habia, entro, hay, uso: n < 0 || vacio ? null : n, sobra: n < 0 ? -n : 0, vacio,
        // En días enteros: contar a las 4:05 y el domingo siguiente a las
        // 3:50 es una semana, no 0.999.
        semanas: Math.round((ms(c.closedAt) - ms(a.closedAt)) / 864e5) / 7 };
    });
  }
  const periodo = (id, conteo) => periodos(id).find(p => p.conteo.id === conteo) || null;

  // ── Cuánto a la semana ──────────────────────────────────────────────
  //
  // { porSemana, sube, antes, semanas: [{ uso, semanas, conteo }] }, de la
  // más vieja a la más nueva, o null si aún no se sabe.
  //
  // "Una semana alta no cambia nada. Con dos seguidas dice que va
  // subiendo": alta es la mitad más que lo de antes, y al menos 1 más (de
  // 1 a 2 cajas es el doble y no dice nada). Con dos altas seguidas, y dos
  // semanas antes con que comparar, vale lo nuevo. Una sola se aparta.
  const suma = (L) => { const s = L.reduce((t, x) => t + x.semanas, 0); return s ? L.reduce((t, x) => t + x.uso, 0) / s : 0; };
  const alta = (x, b) => x.uso / x.semanas >= b * 1.5 - 1e-6 && x.uso / x.semanas >= b + 1 - 1e-6;
  function ritmo(id) {
    // Dos conteos en la misma semana se juntan: lo usado en un rato, por
    // semana, sale un número enorme.
    const S = [];
    let j = null;
    periodos(id).reverse().forEach(p => {
      if (p.uso == null) return;
      j = { uso: (j ? j.uso : 0) + p.uso, semanas: (j ? j.semanas : 0) + p.semanas, conteo: p.conteo };
      if (j.semanas >= 4 / 7 - 1e-6) { S.push(j); j = null; }
    });
    if (j && S.length) { const u = S[S.length - 1]; S[S.length - 1] = { uso: u.uso + j.uso, semanas: u.semanas + j.semanas, conteo: j.conteo }; }
    if (!S.length) return null;
    const n = S.length, di = (x, mas) => Object.assign({ porSemana: r2(x), sube: false, antes: null, semanas: S }, mas);
    if (n >= 4) {
      const b = suma(S.slice(Math.max(0, n - 6), n - 2));
      if (alta(S[n - 1], b) && alta(S[n - 2], b)) return di(suma(S.slice(-2)), { sube: true, antes: r2(b) });
    }
    const L = S.slice(-4);
    if (L.length >= 3) { const k = L.findIndex((x, i) => alta(x, suma(L.filter((y, z) => z !== i)))); if (k >= 0) L.splice(k, 1); }
    return di(suma(L));
  }

  // Lo que hace falta para una semana, menos lo que hay y lo que ya viene.
  // null si no se sabe cuánto se usa. El pellizco: 3.04 son 3.
  function sugerido(id) {
    const r = ritmo(id), u = C().ultimo(id);
    if (!r || !u) return null;
    const c = C().estado().cerrados[0], viene = c ? pedido(id, c.closedAt) : 0;
    return { n: Math.max(0, Math.ceil(r.porSemana - u.q - viene - 0.05)), porSemana: r.porSemana, sube: r.sube, viene };
  }
  // ¿Estuvo en cero toda la semana? Entonces no es que no se use.
  const vacio = (id) => { const p = periodos(id)[0]; return !!(p && p.vacio); };

  // Todos los que ya tienen uso, del que más al que menos.
  const usados = () => G().estado().items.map(i => ({ i, r: ritmo(i.id) })).filter(x => x.r).sort((a, b) => b.r.porSemana - a.r.porSemana || a.i.sort - b.i.sort);

  // Lo que se mueve todas las semanas y no lleva número en el conteo
  // abierto. Dos o más a la semana.
  const RAPIDO = 2;
  const rapidosSinContar = () => C().resumen().faltan.map(i => ({ i, r: ritmo(i.id) })).filter(x => x.r && x.r.porSemana >= RAPIDO).sort((a, b) => b.r.porSemana - a.r.porSemana);

  // "5", "2.5", "12": un decimal basta, y de 10 para arriba ninguno.
  const num = (n) => String(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

  return { pedido, porLlegar, periodos, periodo, ritmo, sugerido, vacio, usados, rapidosSinContar, num };
  }

  window.BarStockGroceriesUse = Object.assign(crear({ kit: { g: () => window.BarStockGroceries, c: () => window.BarStockGroceriesCount,
    o: () => window.BarStockGroceriesOrder } }), { crear });
})();
