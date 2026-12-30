# Arma la lamina: un solo HTML con el marcado y el CSS reales de la app, su motor de dibujo y las fotos.
# uso: python3 tools/marcas/lamina/arma.py CARPETA   (lote.json, cajas.json, capt/ e ico/ dentro)
import json,re,base64,io,subprocess,bs4,os,sys
from PIL import Image
AQUI=os.path.dirname(os.path.abspath(__file__)); R=os.path.abspath(os.environ.get('RAIZ',AQUI+'/../../..'))+'/'; os.chdir(sys.argv[1]); LOTE=json.load(open('lote.json')); PR=LOTE['productos']; N=[p['k'] for p in PR]
D={f'{m}-{k}':json.load(open(f'capt/x_{m}-{k}.json')) for m in('hoy','nuevo') for k in N+['count']}
sopa={m+k:bs4.BeautifulSoup(D[f'{m}-{k}']['html']['mScreens'],'html.parser').select_one('.m-ed') for m in('hoy','nuevo') for k in N}
# --- html
def limpia(t): return re.sub(r'\s*\n\s*','\n',re.sub(r'<!--.*?-->','',str(t),flags=re.S))
FI={}
for k in N:
    e={}
    for m in('hoy','nuevo'):
        s=sopa[m+k]; h=s.select_one('.m-fic-esc svg'); h.replace_with(bs4.NavigableString('@@HERO@@')); b=s.select_one('.m-botrow-sil'); b.replace_with(bs4.NavigableString('@@SIL@@')); e[m]=limpia(s)
    FI[k]=e
cp=bs4.BeautifulSoup(D['nuevo-count']['html']['cpPanel'],'html.parser'); cp.select_one('#cpOpen').clear()
for a in cp.select('svg'): a.decompose()
CP=limpia(cp)
d0=D['nuevo-'+N[0]]; BAND=re.sub(r'(<span class="m-band-slot[^"]*"[^>]*>).*?(</span>\s*<span class="m-band-titulo)',r'\1\2',limpia(d0['html']['mBand']),flags=re.S); FLOOR=d0['html']['mFloor']
# --- css usado
todo=BAND+FLOOR+CP+''.join(v for e in FI.values() for v in e.values())
reg={}
for d in D.values():
    for id,env,sel,cu,orden in d['css']:
        r=reg.setdefault(tuple(id),[env,set(),cu,orden]); r[1]|=set(sel)
FONDO=re.compile(r'^body([^\s>]*)(::(?:before|after)|\s*>\s*#bgLayer)$')
def sel(s):
    m=FONDO.match(s); return f'#tel{m[1]}{m[2]}' if m else s
css='';envp=[]
clases=set(re.findall(r'[\w-]+',' '.join(re.findall(r'class="([^"]*)"',todo))))
def sirve(s):
    # fuera la lista de Inventory y lo que no esta en estas pantallas
    cl=re.findall(r'\.([\w-]+)',re.sub(r':not\([^)]*\)','',s)); ok=clases|set('m-shell m-on dk dkh-con-editar m-scroll-propio bs-chip-glow fondo-liso m-screens m-screen on m-fic-sil cp-stage cp-glass cp-liquid cp-base cp-marca cp-barra cp-barra-arco cp-dibujo cp-fullline cp-lastline cp-dragline cp-grip cp-read cp-cmp cp-last cp-same cp-hint cp-opens m-botrow-sil has-custom-bg'.split())|HERO
    return all(c in ok for c in cl)
HERO=set(re.findall(r'[\w-]+',' '.join(re.findall(r'class="([^"]*)"',D['nuevo-'+N[0]]['html']['mScreens']+D['hoy-'+N[0]]['html']['mScreens']))))
HERO={h for h in HERO if h.startswith('m-fic') or h.startswith('m-bot') or h.startswith('cp-')}
for k in sorted(reg):
    env,ss,cu,orden=reg[k]
    if '@@' in ss: ps=None
    else:
        ps=[sel(s) for s in orden if s in ss and sirve(s)]
        if not ps: continue
    if env!=envp: css+='}'*len(envp)+''.join(e+'{' for e in env); envp=env
    css+=(cu if ps is None else ','.join(ps)+cu)+'\n'
css+='}'*len(envp)
usa=css
for m in re.finditer(r'@keyframes ([\w-]+) \{(?:[^{}]*\{[^{}]*\})*[^{}]*\}\n?',css):
    if len(re.findall(r'(?<![\w-])'+re.escape(m[1])+r'(?![\w-])',css))<2: usa=usa.replace(m[0],'')
