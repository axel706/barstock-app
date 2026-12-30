# El contorno de una botella sacado de su foto (fondo blanco), listo para
# `PROFILES`: el ancho en cada fila, buscado en el cambio de color más fuerte
# junto al borde, suavizado y reducido a sus puntos. Es lo primero de cada
# botella: la silueta y las marcas se miden en la MISMA foto.
#
# Uso, en dos vueltas:
#   python3 -I tools/marcas/contorno.py <carpeta> mira [clave …]
#       limpia la foto y enseña el ancho cada 60 filas y las últimas 70:
#       de ahí se sacan `top`, `bot` y los puntos de `base`.
#   python3 -I tools/marcas/contorno.py <carpeta> [clave …]
#       escribe <carpeta>/perfiles.json (asp, p, yFull) y cajas.json (la caja
#       de la botella en la foto, que usan las demás herramientas).
#
# <carpeta>/contorno.json: { clave: {
#   "f": "foto.png",          la foto, dentro de la carpeta
#   "umbral": 30,             cuánto se aleja del blanco lo que es botella:
#                             20 en vidrio claro, 45 si hay sombra
#   "recorta": [l,r,t,b],     lo de fuera se vuelve blanco (marcos, sombras)
#   "top": 23, "bot": 1541,   fila de la boca y de la base (de `mira`)
#   "base": [[y,l,r], …],     el pie, a mano sobre la rejilla: la sombra y el
#                             reflejo del suelo engañan al borde
#   "ancho": [[y,l,r], …],    opcional: un tramo del cuerpo a mano, cuando el
#                             borde salta dentro de una etiqueta blanca
#   "yFull": 0.785,           la línea del líquido VISTA en la foto; sin ella
#                             (vidrio oscuro, etiqueta en el cuello) sale el
#                             95 % del volumen
#   "alras": true } }         la foto viene recortada al ras: el borde es ése
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from skimage.measure import approximate_polygon

D = sys.argv[1]; mira = len(sys.argv) > 2 and sys.argv[2] == 'mira'
cfg = json.load(open(D + '/contorno.json')); claves = sys.argv[3 if mira else 2:] or list(cfg)

def limpia(c):
    im = np.asarray(Image.open(f"{D}/{c['f']}").convert('RGB')).astype(float).copy()
    if c.get('recorta'):
        l, r, t, b = c['recorta']; m = np.zeros(im.shape[:2], bool); m[t:b, l:r] = 1; im[~m] = 255
    d = np.sqrt(((255 - im) ** 2).sum(2)); m = nd.binary_opening(d > c.get('umbral', 30))
    lab, n = nd.label(m); s = nd.sum(m, lab, range(1, n + 1)); m = nd.binary_fill_holes(lab == 1 + np.argmax(s))
    ys = np.where(m.any(1))[0]; L = np.full(im.shape[0], -1); R = L.copy()
    for y in ys: q = np.where(m[y])[0]; L[y], R[y] = q.min(), q.max() + 1
    return im, L, R, ys.min(), ys.max()

if mira:
    for k in claves:
        im, L, R, a, b = limpia(cfg[k]); print(k, 'filas', a, b)
        print('  cuerpo', [(int(y), int(L[y]), int(R[y])) for y in range(a, b, 60)])
        print('  pie   ', [(int(y), int(L[y]), int(R[y])) for y in range(b - 70, b + 1, 7)])
    sys.exit()

def lee(f):
    try: return json.load(open(f'{D}/{f}'))
    except FileNotFoundError: return {}
P, C = lee('perfiles.json'), lee('cajas.json')
for k in claves:
    c = cfg[k]; im, L, R, a0, b0 = limpia(c); W = im.shape[1]
    foto = f"{D}/{c['f'].rsplit('.', 1)[0]}_l.png"; Image.fromarray(im.astype('uint8')).save(foto)
    top, bot = c.get('top', int(a0)), c.get('bot', int(b0)); H = bot - top; ys = np.arange(top, bot + 1)
    if c.get('alras'):
        l = np.array([L[min(max(y, a0), b0)] for y in ys]).astype(float); r = np.array([R[min(max(y, a0), b0)] for y in ys]).astype(float)
    else:
        s = nd.gaussian_filter(np.asarray(Image.open(foto)).astype(float), (.8, .8, 0)); g = np.sqrt((np.gradient(s, axis=1) ** 2).sum(2))
        l = np.zeros(len(ys)); r = l.copy()
        for i, y in enumerate(ys):
            y = min(max(y, a0), b0); a, b = L[y], R[y]
            x = max(0, a - 2); l[i] = x + np.argmax(g[y, x:a + 9]); x = max(0, b - 10); r[i] = x + np.argmax(g[y, x:min(W, b + 2)])
    corte = int(.97 * H); med = lambda v: nd.median_filter(v, 15, mode='nearest')
    l[:corte] = med(l)[:corte]; r[:corte] = med(r)[:corte]
    for q in (c.get('ancho'), c.get('base')):
        if q:
            y = [z[0] for z in q]; m = (ys >= y[0]) & ((ys <= y[-1]) | (q is c.get('base')))
            l[m] = np.interp(ys[m], y, [z[1] for z in q]); r[m] = np.interp(ys[m], y, [z[2] for z in q])
    rad = (r - l) / 2; rad[:corte] = nd.gaussian_filter1d(rad, 2, mode='nearest')[:corte]
    mx = np.median(np.sort(rad)[-60:]); asp = H / (2 * mx); Y = (bot - ys) / H; Q = np.clip(rad / mx, 0, 1); o = np.argsort(Y)
    p = [[round(float(u / asp / 2), 4), round(float(v), 4)] for u, v in approximate_polygon(np.c_[Y[o] * asp * 2, Q[o]], .011)]; p[0][0] = 0; p[-1][0] = 1
    u = np.linspace(0, 1, 4001); v = np.interp(u, [z[0] for z in p], [z[1] for z in p]); V = np.cumsum(v * v); V /= V[-1]
    lleno = float(u[np.searchsorted(V, .95)]); vista = c.get('yFull')
    cen = (l + r) / 2; eje = float(np.median(cen[int(.35 * H):int(.93 * H)])); cuello = float(np.median(cen[int(.05 * H):int(.25 * H)]))
    # La foto que se enseña, sin las rayas ni las motas que quedan fuera.
    for i, y in enumerate(ys):
        if 0 <= y < im.shape[0]: im[y, :max(0, int(eje - rad[i] - abs(eje - cen[i]) - .045 * mx))] = 255; im[y, int(eje + rad[i] + abs(eje - cen[i]) + .045 * mx) + 1:] = 255
    im[:max(0, top - 2)] = 255; im[bot + 3:] = 255; Image.fromarray(im.astype('uint8')).save(foto)
    P[k] = dict(asp=round(float(asp), 3), p=p, yFull=round(vista or lleno, 3))
    C[k] = dict(f=foto, top=top, bot=bot, l=eje - mx, r=eje + mx, w=W, h=im.shape[0])
    print(f"{k}: asp {asp:.3f}, {len(p)} puntos, eje del cuerpo {eje:.1f} y del cuello {cuello:.1f}, 95 % del volumen {lleno:.3f}, lleno visto {vista}" + (f' (el {100 * np.interp(vista, u, V):.0f} % del volumen)' if vista else ''))
json.dump(P, open(D + '/perfiles.json', 'w')); json.dump(C, open(D + '/cajas.json', 'w'), indent=1)
