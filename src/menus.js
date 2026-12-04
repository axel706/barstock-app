// ── Los menús desplegables de antes: Import, Export, More y el Export de la orden ──
//
// Salió TAL CUAL del bloque grande de index.html (fase 2 de
// docs/plan-index.md, paso 31): los tres menús del header (Import, Export
// y More) con los botones de exportar que llevan dentro, y el menú Export
// de la orden del escritorio de antes con los suyos. Va entero y en su
// orden porque está trabado: en cada botón de exportar se engancha primero
// "cerrar el menú" y después la exportación, y dos escuchas de clic en el
// documento cierran los menús al tocar fuera. No tenía dueño antes del
// bloque (lo que exporta vive en order-export.js y data-tools.js); carga
// justo antes de él, así que nada se engancha en medio.
//
// bsCloseAllMenus la llaman también data-tools.js (Restore) y
// file-import.js (el maestro), al tocar: por su nombre, ya cargado todo.

const importMenuBtn=document.getElementById('importMenuBtn');
const importMenu=document.getElementById('importMenu');
const exportMenuBtn=document.getElementById('exportMenuBtn');
const exportMenu=document.getElementById('exportMenu');
const bsMoreBtn=document.getElementById('bsMoreBtn');
const bsMoreMenu=document.getElementById('bsMoreMenu');
// Import y Export son pildoras colapsadas: en reposo son un circulo y se
// abren al pasar el mouse. Con el menu desplegado hay que mantenerlas
// abiertas a la fuerza, porque en cuanto el raton baja al menu el boton
// deja de estar en :hover y se cerraria de golpe dejando un desplegable
// de 210px colgando de un circulo.
function bsSyncPill(btn, abierto){ if(btn) btn.classList.toggle('tb-open', !!abierto); }
function bsCloseAllMenus(){
  importMenu.classList.add('hidden');exportMenu.classList.add('hidden');bsMoreMenu.classList.add('hidden');
  bsSyncPill(importMenuBtn,false);bsSyncPill(exportMenuBtn,false);
}
importMenuBtn.addEventListener('click',(e)=>{e.stopPropagation();const wasHidden=importMenu.classList.contains('hidden');bsCloseAllMenus();if(wasHidden){importMenu.classList.remove('hidden');bsSyncPill(importMenuBtn,true);}});
exportMenuBtn.addEventListener('click',(e)=>{e.stopPropagation();const wasHidden=exportMenu.classList.contains('hidden');bsCloseAllMenus();if(wasHidden){exportMenu.classList.remove('hidden');bsSyncPill(exportMenuBtn,true);}});
bsMoreBtn.addEventListener('click',(e)=>{e.stopPropagation();const wasHidden=bsMoreMenu.classList.contains('hidden');bsCloseAllMenus();if(wasHidden)bsMoreMenu.classList.remove('hidden');});
importMenu.addEventListener('click',(e)=>e.stopPropagation());
exportMenu.addEventListener('click',(e)=>e.stopPropagation());
bsMoreMenu.addEventListener('click',(e)=>e.stopPropagation());
['exportMasterBtn','exportNoMatchBtn','backupBtn','exportWeeklyPdfBtn','exportWeeklyXlsxBtn'].forEach(id=>{document.getElementById(id).addEventListener('click',()=>exportMenu.classList.add('hidden'));});
document.addEventListener('click',()=>bsCloseAllMenus());

document.getElementById('exportMasterBtn').addEventListener('click', exportMaster);
document.getElementById('exportNoMatchBtn').addEventListener('click', exportNoMatch);
document.getElementById('exportWeeklyPdfBtn').addEventListener('click', ()=>exportWeeklyOrderPdf().catch(err=>{alert('Could not export Weekly Order PDF.'); setStatus('Error exporting Weekly Order PDF.');}));
document.getElementById('exportWeeklyXlsxBtn').addEventListener('click', exportWeeklyOrderXlsx);
document.getElementById('backupBtn').addEventListener('click', exportBackup);

const vendorExportMenuBtn=document.getElementById('vendorExportMenuBtn');
const vendorExportMenu=document.getElementById('vendorExportMenu');
vendorExportMenuBtn.addEventListener('click',(e)=>{e.stopPropagation();vendorExportMenu.classList.toggle('hidden');});
['exportVendorCsvBtn','exportVendorXlsxBtn','exportVendorJpgBtn','exportVendorLoopBtn'].forEach(id=>{document.getElementById(id).addEventListener('click',()=>vendorExportMenu.classList.add('hidden'));});
document.addEventListener('click',(e)=>{if(!vendorExportMenu.classList.contains('hidden') && !vendorExportMenu.contains(e.target) && e.target!==vendorExportMenuBtn){vendorExportMenu.classList.add('hidden');}});

document.getElementById('exportVendorCsvBtn').addEventListener('click', exportCurrentVendorCsv);
document.getElementById('exportVendorXlsxBtn').addEventListener('click', exportCurrentVendorXlsx);
document.getElementById('exportVendorJpgBtn').addEventListener('click', ()=>exportCurrentVendorJpg().catch(err=>{alert('Could not export vendor JPG.'); setStatus('Error exporting vendor JPG.');}));
document.getElementById('exportVendorLoopBtn').addEventListener('click', exportVendorLoopReady);
