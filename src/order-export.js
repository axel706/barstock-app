// ── Exportar una orden: CSV, XLSX, JPG, PDF y LOOP ───────────────────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 7): sacar la orden de un proveedor o la de la
// semana a un archivo (exportLoopCsvFromRows, generateVendorJpgCanvas,
// exportWeeklyOrderPdf…), y el maestro y No Match a CSV. Un tramo seguido
// del bloque. Las usan Sent, el correo de órdenes, place-order y Open
// del teléfono por su nombre.
//
// Carga antes del bloque, como los demás pedazos: sus botones se
// enganchan al final del bloque, mientras carga.
//
// XLSX, html2canvas y jsPDF ya no vienen cargadas de entrada: las pide
// src/librerias.js la primera vez (2026-12-16). Lo que antes era síncrono
// lo sigue siendo cuando ya están (conLib corre en el acto), para que
// quien mira lo que devuelve exportLoopCsvFromRows no cambie.

// Sin librerias.js (una prueba que carga sólo este archivo con su XLSX
// de mentira), se corre como antes.
function conLib(n, fn){
  return window.BarStockLibs ? window.BarStockLibs.con(n, fn) : fn();
}
// "Exported" sólo cuando salió: con la librería todavía en camino, lo
// que devuelve la exportación es una promesa, y la línea de estado decía
// "exported" antes de tiempo (o encima del error si no cargaba). false es
// "no salió" (sin líneas de LOOP, o la librería no llegó).
function hecho(r, aviso){
  if (r && typeof r.then === 'function') return r.then(v => { if (v !== false) setStatus(aviso); return v; });
  if (r !== false) setStatus(aviso);
  return r;
}

function currentVendorFilenameStem(){
  return `vendor_order_${String(activeVendorTab).toLowerCase().replace(/\s+/g,'_')}`;
}
function weeklyOrderDateLabel(){
  return `Week of ${new Date().toLocaleDateString(undefined, {year:'numeric', month:'long', day:'numeric'})}`;
}
function weeklyOrderVendorOrder(){
  return getVendorsWithUnknown();
}


