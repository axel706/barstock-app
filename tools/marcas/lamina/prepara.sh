#!/bin/bash
# Baja a CARPETA/ico y CARPETA/dl los iconos y las letras de la app, para que el motor de prueba las tenga sin red. Una vez por lote.
# uso: bash tools/marcas/lamina/prepara.sh CARPETA
set -e
cd "$1"; mkdir -p ico dl
saca(){ local t; t="$(npm pack --silent "$1")"; tar -xzf "$t" -C "$2"; rm "$t"; }
saca @tabler/icons-webfont ico
mkdir -p dl/m dl/j; saca @fontsource-variable/manrope dl/m; saca @fontsource-variable/plus-jakarta-sans dl/j
cp dl/m/package/files/manrope-latin-wght-normal.woff2 dl/f1.woff2; cp dl/j/package/files/plus-jakarta-sans-latin-wght-normal.woff2 dl/f2.woff2
cat > dl/manrope.css <<'C'
@font-face{font-family:'Manrope';font-weight:200 800;src:url(/__r/dl/f1.woff2) format('woff2')}
@font-face{font-family:'Plus Jakarta Sans';font-weight:200 800;src:url(/__r/dl/f2.woff2) format('woff2')}
C
ls ico/package/dist/tabler-icons.min.css dl/*.woff2
