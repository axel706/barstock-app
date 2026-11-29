/* ── ¿Cuánto consume cada paquete de bar? ──────────────────────────────
 *
 * SÓLO LECTURA. Pide a TripleSeat los eventos de los últimos ~90 días
 * (la acción `eventos` de api/integrations.js: día, invitados, estado y
 * paquete reconocido, sin nombres ni textos de clientes) y lee lo vendido
 * en Toast con la misma lectura del LIVE (toast-usage.ventasDesde: las
 * botellas de cada producto por día). No escribe nada, ni en Supabase ni
 * en TripleSeat.
 *
 *   1. Abre app.barstockpro.com en la locación (Crown).
 *   2. Consola. Pega este archivo entero y Enter.
 *   3. (async () => { await bsEventos(); })();
 *      (async () => { await bsEventos({ dias: 60 }); })();
 *      (async () => { await bsEventos({ loc: 15361 }); })();   otra locación de TripleSeat
 *
 * Para qué (Axel, 2026-11-29): Toast ya descuenta lo que se sirve en un
 * evento, así que esto NO es para el LIVE. Es para pedir de más ANTES:
 * "tienes un Silver de 120 el sábado, además de tu orden, pide esto".
 * Para eso hay que saber cuántas botellas de más se lleva cada paquete
 * por invitado, producto por producto.
 *
 * Cómo se mide: el día de un evento, lo vendido de cada producto contra
 * lo de un día normal = la mediana de los mismos días de la semana SIN
 * eventos ni open bar ("Banquet Beverage" en Toast), con al menos 3. Lo
 * de más se reparte entre los invitados. Sólo cuentan los días con UN
 * evento con paquete reconocido (con dos el mismo día no se sabe de cuál
 * es cada botella; salen en la tabla, marcados). Un evento con su open
 * bar y "Consumption bar (after 8pm)" va con el open bar.
 *
 * Lo que dice cada tabla:
 *   · Eventos: cada uno, con lo que Toast cobró como open bar ese día
 *     (los invitados de "Banquet Beverage") para ver si cuadra con
 *     TripleSeat, y las botellas de más de todo el día.
 *   · Por paquete: cuántos eventos, invitados en total y, por cada
 *     producto, botellas de más por cada 100 invitados, en cuántos
 *     eventos subió (de cuántos) y la mediana de evento a evento. Si la
 *     mediana y el total se parecen y sube en casi todos, el número es de
 *     fiar; si sube en la mitad, es ruido.
 */
