/*
 * ── Correr el código de index.html de verdad, en jsdom ────────────────
 *
 * Por qué existe (docs/plan-index.md): la cuenta de órdenes vive en el
 * bloque grande de index.html (getEffectiveOrder, computeToOrder,
 * autoOrder…) y ninguna prueba la ejecutaba: las que la necesitaban se
 * escribían su propia imitación de una línea. Al partir el index, romper
 * la de verdad habría dejado todo en verde. Esto saca el bloque TAL CUAL
 * del index.html y lo corre, para que las pruebas congelen lo que da hoy.
 *
 * Cuando una parte salga del index a src/, este cargador cargará ese
 * archivo en su lugar, y la MISMA prueba tiene que seguir dando lo mismo:
 * es la red para mover sin cambiar.
 *
 *   const { cargar } = require('./cargar-index');
 *   const w = cargar({ estado, mapeos, antes(w) {…}, cambiar(src) {…} });
 *
 * `cambiar` existe para que la prueba demuestre que atrapa un error:
 * carga una copia rota a propósito y comprueba que el resultado cambia.
 * No es para nada más.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const RAIZ = path.join(__dirname, '..');
// El bloque grande se reconoce por su primera línea: se busca así y no por
// su posición, porque el orden de los <script> del index cambia al moverlos.
// El contexto de cada ventana, fuera de ella: guardado como propiedad de
// la ventana, jsdom lo devuelve envuelto y vm ya no lo reconoce.
const CTX = new WeakMap();
// Era `const BASE_STORAGE_KEY…`; esa línea se fue con el estado a src/state.js.
// Era la primera línea de loadTheme; el tema se fue a src/apariencia.js.
// Ahora es el arranque del bloque, que se queda en él hasta el final (la
// segunda línea era resetLegacyValuesIfNeeded, quitada en la fase 3).
const MARCA = 'reconcileLoadedMaster();\nsaveState();';
// Los pedazos del bloque grande que ya viven en src/, en el orden en que el
// index los carga antes de él (fase 2 de docs/plan-index.md).
const SALIDOS = ['src/rest-paginado.js', 'src/utiles.js', 'src/name-match.js', 'src/order-math.js', 'src/vendor-rules.js', 'src/state.js', 'src/no-match.js', 'src/order-compare.js', 'src/order-export.js', 'src/data-tools.js', 'src/file-import.js', 'src/item-save.js', 'src/vendor-panel.js', 'src/inventory-panel.js', 'src/pour-iq-chip.js', 'src/render.js', 'src/copy-prices.js', 'src/apariencia.js', 'src/menus.js'];

// El bloque grande, esté donde esté: escrito en el index o, desde el paso
// 33 de docs/plan-index.md, en src/arranque.js (lo que quedó de él: el
// arranque). bloqueCon exige que esté en UN solo sitio.
function bloqueGrande() {
  const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  return { html, codigo: bloqueCon(MARCA) };
}

// Cualquier otro bloque escrito dentro del index, por un texto suyo que
// no se repita (el de tiempo real, por su bandera de arranque).
// El bloque que lleva `marca`, esté donde esté: dentro del index o, desde
// la fase 2 de docs/plan-index.md, en el módulo de src/ al que se movió.
// Sigue al código: la misma prueba carga lo mismo antes y después de
// moverlo. Tiene que estar en UN solo sitio (en dos sería que el traslado
// se quedó a medias y corre dos veces).
function bloqueCon(marca) {
  const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  const bs = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(x => x.includes(marca));
  const mods = [...html.matchAll(/<script[^>]*\bsrc="(src\/[^"?]+\.js)/g)].map(m => m[1])
    .map(f => fs.readFileSync(path.join(RAIZ, f), 'utf8')).filter(x => x.includes(marca));
  const todos = bs.concat(mods);
  if (todos.length !== 1) throw new Error('cargar-index: ' + todos.length + ' sitios con ' + marca);
  return todos[0];
}

function cargar(op) {
  op = op || {};
  const { html, codigo } = bloqueGrande();
  // El DOM del index sin ningún script: los módulos de src/ no se cargan.
  // Lo que el bloque pide de ellos, lo pone la prueba en `antes`.
  const dom = new JSDOM(require('./index-entero').indexEntero(html).replace(/<script[\s\S]*?<\/script>/g, ''), {
    url: 'https://app.test/', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  CTX.set(w, dom.getInternalVMContext());
  w.BARSTOCK_CONFIG = { LOCATION_NAME: op.locacion || 'DEVELOP' };
  // Nada sale a la red: una llamada que se escape contesta vacío y queda
  // apuntada, para que la prueba pueda decir que no hubo ninguna.
  w.__llamadas = [];
  w.fetch = async (url, o) => { w.__llamadas.push({ url: String(url), metodo: (o && o.method) || 'GET' }); return { ok: true, status: 200, json: async () => [], text: async () => '[]' }; };
  if (op.mapeos) w.__vendorMappings = op.mapeos;
  if (op.estado) {
    const suf = String(w.BARSTOCK_CONFIG.LOCATION_NAME).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    w.localStorage.setItem('crown_inventory_v14_' + suf, JSON.stringify(op.estado));
  }
  // La marca de la migración vieja que ponía los precios a 0 (quitada en
  // la fase 3): se pone como en cualquier navegador de verdad, salvo que
  // la prueba quiera un navegador nuevo, sin ella.
  if (!op.sinMarcaVieja) w.localStorage.setItem('crown_inventory_value_reset_v241', 'done');
  if (op.antes) op.antes(w);
  // Lo que ya salió del bloque grande a src/ se corre antes que él, como
  // en el index (cada uno con su <script src> justo antes del bloque).
  // `cambiar` recibe TODO junto (estos archivos y el bloque): la prueba de
  // que la red atrapa un cambio sigue valiendo para lo que se movió, y el
  // texto que rompe se busca donde esté. Después se vuelve a partir.
  const SEP = '\n/*__cargar_index_corte__*/\n';
  const partes = SALIDOS.map(f => fs.readFileSync(path.join(RAIZ, f), 'utf8')).concat([codigo]);
  let todo = partes.join(SEP);
  if (op.cambiar) todo = op.cambiar(todo);
  const trozos = todo.split(SEP);
  if (trozos.length !== partes.length) throw new Error('cargar-index: cambiar() rompió el corte entre archivos');
  SALIDOS.forEach((f, i) => correr(w, trozos[i], f));
  correr(w, trozos[trozos.length - 1]);
  return w;
}

