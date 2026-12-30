#!/bin/bash
# uso: corre.sh URL PREFIJO guion.json [ancho alto]   (WebKitGTK, el motor del iPhone, sin red)
D="$(cd "$(dirname "$0")" && pwd)"
for P in python3 /usr/bin/python3.12 /usr/bin/python3; do $P -c "import gi" 2>/dev/null && break; done   # el python del sistema que trae gi
env -u https_proxy -u http_proxy -u HTTPS_PROXY -u HTTP_PROXY GDK_SCALE=2 WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 timeout ${T:-150} xvfb-run -a -s "-screen 0 880x1912x24" "$P" "$D/ver.py" "$@" 2>&1 | grep -v -i "warning\|^$\|dbus" | tail -40
