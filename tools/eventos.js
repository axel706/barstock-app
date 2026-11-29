/* ── ¿Cuánto consume cada tipo de evento? ──────────────────────────────
 *
 * SÓLO LECTURA. Pide a TripleSeat los eventos de los últimos ~90 días
 * (la acción `eventos` de api/integrations.js: día, invitados, estado y
 * paquete reconocido, sin nombres ni textos de clientes; sólo los de esta
 * locación) y lee lo vendido en Toast con la misma lectura del LIVE
 * (toast-usage.ventasDesde: las botellas de cada producto por día). No
 * escribe nada, ni en Supabase ni en TripleSeat.
 *
 *   1. Abre app.barstockpro.com en la locación (Crown).
 *   2. Consola. Pega este archivo entero y Enter.
 *   3. (async () => { await bsEventos(); })();
 *      (async () => { await bsEventos({ dias: 183 }); })();   seis meses
 *      (async () => { await bsEventos({ loc: 15361 }); })();   otra locación de TripleSeat
 *
 * Para qué (Axel, 2026-11-29): Toast ya descuenta lo que se sirve en un
 * evento, así que esto NO es para el LIVE. Es para pedir de más ANTES:
 * "tienes un Silver de 120 y un Cash Bar de 80 el sábado, además de tu
 * orden, pide esto". Cuentan TODOS los eventos con bar, también Cash y
 * Consumption: sus invitados pagan como cualquier cliente, pero son 80 o
 * 100 personas de más esa noche (Axel: "son personas que no estoy
 * considerando en el ingreso día a día").
 *
 * Cómo se mide: en Crown hay algún evento casi todos los días, así que
 * comparar contra "un día sin eventos" no se puede (en la primera corrida
 * quedaron 14 días y todo salía en 0). Se separa todo A LA VEZ con una
 * regresión sobre los días cargados de Toast, producto por producto:
 *
 *   lo vendido ese día = lo normal de ese día de la semana
 *                      + Σ (invitados de cada tipo de evento × lo que se
 *                           lleva cada invitado de ese tipo)
 *
 * Así los días con varios eventos también sirven. Cada número sale con
 * su margen (dos errores estándar): si el número es más grande que su
 * margen, es de fiar; si no, puede ser ruido. Los tipos son cada open bar
 * por su paquete, Consumption Bar y Cash Bar (un open bar con
 * "Consumption bar (after 8pm)" va con su open bar). Un tipo con menos de
 * 3 días con invitados no se mide (sale en la tabla de tipos).
 *
 * Lo que dice cada tabla:
 *   · Tipos de evento: cuántos eventos y días, cuántos invitados en total
 *     y si se mide.
 *   · Por tipo: botellas de más por cada 100 invitados sumando todos los
 *     productos, y cada producto con las suyas, su margen y si es de fiar.
 *   · Al final, el resumen entero en un objeto (window.bsEventosResumen),
 *     copiado al portapapeles para pegarlo en la conversación: con él se
 *     arma el informe en PDF. Lleva días, invitados, paquetes y productos,
 *     nunca nombres ni textos de clientes.
 */
