(() => {
  if (window.BarStockCountArreglo) return;

  // ── Arreglar lo contado desde Counts (Axel, 2026-12-12) ──────────────
  //
  // Lámina "Fix the count" (aprobada: "Ok, me parece bien"). En el
  // reporte de un conteo cerrado, cada producto contado lleva un lápiz
  // junto a "counted N" (el teléfono) o en la columna COUNTED (el
  // escritorio). Abre el teclado de botellas (num-pad.js) con:
  //   · la pregunta: lo que se contó y cuántas había de verdad;
  //   · bajo el número, lo que cambia al guardar: el poured de esa semana,
  //     el inicio de la siguiente y el dinero en la estantería (en
  //     botellas sin el permiso "Money");
  //   · el motivo, obligatorio: Missed it (puesto), Other shelf, Other.
  // Guardado, la tarjeta dice "✎ Fixed 5.55 → 11.5 · cuándo · quién ·
  // motivo · Change". Lo que escribe es count-report.arreglar (el mismo
  // savePourFix que usaba Variance, sin copia). Las dos pantallas llaman aquí:
  // un solo teclado, una sola cuenta.
  //
  // Permiso "Count" (`contar`), como "I have enough".

  const CR = () => window.BarStockCountReport;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Lo contado lleva hasta dos decimales (5.55); el poured, uno.
  const n2 = (v) => { const x = Math.round((Number(v) || 0) * 100) / 100; return String(x); };
  const n1 = (v) => { const x = Math.round((Number(v) || 0) * 10) / 10; return Number.isInteger(x) ? String(x) : x.toFixed(1); };
  const G = () => window.BarStockGuest;
  const puede = () => { const g = G(); return !g || !g.puede || g.puede('contar'); };
  const dia = (iso) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return 'this count';
    return d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/New_York' }) + ' ' +
      d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });
  };
  // "Fri 10:20 PM", en hora de Nueva York.
  const cuando = (iso) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' })
      .format(d).replace(',', '');
  };
  const avisar = (t) => { if (window.BarStockToast) window.BarStockToast.show(t); else alert(t); };

  // ¿Lleva lápiz este producto?
  const tieneLapiz = (x) => !!(x && x.corregible && puede());

  // "✎ Fixed 5.55 → 11.5 · Fri 10:20 PM · Axel · Missed it" (texto plano:
  // quien lo pinta lo escapa).
  function texto(x) {
    const z = x && x.arreglo;
    if (!z) return '';
    const p = ['✎ Fixed ' + (z.antes != null ? n2(z.antes) + ' → ' : 'to ') + n2(z.ahora)];
    if (z.cuando) p.push(cuando(z.cuando));
    if (z.por) p.push(z.por);
    if (z.motivo) p.push(z.motivo);
    return p.join(' · ');
  }

  // Lo que cambia, con el número que va escrito (null: nada aún).
  function celdas(p, x, rep, v) {
    const din = CR().veDinero();
    const precio = Number(x.precio) || 0;
    const nuevo = v == null ? null : p.start + p.ordered - v;
    const dif = v == null ? 0 : v - p.curEnd;
    let shelf, cl = '';
    if (v == null || Math.abs(dif) < 0.005) shelf = din && precio > 0 ? '$0' : '0 btl';
    else if (din && precio > 0) { const d = Math.round(dif * precio); shelf = (d > 0 ? '+' : d < 0 ? '−' : '') + CR().usd(d); cl = d > 0 ? 'ok' : d < 0 ? 'am' : ''; }
    else { shelf = (dif > 0 ? '+' : '−') + n1(Math.abs(dif)) + ' btl'; cl = dif > 0 ? 'ok' : 'am'; }
    const sig = p.touchesLive ? 'start of this week' : 'start of the week after';
    return `<div><b>${esc(n1(p.curUsed))} → ${nuevo == null ? '–' : esc((nuevo < 0 ? '−' : '') + n1(Math.abs(nuevo)))}</b><span>poured that week</span></div>` +
      `<div><b>${esc(n2(p.curEnd))} → ${v == null ? '–' : esc(n2(v))}</b><span>${sig}</span></div>` +
      `<div><b class="${cl}">${esc(shelf)}</b><span>on the shelf</span></div>`;
  }

  // Abre el teclado de un producto del reporte. alGuardar(): después de
  // guardar, para que la pantalla relea el conteo.
  async function abrir(rep, item, alGuardar) {
    const x = rep && (rep.filas || []).find(f => f.item === item);
    if (!x || !tieneLapiz(x) || !window.BarStockNumPad) return;
    let p;
    try { p = await CR().antesDeArreglar(rep, item); }
    catch (e) { avisar('Could not open the fix: ' + ((e && e.message) || e)); return; }
    const M = CR().MOTIVOS;
    let motivo = x.arreglo && M.indexOf(x.arreglo.motivo) >= 0 ? x.arreglo.motivo : M[0];
    const ya = Math.abs(Number(p.curEnd) - Number(p.counted)) > 0.005;
    const aviso = rep.siguiente
      ? '<div class="m-cnt-fx-av">A later count is already closed: its Live vs count keeps the number it had.</div>' : '';
    const pad = window.BarStockNumPad.abrir({
      titulo: item,
      sub: `Fix the count of ${esc(dia(rep.fecha))}. ${p.sinContar ? `It wasn't counted, so it was saved as <b>0</b>` : `It was counted <b>${esc(n2(p.counted))}</b>`}${ya ? `, fixed to <b>${esc(n2(p.curEnd))}</b>` : ''}. How many were really there?`,
      inicial: ya ? n2(p.curEnd) : '',
      boton: (v) => 'Fix · ' + v + ' were there',
      nota: 'The count keeps what was counted. Pour·IQ and the nightly profile learn from the fixed number.',
      extra: `<div class="m-cnt-mini m-cnt-fx-prev">${celdas(p, x, rep, null)}</div>` +
        `<div class="m-sx-tabs m-cnt-fx-why" role="radiogroup" aria-label="Why">${M.map(m => `<button type="button" role="radio" data-why="${esc(m)}" class="${m === motivo ? 'on' : ''}" aria-checked="${m === motivo}">${esc(m)}</button>`).join('')}</div>${aviso}`,
      alCambiar: (v, h) => { const c = h.querySelector('.m-cnt-fx-prev'); if (c) c.innerHTML = celdas(p, x, rep, v); },
      guardar: async (n) => {
        try { await CR().arreglar(rep, item, n, motivo); }
        catch (e) { return { ok: false, error: (e && e.message) || String(e) }; }
        // La hoja se cierra ya; la pantalla relee detrás.
        if (alGuardar) Promise.resolve().then(alGuardar).catch(e => console.warn('[count-arreglo]', e));
        return { ok: true };
      }
    });
    const h = pad && pad.hoja;
    if (h) h.querySelectorAll('[data-why]').forEach(b => { b.onclick = () => {
      motivo = b.dataset.why;
      h.querySelectorAll('[data-why]').forEach(o => { const on = o === b; o.classList.toggle('on', on); o.setAttribute('aria-checked', on ? 'true' : 'false'); });
    }; });
  }

  window.BarStockCountArreglo = { abrir, texto, tieneLapiz, puede, celdas };
})();