// Como un <script> del navegador y no con eval: los const y let de un
// <script> se ven desde los demás scripts de la página, y los de un eval
// no salen del eval. Al partir el index en archivos, esa diferencia es
// justo la que importa (`state`, `activeVendorTab` son let).
function correr(w, src, nombre) {
  new vm.Script(src, { filename: nombre || 'index.html' }).runInContext(CTX.get(w));
}
// Lo que vive en el ámbito global léxico (const/let), para leerlo desde
// la prueba: `leer(w, 'STORAGE_KEY')`.
function leer(w, expr) {
  const k = '__leer_' + Math.random().toString(36).slice(2);
  correr(w, 'window.' + k + ' = (' + expr + ');', 'leer');
  const v = w[k]; delete w[k]; return v;
}

// El código que era el index: él más lo que ya salió de su bloque grande.
// Para las pruebas que buscan algo "en todo lo del index" y tienen que
// seguir encontrándolo aunque se mueva.
function delIndex() {
  const arranque = path.join(RAIZ, 'src/arranque.js');
  return [fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8')]
    .concat(SALIDOS.map(f => fs.readFileSync(path.join(RAIZ, f), 'utf8')))
    .concat(fs.existsSync(arranque) ? [fs.readFileSync(arranque, 'utf8')] : []).join('\n');
}

module.exports = { cargar, bloqueGrande, bloqueCon, leer, correr, delIndex, MARCA, SALIDOS };
