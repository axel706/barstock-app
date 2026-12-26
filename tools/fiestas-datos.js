/* BarStock: fiestas y ventas de Crown. SOLO LECTURA: no guarda ni cambia nada. */
(async () => {
  const di = (...a) => console.log('%c[fiestas]', 'font-weight:bold', ...a);
  try {
    const lugar = (window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '';
    if (!/crown/i.test(lugar)) return di('PARADO: aquí está abierto "' + (lugar || '?') + '". Cambia a The Crown Tavern y pega otra vez.');
    const U = window.BarStockToastUsage, S = window.BarStockSupabase;
    if (!U || !U.ventasDesde || !S) return di('PARADO: BarStock no terminó de cargar. Espera unos segundos y pega otra vez.');
    const mas = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
    const hasta = mas(new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), -1), desde = mas(hasta, -118);
    const ses = await S.getClient().auth.getSession();
    const llave = ses.data && ses.data.session && ses.data.session.access_token;
    if (!llave) return di('PARADO: inicia sesión en BarStock y pega otra vez.');
    // 1. Las fiestas: día, invitados y tipo de barra. Una tanda por mes, con pausa.
    const ev = [], vistos = new Set(); let sinDetalle = 0;
    for (let a = desde; a <= hasta; a = mas(a, 31)) {
      const b = mas(a, 30) < hasta ? mas(a, 30) : hasta;
      for (let pag = 1, total = 1; pag <= total && pag <= 20; pag++) {
        di('Leyendo fiestas del ' + a + ' al ' + b + '…');
        const r = await fetch('/api/integrations?provider=tripleseat', { method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + llave },
          body: JSON.stringify({ action: 'eventos', params: { location_id: 15361, event_start_date: a, event_end_date: b, page: pag } }) });
        const j = await r.json().catch(() => ({}));
        if (!j.ok) return di('PARADO: TripleSeat no contestó bien (' + r.status + '). Espera un minuto y pega otra vez.');
        for (const e of j.eventos || []) {
          if (vistos.has(e.id) || !e.dia || !/DEFINITE|CLOSED|COMPLETE/i.test(e.estado || '')) continue;
          vistos.add(e.id);
          if (e.error) { sinDetalle++; continue; }
          const ps = e.paquetes || [], p = ps.find(x => x.tipo === 'open') || ps[0];
          ev.push([e.dia, p ? p.clave : e.sinReconocer ? '?' : '-', Number(e.invitados) || 0, e.tipo || '']);
        }
        total = j.paginas || 1;
        await new Promise(ok => setTimeout(ok, 1500));
      }
    }
    // 2. Lo vendido en Toast, ya en botellas por producto y día, como lo cuenta la app.
    di('Leyendo ventas…');
    const h = await U.ventasDesde(mas(desde, -1));
    const dias = (h.dias || []).filter(d => d.complete && d.closed && d.business_date >= desde && d.business_date <= hasta).map(d => d.business_date).sort();
    const prod = (h.productos || []).filter(p => p && p.porDia)
      .map(p => ({ n: p.producto, v: dias.map(d => Number(p.porDia[d]) || 0) }))
      .map(p => Object.assign(p, { t: p.v.reduce((s, x) => s + x, 0) })).filter(p => p.t >= 5)
      .sort((x, y) => y.t - x.t).slice(0, 45);
    if (!dias.length || !prod.length) return di('PARADO: no encontré ventas de Toast en BarStock.');
    // Botellas x10, sin decimales, separadas por espacios: así cabe en un mensaje.
    const base = desde, n = (d) => Math.round((Date.parse(d) - Date.parse(base)) / 864e5);
    window.bsFiestas = JSON.stringify({ v: 1, lugar, base, sinDetalle, dias: dias.map(n).join(' '),
      fiestas: ev.sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(e => [n(e[0]), e[1], e[2], e[3]].join('|')),
      productos: Object.fromEntries(prod.map(p => [p.n, p.v.map(x => Math.round(x * 10)).join(' ')])) });
    di('LISTO: ' + ev.length + ' fiestas, ' + dias.length + ' días y ' + prod.length + ' productos (' + window.bsFiestas.length + ' letras).');
    di('Ahora escribe:  copy(bsFiestas)  y Enter. Luego pega aquí en la conversación.');
  } catch (e) { di('PARADO: ' + ((e && e.message) || e)); }
})();