(() => {
  const n1 = (x) => x == null || !isFinite(x) ? '—' : (Math.round(x * 10) / 10).toFixed(1);
  const masDias = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  const dow = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
  const LOCS = [[/crown/i, 15361], [/jockey/i, 15362], [/will/i, 22225]];
  const MIN_DIAS_SEMANA = 3;   // días cargados de un día de la semana para tener su "normal"
  const MIN_DIAS_TIPO = 3;     // días con invitados de un tipo para medirlo

  async function llamar(accion, params) {
    const S = window.BarStockSupabase;
    const { data } = await S.getClient().auth.getSession();
    const token = data && data.session && data.session.access_token;
    if (!token) throw new Error('No hay sesión iniciada.');
    const r = await fetch('/api/integrations?provider=tripleseat', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ action: accion, params })
    });
    const j = await r.json().catch(() => ({ ok: false, error: 'La función no devolvió JSON (' + r.status + ').' }));
    if (!j.ok) throw new Error(j.error || 'TripleSeat falló');
    return j;
  }

  // La inversa de una matriz (Gauss-Jordan). null si es singular.
  function inversa(A) {
    const n = A.length, M = A.map((f, i) => f.concat(Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-9) return null;
      [M[c], M[p]] = [M[p], M[c]];
      const v = M[c][c];
      for (let k = 0; k < 2 * n; k++) M[c][k] /= v;
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c];
        if (f) for (let k = 0; k < 2 * n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map(f => f.slice(n));
  }

  // El tipo de un evento: su open bar, o Consumption / Cash. Sin bar, null.
  const tipoDe = (e) => {
    const ps = e.paquetes || [];
    const o = ps.find(p => p.tipo === 'open') || ps[0];
    return o ? o.nombre : null;
  };

  window.bsEventos = async function (op) {
    op = op || {};
    const U = window.BarStockToastUsage;
    if (!U || !U.ventasDesde || !window.BarStockSupabase) { console.log('Faltan módulos de la app (¿sin recargar?).'); return; }
    const nombre = (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
    const loc = op.loc || (LOCS.find(([re]) => re.test(nombre)) || [])[1];
    if (!loc) { console.log('No sé qué locación de TripleSeat es "' + nombre + '". Pásala: bsEventos({ loc: 15361 })'); return; }
    const hoy = new Date().toISOString().slice(0, 10);
    const desde = masDias(hoy, -(op.dias || 92)), hasta = masDias(hoy, -1);

    // 1. Los eventos, por tramos de un mes y página a página. Con seis
    //    meses de una sola vez (2026-11-29) desaparecieron TODOS los
    //    Silver que con 90 días salían 8: la búsqueda no trae más de una
    //    tanda por llamada y sin `total_pages` no se sabe que hay más. Por
    //    tramos cortos cada uno cabe, y cada tramo dice lo que trajo para
    //    ver si a alguno le falta.
    console.log('Leyendo eventos de TripleSeat ' + desde + ' → ' + hasta + ', mes a mes…');
    const eventos = [], vistos = new Set(), tramos = [];
    for (let ini = desde; ini <= hasta; ini = masDias(ini, 31)) {
      const fin = masDias(ini, 30) < hasta ? masDias(ini, 30) : hasta;
      const t = { tramo: ini + ' → ' + fin, 'páginas': 0, eventos: 0, 'sin detalle': 0, 'código': '', primero: '', 'último': '' };
      const codigos = {};
      for (let pag = 1, total = 1; pag <= total && pag <= 20; pag++) {
        // Una pausa entre páginas: cada una pide el detalle de sus eventos
        // y todos de golpe hicieron que TripleSeat no diera ninguno.
        if (eventos.length) await new Promise(r => setTimeout(r, 1500));
        const j = await llamar('eventos', { location_id: loc, event_start_date: ini, event_end_date: fin, page: pag });
        t['páginas']++;
        for (const e of j.eventos || []) {
          if (vistos.has(e.id)) continue;
          vistos.add(e.id); eventos.push(e); t.eventos++;
          if (e.error) { t['sin detalle']++; const c = String(e.estadoDetalle ?? '?'); codigos[c] = (codigos[c] || 0) + 1; }
          if (e.dia && (!t.primero || e.dia < t.primero)) t.primero = e.dia;
          if (e.dia && e.dia > t['último']) t['último'] = e.dia;
        }
        total = j.paginas || 1;
      }
      t['código'] = Object.entries(codigos).map(([c, n]) => c + ' ×' + n).join(', ');
      tramos.push(t);
    }
    console.table(tramos);
    const estados = {};
    for (const e of eventos) estados[e.estado || '—'] = (estados[e.estado || '—'] || 0) + 1;
    const sinDetalle = eventos.filter(e => e.error).length;
    console.log('Eventos de esta locación que no son LOST ni borrados: ' + eventos.length + ' · por estado:', estados);
    if (sinDetalle) console.warn(sinDetalle + ' eventos sin detalle (TripleSeat no lo dio): no se sabe su bar y NO se cuentan.');
    // Sólo lo que pasó: un TENTATIVE o PROSPECT del pasado probablemente
    // no se hizo.
    const hechos = eventos.filter(e => e.dia && /DEFINITE|CLOSED|COMPLETE/i.test(e.estado || ''));

    // 2. Toast: botellas por producto y día.
    console.log('Leyendo Toast…');
    const h = await U.ventasDesde(masDias(desde, -1));
    const productos = (h.productos || []).filter(p => p && p.porDia);
    const cargados = (h.dias || []).filter(d => d && d.complete && d.closed && d.business_date >= desde && d.business_date <= hasta)
      .map(d => d.business_date);

    // 3. Los invitados de cada tipo, por día.
    const G = {};          // tipo → { dia → invitados }
    const ev = {};         // tipo → cuántos eventos
    const sinBar = { 'beverage no reconocido': 0, 'sin bebida': 0 };
    for (const e of hechos) {
      if (e.error) continue;
      const t = tipoDe(e);
      if (!t) { sinBar[e.sinReconocer ? 'beverage no reconocido' : 'sin bebida']++; continue; }
      const o = (e.paquetes || []).find(p => p.nombre === t) || {};
      const inv = e.invitados || o.cantidad || 0;
      if (!(inv > 0)) continue;
      (G[t] = G[t] || {})[e.dia] = (G[t][e.dia] || 0) + inv;
      ev[t] = (ev[t] || 0) + 1;
    }
    // Las columnas: un "normal" por cada día de la semana con días
    // cargados (el lunes cerrado no tiene) y un tipo por cada uno con
    // días suficientes.
    const porSemana = [0, 1, 2, 3, 4, 5, 6].filter(w => cargados.filter(d => dow(d) === w).length >= MIN_DIAS_SEMANA);
    const dias = cargados.filter(d => porSemana.includes(dow(d)));
    const diasDe = (t) => dias.filter(d => (G[t] || {})[d] > 0).length;
    const tipos = Object.keys(G).filter(t => diasDe(t) >= MIN_DIAS_TIPO).sort();
    console.log('━━ Tipos de evento (' + dias.length + ' días de Toast) ━━');
    console.table(Object.keys(G).sort().map(t => ({ tipo: t, eventos: ev[t], 'días': diasDe(t),
      invitados: dias.reduce((s, d) => s + ((G[t] || {})[d] || 0), 0), 'se mide': tipos.includes(t) ? 'sí' : 'no · menos de ' + MIN_DIAS_TIPO + ' días' })));
    console.log('Eventos sin bar (no se miden):', sinBar);
    if (!tipos.length) { console.log('Ningún tipo tiene días suficientes para medirse.'); return; }

    // 4. La regresión: X (días × columnas) es la misma para todos los
    //    productos; sólo cambia lo vendido.
    const X = dias.map(d => porSemana.map(w => (dow(d) === w ? 1 : 0)).concat(tipos.map(t => ((G[t] || {})[d] || 0))));
    const k = X[0].length, n = X.length;
    const XtX = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => X.reduce((s, f) => s + f[i] * f[j], 0)));
    const inv = inversa(XtX);
    if (!inv || n <= k) { console.log('No se puede separar (pocos días, o dos tipos que siempre caen el mismo día).'); return; }
    const res = {};    // tipo → [{ producto, b, se }]
    const suma = {};   // tipo → botellas por invitado, todos los productos
    const normal = porSemana.map(() => 0);   // botellas de un día normal, por día de la semana
    for (const p of productos) {
      const y = dias.map(d => Number(p.porDia[d]) || 0);
      if (!(y.reduce((s, v) => s + v, 0) > 0)) continue;
      const Xty = Array.from({ length: k }, (_, i) => X.reduce((s, f, r) => s + f[i] * y[r], 0));
      const beta = inv.map(f => f.reduce((s, v, j) => s + v * Xty[j], 0));
      const rss = X.reduce((s, f, r) => { const e = y[r] - f.reduce((a, v, j) => a + v * beta[j], 0); return s + e * e; }, 0);
      const s2 = rss / (n - k);
      porSemana.forEach((w, i) => { normal[i] += beta[i]; });
      tipos.forEach((t, i) => {
        const j = porSemana.length + i;
        const b = beta[j], se = Math.sqrt(Math.max(0, s2 * inv[j][j]));
        (res[t] = res[t] || []).push({ producto: p.producto, b, se });
        suma[t] = (suma[t] || 0) + b;
      });
    }

    // 5. Por tipo.
    for (const t of tipos) {
      const filas = (res[t] || []).filter(x => x.b * 100 >= (op.minimo || 0.3)).sort((a, b) => b.b - a.b);
      const fiables = filas.filter(x => x.b > 2 * x.se).length;
      console.log('━━ ' + t + ' · ' + diasDe(t) + ' días · ' + n1(suma[t] * 100) + ' botellas de más por cada 100 invitados (todos los productos) · ' +
        fiables + ' productos de fiar ━━');
      if (!filas.length) { console.log('  Ningún producto sube de forma visible.'); continue; }
      console.table(filas.slice(0, op.max || 20).map(x => ({ producto: x.producto,
        'por 100 invitados': n1(x.b * 100), 'margen ±': n1(2 * x.se * 100), 'de fiar': x.b > 2 * x.se ? 'sí' : 'no' })));
    }

    // 6. El resumen para el informe (Axel, 2026-11-29: "dame un PDF"):
    //    todo lo de arriba en un objeto, sin nombres ni textos de clientes
    //    (sólo días, invitados, paquetes y productos del inventario). Se
    //    copia al portapapeles para pegarlo en la conversación; si el
    //    navegador no deja, sale impreso.
    const r1 = (x) => Math.round(x * 1000) / 1000;
    const proveedor = {};
    for (const it of ((window.state || {}).master || [])) if (it && it.name) proveedor[it.name] = it.vendor || '';
    const resumen = { locacion: nombre, tripleseat: loc, desde, hasta, diasToast: dias.length, eventos: hechos.length, estados,
      sinBar, sinDetalle, tramos,
      normal: porSemana.map((w, i) => ({ dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][w], botellas: r1(normal[i]),
        dias: dias.filter(d => dow(d) === w).length })),
      tipos: Object.keys(G).sort().map(t => {
        const evs = hechos.filter(e => tipoDe(e) === t);
        const horas = {};
        for (const e of evs) { const o = (e.paquetes || []).find(p => p.nombre === t) || {}; const hk = o.horas == null ? '?' : String(o.horas); horas[hk] = (horas[hk] || 0) + 1; }
        const invs = evs.map(e => e.invitados || 0).filter(x => x > 0);
        const diasT = dias.filter(d => (G[t] || {})[d] > 0);
        const out = { tipo: t, eventos: ev[t], dias: diasT.length, invitados: diasT.reduce((s, d) => s + G[t][d], 0),
          invitadosEvento: invs.length ? Math.round(invs.reduce((s, x) => s + x, 0) / invs.length) : null,
          invitadosMax: invs.length ? Math.max(...invs) : null, horas,
          porDiaSemana: [0, 1, 2, 3, 4, 5, 6].map(w => diasT.filter(d => dow(d) === w).length), medido: tipos.includes(t) };
        if (!out.medido) return out;
        const xs = (res[t] || []).slice().sort((a, b) => b.b - a.b);
        out.por100Todos = r1(suma[t] * 100);
        out.por100Fiables = r1(xs.filter(x => x.b > 2 * x.se).reduce((s, x) => s + x.b, 0) * 100);
        out.productos = xs.filter(x => x.b * 100 >= 0.3).slice(0, 30).map(x => ({ p: x.producto, v: proveedor[x.producto] || '',
          por100: r1(x.b * 100), margen: r1(2 * x.se * 100), fiable: x.b > 2 * x.se }));
        return out;
      }) };
    window.bsEventosResumen = resumen;
    const txt = JSON.stringify(resumen);
    let copiado = false;
    try { if (typeof copy === 'function') { copy(txt); copiado = true; } } catch (e) { /* sin copy(): se imprime */ }
    console.log(copiado ? '✓ Resumen copiado al portapapeles (' + txt.length + ' letras): pégalo en la conversación.'
      : 'Resumen para el informe (cópialo entero):\n' + txt);
    return resumen;
  };
  console.log('Listo:  (async () => { await bsEventos(); })();');
})();
