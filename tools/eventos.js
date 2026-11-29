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
 * Cómo se mide (corregido el 2026-11-29 con la primera corrida de Axel):
 * en Crown hay algún evento casi TODOS los días (Consumption y Cash Bar),
 * así que "un día sin eventos" casi no existe: quedaban 14 días y todo
 * salía en 0. Pero un Consumption o Cash Bar lo paga cada invitado y pasa
 * a diario: ya es la demanda normal que la app aprende de Toast. Lo que
 * se sale de lo normal es el OPEN BAR (en Toast, "Banquet Beverage"). Así
 * que:
 *   · lo de un día normal = la mediana de los mismos días de la semana
 *     SIN open bar (ni en TripleSeat ni cobrado en Toast), con al menos 3;
 *   · se miden los días con un open bar, o con varios del MISMO paquete
 *     (sus invitados se suman); con paquetes distintos el mismo día no se
 *     sabe de cuál es cada botella (salen en la tabla, marcados);
 *   · lo de más se reparte entre sus invitados.
 * Un open bar con "Consumption bar (after 8pm)" va con su open bar.
 *
 * Lo que dice cada tabla:
 *   · Open bars: cada uno, con lo que Toast cobró como open bar ese día
 *     (los invitados de "Banquet Beverage") para ver si cuadra con
 *     TripleSeat, y las botellas de más de todo el día.
 *   · Por paquete: cuántos eventos, invitados en total y, por cada
 *     producto, botellas de más por cada 100 invitados, en cuántos
 *     eventos subió (de cuántos) y la mediana de día a día. Si la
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

    // 3. Los días con open bar: en TripleSeat (un paquete `open`) o
    //    cobrado en Toast (Banquet Beverage). Los demás son normales.
    const esOpen = (e) => (e.paquetes || []).some(p => p.tipo === 'open');
    const conOpen = new Set(hechos.filter(esOpen).map(e => e.dia));
    const normales = [...cargado].filter(d => !conOpen.has(d) && !(banq[d] > 0));
    const normalDe = new Map();   // producto|dow → mediana
    for (const p of productos) {
      for (let w = 0; w < 7; w++) {
        const xs = normales.filter(d => dow(d) === w).map(d => Number(p.porDia[d]) || 0);
        normalDe.set(p.producto + '|' + w, xs.length >= MIN_NORMALES ? mediana(xs) : null);
      }
    }
    const deMas = (p, d) => { const n = normalDe.get(p.producto + '|' + dow(d)); return n == null ? null : (Number(p.porDia[d]) || 0) - n; };

    // 4. Cada open bar.
    const opens = hechos.filter(esOpen).sort((a, b) => (a.dia < b.dia ? -1 : 1));
    const porDia = {};
    for (const e of opens) (porDia[e.dia] = porDia[e.dia] || []).push(e);
    const otros = {};
    for (const e of hechos) if (!esOpen(e)) {
      const k = (e.paquetes || [])[0] ? e.paquetes[0].nombre : e.sinReconocer ? 'beverage no reconocido' : 'sin bebida';
      otros[k] = (otros[k] || 0) + 1;
    }
    console.log('Eventos SIN open bar (ya son demanda normal; no se miden):', otros);
    const filasEv = [];
    const grupos = {};
    const yaContado = new Set();
    for (const e of opens) {
      const o = e.paquetes.find(p => p.tipo === 'open');
      // Varios open bars el mismo día cuentan si son del MISMO paquete
      // (el 17 de octubre, dos Silver): se suman sus invitados y es una
      // sola medición. De paquetes distintos no se sabe de cuál es cada
      // botella.
      const delDia = porDia[e.dia];
      const solo = delDia.every(x => x.paquetes.find(p => p.tipo === 'open').nombre === o.nombre);
      const conNormal = productos.some(p => deMas(p, e.dia) != null);
      const total = productos.reduce((s, p) => { const x = deMas(p, e.dia); return x == null ? s : s + x; }, 0);
      const inv = e.invitados || o.cantidad || null;
      const cuenta = solo && inv > 0 && cargado.has(e.dia) && conNormal;
      const invDia = delDia.reduce((t, x) => t + (x.invitados || x.paquetes.find(p => p.tipo === 'open').cantidad || 0), 0);
      filasEv.push({ día: D3[dow(e.dia)] + ' ' + e.dia,
        paquete: o.nombre + (e.paquetes.length > 1 ? ' + ' + e.paquetes.filter(p => p !== o).map(p => p.nombre).join(' + ') : ''),
        horas: o.horas ?? '', invitados: inv ?? '—',
        'open bar en Toast': banq[e.dia] ? Math.round(banq[e.dia]) : '',
        'botellas de más (día)': !cargado.has(e.dia) ? 'Toast sin cargar' : conNormal ? n1(total) : 'sin días normales',
        cuenta: cuenta ? (delDia.length > 1 ? 'sí · ' + delDia.length + ' juntos, ' + invDia + ' invitados' : 'sí') : !solo ? 'no · open bars de distinto paquete ese día' : !cargado.has(e.dia) ? 'no · Toast' : !conNormal ? 'no · sin días normales' : 'no' });
      if (!cuenta || yaContado.has(e.dia)) continue;
      yaContado.add(e.dia);
      const g = grupos[o.nombre] || (grupos[o.nombre] = { eventos: [], inv: 0 });
      g.eventos.push({ dia: e.dia, inv: invDia });
      g.inv += invDia;
    }
    console.log('━━ Open bars (' + opens.length + ') ━━');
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
        filas.push({ producto: p.producto, 'por 100 invitados': n1(por100), 'mediana por día': n1(mediana(tasas)), 'subió en': sube + ' de ' + n, _o: por100 });
      }
      filas.sort((a, b) => b._o - a._o);
      console.log('━━ ' + pk + ' · ' + g.eventos.length + ' día' + (g.eventos.length === 1 ? '' : 's') + ' · ' + g.inv + ' invitados ━━');
      if (!filas.length) { console.log('  Ningún producto sube de forma visible.'); continue; }
      console.table(filas.slice(0, op.max || 20).map(({ _o, ...f }) => f));
    }
    if (!Object.keys(grupos).length) console.log('Ningún open bar se pudo medir (mira la columna "cuenta").');
    console.log('Días normales usados: ' + normales.length + ' (sin open bar; mínimo ' + MIN_NORMALES + ' del mismo día de la semana).');
  };
  console.log('Listo:  (async () => { await bsEventos(); })();');
})();
