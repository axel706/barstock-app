(() => {
  if (window.BarStockOrderSheet) return;

  // ── La hoja para pedir a mano (Order sheet) ──────────────────────────
  //
  // Axel, 2027-01-01, para una locación con Orders apagado: "despues de
  // tomar el inventario y cerrarlo, vamos a inventory y necesito una
  // opcion para exportar el inventario completo con su conteo, en el pdf
  // se exportan separados por vendor, orden alfabetico, con su codigo,
  // nombre, cantidad contada y un espacio en blanco para “ordenar”".
  //
  // Enseña lo CONTADO con la fecha de ese conteo, no el LIVE: se imprime
  // el lunes o el martes y tiene que decir lo mismo. Sin pares ni
  // sugerencias: no los pidió, y quien la usa decide a mano.
  //
  // Está el inventario ENTERO, también lo que se contó en cero: eso es
  // justo lo que hay que pedir. No escribe nada.

  const TZ = { timeZone: 'America/New_York' };
  const cfg = () => window.BARSTOCK_CONFIG || {};
  const S = () => window.BarStockOrdersSwitch;
  const W = () => window.BarStockWeeklyCycle;
  const txt = (s) => window.BarStockCountExport.pdfTxt(s);
  const SIN = 'NO VENDOR';

  // ¿Sale el botón? Con Orders apagado y un conteo cerrado. Contando, o
  // con el on hand recién puesto a cero, la hoja saldría a medias.
  const disponible = () => !!(S() && S().apagado() && W() && W().estado && W().estado() === 'done' && filas().length);

  const filas = () => ((window.state && window.state.master) || []).filter(r => r && r.item);
  const cifra = (n) => String(Math.round((Number(n) || 0) * 100) / 100);

  // Por proveedor: LOOP primero (el pedido grande, como en Orders), los
  // demás por su nombre, y los que no tienen, al final. Dentro, por nombre
  // y sin mirar mayúsculas.
  function grupos(master) {
    const g = new Map();
    for (const r of master) {
      const v = String(r.vendor || '').trim().toUpperCase();
      const k = !v || v === 'UNKNOWN' ? SIN : v;
      if (!g.has(k)) g.set(k, []);
      g.get(k).push({ code: String(r.code || '').trim(), item: String(r.item), contado: cifra(r.onHand) });
    }
    const peso = (k) => (k === SIN ? 2 : k === 'LOOP' ? 0 : 1);
    return [...g.entries()].sort((a, b) => peso(a[0]) - peso(b[0]) || a[0].localeCompare(b[0]))
      .map(([vendor, l]) => ({ vendor, filas: l.sort((a, b) => a.item.localeCompare(b.item, 'en', { sensitivity: 'base', numeric: true })) }));
  }

  // ── Cuándo se contó ──
  // El último conteo que CERRÓ una semana (cycle_periods, contado o de un
  // archivo). El inicio del ciclo no sirve: "Skip this week" lo mueve sin
  // contar, y la hoja diría que se contó un día en que no se contó.
  async function cuando() {
    const c = cfg();
    const r = await fetch(c.SUPABASE_URL + '/rest/v1/cycle_periods?location_name=eq.' + encodeURIComponent(c.LOCATION_NAME) +
      '&origen=in.(count,file)&select=started_at&order=started_at.desc&limit=1',
      { headers: { apikey: c.SUPABASE_KEY, Authorization: 'Bearer ' + c.SUPABASE_KEY } });
    if (!r.ok) throw new Error(await r.text());
    const f = await r.json();
    const d = Array.isArray(f) && f[0] ? new Date(f[0].started_at) : null;
    if (!d || isNaN(d.getTime())) throw new Error('There is no closed count here yet.');
    return d;
  }
  // Cerrado a las 12:47 de la noche es el conteo del domingo (la regla de
  // conteos-faltan.js).
  const noche = (d) => new Date(d.getTime() - 5 * 36e5);
  const fecha = (d) => noche(d).toLocaleDateString('en-US', Object.assign({ weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }, TZ));
  const archivo = (d) => 'order_sheet_' + (String(cfg().LOCATION_NAME || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'barstock') +
    '_' + noche(d).toLocaleDateString('en-CA', TZ) + '.pdf';

  // ── El reparto en columnas ──
  // Dos por hoja, de arriba abajo. Un proveedor que no cabe sigue en la
  // siguiente con su nombre repetido ("LOOP, continued"), y su título no
  // se queda solo al pie. Aparte del dibujo, para probarlo sin jsPDF.
  const FILA = 20.4, TIT = 29, AIRE = 8;
  function reparto(gs, alto) {
    const cols = [[]];
    let y = 0;
    const nueva = () => { cols.push([]); y = 0; };
    for (const g of gs) {
      if (y && y + TIT + FILA * Math.min(2, g.filas.length) > alto) nueva();
      cols[cols.length - 1].push({ t: 'v', y, vendor: g.vendor, n: g.filas.length });
      y += TIT;
      for (const f of g.filas) {
        if (y + FILA > alto) { nueva(); cols[cols.length - 1].push({ t: 'v', y, vendor: g.vendor, sigue: true }); y += TIT; }
        cols[cols.length - 1].push(Object.assign({ t: 'f', y }, f));
        y += FILA;
      }
      y += AIRE;
    }
    return cols;
  }

  const M = 36, HUECO = 22, CAJA = 44, COD = 50, ABAJO = 34;

  function dibujar(pdf, gs, d) {
    const AnchoHoja = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
    const ancho = (AnchoHoja - M * 2 - HUECO) / 2;
    const cab = () => window.BarStockPdfCabecera.dibujar(pdf, { location: txt(cfg().LOCATION_NAME), titulo: 'Order sheet',
      pastilla: ('Counted ' + fecha(d)).toUpperCase(), margin: M, y: 24 });
    let y0 = cab() - 8;
    const cols = reparto(gs, H - y0 - ABAJO), hojas = Math.ceil(cols.length / 2);
    const fuente = (neg, s, c) => { pdf.setFont('helvetica', neg ? 'bold' : 'normal'); pdf.setFontSize(s); pdf.setTextColor(c[0], c[1], c[2]); };
    const TINTA = [15, 23, 42], GRIS = [71, 85, 105];
    for (let p = 0; p < hojas; p++) {
      if (p) { pdf.addPage(); cab(); }
      for (let k = 0; k < 2 && p * 2 + k < cols.length; k++) {
        const x = M + k * (ancho + HUECO), der = x + ancho;
        for (const e of cols[p * 2 + k]) {
          const y = y0 + e.y;
          if (e.t === 'v') {
            fuente(true, 11, TINTA);
            const nom = txt(e.vendor) + (e.sigue ? ', continued' : '');
            pdf.text(nom, x, y + 12);
            if (!e.sigue) {
              const w = pdf.getTextWidth(nom);
              fuente(false, 8.5, GRIS);
              pdf.text(e.n + (e.n === 1 ? ' product' : ' products'), x + w + 6, y + 12);
            }
            fuente(true, 6.5, GRIS);
            pdf.text('CODE', x, y + 25);
            pdf.text('PRODUCT', x + COD, y + 25);
            pdf.text('COUNTED', der - CAJA - 8, y + 25, { align: 'right' });
            pdf.text('ORDER', der - CAJA / 2, y + 25, { align: 'center' });
            pdf.setDrawColor(15, 23, 42); pdf.setLineWidth(0.9);
            pdf.line(x, y + 28, der, y + 28);
            continue;
          }
          const sitio = (s, t, max, min) => { let z = s; while (z > min && (pdf.setFontSize(z), pdf.getTextWidth(t)) > max) z -= 0.25; return z; };
          fuente(false, 8, GRIS);
          const cod = txt(e.code) || '-';
          sitio(8, cod, COD - 4, 5);
          pdf.text(cod, x, y + 13.5);
          fuente(true, 10.5, TINTA);
          const num = e.contado, wn = pdf.getTextWidth(num);
          pdf.text(num, der - CAJA - 8, y + 13.5, { align: 'right' });
          // El nombre se encoge un poco; si no basta, va en dos renglones
          // antes que cortado: "Santa Margherita Pinot" no dice cuál.
          fuente(false, 9.5, TINTA);
          const max = ancho - COD - CAJA - 8 - wn - 8, nombre = txt(e.item);
          const z = sitio(9.5, nombre, max, 8.25);
          pdf.setFontSize(z);
          if (pdf.getTextWidth(nombre) <= max) pdf.text(nombre, x + COD, y + 13.5);
          else {
            const ps = nombre.split(/\s+/);
            let a = '', i = 0;
            pdf.setFontSize(7.75);
            while (i < ps.length && pdf.getTextWidth((a ? a + ' ' : '') + ps[i]) <= max) { a = (a ? a + ' ' : '') + ps[i]; i++; }
            const b = ps.slice(i).join(' ');
            if (a) pdf.text(a, x + COD, y + (b ? 9 : 13.5));
            if (b) { sitio(7.75, b, max, 5); pdf.text(b, x + COD, y + 17.2); }
          }
          pdf.setDrawColor(148, 163, 184); pdf.setLineWidth(0.8);
          pdf.rect(der - CAJA, y + 1.5, CAJA, FILA - 3.5);
          pdf.setDrawColor(226, 232, 240); pdf.setLineWidth(0.5);
          pdf.line(x, y + FILA, der - CAJA - 4, y + FILA);
        }
      }
      fuente(false, 8, GRIS);
      pdf.text(txt(cfg().LOCATION_NAME) + ' · counted ' + fecha(d), M, H - 16);
      pdf.text((p + 1) + ' of ' + hojas, AnchoHoja - M, H - 16, { align: 'right' });
    }
    return hojas;
  }

  async function bajar() {
    const L = window.BarStockLibs;
    const [d] = await Promise.all([cuando(), L ? L.cargar('pdf') : null]);
    const pdf = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter' });
    dibujar(pdf, grupos(filas()), d);
    return window.BarStockCountExport.entregar([{ blob: pdf.output('blob'), nombre: archivo(d) }]);
  }
  // Que la librería ya esté al tocar: la hoja de compartir del iPhone
  // necesita el toque fresco (librerias.js).
  const preparar = () => { const L = window.BarStockLibs; if (L && L.preparar) L.preparar('pdf'); };

  // ── El botón, el mismo en los tres sitios ──
  // Inventory del teléfono, Inventory del escritorio y el cierre del
  // conteo. Mientras se arma lo dice, y un fallo se queda escrito en él.
  function atar(b) {
    if (!b) return;
    preparar();
    const rot = b.querySelector('[data-osh]') || b, era = rot.textContent;
    b.onclick = async () => {
      if (b.disabled) return;
      b.disabled = true; rot.textContent = 'Making the PDF…';
      let t = era;
      try { await bajar(); }
      catch (e) { console.warn('[order sheet]', e); t = 'Could not make it: ' + String((e && e.message) || e).slice(0, 90); }
      b.disabled = false; rot.textContent = t;
    };
  }

  window.BarStockOrderSheet = { disponible, grupos, reparto, dibujar, bajar, atar, preparar, cuando, fecha, archivo };
})();
