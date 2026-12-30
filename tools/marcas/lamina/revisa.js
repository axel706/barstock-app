// Saca la lamina pantalla por pantalla y la junta en hojas. uso: node tools/marcas/lamina/revisa.js CARPETA [ancho alto]
const fs=require('fs'),path=require('path'),{spawn,execFileSync}=require('child_process');
const D=path.resolve(process.argv[2]),WH=process.argv.slice(3,5),N=JSON.parse(fs.readFileSync(D+'/lote.json','utf8')).productos.length,S=D+'/rev'+(WH[0]||'');fs.mkdirSync(S,{recursive:true});
const g=[['espera',1500]],tap=(a,v)=>g.push(['js',`document.querySelector('[data-${a}="${v}"]').click();0`]);
for(const m of ['nuevo','hoy'])for(const v of ['count','product','photo','num']){tap('m',m);tap('v',v);for(let i=0;i<N;i++){tap('i',i);g.push(['espera',200],['foto',`${m}-${v}-${i}`])}}
g.push(['mira','JSON.stringify(__err)'],['mira','document.documentElement.scrollWidth-innerWidth']);fs.writeFileSync(D+'/guion-rev.json',JSON.stringify(g));
const s=spawn('node',[__dirname+'/servir.js',D,8130],{stdio:'inherit'});execFileSync('sleep',['1']);
console.log(execFileSync('bash',[__dirname+'/corre.sh','http://localhost:8130/',S+'/',D+'/guion-rev.json',...WH],{env:{T:60+N*18+'',...process.env}}).toString());s.kill();
for(const m of ['nuevo','hoy'])for(const v of ['count','product','photo','num'])execFileSync('montage',[...Array(N).keys()].map(i=>`${S}/${m}-${v}-${i}.png`).concat(['-tile','5x','-geometry','400x+6+6',`${S}/hoja-${m}-${v}.png`]));
