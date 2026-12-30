# Pone en blanco lo de alrededor de la botella: los márgenes negros de una
# captura del navegador y el gris con que enseña una imagen transparente.
# contorno.py pide la foto así. Sólo toca lo que llega hasta la orilla.
#
# Uso: python3 -I tools/marcas/fondo.py entrada salida.png [tolerancia]
#   tolerancia: cuánto puede variar el fondo (de entrada 9).
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int).copy(); tol = int(sys.argv[3]) if len(sys.argv) > 3 else 9
negro = im.sum(2) < 60; H, W = negro.shape
x0 = next(x for x in range(W) if negro[:, x].mean() < .97); x1 = W - next(x for x in range(W) if negro[:, W - 1 - x].mean() < .97)
y0 = next(y for y in range(H) if negro[y, x0:x1].mean() < .97); y1 = H - next(y for y in range(H) if negro[H - 1 - y, x0:x1].mean() < .97)
if x0: x0 += 2
if x1 < W: x1 -= 2
im = im[y0:y1, x0:x1]; o = np.r_[im[0], im[-1], im[:, 0], im[:, -1]]; claro = o[o.min(1) > 200]; fondo = np.median(claro, 0)
m = (np.abs(im - fondo).max(2) <= tol) | (im.min(2) > 246); lab, n = nd.label(m)
orilla = set(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]) - {0}; f = np.isin(lab, list(orilla)); im[f] = 255
out = np.full((im.shape[0] + 24, im.shape[1] + 40, 3), 255); out[12:-12, 20:-20] = im
Image.fromarray(out.astype('uint8')).save(sys.argv[2]); print(sys.argv[2], out.shape[1], 'x', out.shape[0], 'fondo', fondo)
