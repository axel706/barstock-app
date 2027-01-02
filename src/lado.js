(() => {
  if (window.BarStockLado) return;

  // ── BarStock y HouStock: una app con dos lados ───────────────────────
  //
  // Axel, 2027-01-01: "ampliemos BarStock como una familia… HouStock", para
  // lo del restaurante que no es bar. "No sería app independiente, dejas
  // pulsado el logo de BarStock y cambias a HouStock". Groceries es lo
  // primero que vive allí.
  //
  // Aquí, sólo de qué lado se está y quién tiene los dos. Lo que se ve,
  // en mobile-houstock.js; el armazón (mobile-shell.js) pregunta aquí qué
  // pestañas tocan y a qué pantalla se va.
  //
  // ── Quién tiene los dos lados ───────────────────────────────────────
  //
  // Donde Groceries está encendido, todos menos el bartender invitado:
  // los mismos que hoy ven su tarjeta y pueden hacer algo con ella. Sin
  // tabla nueva. Las cuentas que sean SÓLO de HouStock son otra fase y
  // necesitan un dato en la base.
  //
  // ── Quien nunca cambia no nota nada ─────────────────────────────────
  //
  // Hasta que alguien pasa a HouStock por primera vez en este teléfono
  // (`estrenado`), el bar sigue como estaba: la tarjeta de Groceries en su
  // Home, y al tocarla, sus pantallas con la barra y los colores del bar.
  // Después, la tarjeta se muda: en el Home del bar sólo sale los domingos
  // desde las 4 PM sin contar, que es un recordatorio y no una puerta, o
  // mientras haya un conteo abierto o en pausa.

  const CLAVE = 'bs_lado', ESTRENO = 'bs_lado_estreno';
  const HOME = 'hou-home';
  const leer = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const apuntar = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const G = () => window.BarStockGroceries;

  let _lado = leer(CLAVE) === 'house' ? 'house' : 'bar';
  const _oyentes = new Set();
  const alCambiar = (fn) => { _oyentes.add(fn); return () => _oyentes.delete(fn); };

  function hay() {
    const g = G(), P = window.BarStockGuest;
    if (!g || (P && P.activo && P.activo())) return false;
    const e = g.estado();
    return !!(e.hay && e.encendido);
  }
  // Lo guardado sobrevive a una locación sin HouStock: allí se ve el bar, y
  // al volver a una que sí lo tiene se abre donde se dejó.
  const guardado = () => _lado;
  const actual = () => (_lado === 'house' && hay() ? 'house' : 'bar');
  const estrenado = () => leer(ESTRENO) === '1';

  function fijar(l) {
    const antes = actual();
    _lado = l === 'house' ? 'house' : 'bar';
    apuntar(CLAVE, _lado);
    if (_lado === 'house') apuntar(ESTRENO, '1');
    if (antes !== actual()) _oyentes.forEach(f => { try { f(actual()); } catch (e) { console.warn('[lado]', e); } });
  }

  // Adónde se va de verdad al pedir una pantalla, y de qué lado queda la
  // app. `lado` de la pantalla: 'house', 'ambos' (More, Settings) o nada,
  // que es el bar. Un aviso que abre Orders devuelve al bar: su barra no
  // tiene esa pestaña.
  function destino(id, pant) {
    if (!hay()) return id === HOME ? 'home' : id;
    if (id === 'home') return actual() === 'house' && pant && pant.has(HOME) ? HOME : id;
    const de = ((pant && pant.get(id)) || {}).lado || 'bar';
    if (id === HOME || (de === 'house' && estrenado())) { if (actual() !== 'house') fijar('house'); }
    else if (de === 'bar' && actual() === 'house') fijar('bar');
    return id;
  }

  // ¿Va la tarjeta de Groceries en el Home del BAR?
  function enElBar(tarjeta) {
    if (!tarjeta || !hay() || !estrenado()) return !!tarjeta;
    // Un conteo a medias se queda a la vista: nadie lo pierde por cambiar.
    return !!tarjeta.abierto || G().lugar({ contado: tarjeta.contado }) === 'segunda';
  }

  window.BarStockLado = { hay, actual, guardado, estrenado, fijar, destino, enElBar, alCambiar, HOME };
})();
