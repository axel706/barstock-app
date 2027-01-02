(() => {
  if (window.BarStockGroceriesPdf) return;

  // ── El PDF de la orden de Groceries ─────────────────────────────────
  //
  // Axel, 2027-01-01: "un pdf solo con el nombre del artículo y la
  // cantidad a ordenar". Nada más: ni códigos, ni grupos, ni lo que hay.
  // Con la cabecera de los demás PDF (pdf-cabecera.js), en dos columnas
  // para que la lista quepa en una hoja. Es el mismo que se descarga y el
  // que va en el correo.
  //
  // o: { createdAt, lines: [{ name, unit, qty }] }

  const TZ = { timeZone: 'America/New_York' };
  const fecha = (t) => new Date(t).toLocaleDateString('en-US', Object.assign({ month: 'short', day: 'numeric', year: 'numeric' }, TZ));
  // `n`: la categoría ("Supplies"); sin decirla, Groceries.
  const archivo = (o, n) => (String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'groceries') + '_order_' + new Date(o.createdAt).toLocaleDateString('en-CA', TZ) + '.pdf';
  const txt = (s) => window.BarStockCountExport.pdfTxt(s);
  const cuanto = (l) => { const u = window.BarStockGroceries.unidadDe(l.unit, l.qty); return l.qty + (u ? ' ' + u : ''); };

  const M = 40, FILA = 19.5, HUECO = 28;

  // Dónde cae cada línea: se llena la columna de la izquierda y después la
  // de la derecha. Con una sola hoja, las dos a la misma altura. Aparte
  // del dibujo para que la prueba lo mire sin jsPDF.
  function reparto(n, caben) {
    const hojas = [];
    for (let k = 0; k < n; k += caben * 2) {
      const t = Math.min(caben * 2, n - k), izq = Math.ceil(t / 2);
      hojas.push({ desde: k, izq, total: t });
    }
    return hojas;
  }

  async function hacer(o, n) {
    if (window.BarStockLibs) await window.BarStockLibs.cargar('pdf');
    const pdf = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter' });
    const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
    const ancho = (W - M * 2 - HUECO) / 2;
    const cab = () => window.BarStockPdfCabecera.dibujar(pdf, { location: txt(window.BarStockGroceries.estado().loc), titulo: txt(n || 'Groceries') + ' order', pastilla: fecha(o.createdAt), margin: M, y: 28 });
    let y0 = cab();
    const hojas = reparto(o.lines.length, Math.floor((H - y0 - 30) / FILA));
    hojas.forEach((h, j) => {
      if (j) { pdf.addPage(); y0 = cab(); }
      o.lines.slice(h.desde, h.desde + h.total).forEach((l, k) => {
        const der = k >= h.izq, x = M + (der ? ancho + HUECO : 0), y = y0 + (der ? k - h.izq : k) * FILA;
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10.5); pdf.setTextColor(15, 23, 42);
        const c = txt(cuanto(l)), sitio = ancho - pdf.getTextWidth(c) - 10;
        pdf.text(c, x + ancho, y + 12.5, { align: 'right' });
        // Un nombre largo se encoge antes que cortarse: "Olives, stuffed
        // queen 70-90, jumbo" a medias no dice qué comprar.
        pdf.setFont('helvetica', 'normal');
        const t = txt(l.name);
        let s = 10.5;
        while (s > 6 && (pdf.setFontSize(s), pdf.getTextWidth(t)) > sitio) s -= 0.5;
        pdf.text(t, x, y + 12.5);
        pdf.setDrawColor(226, 232, 240); pdf.setLineWidth(0.6);
        pdf.line(x, y + FILA - 1, x + ancho, y + FILA - 1);
      });
      if (hojas.length > 1) {
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(148, 163, 184);
        pdf.text((j + 1) + ' of ' + hojas.length, W - M, H - 16, { align: 'right' });
      }
    });
    return pdf;
  }

  const base64 = async (o, n) => (await hacer(o, n)).output('datauristring').split(',')[1];
  // En el iPhone, la hoja de compartir; si no, a descargas.
  async function bajar(o, n) {
    const pdf = await hacer(o, n);
    return window.BarStockCountExport.entregar([{ blob: pdf.output('blob'), nombre: archivo(o, n) }]);
  }

  window.BarStockGroceriesPdf = { base64, bajar, archivo, reparto };
})();