function vendorSoftColor(vendor){
  const map = {
    'LOOP':[219,234,254],
    'SOUTHERN':[226,232,240],
    'BREAKTHRU':[254,243,199],
    'WINE MERCHANT':[243,232,255],
    'UNKNOWN':[229,231,235]
  };
  return map[String(vendor||'').toUpperCase()] || [229,231,235];
}
function getWeeklyOrderSections(){
  const rows = state.master
    .map(r => ({
      vendor: ordenaA(r),
      item: r.item,
      quantity: Math.max(0, parseNum(getEffectiveOrder(r)))
    }))
    .filter(r => r.quantity > 0);

  return weeklyOrderVendorOrder().map(vendor => {
    const items = rows.filter(r => r.vendor === vendor);
    return {
      vendor,
      items,
      total: items.reduce((sum, r) => sum + parseNum(r.quantity), 0)
    };
  }).filter(section => section.items.length > 0);
}
function exportXlsx(filename, rows){
  return conLib('xlsx', () => {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Orders');
  XLSX.writeFile(wb, filename);
  });
}
function exportLoopCsvFromRows(rows, filename='loop_upload.csv'){
  const normalized = rows
    .filter(vaEnCsvDeLoop)
    .map(r => ({ catRefId: String(r.code).trim(), Quantity: Math.max(0, parseNum(r.finalOrder !== undefined ? r.finalOrder : getEffectiveOrder(r))) }))
    .filter(r => r.Quantity > 0);
  if(!normalized.length){
    alert('No LOOP items to export from the current vendor view.');
    return false;
  }
  return conLib('xlsx', () => {
  const ws = XLSX.utils.json_to_sheet(normalized, {header:['catRefId','Quantity']});
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
  return true;
  });
}
function exportCurrentVendorCsv(){
  const rows = getCurrentVendorRows().map(r => ({ITEM:r.item, 'TO ORDER':getEffectiveOrder(r)})).filter(r => parseNum(r['TO ORDER'])>0);
  const tab = activeVendorTab;
  hecho(exportCsv(`${currentVendorFilenameStem()}.csv`, rows), `Vendor CSV exported for ${tab}.`);
}
function exportCurrentVendorXlsx(){
  const rows = getCurrentVendorRows().map(r => ({ITEM:r.item, 'TO ORDER':getEffectiveOrder(r)})).filter(r => parseNum(r['TO ORDER'])>0);
  const tab = activeVendorTab;
  hecho(exportXlsx(`${currentVendorFilenameStem()}.xlsx`, rows), `Vendor XLSX exported for ${tab}.`);
}
// `numero`: el de la orden ya mandada (CT-0257). El Export de una que aún no
// se manda no lo tiene, y entonces no sale nada: ni la etiqueta vacía.
async function generateVendorJpgCanvas(vendor, rows, numero){
  const safeRows = (rows || []).filter(r => parseNum(r.finalOrder !== undefined ? r.finalOrder : getEffectiveOrder(r)) > 0);
  const totalBottles = safeRows.reduce((sum, r) => sum + parseNum(r.finalOrder !== undefined ? r.finalOrder : getEffectiveOrder(r)), 0);
  const editedCount = safeRows.filter(r => supportsManualFinalOrder(r.vendor) && r.orderOverride !== '' && r.orderOverride !== null && r.orderOverride !== undefined).length;
  const temp = document.createElement('div');
  temp.style.position = 'fixed';
  temp.style.left = '-100000px';
  temp.style.top = '0';
  temp.style.width = '1400px';
  temp.style.padding = '24px';
  temp.style.background = '#ffffff';
  temp.style.color = '#0f172a';
  temp.style.fontFamily = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
  temp.innerHTML = `
    <div style="border:1px solid rgba(15,23,42,.10);border-radius:18px;padding:18px;background:#ffffff; box-shadow:0 10px 30px rgba(15,23,42,.08)">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:14px;">
          <div style="display:flex;flex-direction:column;justify-content:center;">
            <div style="font-family:'Manrope',-apple-system,BlinkMacSystemFont,sans-serif;font-size:46px;font-weight:800;letter-spacing:-0.03em;line-height:1;display:inline-flex;align-items:baseline;color:#0f172a;">BarStock<span style="display:inline-flex;width:10px;height:10px;min-width:10px;min-height:10px;border-radius:50%;background:#38bdf8;margin:0 2px 0 1px;align-self:baseline;vertical-align:baseline;"></span><span style="font-size:17px;font-weight:700;color:#64748b;margin-left:7px;letter-spacing:0.08em;text-transform:uppercase;">Pro</span></div>
            <div style="color:#64748b;margin-top:4px;">Vendor Order Export</div>
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:20px;font-weight:800;color:#0f172a;">${escapeHtml(vendor === 'ALL' ? vendorLabel() : vendor)}</div>
          ${numero ? `<div style="font-size:16px;font-weight:700;color:#0f172a;">${escapeHtml(numero)}</div>` : ''}
          <div style="color:#64748b;">${safeRows.length} code${safeRows.length===1?'':'s'} | ${fmt(totalBottles)} bottle${Number(totalBottles)===1?'':'s'} | ${editedCount} edited</div>
        </div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:14px; background:#ffffff;">
        <thead>
          <tr>
            <th style="padding:10px;border-bottom:1px solid rgba(15,23,42,.12);text-align:left;background:#f8fafc;color:#0f172a;">ITEM</th>
            <th style="padding:10px;border-bottom:1px solid rgba(15,23,42,.12);text-align:left;background:#e0f2fe;color:#0f172a;">TO ORDER</th>
          </tr>
        </thead>
        <tbody>
          ${safeRows.map(r => `
            <tr>
              <td style="padding:10px;border-bottom:1px solid rgba(15,23,42,.08);color:#0f172a;">${escapeHtml(r.item)}</td>
              <td style="padding:10px;border-bottom:1px solid rgba(15,23,42,.08);background:#f0f9ff;font-weight:800;color:#0f172a;">${fmt(r.finalOrder !== undefined ? r.finalOrder : getEffectiveOrder(r))}</td>
            </tr>`).join('') || `<tr><td colspan="2" style="padding:10px;color:#64748b;">No items to order.</td></tr>`}
        </tbody>
      </table>
    </div>`;
  if (window.BarStockLibs) await window.BarStockLibs.cargar('canvas');
  document.body.appendChild(temp);
  const canvas = await html2canvas(temp, {backgroundColor:'#ffffff', scale:2, windowWidth:1600, windowHeight:temp.scrollHeight + 100});
  temp.remove();
  return canvas;
}

