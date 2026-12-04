// ── Escanear una factura para sacar precios (Scan Price Invoice) ─────
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 7). El OCR de una foto de factura, leer sus
// renglones, emparejarlos con el inventario y aplicar los precios, con
// sus dos ventanas (la del escaneo y la de enlazar un renglón a mano), y
// los alias de precio que recuerda. Es un tramo seguido del bloque.
//
// El escritorio nuevo ya no lo ofrece (Axel lo quitó del panel de
// Inventory: los precios vienen de MarginEdge), pero sus botones siguen
// en el index y se enganchan al final del bloque grande, mientras carga:
// por eso este archivo va ANTES del bloque, como los demás pedazos. Usa
// scoreMatch y bestMatch (src/name-match.js, que carga antes; también los
// usan el import y No Match), sólo cuando se le llama.

function cleanInvoiceCode(raw){
  return String(raw||'').toUpperCase().replace(/[OQ]/g,'0').replace(/[IL]/g,'1').replace(/[^A-Z0-9]/g,'').trim();
}
function normalizeOcrText(raw){
  return String(raw||'')
    .replace(/\r/g,'\n')
    .replace(/[“”]/g,'"')
    .replace(/[‘’]/g,"'")
    .replace(/[—–]/g,'-')
    .replace(/[¦]/g,'|')
    .replace(/\u00A0/g,' ')
    .replace(/[ \t]+/g,' ')
    .replace(/\n{2,}/g,'\n');
}
function looksLikeTableHeader(line){
  const u = String(line||'').toUpperCase();
  return /PLCB\s+ITEM|ITEM\s+CODE|DESCRIPTION|SPECIAL ORDER INVOICE|PICKUP STORE|CUSTOMER NUMBER|INVOICE NUMBER|INVOICE DATE|ORDER NUMBER|ORDER DATE|VENDOR NUMBER|CUSTOMER PO|SHIP DATE|PAYMENT METHOD|DELIVERY METHOD|SPECIAL INSTRUCTIONS|TOTAL BASE PRICE|TOTAL UNITS|NOTES/.test(u);
}
function looksLikeDescriptionLine(line){
  const s = String(line||'').trim();
  if(!/[A-Za-z]{3,}/.test(s)) return false;
  if(looksLikeTableHeader(s)) return false;
  return true;
}
function moneyishValue(token){
  let t = String(token||'').toUpperCase().replace(/[,]/g,'').trim();
  if(!t) return null;
  if(t.startsWith('$')) t = t.slice(1);
  else if(t.startsWith('S')) t = t.slice(1);
  t = t.replace(/[OQ]/g,'0').replace(/[IL]/g,'1').replace(/B/g,'8').replace(/Z/g,'2').replace(/S/g,'5');
  t = t.replace(/[^0-9.]/g,'');
  if(!t) return null;
  if((t.match(/\./g)||[]).length > 1){
    const parts = t.split('.');
    t = parts.shift() + '.' + parts.join('');
  }
  if(!t.includes('.') && t.length > 2){
    t = t.slice(0, -2) + '.' + t.slice(-2);
  }
  const n = Number(t);
  if(!Number.isFinite(n) || n <= 0 || n > 9999) return null;
  return n;
}
function extractMoneyishTokens(text){
  const out = [];
  const rx = /[$S]?[0-9OQILSBZ\.]{3,12}/gi;
  let m;
  while((m = rx.exec(String(text||'')))){
    const value = moneyishValue(m[0]);
    if(value !== null) out.push({raw:m[0], value, start:m.index, end:m.index + m[0].length});
  }
  return out;
}
function extractTailQuantity(text){
  const s = String(text||'').replace(/[\|\]\[]/g,' ');
  const matches = [...s.matchAll(/\b(\d{1,4}(?:\.\d+)?)\b/g)];
  if(!matches.length) return null;
  for(let i=matches.length-1;i>=0;i--){
    const token = matches[i][1];
    if(/\.\d{2}$/.test(token)) continue;
    const n = Number(token);
    if(Number.isFinite(n) && n > 0 && n < 10000) return n;
  }
  const n = Number(matches[matches.length-1][1]);
  return Number.isFinite(n) ? n : null;
}
function rowChunkLooksComplete(lines){
  return extractMoneyishTokens((lines||[]).join(' ')).length >= 4;
}
function parseInvoiceRowChunk(lines, vendor){
  const chunk = (lines||[]).join(' ').replace(/\s+/g,' ').trim();
  if(!chunk) return null;
  const codeMatch = chunk.match(/([0OQIL\d]{6,12})/);
  if(!codeMatch) return null;
  const code = cleanInvoiceCode(codeMatch[1]);
  const codeIndex = chunk.indexOf(codeMatch[1]);
  let rest = `${chunk.slice(0, codeIndex)} ${chunk.slice(codeIndex + codeMatch[1].length)}`.replace(/\s+/g,' ').trim();
  rest = rest.replace(/^\s*\d+\s*[_|.\-]*\s*/, '').trim();
  if(!rest) return null;

  const moneyTokens = extractMoneyishTokens(rest);
  if(!moneyTokens.length) return null;
  const lastMoney = moneyTokens[moneyTokens.length - 1];
  const qtyAfter = extractTailQuantity(rest.slice(lastMoney.end));
  let qty = qtyAfter;
  let price = qtyAfter !== null ? lastMoney.value : (moneyTokens.length >= 2 ? moneyTokens[moneyTokens.length - 2].value : lastMoney.value);
  if(qtyAfter === null){
    qty = extractTailQuantity(rest.slice(0, lastMoney.start));
  }

  let description = rest.slice(0, moneyTokens[0].start)
    .replace(/[\[\]|_]+/g, ' ')
    .replace(/^\s*\d+\s*/, '')
    .replace(/\b(?:EACH|EA|GACH|CACH|UOM|VOL|YOM|MT|ML|M1|L|T5L|790|7A\)|7\?\?|AE|A)\b/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  description = description.replace(/^[-|]+|[-|]+$/g, '').trim();
  description = description.replace(/\b(?:750|700|70|1\.5|1\.75|4\.5|T5|15)\s*(?:ML|M1|L)?\b\s*$/i, '').trim();

  if(!description){
    description = code;
  }
  if(!price || !Number.isFinite(price)) return null;

  const baseRow = {
    code,
    description,
    price: Math.round(price * 100) / 100,
    qty: Number.isFinite(qty) ? qty : null,
    vendor: String(vendor||'UNKNOWN').toUpperCase()
  };
  const resolved = findInvoicePriceMatch(baseRow);
  return {...baseRow, ...resolved};
}
function rememberPriceAlias(row, masterIndex){
  if(!row || !Number.isFinite(masterIndex) || !state.master[masterIndex]) return;
  const itemNorm = state.master[masterIndex].itemNorm;
  const codeNorm = cleanInvoiceCode(row.code);
  const descNorm = normalizeName(row.description);
  if(codeNorm) priceAliases.byCode[codeNorm] = itemNorm;
  if(descNorm) priceAliases.byDesc[descNorm] = itemNorm;
  savePriceAliases();
}
function findMasterIndexByItemNorm(itemNorm, vendorHint=''){
  if(!itemNorm) return -1;
  const vendor = String(vendorHint||'').toUpperCase();
  let idx = state.master.findIndex(r => r.itemNorm === itemNorm && (!vendor || vendor==='UNKNOWN' || r.vendor === vendor));
  if(idx !== -1) return idx;
  return state.master.findIndex(r => r.itemNorm === itemNorm);
}
function findInvoicePriceMatch(row){
  const vendorHint = String(row.vendor || '').toUpperCase();
  const codeNorm = cleanInvoiceCode(row.code);
  const descNorm = normalizeName(row.description);
  const candidates = state.master.map((item, idx) => ({item, idx})).filter(({item}) => !vendorHint || vendorHint==='UNKNOWN' || item.vendor === vendorHint);

  const aliasCodeNorm = codeNorm && priceAliases.byCode[codeNorm];
  if(aliasCodeNorm){
    const idx = findMasterIndexByItemNorm(aliasCodeNorm, vendorHint);
    if(idx !== -1) return {matchIndex: idx, status: 'matched', source: 'saved link'};
  }
  const aliasDescNorm = descNorm && priceAliases.byDesc[descNorm];
  if(aliasDescNorm){
    const idx = findMasterIndexByItemNorm(aliasDescNorm, vendorHint);
    if(idx !== -1) return {matchIndex: idx, status: 'matched', source: 'saved link'};
  }

  if(codeNorm){
    const codeMatches = candidates.filter(({item}) => cleanInvoiceCode(item.code) === codeNorm);
    if(codeMatches.length === 1) return {matchIndex: codeMatches[0].idx, status: 'matched', source: 'code'};
  }

  if(descNorm){
    const exactDesc = candidates.filter(({item}) => item.itemNorm === descNorm);
    if(exactDesc.length === 1) return {matchIndex: exactDesc[0].idx, status: 'matched', source: 'description'};
  }

  let best = null;
  let bestScore = 0;
  candidates.forEach(({item, idx}) => {
    const score = scoreMatch(descNorm || row.description || '', item.item);
    if(score > bestScore){
      best = idx;
      bestScore = score;
    }
  });
  if(best !== null && bestScore >= 0.78) return {matchIndex: best, status: 'matched', source: `name ${Math.round(bestScore*100)}%`, score: bestScore};
  if(best !== null && bestScore >= 0.42) return {matchIndex: best, status: 'review', source: `suggested ${Math.round(bestScore*100)}%`, score: bestScore};
  return {matchIndex: -1, status: 'unmatched', source: 'no auto match'};
}
function extractInvoiceRowsFromText(text, vendor){
  const source = normalizeOcrText(text);
  const lines = source.split('\n').map(s => s.trim()).filter(Boolean);
  const rows = [];
  const codeRe = /([0OQIL\d]{6,12})/;
  let inTable = false;
  let sawCode = false;
  let current = null;
  let carry = [];

  function flushCurrent(){
    if(current && current.length){
      const parsed = parseInvoiceRowChunk(current, vendor);
      if(parsed) rows.push(parsed);
    }
    current = null;
  }

  for(const lineRaw of lines){
    const line = lineRaw.replace(/\s+/g,' ').trim();
    if(!line) continue;
    if(/Total Units:|Total Base Price:|Notes:/i.test(line)) break;
    const hasCode = codeRe.test(line);
    if(!inTable){
      if(/PLCB\s+Item|Item\s+Code|Line\}|Description/i.test(line) || hasCode){
        inTable = true;
        carry = [];
      }else{
        continue;
      }
    }
    if(looksLikeTableHeader(line)) continue;
    if(hasCode){
      sawCode = true;
      flushCurrent();
      current = [...carry.slice(-2), line];
      carry = [];
      continue;
    }
    if(!sawCode) continue;

    if(current && rowChunkLooksComplete(current) && looksLikeDescriptionLine(line)){
      carry.push(line);
      carry = carry.slice(-2);
      continue;
    }
    if(current){
      current.push(line);
    }else if(looksLikeDescriptionLine(line)){
      carry.push(line);
      carry = carry.slice(-2);
    }
  }
  flushCurrent();

  const deduped = [];
  const seen = new Set();
  rows.forEach(row => {
    const key = `${row.code}|${row.price}|${normalizeName(row.description)}`;
    if(seen.has(key)) return;
    seen.add(key);
    deduped.push(row);
  });
  return deduped;
}
function scoreInvoiceScanResult(text, vendor){
  const rows = extractInvoiceRowsFromText(text, vendor);
  const auto = rows.filter(r => Number.isFinite(r.matchIndex) && r.matchIndex >= 0).length;
  const prices = rows.filter(r => parseNum(r.price) > 0).length;
  const codeHits = (String(text||'').match(/[0OQIL\d]{6,12}/g) || []).length;
  return {rows, score: rows.length * 100 + auto * 25 + prices * 10 + codeHits};
}
async function loadImageFromFile(file){
  const url = URL.createObjectURL(file);
  try{
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }finally{
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
function buildScaledCanvas(img, scale=2){
  const maxWidth = 2400;
  const targetWidth = Math.min(Math.round(img.width * scale), maxWidth);
  const ratio = targetWidth / img.width;
  const w = targetWidth;
  const h = Math.round(img.height * ratio);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,w,h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}
function applyInvoiceCanvasMode(canvas, mode){
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = image.data;
  for(let i=0;i<d.length;i+=4){
    const gray = Math.round(d[i] * 0.299 + d[i+1] * 0.587 + d[i+2] * 0.114);
    let v = gray;
    if(mode === 'contrast'){
      v = gray > 172 ? 255 : gray < 110 ? 0 : Math.max(0, Math.min(255, (gray - 128) * 1.8 + 128));
    }else if(mode === 'bw'){
      v = gray > 165 ? 255 : 0;
    }
    d[i] = d[i+1] = d[i+2] = v;
    d[i+3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
async function canvasToBlob(canvas){
  return await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}
async function buildInvoiceOcrSources(file){
  const img = await loadImageFromFile(file);
  const original = buildScaledCanvas(img, 2);
  const contrast = applyInvoiceCanvasMode(buildScaledCanvas(img, 2.2), 'contrast');
  const bw = applyInvoiceCanvasMode(buildScaledCanvas(img, 2.2), 'bw');
  return [
    {label:'enhanced scan', image: await canvasToBlob(contrast), psm: 4},
    {label:'table scan', image: await canvasToBlob(bw), psm: 4},
    {label:'original scan', image: await canvasToBlob(original), psm: 6}
  ];
}
function invoiceStatusLabel(row){

  if(row.status === 'matched') return {label: 'AUTO MATCH', cls: 'status-ok'};
  if(row.status === 'manual') return {label: 'LINKED', cls: 'status-manual'};
  if(row.status === 'review') return {label: 'REVIEW', cls: 'status-review'};
  return {label: 'NO MATCH', cls: 'status-none'};
}
function renderInvoicePreview(){
  const tbody = document.getElementById('invoicePreviewBody');
  if(!pendingInvoiceScan || !Array.isArray(pendingInvoiceScan.rows) || !pendingInvoiceScan.rows.length){
    document.getElementById('invoiceRowsMetric').textContent = '0';
    document.getElementById('invoiceMatchedMetric').textContent = '0';
    document.getElementById('invoiceReviewMetric').textContent = '0';
    document.getElementById('invoiceUpdateMetric').textContent = '0';
    tbody.innerHTML = `<tr><td colspan="7" class="muted">No invoice scanned yet.</td></tr>`;
    return;
  }
  const rows = pendingInvoiceScan.rows;
  const ready = rows.filter(r => Number.isFinite(r.matchIndex) && r.matchIndex >= 0).length;
  const review = rows.filter(r => r.status === 'review' || r.status === 'unmatched').length;
  const updates = rows.filter(r => Number.isFinite(r.matchIndex) && r.matchIndex >= 0 && parseNum(r.price) > 0).length;
  document.getElementById('invoiceRowsMetric').textContent = String(rows.length);
  document.getElementById('invoiceMatchedMetric').textContent = String(ready);
  document.getElementById('invoiceReviewMetric').textContent = String(review);
  document.getElementById('invoiceUpdateMetric').textContent = String(updates);
  tbody.innerHTML = rows.map((row, idx) => {
    const matched = Number.isFinite(row.matchIndex) && row.matchIndex >= 0 ? state.master[row.matchIndex] : null;
    const statusInfo = invoiceStatusLabel(row);
    const matchedName = matched ? `${escapeHtml(matched.item)} ${badge(matched.vendor)}` : `<span class="muted">No product linked</span>`;
    const currentValue = matched ? fmtMoney(matched.value) : '—';
    const actionLabel = matched ? 'Re-link' : 'Link Product';
    return `<tr>
      <td>${escapeHtml(row.code || '—')}</td>
      <td>${escapeHtml(row.description)}</td>
      <td class="price-cell">${fmtMoney(row.price)}</td>
      <td>${matchedName}</td>
      <td class="value-cell">${currentValue}</td>
      <td><span class="status-badge ${statusInfo.cls}">${statusInfo.label}</span></td>
      <td><div class="scan-actions"><button onclick="openInvoiceLinkModal(${idx})">${actionLabel}</button></div></td>
    </tr>`;
  }).join('');
}

async function runInvoiceScan(){
  if(!currentInvoiceImageFile){
    alert('Choose an invoice image first.');
    return;
  }
  if(typeof Tesseract === 'undefined'){
    alert('OCR library did not load. Reopen the app with an internet connection and try again.');
    return;
  }
  const vendor = document.getElementById('invoiceVendorSelect').value || 'UNKNOWN';
  const statusEl = document.getElementById('invoiceScanStatus');
  const runBtn = document.getElementById('runInvoiceScanBtn');
  const rawTextEl = document.getElementById('invoiceRawText');
  statusEl.textContent = 'Preparing invoice image...';
  runBtn.disabled = true;
  pendingInvoiceScan = null;
  renderInvoicePreview();
  try{
    const sources = await buildInvoiceOcrSources(currentInvoiceImageFile);
    let best = {score:-1, rows:[], text:'', label:''};
    for(let i=0;i<sources.length;i++){
      const source = sources[i];
      statusEl.textContent = `Scanning ${source.label} (${i+1}/${sources.length})...`;
      const result = await Tesseract.recognize(source.image, 'eng', {
        logger: m => {
          if(m && m.status){
            const pct = typeof m.progress === 'number' ? ` ${Math.round(m.progress*100)}%` : '';
            statusEl.textContent = `Scanning ${source.label} (${i+1}/${sources.length}) | ${m.status}${pct}`;
          }
        },
        tessedit_pageseg_mode: source.psm,
        preserve_interword_spaces: '1'
      });
      const text = result?.data?.text || '';
      const scored = scoreInvoiceScanResult(text, vendor);
      if(scored.score > best.score){
        best = {...scored, text, label: source.label};
      }
    }

    rawTextEl.value = best.text || '';
    pendingInvoiceScan = {fileName: currentInvoiceImageFile.name, vendor, rows: best.rows, rawText: best.text, sourceLabel: best.label};
    renderInvoicePreview();
    statusEl.textContent = best.rows.length
      ? `Scan complete using ${best.label}. Review ${best.rows.length} row${best.rows.length===1?'':'s'} before applying updates.`
      : 'No invoice rows were detected. Open "Review detected text", clean it up if needed, then click Parse Current Text.';
  }catch(err){
    console.error(err);
    statusEl.textContent = 'Could not read the invoice image.';
    alert('Could not scan that invoice image. Try a clearer screenshot or crop the page tighter.');
  }finally{
    runBtn.disabled = false;
  }
}
function parseCurrentInvoiceText(){
  const vendor = document.getElementById('invoiceVendorSelect').value || 'UNKNOWN';
  const rawText = document.getElementById('invoiceRawText').value || '';
  const rows = extractInvoiceRowsFromText(rawText, vendor);
  pendingInvoiceScan = {
    fileName: currentInvoiceImageFile ? currentInvoiceImageFile.name : 'manual text',
    vendor,
    rows,
    rawText,
    sourceLabel: 'manual parse'
  };
  renderInvoicePreview();
  document.getElementById('invoiceScanStatus').textContent = rows.length
    ? `Parsed ${rows.length} row${rows.length===1?'':'s'} from the current text.`
    : 'Still no invoice rows found in the current text. You can keep editing the text or try a tighter crop.';
}
function rememberFocus(){
  lastFocusedElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
}
function restoreFocus(){
  if(lastFocusedElement && typeof lastFocusedElement.focus === 'function'){
    try{ lastFocusedElement.focus(); }catch(e){}
  }
}
function openInvoiceScanModal(){
  fillVendorSelect('invoiceVendorSelect');
  rememberFocus();
  document.getElementById('invoiceScanModalBg').classList.remove('hidden');
  document.getElementById('invoiceScanStatus').textContent = 'Ready.';
  renderInvoicePreview();
}
function closeInvoiceScanModal(){
  document.getElementById('invoiceScanModalBg').classList.add('hidden');
  restoreFocus();
}
function applyInvoicePriceUpdates(){
  if(!pendingInvoiceScan || !Array.isArray(pendingInvoiceScan.rows) || !pendingInvoiceScan.rows.length){
    alert('Scan an invoice first.');
    return;
  }
  let updated = 0;
  pendingInvoiceScan.rows.forEach(row => {
    if(Number.isFinite(row.matchIndex) && row.matchIndex >= 0 && parseNum(row.price) > 0){
      state.master[row.matchIndex].value = parseNum(row.price);
      rememberPriceAlias(row, row.matchIndex);
      updated++;
    }
  });
  saveState();
  

render();
  renderInvoicePreview();
  document.getElementById('invoiceScanStatus').textContent = `${updated} price${updated===1?'':'s'} updated.`;
  setStatus(`${updated} price${updated===1?'':'s'} updated from ${pendingInvoiceScan.fileName}.`);
}
function openInvoiceLinkModal(index){
  if(!pendingInvoiceScan || !pendingInvoiceScan.rows[index]) return;
  currentInvoiceLinkIndex = index;
  const row = pendingInvoiceScan.rows[index];
  document.getElementById('invoiceLinkLabel').textContent = `Invoice row: ${row.description} | New price: ${fmtMoney(row.price)}`;
  document.getElementById('invoiceLinkSearch').value = row.description;
  renderInvoiceLinkOptions();
  rememberFocus();
  document.getElementById('invoiceLinkModalBg').classList.remove('hidden');
}
window.openInvoiceLinkModal = openInvoiceLinkModal;
function renderInvoiceLinkOptions(){
  if(currentInvoiceLinkIndex===null || !pendingInvoiceScan || !pendingInvoiceScan.rows[currentInvoiceLinkIndex]) return;
  const row = pendingInvoiceScan.rows[currentInvoiceLinkIndex];
  const q = normalizeName(document.getElementById('invoiceLinkSearch').value || '');
  const vendorHint = String(row.vendor || '').toUpperCase();
  const ranked = state.master
    .map((r, idx) => ({idx, item:r.item, vendor:r.vendor, score:q ? scoreMatch(q, r.item) : scoreMatch(row.description, r.item)}))
    .filter(r => !vendorHint || vendorHint==='UNKNOWN' || r.vendor === vendorHint || q)
    .sort((a,b) => (b.score - a.score) || a.item.localeCompare(b.item))
    .slice(0, 60);
  const html = ranked.map(r => `<option value="${r.idx}">${escapeHtml(r.item)} [${r.vendor}]</option>`).join('');
  const sel = document.getElementById('invoiceLinkSelect');
  sel.innerHTML = html;
  if(ranked.length) sel.value = String(ranked[0].idx);
}
function closeInvoiceLinkModal(){
  document.getElementById('invoiceLinkModalBg').classList.add('hidden');
  currentInvoiceLinkIndex = null;
  restoreFocus();
}
function saveInvoiceLink(){
  if(currentInvoiceLinkIndex===null || !pendingInvoiceScan || !pendingInvoiceScan.rows[currentInvoiceLinkIndex]) return;
  const idx = Number(document.getElementById('invoiceLinkSelect').value);
  if(!Number.isFinite(idx)) return alert('Choose an existing item first.');
  const row = pendingInvoiceScan.rows[currentInvoiceLinkIndex];
  row.matchIndex = idx;
  row.status = 'manual';
  row.source = 'manual link';
  rememberPriceAlias(row, idx);
  renderInvoicePreview();
  document.getElementById('invoiceScanStatus').textContent = 'Product linked. You can apply the price update now.';
  closeInvoiceLinkModal();
}

// Los botones de sus ventanas, enganchados al cargar (paso 23 del plan):
// vivían en el bloque grande del index, que carga justo después. Lo que
// enganchan está todo arriba (y currentInvoiceImageFile, en state.js).
// invoiceScanModalBg e invoiceLinkModalBg llevan DOS escuchas de clic que
// hacen lo mismo: venían así, apuntado en el plan.
document.getElementById('invoiceScanModalBg').addEventListener('click', e => { if(e.target.id === 'invoiceScanModalBg') closeInvoiceScanModal(); });
document.getElementById('invoiceLinkModalBg').addEventListener('click', e => { if(e.target.id === 'invoiceLinkModalBg') closeInvoiceLinkModal(); });
document.getElementById('scanInvoiceBtn').addEventListener('click', openInvoiceScanModal);
document.getElementById('invoiceImageFile').addEventListener('change', e=>{ const f = e.target.files[0]; currentInvoiceImageFile = f || null; document.getElementById('invoiceScanFileLabel').textContent = f ? f.name : 'No image selected'; });
document.getElementById('runInvoiceScanBtn').addEventListener('click', ()=>runInvoiceScan().catch(err=>{console.error(err);}));
document.getElementById('invoiceScanCancel').addEventListener('click', closeInvoiceScanModal);
document.getElementById('applyInvoicePricesBtn').addEventListener('click', applyInvoicePriceUpdates);
document.getElementById('parseInvoiceTextBtn').addEventListener('click', parseCurrentInvoiceText);
document.getElementById('invoiceScanModalBg').addEventListener('click', e=>{ if(e.target.id==='invoiceScanModalBg') closeInvoiceScanModal(); });
document.getElementById('invoiceLinkSearch').addEventListener('input', renderInvoiceLinkOptions);
document.getElementById('invoiceLinkCancel').addEventListener('click', closeInvoiceLinkModal);
document.getElementById('invoiceLinkSave').addEventListener('click', saveInvoiceLink);
document.getElementById('invoiceLinkModalBg').addEventListener('click', e=>{ if(e.target.id==='invoiceLinkModalBg') closeInvoiceLinkModal(); });
document.getElementById('invoiceLinkSelect').addEventListener('dblclick', saveInvoiceLink);