(() => {
  const n1 = (x) => x == null || !isFinite(x) ? '—' : (Math.round(x * 10) / 10).toFixed(1);
  const masDias = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  const dow = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
  const D3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mediana = (xs) => { if (!xs.length) return null; const o = xs.slice().sort((a, b) => a - b), m = o.length >> 1; return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2; };
  const LOCS = [[/crown/i, 15361], [/jockey/i, 15362], [/will/i, 22225]];
  const MIN_NORMALES = 3;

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

  window.bsEventos = async function (op) {
    op = op || {};
    const U = window.BarStockToastUsage;
    if (!U || !U.ventasDesde || !window.BarStockSupabase) { console.log('Faltan módulos de la app (¿sin recargar?).'); return; }
    const nombre = (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
    const loc = op.loc || (LOCS.find(([re]) => re.test(nombre)) || [])[1];
    if (!loc) { console.log('No sé qué locación de TripleSeat es "' + nombre + '". Pásala: bsEventos({ loc: 15361 })'); return; }
    const hoy = new Date().toISOString().slice(0, 10);
    const desde = masDias(hoy, -(op.dias || 92)), hasta = masDias(hoy, -1);

    // 1. Los eventos, página a página.
    console.log('Leyendo eventos de TripleSeat ' + desde + ' → ' + hasta + '…');
    const eventos = [];
    for (let pag = 1, total = 1; pag <= total && pag <= 20; pag++) {
      const j = await llamar('eventos', { location_id: loc, event_start_date: desde, event_end_date: hasta, page: pag });
      eventos.push(...(j.eventos || []));
      total = j.paginas || 1;
    }
    const estados = {};
    for (const e of eventos) estados[e.estado || '—'] = (estados[e.estado || '—'] || 0) + 1;
    console.log('Eventos que no son LOST ni borrados: ' + eventos.length + ' · por estado:', estados);
    // Sólo lo que pasó: un TENTATIVE o PROSPECT del pasado probablemente
    // no se hizo.
    const hechos = eventos.filter(e => e.dia && /DEFINITE|CLOSED|COMPLETE/i.test(e.estado || ''));
    console.log('Cuentan (DEFINITE o cerrados, con día): ' + hechos.length);

    // 2. Toast: botellas por producto y día, y el open bar cobrado.
    console.log('Leyendo Toast…');
    const h = await U.ventasDesde(masDias(desde, -1));
    const cargado = new Set((h.dias || []).filter(d => d && d.complete && d.closed).map(d => d.business_date));
    const banq = {};
    for (const v of h.ventas || []) {
      if (!/banquet/i.test(String(v.sales_category || ''))) continue;
      banq[v.business_date] = (banq[v.business_date] || 0) + (Number(v.quantity) || 0);
    }
    const productos = (h.productos || []).filter(p => p && p.porDia);

    // 3. Los días normales: cargados, sin evento y sin open bar cobrado.
    const conEvento = new Set(eventos.filter(e => e.dia).map(e => e.dia));
    const normales = [...cargado].filter(d => !conEvento.has(d) && !(banq[d] > 0));
    const normalDe = new Map();   // producto|dow → mediana
    for (const p of productos) {
      for (let w = 0; w < 7; w++) {
        const xs = normales.filter(d => dow(d) === w).map(d => Number(p.porDia[d]) || 0);
        normalDe.set(p.producto + '|' + w, xs.length >= MIN_NORMALES ? mediana(xs) : null);
      }
    }
    const deMas = (p, d) => { const n = normalDe.get(p.producto + '|' + dow(d)); return n == null ? null : (Number(p.porDia[d]) || 0) - n; };

    // 4. Cada evento: su paquete principal (el open bar si lo hay).
    const porDia = {};
    for (const e of hechos) (porDia[e.dia] = porDia[e.dia] || []).push(e);
    const principal = (e) => {
      const ps = e.paquetes || [];
      const o = ps.find(p => p.tipo === 'open') || ps[0];
      if (!o) return null;
      return o.nombre + (o.tipo === 'open' && ps.some(p => p.tipo !== 'open') ? ' + ' + ps.filter(p => p.tipo !== 'open').map(p => p.nombre).join(' + ') : '');
    };
    const filasEv = [];
    const grupos = {};
    for (const e of hechos.slice().sort((a, b) => (a.dia < b.dia ? -1 : 1))) {
      const pk = principal(e);
      const solo = porDia[e.dia].length === 1;
      const total = productos.reduce((s, p) => { const x = deMas(p, e.dia); return x == null ? s : s + x; }, 0);
      const inv = e.invitados || (e.paquetes || []).reduce((m, p) => Math.max(m, p.cantidad || 0), 0) || null;
      const cuenta = solo && pk && inv > 0 && cargado.has(e.dia);
      filasEv.push({ día: D3[dow(e.dia)] + ' ' + e.dia, paquete: pk || (e.sinLista ? '(sin lista para esta locación)' : e.sinReconocer ? 'beverage no reconocido' : '(sin bebida)'),
        horas: ((e.paquetes || []).find(p => p.tipo === 'open') || {}).horas ?? '', invitados: inv ?? '—',
        'open bar en Toast': banq[e.dia] ? Math.round(banq[e.dia]) : '', 'botellas de más (día)': cargado.has(e.dia) ? n1(total) : 'Toast sin cargar',
        cuenta: cuenta ? 'sí' : (!solo ? 'no · ' + porDia[e.dia].length + ' eventos ese día' : !pk ? 'no · sin paquete' : !cargado.has(e.dia) ? 'no · Toast' : 'no') });
      if (!cuenta) continue;
      // Se agrupa por el paquete PRINCIPAL solo: un Silver con su
      // "Consumption bar (after 8pm)" es un Silver.
      const clave = ((e.paquetes || []).find(p => p.tipo === 'open') || e.paquetes[0]).nombre;
      const g = grupos[clave] || (grupos[clave] = { eventos: [], inv: 0 });
      g.eventos.push({ dia: e.dia, inv });
      g.inv += inv;
    }
    console.log('━━ Eventos ━━');
    console.table(filasEv);

    // 5. Por paquete, producto por producto.
    for (const [pk, g] of Object.entries(grupos)) {
      const filas = [];
      for (const p of productos) {
        let suma = 0, sube = 0, n = 0;
        const tasas = [];
        for (const ev of g.eventos) {
          const x = deMas(p, ev.dia);
          if (x == null) continue;
          n++; suma += x; if (x > 0.05) sube++;
          tasas.push(x / ev.inv * 100);
        }
        if (!n) continue;
        const por100 = suma / g.inv * 100;
        if (por100 < (op.minimo || 0.3)) continue;
        filas.push({ producto: p.producto, 'por 100 invitados': n1(por100), 'mediana por evento': n1(mediana(tasas)), 'subió en': sube + ' de ' + n, _o: por100 });
      }
      filas.sort((a, b) => b._o - a._o);
      console.log('━━ ' + pk + ' · ' + g.eventos.length + ' evento' + (g.eventos.length === 1 ? '' : 's') + ' · ' + g.inv + ' invitados ━━');
      if (!filas.length) { console.log('  Ningún producto sube de forma visible.'); continue; }
      console.table(filas.slice(0, op.max || 20).map(({ _o, ...f }) => f));
    }
    if (!Object.keys(grupos).length) console.log('Ningún evento se pudo medir (mira la columna "cuenta").');
    console.log('Días normales usados: ' + normales.length + ' (sin eventos ni open bar; mínimo ' + MIN_NORMALES + ' del mismo día de la semana).');
  };
  console.log('Listo:  (async () => { await bsEventos(); })();');
})();
