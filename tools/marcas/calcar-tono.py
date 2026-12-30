# Calca lo que se distingue del papel por ser OSCURO o COLORIDO, no por un
# color fijo: un grabado, una ilustración de varios tonos (el nido de Aviary,
# la góndola cobriza de Canal Grando). Para un solo color, calcar.py.
#
# Uso: python3 -I tools/marcas/calcar-tono.py <carpeta> clave desde hasta x0 x1
#        [--oscuro 470] [--claro 600] [--saturado 62] [--tol 1.3] [--minimo 60]
#        [--cierra 2] [--fuera desde,hasta,x0,x1 …]
#   desde/hasta y x0/x1: la ventana donde está, como en rejilla.py.
#   --oscuro N: entra el píxel cuya suma R+G+B baja de N; --claro N, el que la
#   pasa; --saturado N, el que separa sus canales más de N. Con varios, entra el
#   que cumpla cualquiera. --fuera quita una ventana (un texto que se pega).
# Imprime cada pieza lista para m.d(…) de marcas.js, la mayor primero, y deja
# <carpeta>/calco-<clave>.png para mirarla antes de creérsela.
import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from skimage.measure import find_contours, approximate_polygon
a = sys.argv[1:]; fuera = []; op = {'oscuro': 0, 'claro': 0, 'saturado': 0, 'tol': 1.3, 'minimo': 60, 'cierra': 2}
while any(z.startswith('--') for z in a): i = next(i for i, z in enumerate(a) if z.startswith('--')); (fuera.append([float(v) for v in a[i + 1].split(',')]) if a[i] == '--fuera' else op.__setitem__(a[i][2:], float(a[i + 1]))); del a[i:i + 2]
D, k = a[:2]; y0, y1, x0, x1 = map(float, a[2:6])
c = json.load(open(D + '/cajas.json'))[k]; H = c['bot'] - c['top']; cx = (c['l'] + c['r']) / 2; m = (c['r'] - c['l']) / 2
foto = Image.open(c['f']).convert('RGB'); im = np.asarray(foto).astype(float); M = np.zeros(im.shape[:2], bool)
if op['oscuro']: M |= im.sum(2) < op['oscuro']
if op['claro']: M |= im.sum(2) > op['claro']
if op['saturado']: M |= im.max(2) - im.min(2) > op['saturado']
yy, xx = np.indices(M.shape); Y = (c['bot'] - yy) / H; X = (xx - cx) / m; M &= (Y > y0) & (Y < y1) & (X > x0) & (X < x1)
for f0, f1, a0, a1 in fuera: M &= ~((Y > f0) & (Y < f1) & (X > a0) & (X < a1))
if op['cierra']: M = nd.binary_closing(M, iterations=int(op['cierra']))
lab, n = nd.label(nd.binary_fill_holes(M)); piezas = []
for i in range(1, n + 1):
    b = lab == i
    if b.sum() >= op['minimo']:
        q = max(find_contours(nd.gaussian_filter(np.pad(b, 2).astype(float), .8), .5), key=len) - 2
        piezas.append((int(b.sum()), [[round(float((x - cx) / m), 3), round(float((c['bot'] - y) / H), 4)] for y, x in approximate_polygon(q, op['tol'])[:-1]]))
piezas.sort(key=lambda p: -p[0]); s = 3; g = foto.resize((foto.width * s, foto.height * s)); d = ImageDraw.Draw(g)
for area, p in piezas:
    print(f'// {len(p)} puntos, {area} px'); print(json.dumps(p)); q = [((cx + x * m) * s, (c['bot'] - y * H) * s) for x, y in p]; d.line(q + [q[0]], fill=(255, 0, 255), width=2)
g.crop(tuple(int(v * s) for v in (cx + (x0 - .1) * m, c['bot'] - (y1 + .01) * H, cx + (x1 + .1) * m, c['bot'] - (y0 - .01) * H))).save(f'{D}/calco-{k}.png')
