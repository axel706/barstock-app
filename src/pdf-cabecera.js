(() => {
  if (window.BarStockPdfCabecera) return;

  // ── La cabecera de los PDF de BarStock ──────────────────────────────
  //
  // La franja azul marino con "BarStock·PRO", la locación en su pastilla,
  // el título a la derecha con la suya y la raya azul debajo. Nació en el
  // Cost Report (cost-report.js) y salió aquí cuando el reporte de un
  // conteo exportado la pidió igual (Axel, 2026-12-07, PDF opción A: "con
  // la cabecera del Cost Report"). UNA para los dos: copiada, se toca una
  // y dejan de decir lo mismo (CLAUDE.md, fallo 1).
  //
  // o = { location, titulo, pastilla, margin, y }. Devuelve la y donde
  // empieza el contenido (28 pt bajo la raya, lo que dejaba el Cost
  // Report).
  function dibujar(pdf, o) {
    const pageW = pdf.internal.pageSize.getWidth();
    const margin = o.margin;
    const location = String(o.location || '');
    let y = o.y;

    const hdrH = y + 42;
    pdf.setFillColor(15, 23, 42);
    pdf.rect(0, 0, pageW, hdrH, 'F');

    // Logo — BarStock
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(22); pdf.setTextColor(248, 250, 252);
    pdf.text('BarStock', margin, y + 16);
    const barstockW = pdf.getTextWidth('BarStock');
    // Punto circular azul
    pdf.setFillColor(56, 189, 248);
    pdf.circle(margin + barstockW + 3.5, y + 13.5, 2.6, 'F');
    // PRO
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8); pdf.setTextColor(100, 116, 139);
    pdf.text('PRO', margin + barstockW + 9, y + 16);
    // Location — pill azul
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8);
    const locW = pdf.getTextWidth(location.toUpperCase()) + 16;
    pdf.setFillColor(56, 189, 248);
    pdf.roundedRect(margin, y + 20, locW, 14, 7, 7, 'F');
    pdf.setTextColor(15, 23, 42);
    pdf.text(location.toUpperCase(), margin + locW / 2, y + 30, { align: 'center' });

    // Derecha — titulo + capsula
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(248, 250, 252);
    pdf.text(o.titulo, pageW - margin, y + 14, { align: 'right' });

    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8);
    const periodW = pdf.getTextWidth(o.pastilla) + 16;
    pdf.setFillColor(56, 189, 248);
    pdf.roundedRect(pageW - margin - periodW, y + 20, periodW, 14, 7, 7, 'F');
    pdf.setTextColor(15, 23, 42);
    pdf.text(o.pastilla, pageW - margin - periodW / 2, y + 30, { align: 'center' });

    y = hdrH;
    // Linea azul de acento — full width
    pdf.setFillColor(56, 189, 248);
    pdf.rect(0, y, pageW, 3, 'F');
    return y + 28;
  }

  window.BarStockPdfCabecera = { dibujar };
})();
