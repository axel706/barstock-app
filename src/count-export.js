(() => {
  if (window.BarStockCountExport) return;

  // ── Exportar un conteo: PDF y Excel (Axel, 2026-12-07) ──────────────
  //
  // "Poder revisitar los conteos pasados y exportar un archivo, PDF o
  // Excel, con el detallado del conteo: con cuántas botellas empezó,
  // cuántas se ordenaron, cuánto se vendió, cuánto se contó y la
  // diferencia, en botellas y en dinero". Sobre la lámina "Count export":
  //   · PDF opción A: el conteo ENTERO, con la cabecera del Cost Report
  //     (pdf-cabecera.js), el resumen, a dónde se fue el dinero y la tabla
  //     de todos los productos;
  //   · Excel: dos hojas, Products (una fila por producto, números como
  //     números) y Summary;
  //   · decisión 1: Ordered y Arrived, las dos. Arrived es lo que el Live
  //     sabía al CERRAR el conteo (live_expected), no se recalcula al
  //     exportar: el archivo dice lo mismo que la pantalla, exportado hoy
  //     o dentro de un mes;
  //   · decisión 2: lo que Toast no vende (sin Sold ni Expected) va en su
  //     bloque al final, con Used = started + arrived − counted y "—" en
  //     la diferencia;
  //   · decisión 3: los conteos de antes del 15 de noviembre (sin Live vs
  //     count guardado) salen con Started, Ordered y Counted y una línea
  //     que lo dice;
  //   · decisión 4: sin el permiso "Money", sin columnas de dinero (la
  //     regla es la de la pantalla, count-report.veDinero). "On the shelf"
  //     sigue en dólares, como en la pantalla: ése sí lo pueden ver.
  //
  // Todo sale del MISMO reporte que pinta la pantalla
  // (BarStockCountReport.reporte): aquí no se calcula nada que la pantalla
  // no diga, sólo se escribe. Nada escribe en la base.

  const CR = () => window.BarStockCountReport;
  const cfg = () => window.BARSTOCK_CONFIG || {};
  const r1 = (n) => Math.round(n * 10) / 10;
  const n1 = (v) => { const x = r1(Number(v) || 0); return Number.isInteger(x) ? String(x) : x.toFixed(1); };
  const fmtUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const TZ = 'America/New_York';
  const dia = (iso, largo) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const md = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: TZ });
    const wd = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: TZ });
    return largo ? `${wd} ${md}, ${d.toLocaleDateString('en-US', { year: 'numeric', timeZone: TZ })}` : `${wd} ${md}`;
  };
  // "2026-11-29" en Nueva York, para el nombre del archivo.
  const isoDia = (iso) => { const d = new Date(iso); return isNaN(d.getTime()) ? 'count' : d.toLocaleDateString('en-CA', { timeZone: TZ }); };
  const dur = (ms) => { const S = window.BarStockCountSession; return S && S.fmtDur ? S.fmtDur(ms) : Math.round((Number(ms) || 0) / 60000) + ' min'; };
  const locacion = () => String(cfg().LOCATION_NAME || '');

  // Las opciones de exportar: UNA lista para el menú del escritorio y la
  // hoja del teléfono.
  const OPCIONES = [
    { k: 'pdf', icon: 'ti-file-type-pdf', label: 'PDF report' },
    { k: 'xlsx', icon: 'ti-file-spreadsheet', label: 'Excel · every product' },
    { k: 'ambos', icon: 'ti-files', label: 'Both' }
  ];

  // Lo usado de verdad: lo que había, más lo que llegó, menos lo contado.
  // Sin lo que había o sin lo contado no se sabe: null, no 0.
  function usado(x) {
    if (x.tenia == null || x.contado == null) return null;
    return r1(Number(x.tenia) + (Number(x.entro) || 0) - Number(x.contado));
  }

  // Las filas del archivo, partidas como dicen las decisiones 2 y 3.
  //   principal: lo que tiene Live (corto, de más, dentro de la regla, no
  //     contado), en el orden de la pantalla;
  //   fuera: lo que Toast no vende (o todo, en un conteo sin ciclo).
  function partes(rep) {
    const conLive = !rep.sinCiclo;
    const filas = (rep.filas || []).map(x => Object.assign({}, x, { usado: usado(x) }));
    return {
      conLive,
      principal: conLive ? filas.filter(x => x.estado !== 'sinLive') : [],
      fuera: filas.filter(x => x.estado === 'sinLive')
    };
  }

  // El porqué, en palabras: el de la pantalla.
  function porQue(x) {
    if (x.estado === 'sinLive') return 'Not sold in Toast';
    if (x.msg && x.msg.txt) return x.msg.txt;
    if (x.estado === 'even') return 'Within the rule';
    return '';
  }

  // Live vs count del resumen, con la regla de Money de la pantalla.
  function liveTxt(rep) {
    const L = rep.resumen && rep.resumen.live;
    if (!L) return null;
    const c = CR().val(L, 'corto'), s = CR().val(L, 'sobra');
    if (c > 0) return '-' + CR().cant(c);
    if (s > 0) return '+' + CR().cant(s);
    return CR().veDinero() ? '$0' : '0 btl';
  }
  const sinHtml = (s) => String(s || '').replace(/<[^>]*>/g, '');

  function nombreBase(rep) {
    const slug = locacion().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'barstock';
    return `count_${slug}_${isoDia(rep.fecha)}`;
  }
  function subtitulo(rep) {
    const R = rep.resumen || {};
    return [rep.fechaAnterior ? `Since the count of ${dia(rep.fechaAnterior)}` : 'First count saved',
      `${R.productos || 0} products`, `counted in ${dur(R.activo)}`,
      rep.reconteos ? `+${rep.reconteos} recount${rep.reconteos === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
  }
  const NOTA_VIEJO = 'This count is from before Nov 15, when the app started saving what Live expected at each close: it has what it started with, what was ordered and what was counted, but no Sold, Expected or difference.';
  const NOTA_CORTO = 'This count closed less than three days after the one before, so Live vs count can\'t be compared for it.';

  // ── Excel ──────────────────────────────────────────────────────────
  // La hoja Products: las columnas y las filas, sin la librería (así se
  // prueba sin ella).
  function hojaProductos(rep) {
    const din = CR().veDinero();
    const P = partes(rep);
    const num = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
    // Las columnas: un conteo sin ciclo sólo tiene Started, Ordered y
    // Counted (decisión 3); sin Money, sin dinero (decisión 4).
    const C = [
      { t: 'Product', f: x => x.item, ancho: 34 },
      { t: 'Vendor', f: x => x.vendor || '', ancho: 16 },
      { t: 'Started', f: x => num(x.tenia), z: '0.0' },
      { t: 'Ordered', f: x => num(x.pedido), z: '0.0' },
      { t: 'Arrived', f: x => num(x.entro), z: '0.0', live: true },
      { t: 'Sold (Toast)', f: x => num(x.vendido), z: '0.0', live: true },
      { t: 'Expected', f: x => num(x.esperado), z: '0.0', live: true },
      { t: 'Counted', f: x => num(x.contado), z: '0.0' },
      { t: 'Used', f: x => num(x.usado), z: '0.0', live: true },
      { t: 'Diff (btl)', f: x => num(x.dif), z: '0.0', live: true },
      { t: 'Unit $', f: x => num(x.precio), z: '$#,##0.00', live: true, dinero: true },
      { t: 'Diff ($)', f: x => num(x.dinero), z: '$#,##0.00', live: true, dinero: true },
      { t: 'Why', f: x => (P.conLive ? porQue(x) : ''), ancho: 60, live: true }
    ].filter(c => (P.conLive || !c.live) && (din || !c.dinero));
    const filas = P.principal.concat(P.fuera);
    const aoa = [C.map(c => c.t)].concat(filas.map(x => C.map(c => { const v = c.f(x); return v == null ? '' : v; })));
    return { C, aoa, din };
  }

  function excel(rep) {
    const X = window.XLSX;
    if (!X || !X.utils) throw new Error('The Excel library did not load. Reload the app and try again.');
    const { C, aoa, din } = hojaProductos(rep);
    const ws = X.utils.aoa_to_sheet(aoa);
    ws['!cols'] = C.map(c => ({ wch: c.ancho || 12 }));
    // El formato de los números: siguen siendo números (se suman y se
    // ordenan), sólo cambia cómo se ven.
    for (let r = 1; r < aoa.length; r++) C.forEach((c, i) => {
      const cel = ws[X.utils.encode_cell({ r, c: i })];
      if (cel && c.z && cel.t === 'n') cel.z = c.z;
    });
    ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, aoa.length - 1), c: C.length - 1 } }) };

    const R = rep.resumen || {};
    const cas = din ? rep.cascada : rep.cascadaB;
    const S = [
      ['Location', locacion()],
      ['Weekly count', dia(rep.fecha, true)],
      ['', subtitulo(rep)],
      [],
      ['Bottles', num(R.botellas)],
      ['On the shelf', num(R.valor)],
      ['Live vs count', liveTxt(rep) || '—'],
      ['Short', R.cortos || 0, din ? num(rep.dineroCorto) : num(rep.botCorto)],
      ['More', R.mas || 0, din ? num(rep.dineroMas) : num(rep.botMas)],
      ['Look like counting mistakes', R.revisar || 0]
    ];
    if (rep.sinCiclo) S.push([], [NOTA_VIEJO]);
    else if (rep.cicloCorto) S.push([], [NOTA_CORTO]);
    else S.push([], ['', sinHtml(CR().frase(rep))]);
    if (cas) {
      S.push([], [din ? 'Where the money went' : 'Where the bottles went'],
        ['Last count', num(cas.antesTodo != null ? cas.antesTodo : cas.antes)],
        ['Came in', num((cas.entro || 0) + (cas.entroResto || 0))],
        ['Sold in Toast', num(cas.vendido)],
        ['Expected', num(cas.esperado)],
        ['Counted', num(cas.contadoTodo)],
        ['', sinHtml(CR().fraseCascada(cas))]);
    }
    const ws2 = X.utils.aoa_to_sheet(S);
    ws2['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 14 }];
    // Cada cifra con su formato: dinero en dólares, botellas con un
    // decimal, cuántos productos sin decimales. Short y More llevan
    // cuántos (columna B) y cuánto (columna C).
    const CASCADA = ['Last count', 'Came in', 'Sold in Toast', 'Expected', 'Counted'];
    const formato = (k, c) => {
      if (k === 'On the shelf') return '$#,##0';
      if (k === 'Short' || k === 'More') return c === 1 ? '0' : (din ? '$#,##0' : '0.0');
      if (CASCADA.includes(k)) return din ? '$#,##0' : '0.0';
      if (k === 'Bottles') return '0.0';
      return '0';
    };
    S.forEach((fila, r) => {
      for (let c = 1; c < fila.length; c++) {
        const cel = ws2[X.utils.encode_cell({ r, c })];
        if (cel && cel.t === 'n') cel.z = formato(fila[0], c);
      }
    });
    const wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, ws, 'Products');
    X.utils.book_append_sheet(wb, ws2, 'Summary');
    const datos = X.write(wb, { bookType: 'xlsx', type: 'array' });
    return { nombre: nombreBase(rep) + '.xlsx', blob: new Blob([datos], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filas: aoa };
  }

  // ── PDF (opción A) ─────────────────────────────────────────────────
  // jsPDF con la letra de siempre sólo dibuja lo de Windows-1252: las
  // flechas y el menos de verdad salían como basura (el Cost Report ya lo
  // dice: "sin caracteres Unicode"). Lo que se escribe pasa por aquí.
  const pdfTxt = (s) => String(s == null ? '' : s)
    .replace(/→/g, '->').replace(/[−–]/g, '-').replace(/≈/g, '~').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[^\x00-\xff·›‹•€]/g, '');
  const fBtl = (v) => (v == null ? '-' : n1(v));
  const fDif = (v) => (v == null ? '-' : (v > 0 ? '+' : v < 0 ? '-' : '') + n1(Math.abs(v)));
  const fUsd = (v) => (v == null ? '-' : (v > 0 ? '+' : v < 0 ? '-' : '') + fmtUsd.format(Math.abs(v)));

  function pdf(rep) {
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('The PDF library did not load. Reload the app and try again.');
    if (!window.BarStockPdfCabecera) throw new Error('A piece of the app did not load. Reload the app and try again.');
    const din = CR().veDinero();
    const P = partes(rep);
    const R = rep.resumen || {};
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter' });
    if (typeof doc.autoTable !== 'function') throw new Error('The PDF table library did not load. Reload the app and try again.');
    const pageW = doc.internal.pageSize.getWidth(), pageH = doc.internal.pageSize.getHeight();
    const margin = 40, ancho = pageW - margin * 2;
    const loc = locacion();
    let y = window.BarStockPdfCabecera.dibujar(doc, { location: loc, titulo: 'WEEKLY COUNT', pastilla: pdfTxt(dia(rep.fecha, true)), margin, y: margin + 10 });
    y -= 10;

    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(15, 23, 42);
    doc.text(pdfTxt('Weekly count · ' + dia(rep.fecha, true)), margin, y);
    y += 15;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(100, 116, 139);
    doc.text(pdfTxt(subtitulo(rep)), margin, y);
    y += 16;

    // Las cuatro cifras.
    const L = liveTxt(rep);
    const cifras = [
      ['ON THE SHELF', fmtUsd.format(R.valor || 0)],
      ['BOTTLES', n1(R.botellas)],
      ['LIVE VS COUNT', L || '-'],
      ['OFF', P.conLive && !rep.cicloCorto ? `${R.cortos || 0} short · ${R.mas || 0} more` : '-']
    ];
    const cw = (ancho - 3 * 8) / 4;
    cifras.forEach(([k, v], i) => {
      const x = margin + i * (cw + 8);
      doc.setFillColor(241, 245, 249); doc.roundedRect(x, y, cw, 44, 6, 6, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(100, 116, 139);
      doc.text(k, x + 10, y + 14);
      const corto = i === 2 && L && L[0] === '-';
      doc.setFontSize(14); doc.setTextColor(corto ? 180 : 15, corto ? 83 : 23, corto ? 9 : 42);
      doc.text(pdfTxt(v), x + 10, y + 33);
    });
    y += 58;

    // La frase del resumen (la de la pantalla), o la nota del conteo viejo.
    const parrafo = (t, color) => {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor.apply(doc, color || [51, 65, 85]);
      const ls = doc.splitTextToSize(pdfTxt(t), ancho);
      doc.text(ls, margin, y);
      y += ls.length * 11 + 8;
    };
    if (rep.sinCiclo) parrafo(NOTA_VIEJO, [180, 83, 9]);
    else if (rep.cicloCorto) parrafo(NOTA_CORTO, [180, 83, 9]);
    else parrafo(sinHtml(CR().frase(rep)));

    const TS = { font: 'helvetica', fontSize: 8, textColor: [15, 23, 42], cellPadding: { top: 4, right: 6, bottom: 4, left: 6 }, valign: 'middle', lineWidth: 0 };
    const TH = { fillColor: [224, 242, 254], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 7.5 };
    const titulo = (t) => {
      if (y > pageH - 120) { doc.addPage(); y = margin + 10; }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(15, 23, 42);
      doc.text(pdfTxt(t), margin, y + 4);
      y += 12;
    };

    // A dónde se fue el dinero: las cinco barras de la pantalla, en números.
    const cas = din ? rep.cascada : rep.cascadaB;
    if (cas) {
      const f = din ? (v) => fmtUsd.format(v || 0) : (v) => n1(v) + ' btl';
      titulo(din ? 'Where the money went' : 'Where the bottles went');
      doc.autoTable({
        startY: y, margin: { left: margin, right: margin }, theme: 'plain', styles: Object.assign({}, TS, { halign: 'center' }), headStyles: TH,
        head: [['Last count', 'Came in', 'Sold in Toast', 'Expected', 'Counted']],
        body: [[f(cas.antesTodo != null ? cas.antesTodo : cas.antes), '+' + f((cas.entro || 0) + (cas.entroResto || 0)), '-' + f(cas.vendido), f(cas.esperado), f(cas.contadoTodo)]]
      });
      y = doc.lastAutoTable.finalY + 8;
      parrafo(sinHtml(CR().fraseCascada(cas)), [100, 116, 139]);
    }

    // Una tabla de productos: cada producto con su porqué en un renglón
    // de debajo, del ancho de la tabla (la franja de la pantalla), y el
    // sombreado alterno por PRODUCTO, no por renglón.
    const tabla = (cols, filas, porque) => {
      const body = [];
      filas.forEach((x, i) => {
        const fill = i % 2 ? [248, 250, 253] : [255, 255, 255];
        body.push(cols.map(c => ({ content: pdfTxt(c.f(x)), styles: Object.assign({ fillColor: fill, halign: c.izq ? 'left' : 'right' }, c.estilo ? c.estilo(x) : {}) })));
        const w = porque ? porque(x) : '';
        if (w) body.push([{ content: pdfTxt(w), colSpan: cols.length, styles: { fillColor: fill, fontSize: 7, fontStyle: 'italic', textColor: x.msg && x.msg.tono === 'ro' ? [185, 28, 28] : [100, 116, 139], cellPadding: { top: 0, right: 6, bottom: 4, left: 12 } } }]);
      });
      doc.autoTable({
        startY: y, margin: { left: margin, right: margin, top: margin, bottom: 36 }, theme: 'plain', styles: TS, headStyles: TH,
        head: [cols.map(c => ({ content: c.t, styles: { halign: c.izq ? 'left' : 'right' } }))], body,
        columnStyles: cols.reduce((o, c, i) => { if (c.w) o[i] = { cellWidth: c.w }; return o; }, {})
      });
      y = doc.lastAutoTable.finalY + 18;
    };
    const color = (x) => ({ textColor: x.estado === 'sinContar' || (x.msg && x.msg.tono === 'ro') ? [185, 28, 28] : x.estado === 'corto' ? [180, 83, 9] : x.estado === 'mas' ? [21, 128, 61] : [15, 23, 42], fontStyle: 'bold' });

    if (P.conLive) {
      if (P.principal.length) {
        titulo('Every product Toast sells · ' + P.principal.length);
        const cols = [
          { t: 'Product', f: x => x.item, izq: true },
          { t: 'Started', f: x => fBtl(x.tenia), w: 44 },
          { t: 'Ordered', f: x => fBtl(x.pedido), w: 44 },
          { t: 'Arrived', f: x => fBtl(x.entro), w: 44 },
          { t: 'Sold', f: x => fBtl(x.vendido), w: 40 },
          { t: 'Expected', f: x => fBtl(x.esperado), w: 48 },
          { t: 'Counted', f: x => (x.estado === 'sinContar' ? 'not counted' : fBtl(x.contado)), w: 48 },
          { t: 'Diff', f: x => (x.estado === 'sinContar' ? '-' : fDif(x.dif)), w: 40, estilo: color }
        ];
        if (din) cols.push({ t: '$', f: x => (x.dinero ? fUsd(x.dinero) : '-'), w: 50, estilo: color });
        tabla(cols, P.principal, (x) => (x.msg && x.msg.txt) || '');
      }
      if (P.fuera.length) {
        titulo('Not sold in Toast · ' + P.fuera.length + ' · no Live to compare');
        tabla([
          { t: 'Product', f: x => x.item, izq: true },
          { t: 'Started', f: x => fBtl(x.tenia), w: 50 },
          { t: 'Ordered', f: x => fBtl(x.pedido), w: 50 },
          { t: 'Arrived', f: x => fBtl(x.entro), w: 50 },
          { t: 'Counted', f: x => fBtl(x.contado), w: 50 },
          { t: 'Used', f: x => fBtl(x.usado), w: 50 },
          { t: 'Diff', f: () => '-', w: 40 }
        ], P.fuera);
      }
    } else if (P.fuera.length) {
      titulo('Every product · ' + P.fuera.length);
      tabla([
        { t: 'Product', f: x => x.item, izq: true },
        { t: 'Started', f: x => fBtl(x.tenia), w: 70 },
        { t: 'Ordered', f: x => fBtl(x.pedido), w: 70 },
        { t: 'Counted', f: x => fBtl(x.contado), w: 70 }
      ], P.fuera);
    }

    // El pie de cada página, como el Cost Report.
    const total = doc.getNumberOfPages();
    for (let pg = 1; pg <= total; pg++) {
      doc.setPage(pg);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(148, 163, 184);
      doc.text(pdfTxt(loc + ' · Weekly count ' + dia(rep.fecha)), margin, pageH - 20);
      doc.text(`Page ${pg} of ${total}`, pageW - margin, pageH - 20, { align: 'right' });
    }
    return { nombre: nombreBase(rep) + '.pdf', blob: doc.output('blob'), paginas: total };
  }

  // ── Entregar ──────────────────────────────────────────────────────
  // En el teléfono, la hoja de compartir del iPhone (Archivos, correo,
  // WhatsApp); si no la hay, o en el escritorio, la descarga de siempre.
  function bajar(a) {
    const url = URL.createObjectURL(a.blob);
    const el = document.createElement('a');
    el.href = url; el.download = a.nombre;
    document.body.appendChild(el); el.click(); el.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function entregar(archivos) {
    const tel = document.body && document.body.classList.contains('m-shell');
    if (tel && typeof File === 'function' && navigator.canShare) {
      const files = archivos.map(a => new File([a.blob], a.nombre, { type: a.blob.type }));
      if (navigator.canShare({ files })) {
        try { await navigator.share({ files }); return 'compartido'; }
        catch (e) { if (e && e.name === 'AbortError') return 'cancelado'; }
      }
    }
    // Dos descargas seguidas: con un respiro, o el navegador se queda la
    // segunda.
    archivos.forEach((a, i) => setTimeout(() => bajar(a), i * 400));
    return 'descargado';
  }

  // que: 'pdf' | 'xlsx' | 'ambos'. Se arma TODO antes de entregar: si un
  // archivo falla no sale ninguno, y el error dice cuál.
  async function exportar(rep, que) {
    if (!rep) throw new Error('Open a count first.');
    // Las librerías ya no vienen cargadas (src/librerias.js): se piden
    // aquí. preparar() las empezó a pedir al abrir el menú de exportar,
    // así que lo normal es que ya estén y la hoja de compartir del iPhone
    // reciba el toque todavía fresco.
    const L = window.BarStockLibs;
    if (L) {
      if (que === 'pdf' || que === 'ambos') await L.cargar('pdf');
      if (que === 'xlsx' || que === 'ambos') await L.cargar('xlsx');
    }
    const archivos = [];
    if (que === 'pdf' || que === 'ambos') archivos.push(pdf(rep));
    if (que === 'xlsx' || que === 'ambos') archivos.push(excel(rep));
    if (!archivos.length) throw new Error('Nothing to export.');
    return entregar(archivos);
  }

  // Al abrir el menú de exportar (teléfono y escritorio): las dos
  // librerías se empiezan a pedir mientras se elige.
  function preparar() {
    const L = window.BarStockLibs;
    if (L) { L.preparar('pdf'); L.preparar('xlsx'); }
  }

  window.BarStockCountExport = { OPCIONES, exportar, preparar, entregar, pdf, excel, hojaProductos, partes, usado, porQue, nombreBase, pdfTxt };
})();
