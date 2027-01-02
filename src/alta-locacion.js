// ── El alta de una locación nueva: las cuentas (Axel, 2026-12-02) ──────
//
// "Voy a empezar a dar de alta Jockey Tavern, pero no tenemos ningún
// sistema sencillo": cargar el master trae sólo los nombres, y después
// había que ir producto por producto a Inventory a poner código, vendor,
// precio… Eligió la tabla A (todo en una tabla, como Excel) dentro del
// asistente O2. Aquí viven las cuentas, sin pantalla; la tabla y el
// asistente las usan.
//
// Lo que no puede pasar:
//   - Borrar algo. "Load master" (index.html, loadMasterFile) REEMPLAZA el
//     inventario entero; el alta sólo AÑADE lo que no está (por nombre).
//   - Escribir on_hand: empieza en 0 y lo escribe el primer conteo.
//   - Poner SOLO el CÓDIGO de otra locación: cada una tiene los suyos
//     (Axel: "cada locación puede tener códigos numéricos distintos o
//     poner southern como STN en lugar de ST"). Desde el 2027-01-01 se
//     PROPONE ("No sugiere los codigos. Y deberia"), con las letras de
//     esta locación y sólo del mismo vendor: `codigoPara`, abajo. El
//     vendor sale del código con las reglas de ESTA locación (Settings ›
//     Vendor codes, inferVendor).
//   - Proponer el par: Jockey empieza sin pares (Axel).
//   - Leer a medias: PostgREST corta en 1000 filas en silencio, así que
//     lo de las otras locaciones se pagina y se comprueba contra el total.
(() => {
  if (window.BarStockAlta) return;

  const norm = (s) => (typeof window.normalizeName === 'function'
    ? window.normalizeName(s)
    : String(s || '').trim().toUpperCase().replace(/\s+/g, ' '));
  const num = (v) => { const n = Number(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; };

  // ── Los nombres que llegan ──────────────────────────────────────────
  // Pegados (un nombre por renglón; si el renglón trae tabuladores, como
  // al copiar de Excel, la primera columna con letras es el nombre y una
  // que parezca código va al código) o filas de un Excel/CSV (las columnas
  // las reconoce detectColumns, la de siempre del master).
  function dePegado(texto) {
    return String(texto || '').split(/\r?\n/).map(l => {
      const partes = l.split('\t').map(x => x.trim()).filter(Boolean);
      if (!partes.length) return null;
      if (partes.length === 1) return { item: partes[0], code: '' };
      // Con dos o más columnas: el código es la corta sin espacios con
      // algún dígito; el nombre, la más larga de las demás.
      const cod = partes.find(x => /\d/.test(x) && !/\s/.test(x) && x.length <= 16) || '';
      const resto = partes.filter(x => x !== cod);
      const item = resto.sort((a, b) => b.length - a.length)[0] || '';
      return item ? { item, code: cod } : null;
    }).filter(Boolean);
  }
  function deFilas(filas) {
    const primera = (filas || []).find(r => Object.values(r || {}).some(v => String(v).trim() !== ''));
    if (!primera) return [];
    const cols = typeof window.detectColumns === 'function' ? window.detectColumns(primera) : {};
    const itemCol = cols.item || Object.keys(primera)[0];
    return filas.map(r => ({
      item: String(r[itemCol] == null ? '' : r[itemCol]).trim(),
      code: cols.code ? String(r[cols.code] == null ? '' : r[cols.code]).trim() : '',
      vendor: cols.vendor ? String(r[cols.vendor] == null ? '' : r[cols.vendor]).trim().toUpperCase() : ''
    })).filter(x => x.item);
  }

  // Lo que ya está en el inventario (o repetido en la lista) no entra.
  function separar(lista, master) {
    const hay = new Set((master || []).map(r => norm(r.item)));
    const vistos = new Set();
    const nuevos = [], yaEstan = [];
    (lista || []).forEach(x => {
      const k = norm(x.item);
      if (!k || vistos.has(k)) return;
      vistos.add(k);
      (hay.has(k) ? yaEstan : nuevos).push(x);
    });
    return { nuevos, yaEstan };
  }

  // ── Lo que se propone desde las otras locaciones ────────────────────
  // Por nombre igual (normalizado). Si dos locaciones dicen distinto, gana
  // lo que más se repite; el precio, el más reciente no se sabe, así que
  // también el más repetido (y con empate, el mayor: mejor quedarse corto
  // de margen que inflar el estante).
  function masComun(vals) {
    const c = new Map();
    vals.filter(v => v !== '' && v != null && v !== 0).forEach(v => c.set(v, (c.get(v) || 0) + 1));
    let mejor = null, n = 0;
    c.forEach((k, v) => { if (k > n || (k === n && typeof v === 'number' && v > mejor)) { mejor = v; n = k; } });
    return mejor;
  }
  function indice(filasOtras) {
    const por = new Map();
    (filasOtras || []).forEach(r => {
      const k = norm(r.item_name);
      if (!k) return;
      if (!por.has(k)) por.set(k, []);
      por.get(k).push(r);
    });
    const out = new Map();
    por.forEach((rs, k) => {
      out.set(k, {
        vendor: masComun(rs.map(r => String(r.vendor || '').trim().toUpperCase()).filter(v => v && v !== 'UNKNOWN')),
        value: masComun(rs.map(r => num(r.value))),
        category: masComun(rs.map(r => r.category || '')),
        bottleSizeMl: masComun(rs.map(r => num(r.bottle_size_ml))),
        bottleShape: masComun(rs.map(r => r.bottle_shape || '')),
        // El código, con su vendor: es de él, no del producto.
        codigos: rs.map(r => ({ c: String(r.code || '').trim(), v: String(r.vendor || '').trim().toUpperCase() })).filter(x => x.c),
        de: [...new Set(rs.map(r => r._loc).filter(Boolean))]
      });
    });
    return out;
  }

  // Una fila de la tabla: lo puesto (del archivo o a mano) y lo propuesto
  // aparte, para que la tabla los pinte distinto y "Accept" sepa qué
  // copiar. El vendor del CÓDIGO (reglas de esta locación) es puesto, no
  // propuesto: es lo que la locación ya enseñó a la app.
  function fila(x, idx) {
    const code = String(x.code || '').trim();
    let vendor = String(x.vendor || '').trim().toUpperCase();
    if (!vendor && code && typeof window.inferVendor === 'function') {
      const v = window.inferVendor(code);
      if (v && v !== 'UNKNOWN') vendor = v;
    }
    const s = idx ? idx.get(norm(x.item)) : null;
    const sug = {};
    if (s) {
      if (!vendor && s.vendor) sug.vendor = s.vendor;
      if (s.value) sug.value = s.value;
      if (s.category) sug.category = s.category;
      if (s.bottleSizeMl) sug.bottleSizeMl = s.bottleSizeMl;
      if (s.bottleShape) sug.bottleShape = s.bottleShape;
    }
    return {
      item: String(x.item).trim(),
      code,
      vendor,
      suggested: 0,
      value: x.value ? num(x.value) : 0,
      category: x.category || '',
      bottleSizeMl: x.bottleSizeMl ? num(x.bottleSizeMl) : 0,
      bottleShape: x.bottleShape || '',
      sug,
      de: s ? s.de : []
    };
  }

  // Aceptar lo propuesto: sólo rellena lo vacío, nunca pisa lo puesto.
  function aceptar(f) {
    Object.keys(f.sug || {}).forEach(k => {
      if (!f[k]) f[k] = f.sug[k];
    });
    f.sug = {};
    return f;
  }

  // Lo que le falta a una fila para estar lista. El par no: Jockey empieza
  // sin pares (Axel, 2026-12-02); Pour·IQ los propone con los conteos.
  // El par también (Axel, 2026-12-12, lámina "Setup · the Par", A): la
  // tarjeta de uno a uno no lo pedía y un producto con todo lo demás no
  // volvía a salir. Es de cada restaurante y NO se propone de otra locación
  // ("el par es adaptado a cada restaurante"): `indice` no lo lee.
  const CAMPOS = ['code', 'vendor', 'value', 'category', 'bottleSizeMl', 'suggested'];
  function faltan(f) {
    return CAMPOS.filter(k => {
      const v = f[k];
      if (k === 'vendor') return !v || v === 'UNKNOWN';
      return !v;
    });
  }

  // ── La nube ─────────────────────────────────────────────────────────
  function cfg() {
    const c = window.BARSTOCK_CONFIG || {};
    return { url: c.SUPABASE_URL, key: c.SUPABASE_KEY, account: c.ACCOUNT_ID || 'wjm-hospitality', loc: c.LOCATION_NAME || '' };
  }
  function H(key, extra) { return Object.assign({ apikey: key, Authorization: `Bearer ${key}` }, extra || {}); }

  // Lo de las OTRAS locaciones de la cuenta, paginado y contado: una
  // lectura corta no se toma por completa (se lanza).
  const PAGINA = 1000;
  async function leerOtras() {
    const { url, key, account, loc } = cfg();
    if (!url || !key) throw new Error('Missing Supabase config.');
    const rl = await fetch(`${url}/rest/v1/locations?account_id=eq.${encodeURIComponent(account)}&select=id,name`, { headers: H(key) });
    if (!rl.ok) throw new Error('locations answered ' + rl.status + ': ' + (await rl.text()));
    const otras = (await rl.json()).filter(l => l.name !== loc);
    const filas = [];
    for (const l of otras) {
      let esperados = null, leidas = 0;
      for (let p = 0; p < 40; p++) {
        const r = await fetch(`${url}/rest/v1/inventory_items?location_id=eq.${l.id}` +
          `&select=item_name,code,vendor,value,category,bottle_size_ml,bottle_shape&order=item_name.asc&limit=${PAGINA}&offset=${p * PAGINA}`,
          { headers: H(key, { Prefer: 'count=exact' }) });
        if (!r.ok) throw new Error('inventory_items (' + l.name + ') answered ' + r.status + ': ' + (await r.text()));
        if (esperados === null) {
          const n = Number(String(r.headers.get('content-range') || '').split('/')[1]);
          if (isFinite(n)) esperados = n;
        }
        const pag = await r.json();
        pag.forEach(x => filas.push(Object.assign({ _loc: l.name }, x)));
        leidas += pag.length;
        if (pag.length < PAGINA) break;
      }
      if (esperados !== null && leidas !== esperados) {
        throw new Error(`Read ${leidas} of ${esperados} products of ${l.name}; not using a partial list.`);
      }
    }
    return filas;
  }

  // ── El número de las facturas (Axel, 2027-01-01) ────────────────────
  // Lo que MarginEdge llama código del artículo en una factura de PLCB o
  // de Fine Wine & Good Spirits ES el número de LOOP, con ceros delante
  // (000009740): medido con lo enlazado de Crown y Will's & Bill's, 155 de
  // 160. El producto de MarginEdge tiene que llamarse IGUAL que el del
  // inventario; un parecido daría el número de otra botella.
  // Por nombre: [{ c, mia, plcb, n, ult }], lo de aquí y lo de las otras.
  async function leerFacturas() {
    const { account, loc } = cfg();
    const R = window.BarStockRest;
    if (!R) throw new Error('The app is not fully loaded yet.');
    const locs = await R.leerTodo(`locations?account_id=eq.${encodeURIComponent(account)}&select=id,name&order=id.asc`);
    const out = new Map();
    for (const l of locs) {
      const lineas = await R.leerTodo(`marginedge_invoice_lines?location_id=eq.${l.id}` +
        '&or=(vendor_name.ilike.*liquor*control*,vendor_name.ilike.fine*wine*)&vendor_item_code=not.is.null' +
        '&select=product_id,vendor_item_code,vendor_name,invoice_date&order=order_id.asc,line_no.asc');
      const por = new Map();
      lineas.forEach(x => {
        const c = String(x.vendor_item_code || '').trim();
        if (!/^\d+$/.test(c) || !x.product_id) return;
        const k = x.product_id + '|' + c.replace(/^0+/, '');
        const y = por.get(k) || { id: String(x.product_id), c: c.replace(/^0+/, ''), mia: l.name === loc, plcb: false, n: 0, ult: '' };
        y.n++;
        if (/control/i.test(x.vendor_name || '')) y.plcb = true;
        if (String(x.invoice_date || '') > y.ult) y.ult = String(x.invoice_date || '');
        por.set(k, y);
      });
      const ids = [...new Set([...por.values()].map(y => y.id))], nombres = new Map();
      for (let i = 0; i < ids.length; i += 100) {
        (await R.leerTodo(`marginedge_products?location_id=eq.${l.id}&product_id=in.(${ids.slice(i, i + 100).map(x => encodeURIComponent(x)).join(',')})&select=product_id,name&order=product_id.asc`))
          .forEach(p => nombres.set(String(p.product_id), norm(p.name)));
      }
      por.forEach(y => {
        const k = nombres.get(y.id);
        if (!k || !y.c) return;
        if (!out.has(k)) out.set(k, []);
        out.get(k).push(y);
      });
    }
    return out;
  }

  // Añadir: UN insert con lo nuevo, on_hand y par a 0. Antes vuelve a
  // mirar el maestro de ahora (otra pestaña o el tiempo real pudieron
  // traer alguno), para no duplicar un nombre.
  async function anadir(filas) {
    const { url, key } = cfg();
    const C = window.BarStockInventoryCloud;
    if (!url || !key || !C || !C.fetchLocationId) throw new Error('Missing Supabase config.');
    const master = (window.state && window.state.master) || [];
    const { nuevos } = separar(filas, master);
    if (!nuevos.length) return { anadidos: 0 };
    const locationId = await C.fetchLocationId();
    const cuerpo = nuevos.map(f => ({
      location_id: locationId,
      code: String(f.code || ''),
      item_name: String(f.item).trim(),
      vendor: String(f.vendor || 'UNKNOWN').trim().toUpperCase() || 'UNKNOWN',
      on_hand: 0,
      suggested: 0,
      value: num(f.value),
      category: f.category || null,
      bottle_size_ml: f.bottleSizeMl ? num(f.bottleSizeMl) : null,
      bottle_shape: f.bottleShape || null
    }));
    const r = await fetch(`${url}/rest/v1/inventory_items`, {
      method: 'POST',
      headers: H(key, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
      body: JSON.stringify(cuerpo)
    });
    if (!r.ok) throw new Error('inventory_items answered ' + r.status + ': ' + (await r.text()));
    return { anadidos: cuerpo.length };
  }

  // ── Paso 1: los vendors, sus códigos y su entrega ───────────────────
  //
  // La lista de vendors de una locación SON sus reglas de código
  // (vendor_code_mappings; getActiveVendors de index.html la lee de ahí)
  // más los que ya tienen ficha en vendor_defaults (un vendor recién
  // añadido, aún sin código, vive ahí: sin eso desaparecía al recargar).
  // Una fila: los prefijos ("STN", "NVO NVA") o "Numbers" (LOOP), el día
  // y la hora de entrega y el correo de las órdenes.
  function vendores(reglas, fichas) {
    const por = new Map();
    const de = (v) => {
      const k = String(v || '').trim().toUpperCase();
      if (!k || k === 'UNKNOWN') return null;
      if (!por.has(k)) por.set(k, { vendor: k, prefijos: [], numeros: false, dia: null, hora: '', email: '' });
      return por.get(k);
    };
    (reglas || []).forEach(r => {
      const v = de(r.vendor);
      if (!v) return;
      if (r.is_numeric) v.numeros = true;
      const t = String(r.search_term || '').trim().toUpperCase();
      if (t && !v.prefijos.includes(t)) v.prefijos.push(t);
    });
    (fichas || []).forEach(f => {
      const v = de(f.vendor);
      if (!v) return;
      if (f.delivery_day != null && f.delivery_day !== '') v.dia = Number(f.delivery_day);
      if (f.delivery_time) v.hora = String(f.delivery_time).slice(0, 5);
      if (f.vendor_email) v.email = String(f.vendor_email);
    });
    return [...por.values()];
  }
  // Lo que se escribe en vendor_code_mappings: una fila por prefijo, o
  // UNA con is_numeric (sin prefijo: las dos cosas a la vez no las lee
  // inferVendor, que mira primero los prefijos y luego los números).
  function reglas(lista) {
    const out = [];
    (lista || []).forEach(v => {
      if (v.numeros) out.push({ vendor: v.vendor, search_term: '', is_numeric: true });
      else v.prefijos.forEach(p => out.push({ vendor: v.vendor, search_term: p, is_numeric: false }));
    });
    return out;
  }
  // "stn, NVA  nvo" → ['STN', 'NVA', 'NVO'].
  function prefijos(texto) {
    return [...new Set(String(texto || '').toUpperCase().split(/[\s,;/]+/).map(x => x.trim()).filter(Boolean))];
  }
  // Lo que le falta a un vendor. Listo = sus códigos y su entrega; el
  // correo no (LOOP sale por CSV), pero se dice.
  function faltaVendor(v) {
    const f = [];
    if (!v.numeros && !v.prefijos.length) f.push('codes');
    if (v.dia == null || !v.hora) f.push('delivery');
    if (!v.email) f.push('email');
    return f;
  }
  const vendorListo = (v) => !faltaVendor(v).some(x => x !== 'email');
  // Dos vendors con el mismo prefijo (o los dos con "Numbers"): el código
  // iría al primero que encuentre inferVendor, en silencio. Se avisa.
  function choques(lista) {
    const vistos = new Map(), out = [];
    (lista || []).forEach(v => {
      const claves = v.numeros ? ['#'] : v.prefijos;
      claves.forEach(p => {
        if (vistos.has(p) && vistos.get(p) !== v.vendor) out.push({ prefijo: p === '#' ? 'Numbers' : p, vendors: [vistos.get(p), v.vendor] });
        else vistos.set(p, v.vendor);
      });
    });
    return out;
  }

  // ── El asistente: dónde se quedó y si toca abrirlo ──────────────────
  // El paso donde se dejó, por locación y por dispositivo. Sin
  // almacenamiento funciona igual: empieza en el 1.
  const CLAVE_PASO = 'bs-alta-paso:';
  function pasoGuardado(loc) {
    try { const n = Number(window.localStorage.getItem(CLAVE_PASO + loc)); return n >= 1 && n <= 7 ? n : 1; } catch (e) { return 1; }
  }
  function guardarPaso(loc, n) {
    try { window.localStorage.setItem(CLAVE_PASO + loc, String(n)); } catch (e) { /* sólo se olvida */ }
  }
  // ¿Esta locación ya cerró un conteo? Mientras no, es nueva y el asistente
  // se abre solo. Si no se puede leer, lanza: no se abre a ciegas ni se da
  // por nueva una locación que no lo es.
  async function hayConteo() {
    const { url, key, loc } = cfg();
    if (!url || !key || !loc) throw new Error('Missing Supabase config.');
    const r = await fetch(`${url}/rest/v1/count_sessions?location_name=eq.${encodeURIComponent(loc)}` +
      '&finished_at=not.is.null&select=id&limit=1', { headers: H(key) });
    if (!r.ok) throw new Error('count_sessions answered ' + r.status + ': ' + (await r.text()));
    return (await r.json()).length > 0;
  }
  // Los vendors que usan las OTRAS locaciones, para añadirlos con un toque
  // (sólo el nombre: sus códigos son de allí).
  async function vendoresDeOtras() {
    const { url, key, account, loc } = cfg();
    const rl = await fetch(`${url}/rest/v1/locations?account_id=eq.${encodeURIComponent(account)}&select=id,name`, { headers: H(key) });
    if (!rl.ok) throw new Error('locations answered ' + rl.status + ': ' + (await rl.text()));
    const ids = (await rl.json()).filter(l => l.name !== loc).map(l => l.id);
    if (!ids.length) return [];
    const r = await fetch(`${url}/rest/v1/vendor_code_mappings?location_id=in.(${ids.join(',')})&select=vendor`, { headers: H(key) });
    if (!r.ok) throw new Error('vendor_code_mappings answered ' + r.status + ': ' + (await r.text()));
    return [...new Set((await r.json()).map(x => String(x.vendor || '').trim().toUpperCase()).filter(v => v && v !== 'UNKNOWN'))].sort();
  }

  // ── Paso 2: guardar lo de cada producto ─────────────────────────────
  //
  // Un PATCH de SÓLO lo que cambia (vendor, precio, categoría, botella),
  // por locación y nombre: bsSaveItemFields reescribe también el par y el
  // on hand y repinta Inventory entero en cada campo, y para aceptar 150
  // propuestas eran 150 repintados. El CÓDIGO no va por aquí: es parte de
  // la identidad del producto y lo cambia rename_inventory_item
  // (BarStockItemEdit.renombrar), lo único que renombra.
  const COLUMNA = { vendor: 'vendor', value: 'value', category: 'category', bottleSizeMl: 'bottle_size_ml', bottleShape: 'bottle_shape', suggested: 'suggested' };
  async function guardarCampos(row, campos) {
    const { url, key } = cfg();
    const C = window.BarStockInventoryCloud;
    if (!row || !url || !key || !C) throw new Error('Missing Supabase config.');
    const cuerpo = {};
    Object.keys(campos || {}).forEach(k => {
      if (!COLUMNA[k]) return;
      let v = campos[k];
      if (k === 'vendor') v = String(v || 'UNKNOWN').trim().toUpperCase() || 'UNKNOWN';
      else if (k === 'value') v = Math.max(0, num(v));
      else if (k === 'bottleSizeMl') v = v ? num(v) : null;
      // El par, en botellas enteras: lo que pide el conteo y la orden.
      else if (k === 'suggested') v = Math.max(0, Math.round(num(v)));
      else v = v || null;
      cuerpo[COLUMNA[k]] = v;
    });
    if (!Object.keys(cuerpo).length) return false;
    const locationId = await C.fetchLocationId();
    const r = await fetch(`${url}/rest/v1/inventory_items?location_id=eq.${locationId}&item_name=eq.${encodeURIComponent(row.item)}`, {
      method: 'PATCH',
      headers: H(key, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
      body: JSON.stringify(cuerpo)
    });
    if (!r.ok) throw new Error(`Could not save ${row.item}: Supabase answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
    // La copia de esta pantalla, como hace bsSaveItemFields (sin repintar:
    // Inventory se repinta al cerrar el asistente).
    Object.keys(campos).forEach(k => {
      if (!COLUMNA[k]) return;
      const col = COLUMNA[k];
      row[k] = k === 'vendor' ? cuerpo[col] : cuerpo[col] == null ? (k === 'value' || k === 'suggested' ? 0 : null) : cuerpo[col];
    });
    return true;
  }
  // El código: por la función de renombrar (cambia el código en una sola
  // transacción). Con un código que las reglas de ESTA locación reconocen,
  // el vendor sale de él; si no, se queda el que había.
  async function guardarCodigo(row, codigo) {
    const nuevo = String(codigo || '').trim();
    if (nuevo === String(row.code || '').trim()) return false;
    const E = window.BarStockItemEdit;
    if (!E || !E.renombrar) throw new Error('The rename module is not loaded.');
    await E.renombrar(row, { codigo: nuevo });
    const v = nuevo && typeof window.inferVendor === 'function' ? window.inferVendor(nuevo) : 'UNKNOWN';
    if (v && v !== 'UNKNOWN' && v !== row.vendor) await guardarCampos(row, { vendor: v });
    return true;
  }

  // ── "Teach Jockey?": aprender un prefijo ────────────────────────────
  // Si tres o más productos tienen un código que empieza igual (sus letras
  // del principio, dos o más), las reglas de la locación no lo reconocen,
  // y TODOS tienen puesto a mano el mismo vendor, se propone la regla
  // "los que empiezan con BTJ son BREAKTHRU". Uno distinto lo impide: no
  // se adivina con datos que se contradicen.
  const MIN_APRENDER = 3;
  function aprender(master, descartados) {
    const no = new Set(descartados || []);
    const por = new Map();
    (master || []).forEach(r => {
      const code = String(r.code || '').trim().toUpperCase();
      const m = /^[A-Z]{2,}/.exec(code);
      if (!m) return;
      if (typeof window.inferVendor === 'function' && window.inferVendor(code) !== 'UNKNOWN') return;
      const p = m[0];
      if (!por.has(p)) por.set(p, []);
      por.get(p).push(String(r.vendor || 'UNKNOWN').trim().toUpperCase());
    });
    const out = [];
    por.forEach((vs, p) => {
      if (no.has(p) || vs.length < MIN_APRENDER) return;
      const v = vs[0];
      if (!v || v === 'UNKNOWN' || vs.some(x => x !== v)) return;
      out.push({ prefijo: p, vendor: v, n: vs.length });
    });
    return out.sort((a, b) => b.n - a.n);
  }

  // ── Cómo va cada paso: las reglas, una vez ──────────────────────────
  // Las usan el asistente del escritorio (desk-alta.js) y la pantalla del
  // teléfono (mobile-alta.js, lámina B: "el teléfono revisa, la
  // computadora escribe"). Dos copias de "¿está listo?" acabarían diciendo
  // cosas distintas en cada sitio.
  const pareceCorreo = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim());
  // Paso 3: quién firma (su nombre) y a dónde van las respuestas.
  const correosListos = (pf, aj) => !!(pf && String(pf.name || '').trim() && pareceCorreo(aj && aj.reply_to_email));
  // Paso 5: Toast por locations.toast_restaurant_guid (se pone a mano en
  // Supabase), MarginEdge por el restaurante elegido, TripleSeat por
  // bar-packages (su id, su hoja y su consumo medido). Lo que no se puede
  // leer va con lo que contestó, nunca como "sin conectar".
  async function conexiones() {
    const { url, key, account, loc } = cfg();
    const s = {};
    try {
      const r = await fetch(`${url}/rest/v1/locations?account_id=eq.${encodeURIComponent(account)}&name=eq.${encodeURIComponent(loc)}&select=toast_restaurant_guid`, { headers: H(key) });
      if (!r.ok) throw new Error('locations answered ' + r.status + ': ' + (await r.text()).slice(0, 160));
      const f = (await r.json())[0] || {};
      s.toast = String(f.toast_restaurant_guid || '').trim() ? 'si' : 'no';
    } catch (e) { s.toast = 'error'; s.toastError = String((e && e.message) || e); }
    // Conectado, cuántos días de ventas hay: sin historia, el paso ofrece
    // cargarla (pudo cortarse a medias al cerrar la pestaña).
    if (s.toast === 'si') {
      try {
        const C = window.BarStockInventoryCloud;
        const id = C && C.fetchLocationId ? await C.fetchLocationId() : null;
        if (id) {
          const rd = await fetch(`${url}/rest/v1/toast_sales_days?location_id=eq.${id}&select=business_date&limit=1000`, { headers: H(key) });
          if (rd.ok) s.toastDias = (await rd.json()).length;
        }
      } catch (e) { /* sin la cuenta, no se ofrece cargar: no se adivina */ }
    }
    try {
      const I = window.BarStockIntegrations;
      const u = I && I.cargarUnidad ? await I.cargarUnidad() : '';
      s.me = u ? 'si' : 'no';
      s.meNombre = u && I.nombreUnidad ? I.nombreUnidad() || u : u;
    } catch (e) { s.me = 'error'; s.meError = String((e && e.message) || e); }
    const B = window.BarStockBarPackages;
    const ts = B && B.locacionDe ? B.locacionDe(loc) : null;
    s.ts = ts;
    s.tsHoja = !!(ts && B.POR_LOCACION && B.POR_LOCACION[ts]);
    s.tsMedido = !!(ts && B.CONSUMO && B.CONSUMO[ts]);
    return s;
  }
  // ── Paso 1, guardar un vendor: lo comparten el escritorio y el teléfono ─
  // Cada función cambia la lista o el vendor en memoria al momento (para
  // pintar) y devuelve lo que hay que guardar, una función async que el
  // que llama pone en SU fila (replaceMappings borra y reinserta: dos a la
  // vez se pisarían). Devuelve null si todavía no hay nada que guardar.
  // Aquí NO se llama a reapplyVendorMapping (lo que hace Settings › Vendor
  // codes al guardar): le pone a TODO el inventario el vendor de su
  // código, así que un producto sin código pasa a UNKNOWN aunque se le
  // hubiera puesto el vendor a mano, y reescribe la tabla entera. El vendor
  // de cada producto lo decide el paso 2.
  async function guardarReglasDe(lista) {
    await window.BarStockVendorMappingCloud.replaceMappings(reglas(lista));
    if (typeof window.hydrateVendorMappings === 'function') await window.hydrateVendorMappings();
  }
  const dijo = (r, que) => { if (r && r.ok === false) throw new Error('Could not save ' + que + ': ' + r.error); };
  function cambiarVendor(lista, v, campo, valor) {
    const D = window.BarStockVendorDefaults;
    if (campo === 'prefijos') { v.prefijos = prefijos(valor); return () => guardarReglasDe(lista); }
    if (campo === 'numeros') { v.numeros = !!valor; return () => guardarReglasDe(lista); }
    if (campo === 'dia' || campo === 'hora') {
      v[campo] = campo === 'dia' ? (valor === '' || valor == null ? null : Number(valor)) : valor;
      // Sin las dos, no hay horario (vendor-delivery.texto): no se guarda
      // medio horario.
      if (v.dia == null || !v.hora) return null;
      return async () => dijo(await D.saveDelivery(v.vendor, v.dia, v.hora), 'the delivery');
    }
    if (campo === 'email') { v.email = String(valor || '').trim(); return async () => dijo(await D.saveEmail(v.vendor, v.email), 'the email'); }
    return null;
  }
  // Un vendor nuevo: la ficha con el correo vacío lo guarda aunque aún no
  // tenga código.
  function anadirVendor(lista, nombre) {
    const n = String(nombre || '').trim().toUpperCase();
    if (!n || n === 'UNKNOWN' || lista.some(v => v.vendor === n)) return null;
    lista.push({ vendor: n, prefijos: [], numeros: false, dia: null, hora: '', email: '' });
    return async () => dijo(await window.BarStockVendorDefaults.saveEmail(n, ''), 'the vendor');
  }
  function quitarVendor(lista, v) {
    const i = lista.indexOf(v);
    if (i >= 0) lista.splice(i, 1);
    return async () => {
      await guardarReglasDe(lista);
      dijo(await window.BarStockVendorDefaults.removeVendor(v.vendor), 'the vendor');
    };
  }

  // ── Paso 3, quién firma y los correos: lo comparten los dos ──────────
  // `est` es { pf: el remitente, aj: los ajustes de la locación }. Cambia el
  // campo en memoria y devuelve lo que hay que guardar; un correo mal
  // escrito LANZA y no cambia nada. El remitente va con sus cuatro campos
  // (es lo que manda saveProfile); los ajustes, con lo que ya tenía la
  // locación (saveSettings ya no toca lo que no le llega, pero así lo que
  // se guarda es lo que la pantalla enseña).
  function cambiarCorreo(est, g, k, valor) {
    const v = String(valor || '').trim();
    if (g === 'pf') {
      est.pf = Object.assign({}, est.pf, { [k]: v });
      const pf = est.pf;
      return async () => {
        const okp = await window.BarStockSenderProfile.saveProfile({ name: pf.name || '', title: pf.title || '', email: pf.email || '', phone: pf.phone || '' });
        if (!okp) throw new Error('Could not save who signs the orders (see the console for what Supabase answered).');
      };
    }
    if (k === 'reply_to_email' && v && !pareceCorreo(v)) throw new Error(`"${v}" is not an email`);
    if (k === 'morning_recipients') {
      const malos = v.split(/[\s,;]+/).filter(Boolean).filter(x => !pareceCorreo(x));
      if (malos.length) throw new Error(`"${malos[0]}" is not an email`);
    }
    est.aj = Object.assign({}, est.aj, { [k]: v });
    const aj = est.aj;
    return () => window.BarStockLocationSettings.saveSettings({
      reply_to_email: aj.reply_to_email || null,
      report_recipients: aj.report_recipients || '',
      morning_recipients: aj.morning_recipients || ''
    });
  }

  // ── Paso 2, lo que comparten el escritorio y el teléfono ────────────
  // La tabla del escritorio (desk-alta) y las tarjetas del teléfono
  // (mobile-alta, lámina "Setup on the phone", A) ofrecen las mismas
  // botellas, categorías y vendors, proponen lo mismo y guardan igual.
  const BOTELLAS = [[375, '375'], [750, '750'], [1000, '1 L'], [1750, '1.75 L']];
  const botella = (ml) => { const b = BOTELLAS.find(x => x[0] === Number(ml)); return b ? b[1] : ml ? ml + ' ml' : ''; };
  function categorias() {
    const ops = [...document.querySelectorAll('#categoryModalSelect option')].map(o => o.value).filter(Boolean);
    return ops.length ? ops : ['Vodka', 'Gin', 'Tequila & Mezcal', 'Whiskey & Bourbon', 'Rum', 'Brandy & Cognac', 'Liqueur', 'Wine', 'Beer & Cider', 'Non-Alcoholic'];
  }
  // Los vendors de ESTA locación (los del paso 1) o, sin ellos, los activos.
  function nombresVendors(vend) {
    const de = (vend && vend.length) ? vend.map(v => v.vendor) : (typeof window.getActiveVendors === 'function' ? window.getActiveVendors() : []);
    return [...new Set(de.filter(v => v && v !== 'UNKNOWN'))];
  }
  // ── El código que se propone (Axel, 2027-01-01) ─────────────────────
  // El código es del VENDOR: sólo se propone el de quien ya está puesto (o
  // propuesto) en el producto.
  //   1. El de otra locación con el mismo nombre y el mismo vendor. Dos
  //      distintos: ninguno. Uno de letras (ST, NVO) es el prefijo del
  //      vendor: si aquí se escribe de otra manera (STN), el de aquí.
  //   2. El número de las facturas de LOOP, las de aquí primero.
  // Sin vendor por ningún lado, la factura propone también el vendor, y
  // ahí se afina: PLCB factura LO DE TODOS los vendors. Los números de
  // seis cifras o más son pedidos especiales de Southern, Breakthru y Wine
  // Merchant (en Crown y Will's & Bill's, 58 de 64); los de cuatro o menos,
  // en una factura de PLCB, de LOOP (74 de 77). Lo de en medio y lo que
  // aquí también entró como especial no se propone.
  const deLetras = (c) => /^[A-Z]+$/i.test(c);
  const infiere = (c) => (typeof window.inferVendor === 'function' ? window.inferVendor(c) : 'UNKNOWN') || 'UNKNOWN';
  function comoAqui(c, vendor) {
    const v = infiere(c);
    if (v === vendor) return c;
    const mios = (window.__vendorMappings || []).filter(m => String(m.vendor || '').trim().toUpperCase() === vendor && String(m.search_term || '').trim());
    if (deLetras(c) && mios.length) return String(mios[0].search_term).trim().toUpperCase();
    return v === 'UNKNOWN' ? c : null;
  }
  function codigoPara(vendor, s, fac) {
    const v = vendor && vendor !== 'UNKNOWN' ? vendor : '';
    if (v && s) {
      const cs = [...new Set(s.codigos.filter(x => x.v === v).map(x => comoAqui(x.c, v)).filter(Boolean))];
      if (cs.length === 1) return { code: cs[0], de: '' };
      if (cs.length > 1) return null;
    }
    const todas = fac || [];
    const mias = todas.filter(x => x.mia), otras = todas.filter(x => !x.mia);
    const loop = infiere('1111');
    if (v ? v !== loop : loop === 'UNKNOWN') return null;
    const especial = (x) => x.c.length > 5;
    if (!v && mias.some(especial)) return null;
    const vale = (x) => (v ? true : x.plcb && x.c.length <= 4);
    // El más corto de lo normal antes que un especial; luego el que más se
    // repite y el último que entró.
    const mejor = (l) => l.filter(vale).sort((a, b) => (especial(a) - especial(b)) || (b.n - a.n) || (a.ult < b.ult ? 1 : -1))[0];
    const a = mejor(mias), x = a || mejor(otras);
    if (!x) return null;
    return { code: x.c, de: a ? 'from your invoices' : 'from another location’s invoices', vendor: v ? '' : loop };
  }

  // Lo que se propone para un producto, sólo en lo que tiene vacío. `fac`
  // es lo de leerFacturas(); sin él, el código sale sólo de las otras.
  // `deCodigo` dice de dónde viene el código cuando no es del "like …".
  function sugerencias(r, idx, fac) {
    if (!idx) return { sug: {}, de: [], deCodigo: '' };
    const f = fila({ item: r.item, code: r.code, vendor: r.vendor === 'UNKNOWN' ? '' : r.vendor }, idx);
    const s = {};
    Object.keys(f.sug).forEach(k => { const v = r[k]; if (!v || (k === 'vendor' && v === 'UNKNOWN')) s[k] = f.sug[k]; });
    let deCodigo = '';
    if (!String(r.code || '').trim()) {
      const c = codigoPara(f.vendor || s.vendor, idx.get(norm(r.item)), fac && fac.get(norm(r.item)));
      if (c) { s.code = c.code; deCodigo = c.de; if (c.vendor) s.vendor = c.vendor; }
    }
    return { sug: s, de: f.de, deCodigo };
  }
  // Aceptar lo propuesto de una fila (todo o un campo): el código por su
  // función, y DESPUÉS lo demás, para que quede el vendor que se enseñó.
  async function usar(r, sug) {
    const { code, ...resto } = sug || {};
    if (code) await guardarCodigo(r, code);
    return guardarCampos(r, resto);
  }
  // Un campo: el código por la función de renombrar, lo demás un PATCH; un
  // precio que no es un número no se guarda y se dice.
  async function guardarUno(r, c, valor) {
    if (c === 'code') return guardarCodigo(r, valor);
    let v = valor;
    if (c === 'value') { v = String(v).replace(/[$,\s]/g, ''); if (v !== '' && !isFinite(Number(v))) throw new Error(`"${valor}" is not a price`); }
    if (c === 'suggested') { v = String(v).trim(); if (v !== '' && !(isFinite(Number(v)) && Number(v) >= 0)) throw new Error(`"${valor}" is not a par`); }
    return guardarCampos(r, { [c]: v });
  }

  // ── Paso 5: conectar Toast sin Supabase (Axel, 2026-12-02, lámina A) ─
  // "La conexión a Toast, ¿no debe ser más fácil?". Se pregunta a Toast
  // qué restaurantes abre el login (la acción `restaurants`, la del botón
  // de Developer tools), se marca cuál usa ya otra locación y se propone
  // el que se llama como ésta. Guardarlo lo hace el servidor (`vincular`),
  // que comprueba otra vez todo eso: aquí sólo se elige.
  const llamarToast = async (accion, params) => {
    const D = window.BarStockDevPanel;
    if (!D || !D.llamar) throw new Error('The app is not fully loaded yet.');
    const r = await D.llamar('toast', accion, params);
    if (!r || !r.ok) {
      const que = r ? (r.error || (r.paso ? 'step "' + r.paso + '" failed' + (r.status ? ' (' + r.status + ')' : '') : '')) : '';
      throw new Error(que || 'no answer from the server');
    }
    return r;
  };
  // El nombre sin lo que todos llevan: "The Jockey Tavern" y "Jockey
  // Tavern" son el mismo; "Will's + Bill's" y "Will's & Bill's" también.
  function nucleo(n) {
    return String(n || '').toLowerCase().replace(/\+|\band\b/g, '&').replace(/[^a-z0-9& ]/g, '')
      .split(/\s+/).filter(w => w && !['the', 'tavern', 'restaurant', 'bar', '&'].includes(w)).join(' ');
  }
  async function toastRestaurantes() {
    const { url, key, account, loc } = cfg();
    const [r, rl] = await Promise.all([
      llamarToast('restaurants'),
      fetch(`${url}/rest/v1/locations?account_id=eq.${encodeURIComponent(account)}&select=name,toast_restaurant_guid`, { headers: H(key) })
    ]);
    if (!rl.ok) throw new Error('locations answered ' + rl.status + ': ' + (await rl.text()).slice(0, 160));
    const enUso = new Map((await rl.json()).filter(x => String(x.toast_restaurant_guid || '').trim())
      .map(x => [String(x.toast_restaurant_guid).trim().toLowerCase(), x.name]));
    const yo = nucleo(loc);
    const lista = (r.restaurantes || []).map(x => ({
      guid: x.guid, nombre: x.nombre || x.guid, acceso: !!x.acceso, status: x.status,
      enUso: enUso.get(String(x.guid).toLowerCase()) || null,
      parecido: !!yo && nucleo(x.nombre) === yo
    }));
    // Sólo se propone si hay UNO que se llama así, el login lo abre y está
    // libre: con dos iguales no se adivina.
    const cand = lista.filter(x => x.parecido && x.acceso && !x.enUso);
    lista.forEach(x => { x.propuesto = cand.length === 1 && x === cand[0]; });
    return lista.sort((a, b) => (b.propuesto - a.propuesto) || ((!a.enUso && a.acceso) ? -1 : 1) - ((!b.enUso && b.acceso) ? -1 : 1));
  }
  async function toastVincular(guid) {
    const g = String(guid || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(g)) throw new Error('That GUID doesn’t look right: it is 8-4-4-4-12 letters and digits.');
    const C = window.BarStockInventoryCloud;
    const locationId = C && C.fetchLocationId ? await C.fetchLocationId() : null;
    if (!locationId) throw new Error('Could not find this location’s id.');
    return llamarToast('vincular', { restaurante: g, locationId });
  }
  // ── La bienvenida de Setup (Axel, 2026-12-02, lámina "the welcome
  // (W2)", A: "el logo de BarStock en lugar del emoji y una descripción
  // breve de todo lo que hace por ti"; el master "en esta pantalla") ────
  // Lo que dice vive aquí UNA vez: el teléfono y el escritorio la pintan
  // cada uno con lo suyo. Sale cada vez que Setup se abre solo mientras el
  // alta no se ha empezado (empezado(), abajo); después, desde "What is
  // Setup?".
  const QUE_HACE = [
    { ico: 'ti-bottle', t: 'Knows what\'s on the shelf', d: 'between counts: last count + what came in − what Toast sold.' },
    { ico: 'ti-hourglass-low', t: 'Warns before it runs out', d: 'with the day and why.' },
    { ico: 'ti-shopping-cart', t: 'Writes the orders', d: 'how much to last until each vendor\'s next delivery, and sends them.' },
    { ico: 'ti-receipt', t: 'Checks the invoices', d: 'from MarginEdge against what you ordered, and keeps prices current.' },
    { ico: 'ti-calendar-event', t: 'Plans for events', d: 'from TripleSeat: what to order on top.' },
    { ico: 'ti-scan', t: 'Makes counting fast', d: 'by scan or by name, and tells you what looks off.' }
  ];
  const BLOQUES = [
    { t: '1 · Your stock', d: 'vendors, products, prices' },
    { t: '2 · Connections', d: 'emails, Toast, MarginEdge' },
    { t: '3 · First count', d: 'that finishes it' }
  ];
  const A_MANO = 'The master (Excel or CSV) · each vendor\'s delivery day';
  // ¿Se empezó ya el alta? Lo dicen los DATOS, no el navegador (Axel,
  // 2026-12-02: "la bienvenida aparece siempre mientras el wizard no ha
  // sido iniciado"; iniciado = "master o vendors configurados"): la
  // locación tiene algún producto o alguna regla de código de vendor.
  // Antes se apuntaba en localStorage al verla: el teléfono no sabía de
  // la computadora y "Start without it" la apagaba para siempre. Si no se
  // puede leer, lanza: quien llama no la enseña a ciegas.
  async function empezado() {
    const { url, key } = cfg();
    const C = window.BarStockInventoryCloud;
    const id = C && C.fetchLocationId ? await C.fetchLocationId() : null;
    if (!url || !key || !id) throw new Error('Missing Supabase config.');
    const [ri, rv] = await Promise.all([
      fetch(`${url}/rest/v1/inventory_items?location_id=eq.${id}&select=item_name&limit=1`, { headers: H(key) }),
      fetch(`${url}/rest/v1/vendor_code_mappings?location_id=eq.${id}&select=vendor&limit=1`, { headers: H(key) })
    ]);
    if (!ri.ok) throw new Error('inventory_items answered ' + ri.status + ': ' + (await ri.text()).slice(0, 160));
    if (!rv.ok) throw new Error('vendor_code_mappings answered ' + rv.status + ': ' + (await rv.text()).slice(0, 160));
    return (await ri.json()).length > 0 || (await rv.json()).length > 0;
  }
  // El master desde la bienvenida: la MISMA lectura que el paso 2 del
  // escritorio (parseFile de index.html, deFilas, separar) y lo que se
  // va a añadir ya en forma de fila (fila(): el vendor sale del código con
  // las reglas de esta locación). Sólo cuenta; añadir es otro toque.
  async function leerMaster(archivo) {
    if (!archivo) throw new Error('No file.');
    if (typeof window.parseFile !== 'function') throw new Error('The file reader is not loaded.');
    const { rows } = await window.parseFile(archivo, false);
    const lista = deFilas(rows);
    if (!lista.length) throw new Error('No product names found in ' + archivo.name + '.');
    const sep = separar(lista, (window.state && window.state.master) || []);
    const nuevos = sep.nuevos.map(x => fila(x, null));
    return {
      archivo: archivo.name, total: lista.length, nuevos, yaEstan: sep.yaEstan.length,
      conCodigo: nuevos.filter(f => f.code).length,
      conVendor: nuevos.filter(f => f.vendor && f.vendor !== 'UNKNOWN').length
    };
  }
  async function anadirMaster(res) {
    const r = await anadir(res.nuevos);
    const R = window.BarStockInventoryRealtime;
    if (R && R.recargar) await R.recargar();
    return r;
  }
  // ── MarginEdge, como Toast (Axel, 2026-12-02: "¿por qué no podemos
  // conectar MarginEdge desde el teléfono?"; lámina "Setup · the welcome,
  // MarginEdge and the master file", 2) ────────────────────────────────
  // Los restaurantes que ve la clave (la acción `units`, la misma de
  // marginedge-connect), con el que ya tiene otra locación marcado y el
  // que se llama como ésta propuesto. La regla de proponer es la de Toast.
  async function meRestaurantes() {
    const { url, key, account, loc } = cfg();
    const C = window.BarStockMarginEdgeConnect;
    if (!C || !C.restaurantes) throw new Error('MarginEdge module not loaded.');
    const rl = await fetch(`${url}/rest/v1/locations?account_id=eq.${encodeURIComponent(account)}&select=id,name`, { headers: H(key) });
    if (!rl.ok) throw new Error('locations answered ' + rl.status + ': ' + (await rl.text()).slice(0, 160));
    const locs = await rl.json();
    const nombreDe = new Map(locs.map(x => [x.id, x.name]));
    const [unidades, rs] = await Promise.all([
      C.restaurantes(),
      locs.length ? fetch(`${url}/rest/v1/location_settings?location_id=in.(${locs.map(x => x.id).join(',')})&select=location_id,marginedge_unit_id`, { headers: H(key) }) : null
    ]);
    if (rs && !rs.ok) throw new Error('location_settings answered ' + rs.status + ': ' + (await rs.text()).slice(0, 160));
    const enUso = new Map((rs ? await rs.json() : []).filter(x => String(x.marginedge_unit_id || '').trim() && nombreDe.get(x.location_id) !== loc)
      .map(x => [String(x.marginedge_unit_id), nombreDe.get(x.location_id) || 'another location']));
    const yo = nucleo(loc);
    const lista = unidades.map(x => ({ id: x.id, nombre: x.nombre || x.id, enUso: enUso.get(String(x.id)) || null,
      parecido: !!yo && nucleo(x.nombre) === yo }));
    const cand = lista.filter(x => x.parecido && !x.enUso);
    lista.forEach(x => { x.propuesto = cand.length === 1 && x === cand[0]; });
    return lista.sort((a, b) => (b.propuesto - a.propuesto) || ((a.enUso ? 1 : 0) - (b.enUso ? 1 : 0)));
  }
  // Conectar: lo guarda el SERVIDOR (`vincular`, que mira que ninguna otra
  // locación lo tenga) y después lo mismo que el asistente de Settings
  // (marginedge-connect.conectar: el catálogo, las facturas del ciclo y
  // emparejar lo obvio), con su avance a `alAvance`. Un fallo del
  // servidor lanza con lo que dijo; uno de después queda en el estado.
  async function meConectar(unit, nombre, alAvance) {
    const I = window.BarStockIntegrations, C = window.BarStockMarginEdgeConnect;
    if (!I || !I.llamar || !C || !C.conectar) throw new Error('MarginEdge module not loaded.');
    const IC = window.BarStockInventoryCloud;
    const locationId = IC && IC.fetchLocationId ? await IC.fetchLocationId() : null;
    if (!locationId) throw new Error('Could not find this location’s id.');
    const r = await I.llamar('vincular', { restaurantUnitId: String(unit), locationId });
    if (!r || !r.ok) throw new Error((r && r.error) || 'MarginEdge did not answer.');
    return C.conectar(String(unit), r.nombre || nombre || '', { guardado: true, alCambiar: alAvance });
  }
  // La historia de ventas: sin ella no hay Live ni "runs out" hasta que se
  // juntan semanas (la mediana de cada día de la semana pide ~13). Un día
  // por llamada (el tope de 10 s de Vercel), de ayer hacia atrás, y se
  // salta lo ya cargado, completo y cerrado: se puede retomar. Se para en
  // el primer fallo y lo dice; lo cargado se queda.
  async function toastHistoria(op) {
    op = op || {};
    const dias = op.dias || 90;
    const { url, key } = cfg();
    const C = window.BarStockInventoryCloud;
    const locationId = C && C.fetchLocationId ? await C.fetchLocationId() : null;
    if (!locationId) throw new Error('Could not find this location’s id.');
    const fmt = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
    const lista = [];
    for (let i = 1; i <= dias; i++) lista.push(fmt(Date.now() - i * 864e5));
    const r = await fetch(`${url}/rest/v1/toast_sales_days?location_id=eq.${locationId}&business_date=gte.${lista[lista.length - 1]}&select=business_date,complete,closed&limit=1000`, { headers: H(key) });
    if (!r.ok) throw new Error('toast_sales_days answered ' + r.status + ': ' + (await r.text()).slice(0, 160));
    const hecho = new Set((await r.json()).filter(d => d.complete && d.closed).map(d => d.business_date));
    const faltan = lista.filter(d => !hecho.has(d));
    const total = lista.length;
    let n = total - faltan.length;
    if (op.alAvance) op.alAvance(n, total);
    for (const d of faltan) {
      if (op.parar && op.parar()) break;
      try { await llamarToast('sync', { businessDate: d.replace(/-/g, ''), locationId }); }
      catch (e) { throw new Error('Stopped at ' + d + ' (' + n + ' of ' + total + ' days loaded): ' + ((e && e.message) || e)); }
      n++;
      if (op.alAvance) op.alAvance(n, total);
    }
    if (window.BarStockEvents && window.BarStockEvents.emit) window.BarStockEvents.emit('toastSalesUpdated', {});
    return { cargados: n, total };
  }

  // Paso 7: empezar el primer conteo por el camino del botón del ciclo.
  // Con el ciclo sin abrir, empezarDeNuevo() (con todo a 0, una locación
  // nueva, no pregunta nada) y luego el escáner, como Count. Count a secas
  // avisaba "Counting now mixes this week with last week's numbers", falso
  // donde no hay semana anterior. Con un conteo abierto, sólo lo retoma.
  async function empezarConteo() {
    const W = window.BarStockWeeklyCycle;
    if (W && W.estado && W.estado() === 'step1' && W.empezarDeNuevo) await W.empezarDeNuevo();
    if (window.BarStockScanCount && window.BarStockScanCount.open) window.BarStockScanCount.open();
  }
  const contando = () => { const W = window.BarStockWeeklyCycle; return !!(W && W.estado && W.estado() === 'counting'); };
  // Los siete de una vez, para la pantalla del teléfono. Cada uno con lo
  // suyo o con `error`: uno que falla no tapa a los demás.
  async function resumen() {
    const { loc } = cfg();
    const out = {};
    const paso = async (k, fn) => { try { out[k] = await fn(); } catch (e) { out[k] = { error: String((e && e.message) || e) }; } };
    await Promise.all([
      paso('vendores', async () => {
        const v = vendores(await window.BarStockVendorMappingCloud.listMappings(), await window.BarStockVendorDefaults.getAllDefaults());
        return { total: v.length, listos: v.filter(vendorListo).length };
      }),
      paso('productos', async () => {
        const m = (window.state && window.state.master) || [];
        return { total: m.length, listos: m.filter(f => !faltan(f).length).length };
      }),
      paso('correos', async () => {
        const [aj, pf] = await Promise.all([window.BarStockLocationSettings.getSettings(), window.BarStockSenderProfile.getProfile()]);
        return { listo: correosListos(pf || {}, aj || {}) };
      }),
      paso('zonas', async () => ({ total: (await window.BarStockZones.cargar(true)).length })),
      paso('conexiones', conexiones),
      paso('gente', async () => {
        const AA = window.BarStockAdminApi;
        if (!AA) throw new Error('People is not loaded');
        const [b, l] = await Promise.all([AA.llamar('listPeople'), AA.llamar('listLocations')]);
        if (!b || !b.ok) throw new Error((b && b.error) || 'no answer');
        if (!l || !l.ok) throw new Error((l && l.error) || 'no answer');
        const aqui = (l.locations || []).find(x => x.name === loc);
        return { total: aqui ? (b.people || []).filter(p => (p.access || []).some(a => a.locationId === aqui.id)).length : 0 };
      })
    ]);
    out.conteo = { contando: contando() };
    return out;
  }

  window.BarStockAlta = { dePegado, deFilas, separar, indice, fila, aceptar, faltan, CAMPOS, leerOtras, anadir,
    guardarCampos, guardarCodigo, aprender,
    vendores, reglas, prefijos, faltaVendor, vendorListo, choques, pasoGuardado, guardarPaso, hayConteo, vendoresDeOtras,
    pareceCorreo, correosListos, conexiones, empezarConteo, contando, resumen,
    nucleo, toastRestaurantes, toastVincular, toastHistoria, meRestaurantes, meConectar,
    QUE_HACE, BLOQUES, A_MANO, empezado, leerMaster, anadirMaster,
    BOTELLAS, botella, categorias, nombresVendors, sugerencias, leerFacturas, usar, guardarUno,
    cambiarVendor, anadirVendor, quitarVendor, guardarReglasDe, cambiarCorreo };
})();