async function exportVendorJpgFromRows(vendor, rows, filename, numero){
  const canvas = await generateVendorJpgCanvas(vendor, rows, numero);
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/jpeg', 0.95);
  a.download = filename;
  a.click();
}
async function exportCurrentVendorJpg(){
  const rows = getCurrentVendorRows().map(cloneOrderRow);
  await exportVendorJpgFromRows(activeVendorTab, rows, `${currentVendorFilenameStem()}.jpg`);
  setStatus(`Vendor JPG exported for ${activeVendorTab}.`);
}

// El JPG con su aviso si falla: lo llaman el botón de la orden de antes
// (menus.js) y Export del escritorio (desk-orders.js). Estaba escrito sólo
// en el enganche del botón.
function exportarJpgProveedor(){
  return exportCurrentVendorJpg().catch(err=>{alert('Could not export vendor JPG.'); setStatus('Error exporting vendor JPG.');});
}

function exportVendorLoopReady(){
  hecho(exportLoopCsvFromRows(getCurrentVendorRows().map(cloneOrderRow), 'loop_upload.csv'), 'LOOP upload-ready CSV exported from Ordering.');
}

async function exportWeeklyOrderPdf(){
  const sections = getWeeklyOrderSections();
  if(!sections.length){
    alert('No items to include in the weekly order.');
    return;
  }
  if (window.BarStockLibs) await window.BarStockLibs.cargar('pdf');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({orientation:'p', unit:'pt', format:'letter'});
  const left = 40;
  let y = 42;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('Weekly Order', left, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(weeklyOrderDateLabel(), left, y);
  y += 18;

  sections.forEach((section, idx) => {
    const color = vendorSoftColor(section.vendor);
    doc.setFillColor(...color);
    doc.roundedRect(left, y, 532, 24, 6, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15,23,42);
    doc.text(section.vendor, left + 10, y + 16);

    doc.autoTable({
      startY: y + 34,
      head: [['Quantity', 'Item']],
      body: section.items.map(r => [String(r.quantity), r.item]),
      margin: {left, right: 40},
      styles: {font:'helvetica', fontSize:10, textColor:[15,23,42], lineColor:[226,232,240], lineWidth:0.5},
      headStyles: {fillColor: color, textColor:[15,23,42], fontStyle:'bold'},
      bodyStyles: {fillColor:[255,255,255]},
      theme: 'grid'
    });

    y = doc.lastAutoTable.finalY + 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15,23,42);
    doc.text(`Total bottles: ${fmt(section.total)}`, left, y);
    y += 22;

    if(idx < sections.length - 1 && y > 700){
      doc.addPage();
      y = 42;
    }
  });

  doc.save('weekly_order.pdf');
  setStatus('Weekly Order PDF exported.');
}

function exportWeeklyOrderXlsx(){
  const sections = getWeeklyOrderSections();
  if(!sections.length){
    alert('No items to include in the weekly order.');
    return;
  }

  return conLib('xlsx', () => {
  const wb = XLSX.utils.book_new();
  sections.forEach(section => {
    const rows = [
      ['Weekly Order', ''],
      [weeklyOrderDateLabel(), ''],
      ['', ''],
      ['Quantity', 'Item'],
      ...section.items.map(r => [r.quantity, r.item]),
      ['', ''],
      ['Total bottles', section.total]
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{wch:12}, {wch:42}];
    XLSX.utils.book_append_sheet(wb, ws, section.vendor.substring(0,31));
  });

  XLSX.writeFile(wb, 'weekly_order.xlsx');
  setStatus('Weekly Order XLSX exported.');
  });
}

function exportCsv(filename, rows){
  return conLib('xlsx', () => {
  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
  });
}
function exportMaster(){
  const rows = state.master.map(r => ({CODE:r.code, ITEM:r.item, 'ON HAND':r.onHand, SUGGESTED:r.suggested, 'TO ORDER':r.toOrder, VALUE:r.value, 'FINAL ORDER OVERRIDE': r.orderOverride==='' ? '' : r.orderOverride, VENDOR:r.vendor}));
  hecho(exportCsv('crown_master_updated.csv', rows), 'Updated master exported.');
}
function exportNoMatch(){
  const rows = state.noMatches.map(r => ({ITEM:r.rawItem, COUNT:r.count}));
  hecho(exportCsv('no_match_report.csv', rows), 'No Match CSV exported.');
}
