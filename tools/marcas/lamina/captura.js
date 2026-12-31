// Abre cada producto del lote en la app real, hoy y nuevo, y guarda su pantalla (DOM y CSS) en CARPETA/capt.
// uso: node tools/marcas/lamina/captura.js CARPETA
const fs=require('fs'),path=require('path'),{spawn,execFileSync}=require('child_process');
const DIR=path.resolve(process.argv[2]),L=JSON.parse(fs.readFileSync(DIR+'/lote.json','utf8')),X=fs.readFileSync(__dirname+'/extrae.js','utf8'); fs.mkdirSync(DIR+'/capt',{recursive:true});
const guion=(m)=>{const g=[['espera',5500]],guarda=(k,partes)=>g.push(['js',`window.__nom='${m}-${k}';window.__partes=${JSON.stringify(partes)};0`],['mira',X],['espera',500]);
 for(const p of L.productos){g.push(['js',"BarStockMobile.ir('inventory');0"],['espera',500],['js',`document.querySelectorAll('.toast,.bs-toast').forEach(e=>e.remove());[...document.querySelectorAll('.m-inv')].find(e=>e.textContent.includes(${JSON.stringify(p.item)})).click();0`],['espera',900]);guarda(p.k,['#mBand','#mScreens','.m-floor','#bgLayer'])}
 g.push(['js',"BarStockScanCount.open('zero');0"],['espera',1500],['js',`BarStockCountPanel.open(state.master.find(r=>r.item===${JSON.stringify((L.productos.find(p=>p.sinbase)||L.productos[0]).item)}));0`],['espera',900]);guarda('count',['#cpPanel']);g.push(['foto','count'],['mira','JSON.stringify(__err)']);return g};
['hoy','nuevo'].forEach((m,i)=>{const s=spawn('node',[__dirname+'/servidor.js',DIR,8111+i,m],{stdio:'inherit'});execFileSync('sleep',['1']);fs.writeFileSync(DIR+`/guion-${m}.json`,JSON.stringify(guion(m)));
 console.log(m,execFileSync('bash',[__dirname+'/corre.sh',`http://localhost:${8111+i}/`,DIR+`/${m}-`,DIR+`/guion-${m}.json`]).toString().split('\n').filter(l=>/ERR|__err|=>/.test(l)).map(l=>l.slice(-120)).join('\n'));s.kill()});
