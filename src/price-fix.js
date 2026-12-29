// ── Un precio de factura que está mal, arreglado UNA vez ──────────────
//
// Axel, 2026-12-28: la lista de precios proponía $66 por una botella de
// $5.50 y "me estás dando la opción de ignorarlo pero eso no lo arregla ni
// hace que desaparezca, ahí va a estar por siempre y lo voy a tener que
// desmarcar cada que actualice precios". Lámina "Arreglar un precio una
// sola vez", opción 1: los precios buenos se aplican juntos con su botón;
// los que no cuadran van aparte, la app dice qué cree que pasó y él lo
// confirma con un toque. Lo confirmado se guarda (invoice-line-links.js,
// tabla invoice_fixes, 069) y no se vuelve a preguntar.
//
// Aquí vive, una vez, lo que comparten la campana del teléfono, la ventana
// del escritorio, la tarjeta de precios de Sent y Settings › Prices:
//
//   examinar    cuáles no cuadran y por qué (`malo`, `pista`, `propuesta`)
//   resolver    guardar la respuesta, con su Undo
//   pantalla    "Fix this price", las cuatro respuestas
//
// Cada pantalla pinta su lista con sus clases; nadie decide aquí qué
// precio vale: eso es de marginedge-purchases.calcularPrecios.
//
// Sin la tabla (o sin MarginEdge) nada de esto aparece: la lista es la de
// siempre, con todos los precios en un botón.
(() => {
  if (window.BarStockPriceFix) return;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dinero = (n) => '$' + (Number(n) || 0).toFixed(2);
  const red = (n) => Math.round(n * 100) / 100;
  const LL = () => window.BarStockInvoiceLineLinks;

  // ── Qué precio no cuadra ─────────────────────────────────────────────
  //
  // Al doble o más, o a la mitad o menos. Mirado en las facturas de verdad
  // de Crown y Will's & Bill's desde agosto (unas 1,530 líneas): así salen
  // sólo los que estaban mal (Di Amore por Disaronno, dos Daou en uno, Mr
  // Boston), y ninguna subida normal. Un umbral más bajo pararía precios
  // buenos, que es de lo que se quejó.
  const DOBLE = 2;
  function raro(antes, precio) {
    const a = Number(antes) || 0, p = Number(precio) || 0;
    return a > 0 && p > 0 && (p / a >= DOBLE - 1e-9 || p / a <= 1 / DOBLE + 1e-9);
  }

  // ── El nombre de la línea es el de OTRA botella tuya ─────────────────
  //
  // "Casamigos Tequila Blanco" contando como el Reposado: MarginEdge usa
  // un producto para los dos. Sólo se dice cuando no hay duda: TODAS las
  // palabras de la otra botella están en la línea, a la enlazada le falta
  // alguna, y la otra explica más del nombre. Y si la enlazada acierta en una palabra que la otra no tiene
  // ("Baileys CHOCOLATE Irish Cream" contra el Irish Cream), tampoco. Los
  // tamaños no son palabras: el de 1 L y el de 750 son la misma botella
  // con otro tamaño, y eso se lleva en Sizes. Ni la clase de bebida: la
  // "Absolut Vodka" no gana a la Citron por decir vodka.
  const RUIDO = new Set(['THE', 'AND', 'OF', 'A', 'DE', 'BOTTLE', 'BTL', 'CASE', 'CS', 'PK', 'PACK', 'EA', 'EACH', 'PROOF', 'YR', 'YEAR', 'YEARS', 'OLD',
    'ML', 'L', 'LT', 'LTR', 'LITER', 'OZ', 'NV', 'VODKA', 'GIN', 'RUM', 'TEQUILA', 'WHISKEY', 'WHISKY', 'LIQUEUR', 'WINE', 'STRAIGHT']);
  function palabras(t) {
    return [...new Set(String(t || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/['‘’´`]/g, '').replace(/[^A-Z0-9]+/g, ' ').split(' ')
      .filter(w => w && !RUIDO.has(w) && !/^\d+(ML|L|OZ|LT|LTR|PK|CT)?$/.test(w)))];
  }
  // Con dos candidatas iguales (la misma botella dos veces en el
  // inventario) se dice que el nombre no es ése, pero no cuál es.
  function candidata(nombre, item, productos) {
    const nada = { otra: '', empate: false }, N = new Set(palabras(nombre));
    if (N.size < 2) return nada;
    const suya = palabras(item), acierta = suya.filter(w => N.has(w));
    if (!suya.length) return nada;
    let mejor = '', cuanto = 0, empate = false;
    for (const p of productos || []) {
      if (!p || p === item) continue;
      const P = palabras(p);
      if (P.length < 2 || P.length <= acierta.length || !P.every(w => N.has(w)) || !acierta.every(w => P.includes(w))) continue;
      if (P.length > cuanto) { mejor = p; cuanto = P.length; empate = false; }
      else if (P.length === cuanto) empate = true;
    }
    return { otra: empate ? '' : mejor, empate: !!(mejor && empate) };
  }
  const otraBotella = (nombre, item, productos) => candidata(nombre, item, productos).otra;

  // Lo que distingue a la otra: "Yes, it's Blanco", no el nombre entero.
  function corto(otra, item) {
    const M = new Set(palabras(item));
    const t = String(otra || '').split(/\s+/).filter(w => { const p = palabras(w)[0]; return p && !M.has(p); }).join(' ');
    return t && t.length <= 16 ? t : '';
  }

  // ── La línea no nombra a tu botella ──────────────────────────────────
  //
  // "Di Amore Amaretto" contando como Disaronno en Crown: la otra no está
  // en su inventario, así que otraBotella no tiene a quién señalar. Sólo
  // se mira cuando el precio YA no cuadra y ninguna cuenta de botellas lo
  // explica: un nombre distinto con un precio normal no molesta a nadie.
  // Lo que identifica a la botella es su primera palabra (la marca).
  // Devuelve esa palabra como la escribe él, o '' si la línea la dice;
  // con las cuatro primeras letras basta ("Dekuyp" es DeKuyper).
  function marcaAusente(nombre, item) {
    const N = palabras(nombre), m = palabras(item).find(w => w.length >= 3);
    if (!m || !N.length || N.some(w => w === m || (w.length >= 4 && w.slice(0, 4) === m.slice(0, 4)))) return '';
    return String(item).split(/\s+/).find(w => palabras(w).includes(m)) || '';
  }

  // ── Cuántas botellas ─────────────────────────────────────────────────
  const LETRAS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
  const enLetras = (n) => LETRAS[n] || String(n);
  // Los empaques que existen. Uno raro (7, 11) no se propone sin prueba.
  const EMPAQUES = [3, 4, 6, 8, 9, 10, 12, 15, 18, 20, 24];
  function veces(precio, antes, margen) {
    const a = Number(antes) || 0, p = Number(precio) || 0;
    if (!(a > 0 && p > 0)) return 0;
    const n = Math.round(p / a);
    return n >= 2 && n <= 48 && Math.abs(p / a / n - 1) <= margen ? n : 0;
  }
  const cantidad = (c) => Math.abs(Number(c.cantidad) || 0);

  // ── Decir qué pasó, o que no se sabe ─────────────────────────────────
  //
  // `c` es un cambio de calcularPrecios. `ctx`:
  //   productos   los nombres del inventario
  //   otras(c)    a cómo salió la unidad de ese mismo empaque en las
  //               demás facturas (para no llamar caja a lo que se
  //               capturó mal una vez)
  //   pedidas     Map clave de c → botellas que pidió su orden
  function explicar(c, ctx) {
    ctx = ctx || {};
    const r = { malo: false, pista: '', si: '', propuesta: null, porNombre: false };
    const { otra, empate } = c.confirmada ? { otra: '', empate: false } : candidata(c.nombre, c.item, ctx.productos);
    const mal = raro(c.antes, c.precio);
    if (empate) return { malo: true, pista: 'The invoice says ' + c.nombre + '.', si: '', propuesta: null, porNombre: true };
    if (otra) {
      const q = corto(otra, c.item);
      return { malo: true, porNombre: true, pista: 'The invoice says ' + otra + '.', si: q ? 'Yes, it’s ' + q : 'Yes, change it',
        propuesta: { tipo: 'otra', item: otra } };
    }
    if (!mal) return r;
    r.malo = true;
    const unidad = Number(c.unidad) || Number(c.precio) || 0;
    // Tu precio era el de la caja entera: el de la factura, ya por
    // botella, es el bueno. No hay nada que arreglar.
    if (c.caja > 1 && Math.abs(unidad / c.antes - 1) <= 0.7) return Object.assign(r, { malo: false });
    if (c.precio > c.antes) {
      const n = veces(unidad, c.antes, 0.03);
      const cuenta = n ? enLetras(n) + ' at ' + dinero(unidad / n) + ' is ' + dinero(unidad) + '.' : '';
      const pidio = (ctx.pedidas && ctx.pedidas.get(claveDe(c))) || 0, q = cantidad(c);
      if (n && q && pidio === n * q) {
        return Object.assign(r, { pista: 'You ordered ' + pidio + ' and the invoice says ' + q + '. ' + cuenta,
          si: 'Yes, ' + pidio + ' bottles', propuesta: { tipo: 'varias', n, siempre: false } });
      }
      const sueltas = (ctx.otras ? ctx.otras(c) : []).some(p => Math.abs(p / (unidad / (n || 1)) - 1) <= 0.15);
      if (n && sueltas) {
        return Object.assign(r, { pista: 'Other invoices bill one bottle at a time. ' + cuenta,
          si: 'Yes, ' + n * (q || 1) + ' bottles', propuesta: { tipo: 'varias', n, siempre: false } });
      }
      if (n && EMPAQUES.includes(n)) {
        return Object.assign(r, { pista: 'It looks like a case. ' + cuenta, si: 'Yes, a case of ' + n,
          propuesta: { tipo: 'varias', n, siempre: true } });
      }
    }
    const marca = c.confirmada ? '' : marcaAusente(c.nombre, c.item);
    if (marca) {
      return Object.assign(r, { porNombre: true, pista: 'The invoice says ' + c.nombre + '.',
        si: marca.length <= 14 ? 'Not ' + marca : 'Not my bottle', propuesta: { tipo: 'otra', item: '' } });
    }
    const v = c.precio > c.antes ? c.precio / c.antes : 0;
    r.pista = v ? 'That’s ' + (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + ' times your price.' : 'That’s less than half your price.';
    return r;
  }

  const claveDe = (c) => [c.pid, c.emp, c.orden, c.item].join('|');

  // Le pone a cada cambio `malo`, `pista`, `si` y `propuesta`. `pedidas`
  // (una función async) sólo se llama si hay alguno que la necesite.
  async function examinar(cambios, ctx) {
    ctx = ctx || {};
    const dudosos = (cambios || []).filter(c => raro(c.antes, c.precio) && c.precio > c.antes && veces(c.unidad || c.precio, c.antes, 0.03));
    let pedidas = null;
    if (dudosos.length && ctx.pedidas) { try { pedidas = await ctx.pedidas(dudosos); } catch (e) { pedidas = null; } }
    for (const c of cambios || []) Object.assign(c, explicar(c, Object.assign({}, ctx, { pedidas })));
    return cambios;
  }
  const separar = (cambios) => ({ buenos: (cambios || []).filter(c => !c.malo), malos: (cambios || []).filter(c => c.malo) });

  // ── Guardar la respuesta ─────────────────────────────────────────────
  //
  //   { tipo: 'varias', n, siempre }  cada unidad de la línea trae n
  //   { tipo: 'otra', item }          ese nombre es otra botella ('' =
  //                                   ninguna de las tuyas); siempre
  //   { tipo: 'mala' }                esa factura está mal: tu precio se
  //                                   queda y ella no vuelve. Si la
  //                                   siguiente trae otra vez ese precio,
  //                                   se pregunta: puede ser un aumento
  //   { tipo: 'bien' }                el precio es ése: se aplica
  //
  // Devuelve { c, texto, deshacer } y lo apunta en `hechos()`, que es lo
  // que las listas enseñan con su Undo mientras la app siga abierta.
  let _hechos = [];
  const LOC = () => (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
  async function donde() {
    const c = window.BARSTOCK_CONFIG || {}, P = window.BarStockParIntelligence;
    const locId = P && P.fetchLocationId ? await P.fetchLocationId() : null;
    if (!c.SUPABASE_URL || !c.SUPABASE_KEY || !locId) throw new Error('No location.');
    return { url: c.SUPABASE_URL, key: c.SUPABASE_KEY, locId };
  }
  async function aplicar(c, precio, antes) {
    const P = window.BarStockMarginEdgePurchases;
    if (!P || !P.aplicarPrecios) throw new Error('Prices are not loaded.');
    const r = await P.aplicarPrecios([{ item: c.item, precio, antes, factura: c.factura, fecha: c.fecha, vendor: c.vendor }]);
    if (!r.ok) throw new Error((r.problemas && r.problemas[0]) || 'The price did not save.');
    const RT = window.BarStockInventoryRealtime;
    if (RT && RT.recargar) { try { await RT.recargar(); } catch (e) { console.warn('[price-fix] no se pudo releer el catálogo', e); } }
  }
  // Las botellas que llegaron cambian con la respuesta: el LIVE y lo que
  // lee facturas se enteran por el mismo aviso que un Sync.
  function avisar() {
    try { if (window.BarStockEvents) window.BarStockEvents.emit('invoicesUpdated', { source: 'price-fix' }); } catch (e) {}
    const M = window.BarStockMobileHome;
    if (M && M.releerPrecios) { try { M.releerPrecios(); } catch (e) {} }
  }

  async function resolver(c, resp) {
    const L = LL(), cx = await donde();
    if (!L || !L.guardarArreglo) throw new Error('Not available right now.');
    const orden = resp.tipo === 'mala' || (resp.tipo === 'varias' && !resp.siempre) ? c.orden : '';
    const llave = { productId: c.pid, packagingId: c.emp, orderId: orden };
    // Lo que había guardado, para que Undo lo deje igual.
    const A = await L.leerArreglos(cx);
    if (A.fallo) throw new Error(A.fallo);
    const antes = A.de.get(L.claveArreglo(c.pid, c.emp, orden)) || null;
    const guardar = (campos) => { campo = Object.keys(campos)[0]; return L.guardarArreglo(Object.assign({}, cx, llave, { nombre: c.nombre, campos })); };
    // Undo quita SÓLO lo que se dijo ahora: del mismo empaque puede
    // haberse dicho otra cosa después (cuántas trae y qué botella es).
    let campo = '';
    const vacia = (f) => !f.bottles && !f.keep_price && (f.item_name === null || f.item_name === undefined);
    const reponer = async () => {
      if (!campo) return;
      const B = await L.leerArreglos(cx);
      if (B.fallo) throw new Error(B.fallo);
      const hoy = B.de.get(L.claveArreglo(c.pid, c.emp, orden));
      if (!hoy) return;
      const fila = Object.assign({}, hoy, { [campo]: antes ? antes[campo] : (campo === 'keep_price' ? false : null) });
      await L.reponerArreglo(Object.assign({}, cx, llave, { antes: vacia(fila) ? null : fila }));
    };
    let texto = '', deshacer = reponer;

    if (resp.tipo === 'varias') {
      const n = Math.round(Number(resp.n) || 0);
      if (!(n >= 1 && n <= 99)) throw new Error('Say how many bottles it is.');
      await guardar({ bottles: n });
      const q = cantidad(c) * n;
      texto = resp.siempre ? (n === 1 ? 'Counts as one bottle from now on' : 'Counts as ' + n + ' bottles from now on')
        : q + (q === 1 ? ' bottle at ' : ' bottles at ') + dinero(c.unidad / n) + ' on this invoice';
    } else if (resp.tipo === 'otra') {
      await guardar({ item_name: String(resp.item || '') });
      // Una botella dicha sólo para esta línea ganaría sobre ésta.
      if (c.propia) {
        await L.borrar(Object.assign({}, cx, { orderId: c.orden, productId: c.pid }));
        deshacer = async () => { await reponer(); await L.guardar(Object.assign({}, cx, { orderId: c.orden, productId: c.pid, item: c.item })); };
      }
      texto = resp.item ? 'Counts as ' + resp.item + ' from now on' : 'Not one of your bottles from now on';
    } else if (resp.tipo === 'mala') {
      await guardar({ keep_price: true });
      texto = 'Your price stays at ' + dinero(c.antes);
    } else if (resp.tipo === 'bien') {
      await aplicar(c, c.precio, c.antes);
      // Se preguntó por el nombre: ya está dicho que es esta botella.
      const nombre = !c.confirmada && !!c.porNombre;
      if (nombre) await guardar({ item_name: c.item });
      deshacer = async () => { await aplicar(c, c.antes, c.precio); if (nombre) await reponer(); };
      texto = 'Updated to ' + dinero(c.precio);
    } else throw new Error('Pick what happened.');

    const h = { c, texto, loc: LOC(), deshacer: async () => { await deshacer(); _hechos = _hechos.filter(x => x !== h); avisar(); } };
    _hechos.push(h);
    avisar();
    return h;
  }
  const hechos = () => _hechos.filter(h => h.loc === LOC());

  // ── "Fix this price" ─────────────────────────────────────────────────
  //
  // La línea tal como vino, y qué pasó. `cl`: las clases de botón y de
  // fila de quien la pinta. `buscar`: su buscador de botellas (el del
  // teléfono es a pantalla completa; el del escritorio, una ventana).
  function inicio(c) {
    const p = c.propuesta;
    // Sin propuesta, cuántas veces tu precio es la unidad; si no llega a
    // dos, la caja de siempre.
    const v = c.antes > 0 ? Math.round(c.unidad / c.antes) : 0;
    const n = p && p.tipo === 'varias' ? p.n : c.caja > 1 ? c.caja : v >= 2 && v <= 48 ? v : 12;
    return { tipo: p ? p.tipo : '', n, siempre: p && p.tipo === 'varias' ? !!p.siempre : c.caja > 1,
      item: p && p.tipo === 'otra' ? p.item : null, guardando: false, error: '' };
  }
  function que(c, st) {
    if (st.tipo === 'varias') {
      const cada = red(c.unidad / st.n), q = cantidad(c), eran = q * (c.caja || 1), son = q * st.n;
      const precio = Math.abs(cada - c.antes) < 0.005 ? 'Your price stays at ' + dinero(c.antes) : 'The bottle price is ' + dinero(cada);
      if (st.siempre) return precio + '. From now on, every ' + (c.nombre || 'line like this') + ' on an invoice counts as ' + st.n + (st.n === 1 ? ' bottle.' : ' bottles.');
      return precio + (son !== eran ? ', and ' + son + (son === 1 ? ' bottle counts' : ' bottles count') + ' as arrived instead of ' + eran + '.' : '.');
    }
    if (st.tipo === 'otra') {
      if (st.item === null) return '';
      return st.item ? 'From now on, this name on an invoice always counts as ' + st.item + '.'
        : 'From now on, this name on an invoice doesn’t count as any of your bottles.';
    }
    if (st.tipo === 'mala') return 'Your price stays at ' + dinero(c.antes) + '. If the next invoice has this price too, the app asks again.';
    if (st.tipo === 'bien') return c.item + ' goes to ' + dinero(c.precio) + ' now.';
    return '';
  }
  const lista = (st) => !!st.tipo && (st.tipo !== 'otra' || st.item !== null) && !st.guardando;

  function html(c, st, cl) {
    const op = (tipo, t, d, extra) => {
      const on = st.tipo === tipo;
      return '<div class="pf-op' + (on ? ' on' : '') + '"><button type="button" class="pf-op-b" role="radio" aria-checked="' + on + '" data-pf-tipo="' + tipo + '">' +
        '<i class="ti ' + (on ? 'ti-circle-check-filled' : 'ti-circle') + '" aria-hidden="true"></i><span><b>' + t + '</b><small>' + esc(d) + '</small></span></button>' + (on && extra ? extra : '') + '</div>';
    };
    const v = st.tipo === 'varias';
    const cuantas = '<span class="pf-n"><button type="button" data-pf-n="-1" aria-label="One less"' + (st.n <= 1 ? ' disabled' : '') + '><i class="ti ti-minus" aria-hidden="true"></i></button>' +
      '<b aria-live="polite">' + st.n + '</b><button type="button" data-pf-n="1" aria-label="One more"' + (st.n >= 99 ? ' disabled' : '') + '><i class="ti ti-plus" aria-hidden="true"></i></button></span>';
    const alcance = '<div class="pf-sg" role="group" aria-label="Which invoices"><button type="button" class="' + (st.siempre ? '' : 'on') + '" aria-pressed="' + !st.siempre + '" data-pf-siempre="0">Only this invoice</button>' +
      '<button type="button" class="' + (st.siempre ? 'on' : '') + '" aria-pressed="' + !!st.siempre + '" data-pf-siempre="1">Always</button></div>';
    const cual = '<button type="button" class="pf-pk" data-pf-buscar="1"><b>' + (st.item ? esc(st.item) : st.item === '' ? 'None of my bottles' : 'Choose the bottle') + '</b><i class="ti ti-search" aria-hidden="true"></i></button>';
    const frase = que(c, st);
    return '<div class="' + cl.titulo + '">On the invoice</div>' +
      '<div class="pf-linea"><span><b>' + esc(c.nombre || c.item) + '</b><small>' + esc([c.vendor, c.factura ? 'invoice ' + c.factura : '', c.fecha].filter(Boolean).join(' · ')) + '</small></span>' +
        '<b>' + esc(cantidad(c)) + ' × ' + dinero(c.unidad) + '</b></div>' +
      '<div class="' + cl.titulo + '">What happened?</div>' +
      '<div class="pf-cj" role="radiogroup" aria-label="What happened">' +
        op('varias', 'It’s several bottles', v ? dinero(c.unidad) + ' ÷ ' + st.n + ' = ' + dinero(c.unidad / st.n) + ' each' : 'Say how many', cuantas + alcance) +
        op('otra', 'It’s another bottle', st.tipo === 'otra' ? 'Every invoice with this name' : 'Pick the right one', cual) +
        op('mala', 'The invoice is wrong', 'Keep ' + dinero(c.antes) + '. This invoice won’t ask again') +
        op('bien', 'The price is right', 'Use ' + dinero(c.precio)) +
      '</div>' +
      (frase ? '<div class="pf-fin">' + esc(frase) + '</div>' : '') +
      (st.error ? '<div class="pf-err" role="alert">' + esc(st.error) + '</div>' : '') +
      '<div class="pf-ok"><button type="button" class="' + cl.guardar + '" data-pf-ok="1"' + (lista(st) ? '' : ' disabled') + '>' + (st.guardando ? 'Saving…' : 'Save') + '</button></div>';
  }

  // Pinta la pantalla en `caja` y la mantiene: cada toque repinta sólo
  // ella. `alGuardar(hecho)` cuando ya está guardado.
  function pantalla(caja, c, { clases, buscar, alGuardar }) {
    const st = inicio(c);
    const pintar = () => {
      if (!caja.isConnected) return;
      // Repintar no puede quitarle el foco a quien va con el teclado.
      const f = document.activeElement, d = f && caja.contains(f) ? f.dataset : null;
      const k = d && ['pfTipo', 'pfN', 'pfSiempre', 'pfBuscar', 'pfOk'].find(x => d[x] !== undefined);
      caja.innerHTML = html(c, st, clases);
      if (k) {
        const el = [...caja.querySelectorAll('button')].find(b => b.dataset[k] === d[k]);
        if (el && !el.disabled) el.focus({ preventScroll: true });
      }
      caja.querySelectorAll('[data-pf-tipo]').forEach(b => { b.onclick = () => {
        st.tipo = b.dataset.pfTipo; st.error = ''; pintar();
        // Sin una ya propuesta, tocar "another bottle" es ir a elegirla.
        if (st.tipo === 'otra' && st.item === null) elegir();
      }; });
      caja.querySelectorAll('[data-pf-n]').forEach(b => { b.onclick = () => { st.n = Math.max(1, Math.min(99, st.n + Number(b.dataset.pfN))); pintar(); }; });
      caja.querySelectorAll('[data-pf-siempre]').forEach(b => { b.onclick = () => { st.siempre = b.dataset.pfSiempre === '1'; pintar(); }; });
      const pk = caja.querySelector('[data-pf-buscar]');
      if (pk) pk.onclick = elegir;
      const ok = caja.querySelector('[data-pf-ok]');
      if (ok) ok.onclick = async () => {
        if (!lista(st)) return;
        st.guardando = true; st.error = ''; pintar();
        try { const h = await resolver(c, st); if (alGuardar) await alGuardar(h); }
        catch (e) { st.guardando = false; st.error = String((e && e.message) || e); pintar(); }
      };
    };
    function elegir() {
      if (!buscar) return;
      const filas = ((window.state && window.state.master) || []).map(r => r && r.item).filter(Boolean);
      buscar({
        pantalla: true, titulo: c.nombre || c.item, sub: 'For: ' + (c.nombre || c.item), pista: c.nombre || c.item, actual: st.item || '',
        productos: filas.filter(p => p !== c.item).sort((a, b) => a.localeCompare(b)),
        pie: [{ id: 'ninguna', texto: 'None of my bottles', sub: 'This line is not in your inventory' }],
        alElegir: (p) => { st.item = p; st.error = ''; pintar(); },
        alPie: () => { st.item = ''; st.error = ''; pintar(); }
      });
    }
    pintar();
    return { st, pintar };
  }

  // Lo arreglado antes, para Settings › Prices: ahí se deshace lo que ya
  // no tiene su Undo delante.
  function describir(f) {
    const p = [];
    if (Number(f.bottles) > 0) p.push(Number(f.bottles) === 1 ? 'one bottle' : f.bottles + ' bottles each');
    if (f.item_name !== null && f.item_name !== undefined) p.push(f.item_name ? 'counts as ' + f.item_name : 'not one of your bottles');
    if (f.keep_price) p.push('price not used');
    return p.join(' · ') + (f.order_id ? ' · one invoice' : ' · always');
  }
  async function guardados() {
    const L = LL();
    if (!L || !L.leerArreglos) return [];
    const r = await L.leerArreglos(await donde());
    return [...r.de.values()].filter(f => f.bottles || f.keep_price || (f.item_name !== null && f.item_name !== undefined));
  }
  async function quitar(f) {
    await LL().reponerArreglo(Object.assign(await donde(), { productId: f.product_id, packagingId: f.packaging_id, orderId: f.order_id, antes: null }));
    avisar();
  }

  // Abrir la lista (o un precio) desde otra pantalla: la campana en el
  // teléfono, la ventana de Review en el escritorio.
  function abrir(c, alGuardar) {
    const movil = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
    const D = movil ? window.BarStockMobileNotif : window.BarStockDeskHome;
    if (D && D.verPrecios) D.verPrecios(c || null, alGuardar || null);
  }

  window.BarStockPriceFix = { marcaAusente, resolver, hechos, pantalla, describir, guardados, quitar, abrir, raro, otraBotella, explicar, examinar, separar, claveDe, corto, palabras };
})();
