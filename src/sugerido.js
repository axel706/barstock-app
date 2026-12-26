(() => {
  if (window.BarStockSugerido) return;

  // ── El número sugerido, entero, y si lo que se pide lo sigue ────────
  //
  // Un solo sitio para las dos preguntas (Axel, 2026-12-26: "está todo
  // mezclado, que en algunas pantallas muestra una cosa, en otras otro").
  // Aquí no hay fórmulas nuevas: se SUMA lo que ya calculan
  // sugerencia.js, eventos-pedido.js, ritmo.js y tendencias.js.
  //
  // Paso 1 (el mismo día): TODO el que diga cuánto pedir de un producto a
  // su proveedor pregunta a de(r): la línea de la orden y su Use, los Add
  // de los bloques (eventos, Busy weeks, lo que sube), lo que está en su
  // par y no llega, Trends y "Add to order" de la ficha. Antes cada botón
  // sumaba sus partes y el mismo producto salía con dos o tres números.
  //
  // Lo que NO es este número, a propósito: la cantidad con la que abre la
  // línea (el relleno hasta el par, order-math), y "Order N" de Running
  // out, del correo y de los avisos, que es otra pregunta: cuánto comprar
  // HOY para llegar al domingo (run-out.cuantoPedir), sin esperar al
  // camión de su proveedor.
  const num = (x) => Number(x) || 0;

  // sg: lo de sugerencia.para(). p: { eventos, fiestas, colchon, sube },
  // botellas de más de cada cosa. → { total, base, eventos, … }
  function total(sg, p) {
    const o = p || {};
    const x = { base: num(sg && sg.pedir), eventos: num(o.eventos), fiestas: num(o.fiestas), colchon: num(o.colchon), sube: num(o.sube) };
    x.total = x.base + x.eventos + x.fiestas + x.colchon + x.sube;
    return x;
  }

  // "La aplicación me está sugiriendo 10, yo pedí 11 o 12, creo que debe
  // contarlo como que estoy pidiendo lo sugerido. Si pido 15, ya debería
  // decirme: te estás excediendo." Antes sólo valía el número exacto: con
  // 11 volvía a salir "Use 10", como si estuviera mal.
  //   'falta'  menos de lo sugerido
  //   'bien'   lo sugerido o algo más
  //   'mucho'  la mitad más o por encima (15 si sugiere 10), y al menos 3
  //            botellas de más: con sugerencias chicas, pedir 3 en vez de 2
  //            ya es la mitad más y no es pasarse.
  // Sólo informa: ni bloquea ni cambia la cantidad.
  const DE_MAS = 0.5, DE_MAS_MIN = 3;
  function juzgar(pide, sugiere) {
    const s = Math.max(0, num(sugiere)), mas = num(pide) - s;
    if (mas < -1e-6) return 'falta';
    return mas >= DE_MAS_MIN - 1e-6 && mas >= s * DE_MAS - 1e-6 ? 'mucho' : 'bien';
  }

  // ── De un producto, con todo lo leído ───────────────────────────────
  const S = () => window.BarStockSugerencia;
  const RT = () => window.BarStockRitmo;
  const TR = () => window.BarStockTendencias;
  const EP = () => window.BarStockEventosPedido;
  const filas = (vendor) => ((window.state && window.state.master) || []).filter(r => r && r.item && r.vendor === vendor);

  // Los eventos de TripleSeat, leídos una vez para todas las pantallas.
  // 16 días: la entrega siguiente de un proveedor semanal cae hasta ahí.
  let _ev = null, _evT = 0, _evP = null;
  function eventos() {
    if (!EP() || !EP().proximos) return Promise.resolve(null);
    if (_ev && Date.now() - _evT < 15 * 60 * 1000) return Promise.resolve(_ev);
    if (!_evP) {
      _evP = EP().proximos({ dias: 16 }).then(r => { _ev = r; _evT = Date.now(); return r; })
        .finally(() => { _evP = null; });
    }
    return _evP;
  }
  const eventosLeidos = () => _ev;

  // Todo lo que hace falta para el número entero de estos proveedores.
  // Cada parte sabe faltar: sin TripleSeat, sin perfil o sin Trends, el
  // número sale con lo demás.
  const suave = (f) => { try { return Promise.resolve(f()).catch(() => {}); } catch (e) { return Promise.resolve(); } };
  function preparar(vendores) {
    return Promise.all([].concat(vendores || []).map(v => suave(() => S() && S().preparar(v))).concat([
      suave(() => RT() && Promise.all([RT().preparar(), RT().semanas()])),
      suave(() => TR() && TR().cargar()),
      suave(eventos)]));
  }

  // Lo que es igual para todos los productos de un proveedor en un
  // pintado: su ventana, sus eventos, las Busy weeks y lo que faltó.
  function contexto(vendor) {
    const w = S() && S().ventana ? S().ventana(vendor) : null;
    const p = RT() && RT().perfil ? RT().perfil() : null;
    const semanas = w && RT() && RT().enVentana && RT().leidas ? RT().enVentana(RT().leidas() || [], w.desde, w.hasta) || [] : [];
    const pp = w && _ev && EP() && EP().paraProveedor
      ? EP().paraProveedor(_ev, { desde: w.desde, hasta: w.hasta, nombres: new Set(filas(vendor).map(r => r.item)) }) : null;
    return { vendor, w, pp, semanas,
      eventos: new Map(((pp && pp.lineas) || []).map(l => [l.producto, num(l.n)])),
      colchon: p && RT().colchonExtra ? RT().colchonExtra(p, vendor) : new Map() };
  }

  // → { total, base, eventos, fiestas, colchon, sube, sg, cu, tr } o null
  // (sin horario de entrega o sin uso conocido no hay "hasta cuándo").
  //   sg: lo de sugerencia.para. cu: lo de ritmo.colchonExtra (cuándo
  //   faltó). tr: lo de tendencias.extraDe.
  //
  // Lo que sobra en la estantería cubre primero los extras (paso 1): con
  // 10 botellas de más, dos para una fiesta no hacen falta. Antes el extra
  // se sumaba a un cero que ya escondía ese sobrante. Lo que sube ya viene
  // con el sobrante restado (extraDe compara pedidos), así que se le
  // devuelve antes de repartir. La reserva y la subida son margen para lo
  // mismo: cuenta la mayor, no las dos.
  //
  // Lo que gasta menos de una botella a la semana no lleva reserva de más:
  // lo sostiene su par, y una sola compra suelta se la dejaba ocho semanas
  // (+3 a algo que usa 0.2). Medido con cinco lunes de las dos
  // locaciones: sin ella no se quedaba corto ni una vez más.
  const LENTO = 1;
  function de(r, cx) {
    const sg = S() && S().para ? S().para(r) : null;
    if (!sg) return null;
    const c = cx || contexto(r.vendor);
    const cu = num(sg.semanal) >= LENTO && RT() && RT().norm ? c.colchon.get(RT().norm(r.item)) || null : null;
    const x = TR() && TR().guardado && TR().guardado() && TR().extraDe ? TR().extraDe(r, sg) : null;
    let sobra = num(sg.pedir) > 0 ? 0 : Math.floor(num(sg.sobra) + 1e-6);
    const p = { eventos: num(c.eventos.get(r.item)), colchon: cu ? num(cu.n) : 0,
      fiestas: c.semanas.length ? Math.max(0, Math.round(RT().extraFiesta(sg.semanal, c.semanas))) : 0 };
    const xn = x && x.n != null ? num(x.n) : 0;
    p.sube = xn > 0 ? Math.max(0, xn + sobra - p.colchon) : 0;
    for (const k of ['colchon', 'sube', 'fiestas', 'eventos']) {
      const q = Math.min(sobra, p[k]);
      p[k] -= q; sobra -= q;
    }
    return Object.assign(total(sg, p), { sg, cu, tr: x });
  }

  window.BarStockSugerido = { total, juzgar, eventos, eventosLeidos, preparar, contexto, de };
})();
