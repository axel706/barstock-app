// La app de verdad, con datos inventados y los productos del lote, para capturar sus pantallas.
// uso: node tools/marcas/lamina/servidor.js CARPETA PUERTO hoy|nuevo
const http=require('http'),fs=require('fs'),path=require('path');
const DIR=path.resolve(process.argv[2]),RAIZ=path.resolve(process.env.RAIZ||path.join(__dirname,'../../..')),PUERTO=+process.argv[3],R=DIR;
const F=require(RAIZ+'/tools/capturas/falso.js'),D=require(RAIZ+'/tools/capturas/datos.js');
const T=D.tablas(), s=F.sesion(D.USUARIO,'lqmoftpedmbhtuzlbbuh');

const LOTE=JSON.parse(fs.readFileSync(DIR+'/lote.json','utf8'));
const NUEVO=process.argv[4]==='nuevo';
LOTE.productos.forEach((p,i)=>{const [f,ml]=NUEVO?p.nue:p.hoy;T.inventory_items.push({...T.inventory_items[0],id:900+i,code:p.code,item_name:p.item,vendor:p.vendor,on_hand:p.oh,suggested:p.par,value:p.value,category:p.category,bottle_shape:f,bottle_size_ml:ml})});
T.locations.forEach(l=>{l.name='The Crown Tavern';l.mobile_background_src='assets/backgrounds/movil-white.svg#bs-own;solid:petrol;'});
for(const k in T)T[k].forEach(r=>{if(r.location_name)r.location_name='The Crown Tavern'});
const byApp={};T.vendor_orders.forEach(o=>byApp[o.app_order_id]=o.id);
T.vendor_order_items.forEach(l=>l.vendor_order_id=byApp[l.app_order_id]);
for(let i=0;i<14;i++){const id='x'+i,d=new Date(Date.parse('2026-11-28T15:00:00Z')-i*2*864e5).toISOString();T.vendor_orders.push({...T.vendor_orders[i%2],id,app_order_id:'app'+i,created_at:d,arrives_at:d,po_number:'DV-00'+(80-i)});T.vendor_order_items.push({vendor_order_id:id,app_order_id:'app'+i,vendor:'LOOP',item_name:'Aperol',quantity:2,unit_price:24,line_total:48})}
T.marginedge_invoice_lines=['LOOP','WINE MERCHANT','SOUTHERN'].map((v,i)=>({id:i+1,location_id:D.LOC,location_name:'The Crown Tavern',order_id:'F'+i,line_no:1,invoice_date:'2026-12-01',invoice_number:'26893'+i,vendor_name:v,status:'CLOSED',product_id:'p'+i,vendor_item_name:'Algo '+i,unit_price:10,quantity:3,line_price:30}));
const TIP={'.js':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2'};
const PRE=`<script>
localStorage.clear();localStorage.setItem(${JSON.stringify(s.clave)},${JSON.stringify(s.valor)});localStorage.setItem('barstock.activeLocationName','The Crown Tavern');
(()=>{const D0=Date,off=${new Date(D.AHORA).getTime()}-D0.now();window.Date=class extends D0{constructor(...a){a.length?super(...a):super(D0.now()+off)}static now(){return D0.now()+off}};
const f0=window.fetch.bind(window);window.fetch=(u,o)=>{let x=String(u&&u.url||u);const m=x.match(/^https:\\/\\/[^/]+\\.supabase\\.co(.*)/);if(m)return f0('/__sb'+m[1],{method:(o&&o.method)||'GET',headers:{accept:(o&&o.headers&&(o.headers.Accept||o.headers.accept))||'*/*'},body:o&&o.body});if(/^https?:/.test(x)&&!x.startsWith(location.origin))return Promise.resolve(new Response('',{status:200}));return f0(u,o)};
window.__err=[];addEventListener('error',e=>__err.push(e.message+' '+e.filename+':'+e.lineno));addEventListener('unhandledrejection',e=>__err.push('rej '+(e.reason&&e.reason.message||e.reason)));
const ses=JSON.parse(${JSON.stringify(s.valor)});
const q=(t)=>{const p=new URLSearchParams();let uno=false;const o={then:(a,b)=>fetch('https://x.supabase.co/rest/v1/'+t+'?'+p,{headers:{}}).then(r=>r.json()).then(d=>({data:uno?(d[0]||null):d,error:null,count:d.length})).then(a,b)};for(const k of ['eq','neq','gt','gte','lt','lte','is','ilike','like'])o[k]=(c,v)=>{p.append(c,k+'.'+v);return o};o.in=(c,v)=>{p.append(c,'in.('+v.join(',')+')');return o};o.order=(c,x)=>{p.set('order',c+(x&&x.ascending===false?'.desc':''));return o};o.limit=n=>{p.set('limit',n);return o};o.single=o.maybeSingle=()=>{uno=true;return o};for(const k of ['select','or','not','match','insert','update','upsert','delete','range','filter'])o[k]=()=>o;return o};
const ch=()=>{const c={on:()=>c,subscribe:()=>c,unsubscribe:()=>{},track:()=>{},send:()=>{}};return c};
window.supabase={createClient:()=>({from:q,rpc:async()=>({data:null,error:null}),channel:ch,removeChannel(){},getChannels:()=>[],realtime:{setAuth(){},connect(){},disconnect(){}},storage:{from:()=>({getPublicUrl:()=>({data:{publicUrl:''}})})},auth:{getSession:async()=>({data:{session:ses},error:null}),getUser:async()=>({data:{user:ses.user},error:null}),refreshSession:async()=>({data:{session:ses},error:null}),onAuthStateChange:(f)=>{setTimeout(()=>f('INITIAL_SESSION',ses),0);return{data:{subscription:{unsubscribe(){}}}}},signOut:async()=>({})}})};
})();</script>`;
http.createServer((q,r)=>{const u=new URL(q.url,'http://x');
 const di=(c,t,b)=>{r.writeHead(c,{'content-type':t,'cache-control':'no-store'});r.end(b)};
 if(u.pathname.startsWith('/__sb/')){const m=u.pathname.match(/rest\/v1\/([^/]+)/);if(m&&q.method==='GET'){const f=F.consultar(T,m[1],u.searchParams,()=>{});const uno=(q.headers.accept||'').includes('pgrst.object');r.setHeader('content-range','0-'+Math.max(0,f.length-1)+'/'+f.length);return di(200,'application/json',JSON.stringify(uno?f[0]||null:f))}return di(200,'application/json','[]')}
 if(u.pathname.startsWith('/__guarda/')){let d=[];q.on('data',x=>d.push(x)).on('end',()=>{fs.writeFileSync(DIR+'/capt/x_'+path.basename(u.pathname),Buffer.concat(d));di(200,'text/plain','ok')});return}
 if(u.pathname.startsWith('/api/'))return di(404,'application/json','{}');
 let f=u.pathname.startsWith('/__r/')?path.join(R,u.pathname.slice(5)):path.join(RAIZ,decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));
 if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return di(404,'text/plain','');
 let b=fs.readFileSync(f);
 if(u.pathname==='/'){b=b.toString().replace(/<head[^>]*>/,m=>m+PRE).replace(/<script src="https:\/\/cdn[^>]*supabase-js[^>]*><\/script>/,'').replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@tabler\/icons-webfont@latest\/[^"]*/,'/__r/ico/package/dist/tabler-icons.min.css').replace(/https:\/\/fonts\.googleapis\.com\/css2\?family=Manrope[^"]*/,'/__r/dl/manrope.css')}
 di(200,TIP[path.extname(f).toLowerCase()]||'application/octet-stream',b)
}).listen(PUERTO);