css=re.sub(r'@media [^{]*\{\}','',usa)
css=re.sub(r'env\(safe-area-inset-top(, ?0px)?\)','0px',css); css=re.sub(r'\b100(?:d|s|l)?vh\b','var(--telh)',css)
print('assets',set(re.findall(r'url\([^)]*\)',css)), 'vh',set(re.findall(r'[\d.]+[dsl]?v[hw]',css)))
css=re.sub(r'url\((&quot;|"|\')?(?:\.\./)?assets/[^)]*\)','none',css)
# --- iconos
tab=open('ico/package/dist/tabler-icons.min.css').read()
us=sorted(set(re.findall(r'\bti-([\w-]+)',todo)))
ch={u:re.search(r'\.ti-'+u+r':before\{content:"\\?([^"]+)"',tab) for u in us}
subprocess.run(['pyftsubset','ico/package/dist/fonts/tabler-icons.ttf','--unicodes='+','.join('U+'+c[1] for c in ch.values() if c),'--flavor=woff','--output-file=ti.woff'],check=True)
ico="@font-face{font-family:'tabler-icons';src:url(data:font/woff;base64,"+base64.b64encode(open('ti.woff','rb').read()).decode()+")}\n"+re.search(r'\.ti\{[^}]*\}',tab)[0]+''.join(f'.ti-{u}:before{{content:"\\{c[1]}"}}' for u,c in ch.items() if c)
FORMAS=sorted({f for p in PR for f in (p['hoy'][0],p['nue'][0]) if f}|{'vodka','generic','wine_magnum'})
# --- motores reales, sin comentarios y solo con estas formas
js=subprocess.run(['node','-e',r"""
const fs=require('fs');const s=fs.readFileSync('%ssrc/bottle-profiles.js','utf8');global.window={};new Function(s)();const B=window.BarStockBottleProfiles;
const K=%s;const o={};for(const k of K)o[k]=B.PROFILES[k];
const a=s.indexOf('const PROFILES = {'),b=s.indexOf('PROFILES.generic.p = PROFILES.vodka.p');
fs.writeFileSync('m1.js',s.slice(0,a)+'const PROFILES='+JSON.stringify(o)+';'+s.slice(b));"""%(R,json.dumps(FORMAS))],check=True)
subprocess.run('npx -y terser m1.js -c -m -o m1.min.js && npx -y terser %ssrc/product-hero.js -c -m -o m2.min.js'%R,shell=True,check=True)
MOT=open('m1.min.js').read()+'\n'+open('m2.min.js').read()
# --- fotos
C=json.load(open('cajas.json'))
FO={}; ALTO,CAL=LOTE.get('fotos',[950,74])
for k,key in ((p['k'],p['nue'][0]) for p in PR):
    c=C[key]; im=Image.open(c['f']).convert('RGB'); m=c.get('m',18); x0=max(0,int(c['l']-m)); x1=min(im.width,int(c['r']+m)); y0=max(0,c['top']-m); y1=min(im.height,c['bot']+m)
    A,Q=c.get('fotos',[ALTO,CAL]); im=im.crop((x0,y0,x1,y1)); z=A/im.height; im=im.resize((round(im.width*z),A),Image.LANCZOS); b=io.BytesIO(); im.save(b,'webp',quality=Q,method=6)
    FO[k]=dict(src='data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode(),w=im.width,h=A,top=(c['top']-y0)*z,bot=(c['bot']-y0)*z,cx=((c['l']+c['r'])/2-x0)*z)
# Las fichas se parecen mucho: van como lista de renglones, cada uno guardado una vez.
REN=[]; IDX={}
def renglones(t):
    r=[]
    for x in re.split(r'(?<=>)(?=<)|\n',t):
        if x not in IDX: IDX[x]=len(REN); REN.append(x)
        r.append(IDX[x])
    return r
FI={'r':REN,'p':{k:{m:renglones(t) for m,t in e.items()} for k,e in FI.items()}}
pag=open(AQUI+'/plantilla.html').read()
for k,v in dict(CSS=css,ICO=ico,BAND=BAND,FLOOR=FLOOR,CP=CP,MOT=MOT,FI=json.dumps(FI,ensure_ascii=False).replace('</','<\\/'),FO=json.dumps(FO),PR=json.dumps(PR,ensure_ascii=False),TITULO=LOTE['titulo'],DESC=LOTE['descripcion'],ROOT=d0['rootStyle']).items(): pag=pag.replace('/*%s*/'%k,v).replace('<!--%s-->'%k,v)
open('lamina.html','w').write(pag)
print('KB',len(pag.encode())//1024,{k:len(v)//1024 for k,v in dict(css=css,ico=ico,cp=CP,mot=MOT,fi=json.dumps(FI),fo=json.dumps(FO)).items()})
