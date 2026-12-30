# uso: ver.py URL SALIDA_PREFIJO guion.json   guion: [["js","..."],["espera",ms],["foto","nombre"],["mira","expr"]]
import gi,sys,os,json,subprocess
gi.require_version('Gtk','3.0');gi.require_version('WebKit2','4.1')
from gi.repository import Gtk,WebKit2,GLib
url,pref,g=sys.argv[1],sys.argv[2],json.load(open(sys.argv[3]))
w=Gtk.Window(type=Gtk.WindowType.POPUP);A,H=(int(sys.argv[4]),int(sys.argv[5])) if len(sys.argv)>5 else (440,956);w.set_default_size(A,H);w.move(0,0)
v=WebKit2.WebView();st=v.get_settings()
st.set_user_agent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')
st.set_property('hardware-acceleration-policy',WebKit2.HardwareAccelerationPolicy.ALWAYS)
st.set_enable_write_console_messages_to_stdout(False)
w.add(v);w.show_all();v.load_uri(url)
def sig(i):
    if i>=len(g): Gtk.main_quit();return False
    k,a=g[i]
    if k=='espera': GLib.timeout_add(a,sig,i+1)
    elif k=='foto':
        def saca():
            subprocess.run(['import','-window','root','-depth','8',pref+a+'.png']);sig(i+1);return False
        def otra():
            v.evaluate_javascript("document.documentElement.style.opacity='1';0",-1,None,None,None,None);v.queue_draw();GLib.timeout_add(400,saca);return False
        v.evaluate_javascript("document.documentElement.style.opacity='.999';0",-1,None,None,None,None);v.queue_draw();GLib.timeout_add(400,otra)
    elif k=='tecla':
        subprocess.run(['xdotool']+a);GLib.timeout_add(500,sig,i+1)
    elif k=='clic':
        def pos(o,r):
            x,y=json.loads(o.evaluate_javascript_finish(r).to_string())
            subprocess.run(['xdotool','mousemove',str(int(x*2)),str(int(y*2)),'click','1']);GLib.timeout_add(300,sig,i+1)
        v.evaluate_javascript("(()=>{const r=document.querySelector('"+a+"').getBoundingClientRect();return JSON.stringify([r.x+r.width/2,r.y+r.height/2])})()",-1,None,None,None,pos)
    else:
        def fin(o,r):
            try:
                x=o.evaluate_javascript_finish(r)
                if k=='mira': print(a[-40:],'=>',x.to_string())
            except Exception as e: print('ERR',a[:80],e)
            sig(i+1)
        v.evaluate_javascript(a,-1,None,None,None,fin)
    return False
sig(0);GLib.timeout_add_seconds(int(os.environ.get("T","150")),Gtk.main_quit);Gtk.main()
