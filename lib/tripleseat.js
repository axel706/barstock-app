const { resumir } = require('./resumir');
const Paquetes = require('../src/bar-packages.js');
// La sesión ya la comprobó api/integrations.js. Lo demás que comparte
// con Toast vive en lib/integracion.js.
const { pedir: pedirComun, recortar, revisar, valor, faltan } = require('./integracion');

// ── TripleSeat, sólo lectura ─────────────────────────────────────────
//
// Fase 1: conectar y MIRAR la forma real de los datos (eventos, sus
// invitados, el paquete de bebidas) antes de construir nada encima. Este
// archivo no escribe nada, ni en Supabase ni en TripleSeat; desde el
// 2026-12-02 la carga diaria (lib/tripleseat-cron.js) guarda en Supabase
// lo que da la acción `eventos`, para que la app no le pregunte a
// TripleSeat cada vez. La credencial además
// sólo tiene scopes de lectura (events, bookings, locations, menus...),
// así que aunque lo intentara, TripleSeat no le dejaría.
//
// ── Sin página de OAuth ──────────────────────────────────────────────
//
// TripleSeat acepta `grant_type=client_credentials`: el UID y el secret
// de la app se cambian por un token servidor con servidor. Axel lo probó
// con curl y devolvió un token de 2 horas. No hace falta redirección ni
// callback.
//
// ── Por qué varias rutas por acción ──────────────────────────────────
//
// La documentación de TripleSeat no se pudo abrir desde donde se
// escribió esto. En vez de adivinar UNA ruta y fallar con un 404 sin
// explicación, cada acción prueba las candidatas en orden y dice qué
// contestó cada una. La primera vez que esto corra se sabrá cuál es la
// buena, y entonces la lista se queda en una. Es lo mismo que se hizo
// con MarginEdge.
//
// ── Variables de entorno ─────────────────────────────────────────────
//
//   TRIPLESEAT_CLIENT_ID       el UID de la app, Secret
//   TRIPLESEAT_CLIENT_SECRET   el secret de la app, Secret

const BASE = 'https://api.tripleseat.com';
const TOKEN_URL = BASE + '/oauth2/token';

const RUTAS = {
  locations: ['/v1/locations.json', '/v1/sites.json'],
  events:    ['/v1/events.json'],
  bookings:  ['/v1/bookings.json'],
  // /v1/events.json viene por orden de creación, no por fecha del evento:
  // la última de sus 121 páginas tenía eventos de nov-2026 a oct-2027
  // mezclados. Para "lo de las próximas dos semanas" hay que pedirle a
  // TripleSeat que filtre, y ésta es la ruta de búsqueda. Sin probar.
  search:    ['/v1/events/search.json'],
  // Lo elegido del menú de un evento. La credencial trae el permiso
  // menu_item_selections:read, pero no se sabe aún dónde vive: anidado
  // bajo el evento o suelto con el evento como parámetro.
  menu:      ['/v1/events/{event_id}/menu_item_selections.json', '/v1/menu_item_selections.json'],
  // UN evento entero. menu_item_selections salió vacío incluso en el
  // evento 58038602, cuya hoja de cocina dice "Silver Open Bar": el menú
  // del BEO no vive ahí. show_financial sólo lo menciona una página de
  // terceros, no la ayuda oficial; por eso va primero y, si no contesta,
  // se prueba el evento sin él.
  detalle:   ['/v1/events/{event_id}.json?show_financial=true', '/v1/events/{event_id}.json'],
  // El catálogo de menús. Las líneas de un documento traen display_name
  // vacío y una description que pega el nombre a su texto sin separarlo
  // ("Silver Open Barhand crafted brews…"), así que el nombre no se
  // puede cortar de ahí. Pero cada línea trae menu_item_id, y en el
  // catálogo ese producto tiene su nombre limpio. La ruta exacta no se
  // sabe: se prueban las dos.
  catalogo:  ['/v1/menu_items.json', '/v1/menus.json']
};

// Sólo estos parámetros pasan del navegador a TripleSeat, cada uno con
// la forma que puede tener. Una lista blanca y no un reenvío ciego: esta
// función lleva una credencial, y lo que pasa termina dentro de la URL.
const CIFRAS = /^\d+$/;
const FECHA = /^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})$/;
const PARAMS_OK = {
  site_id: CIFRAS, location_id: CIFRAS, page: CIFRAS, event_id: CIFRAS,
  event_start_date: FECHA, event_end_date: FECHA, start_date: FECHA, end_date: FECHA,
  order: /^[a-z_]{1,30}$/, sort_direction: /^(asc|desc)$/
};

// Lo que una acción no puede ir a buscar sin tener.
const REQUIERE = { menu: ['event_id'], detalle: ['event_id'], eventos: ['location_id', 'event_start_date', 'event_end_date'] };

const LIMITE_MUESTRA = 2;

// ── El texto libre no sale en el resumen ─────────────────────────────
//
// `resumir` enseña cada valor de un campo si tiene 40 o menos
// distintos. Con 50 eventos, `description` tenía ~35 y salió entera:
// nombres de clientes, de una empleada y lo que cada uno escribió. Y
// era la parte del panel de la que se dijo que se podía mandar en una
// captura.
//
// Dos reglas, porque la primera sola no basta: un campo nuevo que
// TripleSeat añada mañana no estará en la lista.
//   1. Estos campos de eventos y reservas los escribe una persona:
//      nunca sus valores.
//   2. En cualquier campo, un valor de más de LARGO_LIBRE caracteres es
//      texto libre, aunque el campo no esté en la lista.
// Los nombres de `locations` sí salen: son restaurantes, no clientes.
const TEXTO_LIBRE = ['description', 'name', 'post_as', 'lost_reason_details'];
const CON_CLIENTES = ['events', 'search', 'bookings', 'menu', 'detalle'];
const LARGO_LIBRE = 80;

function sinTextoLibre(campos, accion) {
  const fijos = CON_CLIENTES.includes(accion) ? TEXTO_LIBRE : [];
  const out = {};
  for (const [k, v] of Object.entries(campos || {})) {
    const valores = v && typeof v === 'object' ? Object.keys(v) : null;
    const libre = valores && (fijos.includes(k) || valores.some(x => x.length > LARGO_LIBRE));
    out[k] = libre ? valores.length + ' valores distintos (texto libre)' : v;
  }
  return out;
}

const pedir = (url, opciones) => pedirComun(url, opciones, 'TripleSeat');

// El token NUNCA sale de esta función. Se devuelve sólo si el login
// funcionó, cuándo caduca y qué permisos trae.
async function login() {
  const cuerpo = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: valor('TRIPLESEAT_CLIENT_ID'),
    client_secret: valor('TRIPLESEAT_CLIENT_SECRET')
  });
  const r = await pedir(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: cuerpo.toString()
  });
  const c = r.cuerpo || {};
  if (!r.ok || !c.access_token) {
    // Lo que dijo TripleSeat, tal cual, más cómo es la credencial sin
    // enseñarla. Nada de adivinar la causa.
    return {
      ok: false, status: r.status, respuesta: recortar(r.cuerpo || r.texto),
      revision: { TRIPLESEAT_CLIENT_ID: revisar('TRIPLESEAT_CLIENT_ID'),
                  TRIPLESEAT_CLIENT_SECRET: revisar('TRIPLESEAT_CLIENT_SECRET') }
    };
  }
  return { ok: true, accessToken: c.access_token, expiraEnSegundos: c.expires_in, permisos: c.scope || null };
}

const pasa = (k, params) => {
  const v = params && params[k];
  return v !== undefined && v !== null && PARAMS_OK[k].test(String(v)) ? String(v) : null;
};

// Un parámetro que va dentro de la ruta ({event_id}) no se repite en la
// query. Si no pasa la lista blanca, la ruta no se construye: null.
function url(ruta, params) {
  const enRuta = [];
  let falto = false;
  const camino = ruta.replace(/\{(\w+)\}/g, (_, k) => {
    enRuta.push(k);
    const v = pasa(k, params);
    if (v === null) { falto = true; return ''; }
    return encodeURIComponent(v);
  });
  if (falto) return null;
  const u = new URL(BASE + camino);
  for (const k of Object.keys(PARAMS_OK)) {
    if (enRuta.includes(k)) continue;
    const v = pasa(k, params);
    if (v !== null) u.searchParams.set(k, v);
  }
  return u.toString();
}

// TripleSeat puede devolver el array suelto o envuelto ({ events: [...] }),
// y cada elemento a su vez envuelto ({ event: {...} }). No se sabe
// todavía cuál: se busca el primer array y se desenvuelve lo de dentro.
function sacarLista(cuerpo) {
  let lista = null;
  if (Array.isArray(cuerpo)) lista = cuerpo;
  else if (cuerpo && typeof cuerpo === 'object') {
    for (const k of Object.keys(cuerpo)) if (Array.isArray(cuerpo[k])) { lista = cuerpo[k]; break; }
  }
  if (!lista) return null;
  return lista.map(x => {
    if (x && typeof x === 'object') {
      const ks = Object.keys(x);
      if (ks.length === 1 && x[ks[0]] && typeof x[ks[0]] === 'object' && !Array.isArray(x[ks[0]])) return x[ks[0]];
    }
    return x;
  });
}

// Lo que viene junto a la lista en el cuerpo ({ events: [...], total_pages: 12 }).
// La primera página de eventos resultó ser de 2021: sin saber cuántas
// hay, no se llega a las de ahora. Los valores sueltos se dicen tal
// cual; un objeto o una lista, sólo por los nombres que lleva.
function envoltorio(cuerpo) {
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return null;
  const out = {};
  let lista = false;
  for (const [k, v] of Object.entries(cuerpo)) {
    if (Array.isArray(v) && !lista) { lista = true; continue; }   // la lista, que ya va aparte
    if (v === null || typeof v !== 'object') out[k] = v;
    else out[k] = Array.isArray(v) ? '[' + v.length + ']' : Object.keys(v);
  }
  return Object.keys(out).length ? out : null;
}

// La forma de lo anidado: qué campos son objetos o listas, en cuántos
// registros vienen y qué NOMBRES llevan dentro. Nunca un valor: ahí va
// el contacto del cliente. `resumir` se los salta, y es justo donde
// estaría el menú o el paquete de bebidas, si TripleSeat lo da.
function forma(lista) {
  const out = {};
  const nombre = (k, v) => k + (Array.isArray(v) ? '[]' : (v && typeof v === 'object' ? '{}' : ''));
  for (const fila of lista || []) {
    if (!fila || typeof fila !== 'object') continue;
    for (const [k, v] of Object.entries(fila)) {
      if (!v || typeof v !== 'object') continue;
      const f = out[k] = out[k] || { tipo: Array.isArray(v) ? 'lista' : 'objeto', veces: 0, claves: new Set() };
      f.veces++;
      const dentro = Array.isArray(v) ? v : [v];
      for (const x of dentro) {
        if (x && typeof x === 'object' && !Array.isArray(x)) {
          for (const [k2, v2] of Object.entries(x)) f.claves.add(nombre(k2, v2));
        }
      }
    }
  }
  for (const f of Object.values(out)) f.claves = Array.from(f.claves).sort();
  return out;
}

// ── El tipo de bar ───────────────────────────────────────────────────
//
// TripleSeat no lo tiene como campo, ni en el menú del evento (la ruta
// contesta, vacía, incluso en eventos confirmados). Lo escribe el
// planificador online dentro de `description`, con una forma fija:
//
//   Date: …  Guests: …  Room: …  Food: …
//   Drinks: Consumption bar; Non-Alcoholic Beverage Package
//   …
//   Online planner ref: <uuid>
//
// Sólo se lee la línea `Drinks:` de descripciones que llevan la marca
// del planificador. Un cliente que escribe "Drinks: open bar for my
// sister" en su mensaje es texto libre: no se cuenta como paquete y,
// sobre todo, no se enseña. Por la misma razón un "paquete" demasiado
// largo para ser un nombre de paquete se cuenta sin enseñarse.
const MARCA_PLANIFICADOR = /Online planner ref:/;
const LINEA_BEBIDAS = /^Drinks:[ \t]*(.*)$/m;
const LARGO_PAQUETE = 60;

function bebidas(lista) {
  const out = { conLinea: 0, delPlanificadorSinLinea: 0, sinPlanificador: 0, paquetes: {}, confirmados: {} };
  for (const e of lista || []) {
    const d = String((e && e.description) || '').replace(/\r/g, '');
    if (!MARCA_PLANIFICADOR.test(d)) { out.sinPlanificador++; continue; }
    const m = LINEA_BEBIDAS.exec(d);
    if (!m) { out.delPlanificadorSinLinea++; continue; }
    out.conLinea++;
    for (const crudo of m[1].split(';')) {
      const p = crudo.trim();
      if (!p) continue;
      const k = p.length > LARGO_PAQUETE ? '(texto largo)' : p;
      out.paquetes[k] = (out.paquetes[k] || 0) + 1;
      // Lo que de verdad va a pasar por la barra: un LOST o un PROSPECT
      // con "Open bar" no pide una botella.
      if (e.status === 'DEFINITE') out.confirmados[k] = (out.confirmados[k] || 0) + 1;
    }
  }
  return out;
}

// ── Los campos personalizados ────────────────────────────────────────
//
// WJM puede haber creado en TripleSeat sus propios campos ("Bar
// Package", "Market"...) en el evento o en su reserva. `resumir` no los
// ve porque van en listas, y en dos eventos de muestra sólo salieron
// fechas de depósito: dos no bastan para saber si existe uno de bar.
//
// Se dice el NOMBRE de cada campo y en cuántos eventos sale. Los
// valores, sólo si son pocos y cortos, como un desplegable. Y nunca los
// de un campo que por su nombre guarda a una persona: un "On-site
// Contact" con tres valores distintos son tres nombres de clientes.
const MAX_VALORES_CAMPO = 15;
const LARGO_VALOR_CAMPO = 60;
const CAMPO_DE_PERSONA = /name|contact|phone|email|mail|tel|address|cell|mobile|guest of honor|honoree/i;

function camposDe(lista, sacar) {
  const vistos = {};
  for (const e of lista || []) {
    for (const c of sacar(e) || []) {
      if (!c || typeof c !== 'object') continue;
      const n = String(c.custom_field_name || c.custom_field_slug || '(sin nombre)');
      const v = c.value == null || String(c.value).trim() === '' ? '(vacio)' : String(c.value).trim();
      const f = vistos[n] = vistos[n] || { veces: 0, valores: {} };
      f.veces++;
      f.valores[v] = (f.valores[v] || 0) + 1;
    }
  }
  for (const [n, f] of Object.entries(vistos)) {
    const vs = Object.keys(f.valores);
    if (CAMPO_DE_PERSONA.test(n) || vs.length > MAX_VALORES_CAMPO || vs.some(x => x.length > LARGO_VALOR_CAMPO)) {
      f.valores = vs.length + ' valores distintos (texto libre)';
    }
  }
  return vistos;
}

function personalizados(lista) {
  const categorias = {};
  for (const e of lista || []) {
    for (const c of (e && Array.isArray(e.category_totals) ? e.category_totals : [])) {
      const n = String((c && c.name) || '(sin nombre)').trim();
      categorias[n] = (categorias[n] || 0) + 1;
    }
  }
  return {
    evento: camposDe(lista, e => e && Array.isArray(e.custom_fields) ? e.custom_fields : []),
    reserva: camposDe(lista, e => e && e.booking && Array.isArray(e.booking.custom_fields) ? e.booking.custom_fields : []),
    categorias
  };
}

// ── Un evento que SÍ tenga bebida, para probar su menú ───────────────
//
// La ruta de menu_item_selections es la correcta según la ayuda de
// TripleSeat, y contestó vacía en tres eventos. Pero esos tres eran los
// primeros de la lista, sin elegir. 33 de 50 eventos traen la categoría
// Beverage con importe, y ese importe sale de alguna línea cobrada. Aquí
// se dicen los ids de los que tienen Beverage por encima de cero, los
// confirmados primero, para que el panel pruebe el menú con uno de ésos.
// Un id no es un dato de cliente.
const MAX_CON_BEBIDA = 5;
const ORDEN_ESTADO = { DEFINITE: 0, TENTATIVE: 1, PROSPECT: 2 };

function eventosConBebida(lista) {
  const con = (lista || []).filter(e => e && e.id != null && Array.isArray(e.category_totals) &&
    e.category_totals.some(c => c && /^beverage$/i.test(String(c.name || '').trim()) && Number(c.total) > 0));
  con.sort((a, b) => (ORDEN_ESTADO[a.status] ?? 9) - (ORDEN_ESTADO[b.status] ?? 9));
  return con.slice(0, MAX_CON_BEBIDA).map(e => e.id);
}

// ── Dónde están los productos cobrados de un evento ──────────────────
//
// No se sabe en qué parte del evento guarda TripleSeat lo que sale en
// la hoja de cocina (FOOD, BEVERAGE...). En vez de adivinar un nombre,
// se recorre todo y se apunta cada lista de cosas que tienen nombre y
// además cantidad, precio o total: eso es un producto cobrado. Se dice
// la ruta, la categoría de encima si la hay, y los nombres. Un nombre
// de producto no es un dato de cliente; lo que cuelga de un contacto
// no se recorre.
const PARECE_COBRO = /^(quantity|qty|price|unit_price|total|amount|cost|per_person|price_per_person)$/i;
const RAMA_DE_PERSONA = /contact|owner|creator|updator|manager|lead|account|user/i;
const PROFUNDIDAD = 8;

// La primera versión sólo reconocía un producto si traía `name` y un
// precio o cantidad. Así encontró category_totals y se saltó lo que
// importaba: en el evento 58038602, documents[].line_items, que es el
// "Contract & Event Order" del que sale la hoja de cocina. Ahora una
// lista que se LLAMA línea o items cuenta como productos aunque sus
// campos se llamen de otra forma, y el nombre y la categoría se buscan
// en varios campos posibles. Y se dicen los nombres de los campos de
// cada línea, para que la próxima vez no haya que adivinar.
const LISTA_DE_LINEAS = /(^|_)(line_items|items|lines|menu_items|selections)$/i;
// `display_name` va primero: es "Silver Open Bar". `description` en las
// líneas de un documento es el nombre pegado a su texto largo ("Silver
// Open Barhand crafted brews | house wine..."), y buscándolo ahí salían
// todas como "(texto largo)".
const CAMPOS_NOMBRE = ['display_name', 'name', 'title', 'item_name', 'menu_item_name', 'description'];
// Los mismos sin `description`: con ésos se ENCUENTRA una línea; con
// éstos se NOMBRA (abajo, en anotar).
const CAMPOS_NOMBRE_SEGURO = CAMPOS_NOMBRE.filter(k => k !== 'description');
const MAX_ITEMS_GRUPO = 50;
const corto = (v) => (typeof v === 'string' && v.trim() && v.trim().length <= LARGO_PAQUETE ? v.trim() : null);
const CAMPOS_CATEGORIA = ['category_name', 'category', 'menu_category_name', 'category_title'];

const primerTexto = (o, campos) => {
  for (const k of campos) {
    const v = o[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.name === 'string' && v.name.trim()) return v.name.trim();
  }
  return '';
};

// El primer trozo de texto de un HTML: en "<p><strong><u>Silver Open
// Bar</u></strong></p><p>hand crafted…" es "Silver Open Bar".
function primerTrozo(html) {
  if (typeof html !== 'string') return null;
  const m = /(?:^|>)\s*([^<>]*\S)\s*(?:<|$)/.exec(html);
  return m ? corto(m[1].replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')) : null;
}

function lineas(raiz) {
  const grupos = {};
  // La locación del evento: con ella se reconoce cada paquete con SU lista
  // (src/bar-packages.js). Sin locación, como sin lista.
  const locacion = raiz && (raiz.location_id ?? (raiz.location && raiz.location.id));
  function anotar(ruta, heredada, items) {
    for (const it of items) {
      const categoria = primerTexto(it, CAMPOS_CATEGORIA) || heredada || null;
      const k = ruta + '|' + (categoria || '');
      const g = grupos[k] = grupos[k] || { ruta, categoria, veces: 0, nombres: {}, items: [], claves: new Set() };
      // El paquete de bar (Axel, 2026-11-29, con la hoja de Crown): el
      // nombre viene escrito a mano y pegado a su descripción, así que se
      // RECONOCE por cómo empieza el texto contra la lista de su locación
      // (src/bar-packages.js). Lo que no casa sale como no reconocido.
      const paquete = Paquetes.reconocer(locacion,
        [it.display_name, primerTrozo(it.long_description), it.description], it.price ?? it.unit_price);
      // El nombre que se enseña: el del paquete reconocido, o un campo de
      // NOMBRE de la línea. Nunca la descripción: con 60 letras o menos
      // salía tal cual, y una línea escrita a mano ("Champagne toast for
      // the bride and her sister…") llevaba al cliente.
      const n = paquete.clave ? paquete.nombre : primerTexto(it, CAMPOS_NOMBRE_SEGURO);
      const nombre = n ? (n.length > LARGO_PAQUETE ? '(texto largo)' : n)
        : (typeof it.description === 'string' && it.description.trim() ? '(texto libre)' : '(sin nombre)');
      g.veces++;
      g.nombres[nombre] = (g.nombres[nombre] || 0) + 1;
      // Las cifras de cada línea: cuántos, a cuánto y el total. Son de un
      // producto, no de una persona, y son lo que dice cuánto bar hay.
      if (g.items.length < MAX_ITEMS_GRUPO) {
        g.items.push({
          nombre,
          cantidad: it.quantity ?? it.qty ?? null,
          precio: it.price ?? it.unit_price ?? null,
          total: it.total_price ?? it.total ?? it.amount ?? null,
          seccion: corto(it.section),
          // Aquí estaban los campos de diagnóstico (texto, esqueleto,
          // primero, menu_item_id) con los que se buscó cómo cortar el
          // nombre: ya cumplieron y se quitaron.
          paquete
        });
      }
      for (const c of Object.keys(it)) g.claves.add(c);
    }
  }
  function andar(v, ruta, categoria, nivel) {
    if (!v || typeof v !== 'object' || nivel > PROFUNDIDAD) return;
    if (Array.isArray(v)) {
      const objs = v.filter(x => x && typeof x === 'object' && !Array.isArray(x));
      const ultimo = ruta.split('.').pop();
      const cobros = LISTA_DE_LINEAS.test(ultimo)
        ? objs
        : objs.filter(x => primerTexto(x, CAMPOS_NOMBRE) && Object.keys(x).some(k => PARECE_COBRO.test(k)));
      if (cobros.length) anotar(ruta, categoria, cobros);
      for (const x of objs) andar(x, ruta + '[]', (typeof x.name === 'string' ? x.name : categoria), nivel + 1);
      return;
    }
    for (const [k, x] of Object.entries(v)) {
      if (RAMA_DE_PERSONA.test(k)) continue;
      if (x && typeof x === 'object') andar(x, ruta ? ruta + '.' + k : k, categoria, nivel + 1);
    }
  }
  andar(raiz, '', null, 0);
  return Object.values(grupos).map(g => Object.assign(g, { claves: Array.from(g.claves).sort() }));
}

// Los productos del catálogo, estén donde estén: un menú puede traer
// sus productos directos o por secciones. Un producto es algo con id y
// nombre que además tiene precio o categoría. Se apunta el menú (o la
// sección) del que cuelga. La descripción larga no sale.
const MAX_PRODUCTOS = 500;

function productos(lista) {
  const out = [];
  function andar(v, de, nivel) {
    if (!v || typeof v !== 'object' || nivel > PROFUNDIDAD || out.length >= MAX_PRODUCTOS) return;
    if (Array.isArray(v)) { for (const x of v) andar(x, de, nivel + 1); return; }
    const hijos = Object.values(v).filter(Array.isArray);
    const esProducto = v.id != null && typeof v.name === 'string' &&
      ('price' in v || 'category' in v || 'category_name' in v);
    if (esProducto && !hijos.some(h => h.some(x => x && typeof x === 'object'))) {
      out.push({
        id: v.id,
        nombre: corto(v.name) || '(texto largo)',
        categoria: primerTexto(v, CAMPOS_CATEGORIA) || null,
        precio: v.price ?? null,
        menu: de
      });
      return;
    }
    const nombre = typeof v.name === 'string' ? corto(v.name) : null;
    for (const h of hijos) andar(h, nombre || de, nivel + 1);
  }
  for (const r of lista || []) andar(r, null, 0);
  return out;
}

// ── Los eventos de un periodo, con su paquete (Axel, 2026-11-29) ─────
//
// Para MEDIR lo que consume cada paquete (tools/eventos.js: los días de
// evento contra un día normal en Toast) y, después, para el resumen de
// la semana que viene. Una página de la búsqueda por fechas y, de cada
// evento que cuenta, su detalle: el día (de Nueva York), los invitados,
// el estado y los paquetes reconocidos en sus líneas (lineas() y
// bar-packages). Y desde el 2026-12-01 su tipo (tipoDe: sólo la
// categoría, el nombre del evento no sale). Ni el nombre del evento ni el
// de nadie, ni una línea de texto. Los LOST y los
// borrados no cuentan y su detalle no se pide.
const CAMPOS_FECHA = ['event_start', 'start_date', 'event_date', 'start_time', 'event_start_date'];
// Con 4 a la vez y sin reintentar, seis meses de Crown (Axel,
// 2026-11-29) dejaron sin detalle a los 203 eventos, y en la corrida
// anterior a casi todos los Silver: ~200 detalles casi de golpe. Dos a la
// vez, y lo que TripleSeat contesta como "espera" (429), un fallo suyo
// (5xx) o nada (0) se vuelve a pedir tras una pausa que crece. Un 404 o
// un 401 no mejoran esperando: se pasa a la otra ruta y ya.
const DETALLES_A_LA_VEZ = 2;
const REINTENTOS = 3;
const reintentable = (st) => st === 429 || st === 0 || st >= 500;
const pausa = (ms) => new Promise(res => setTimeout(res, ms));
async function detalleDe(id, cab) {
  const base = Number(process.env.TRIPLESEAT_REINTENTO_MS) || 800;
  let ultimo = null;
  for (const ruta of RUTAS.detalle) {
    for (let k = 0; k < REINTENTOS; k++) {
      if (k) await pausa(base * Math.pow(2, k - 1));
      const d = await pedir(url(ruta, { event_id: String(id) }), cab);
      if (d.ok) return { det: (sacarUno(d.cuerpo) || [])[0] || null, status: d.status };
      ultimo = d.status;
      if (!reintentable(d.status)) break;
    }
    // Si TripleSeat pide esperar, la otra ruta del mismo evento tampoco
    // va a contestar ahora: no se le insiste.
    if (reintentable(ultimo)) break;
  }
  return { det: null, status: ultimo };
}
function diaNY(v) {
  const t = String(v || '');
  if (!t) return null;
  // Sólo una fecha, sin hora: es ese día, tal cual.
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
  const ms = Date.parse(t);
  if (!isFinite(ms)) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}
function diaDe(e) {
  for (const k of CAMPOS_FECHA) { const d = diaNY(e && e[k]); if (d) return d; }
  return null;
}
// Los paquetes de un evento, desde sus líneas: cada reconocido con su
// horas y cuántos (los invitados que paga), y cuántas líneas de bebida
// quedaron sin reconocer.
function paquetesDe(evento) {
  const out = { paquetes: [], sinReconocer: 0, sinLista: false };
  for (const g of lineas(evento)) {
    const deBebida = /beverage/i.test(String(g.categoria || ''));
    for (const it of g.items) {
      const p = it.paquete || {};
      if (p.clave) {
        out.paquetes.push({ clave: p.clave, nombre: p.nombre, tipo: p.tipo, horas: p.horas, cantidad: it.cantidad == null ? null : Number(it.cantidad) });
      } else if (deBebida) {
        if (p.sinLista) out.sinLista = true;
        else out.sinReconocer++;
      }
    }
  }
  return out;
}
// ── El tipo de evento, de las palabras de su nombre (Axel, 2026-12-01,
// lámina "where the kitchen sheet goes", T2) ──
//
// El campo de TripleSeat (event_type, event_style) viene vacío en todos
// los eventos de WJM: nadie lo llena. El tipo está en el NOMBRE ("Smith
// Rehearsal Dinner"), que lo escribe una persona y lleva el del cliente.
// Por eso se mira aquí, en el servidor, y sólo sale la categoría: el
// nombre no viaja nunca. El orden importa: lo más concreto primero
// ("bridal shower" antes que "shower", "holiday party" de una empresa es
// holiday). Sin palabra conocida, "Other"; sin nombre, nada.
const TIPOS = [
  ['Rehearsal dinner', /rehearsal/],
  ['Baby shower', /baby\s*shower|\bsprinkle\b|gender\s*reveal/],
  ['Bridal shower', /bridal|wedding\s*shower/],
  ['Engagement', /engage/],
  ['Wedding', /wedding|reception|nuptial/],
  ['Bar / Bat Mitzvah', /mitzvah/],
  ['Christening', /baptism|christening|communion|confirmation/],
  ['Graduation', /graduat|\bgrad\b/],
  ['Retirement', /retire/],
  ['Anniversary', /anniversary/],
  ['Memorial', /memorial|celebration of life|funeral|repast/],
  ['Birthday', /birthday|\bb-?day\b|\b\d{1,3}(st|nd|rd|th)\b/],
  ['Reunion', /reunion/],
  ['Fundraiser', /fundrais|benefit|\bgala\b|charity/],
  ['Holiday party', /holiday|christmas|xmas|thanksgiving|friendsgiving|new year|\bnye\b|hanukkah|halloween/],
  ['Shower', /shower/],
  // "dinner" (Axel, 2026-12-01: el del miércoles era un business dinner y
  // salía "Other"). Al final: una cena de cumpleaños, de navidad o de
  // ensayo es eso antes que una cena; la de negocios antes que Corporate.
  ['Business dinner', /business\s*dinner/],
  ['Corporate', /corporate|company|\binc\b|\bllc\b|\bcorp\b|\bteam\b|\bstaff\b|office|meeting|luncheon|conference|\bboard\b|offsite|seminar/],
  ['Dinner', /dinner/]
];
function tipoDe(nombre) {
  const t = String(nombre || '').toLowerCase().trim();
  if (!t) return null;
  for (const [k, re] of TIPOS) if (re.test(t)) return k;
  return 'Other';
}

// La kitchen sheet (las líneas del contrato, 2026-12-01, K3) se quitó el
// mismo día: Axel la vio en el teléfono y "no es muy útil". Sus líneas
// llevaban texto del coordinador; sin ella, de TripleSeat sólo viaja la
// categoría del tipo.

// Un importe de TripleSeat (llega como texto "866.15" o como número).
function dinero(v) {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  return isFinite(n) ? Math.round(n * 100) / 100 : null;
}

// Lo que la BÚSQUEDA dice de un evento (sin su detalle): su fecha, sus
// invitados, su estado, su locación y su última edición si la trae. La
// carga diaria (tripleseat-cron.js) lo guarda y, mientras no cambie, no
// vuelve a pedir su detalle.
function firmaDe(e) {
  const loc = e && (e.location_id ?? (e.location && e.location.id));
  return JSON.stringify([e && e.updated_at || null, e && e.status || null, e && e.guest_count != null ? Number(e.guest_count) : null,
    diaDe(e), loc == null ? null : Number(loc)]);
}

// op (sólo la carga diaria; la acción `eventos` no lo pasa):
//   reusar(e, firma)  lo ya guardado de ese evento si sigue valiendo
//                     ({ contrato, paquetes, sinReconocer, sinLista,
//                     tipo, locacion }) o null: con él no se pide su detalle
//   hastaMs           pasada esa hora no se pide ningún detalle más: el
//                     evento sale `error` con estadoDetalle 0 ("aún no se
//                     leyó") y la siguiente carga lo lee. Vercel corta la
//                     función a los 60 s.
async function eventosConPaquete(token, params, op) {
  op = op || {};
  const cab = { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } };
  const r = await pedir(url(RUTAS.search[0], params), cab);
  if (!r.ok) return { ok: false, accion: 'eventos', error: 'TripleSeat contestó ' + r.status + ' a la búsqueda.', respuesta: recortar(r.cuerpo || r.texto) };
  const lista = sacarLista(r.cuerpo) || [];
  // TripleSeat IGNORA location_id en la búsqueda: devolvió los eventos de
  // las tres locaciones (Axel, 2026-11-29: 304 en 90 días, 14 un sábado,
  // y los de Will's & Bill's y Jockey salían "sin lista"). Se filtra aquí,
  // con la locación del evento, y su detalle ni se pide.
  const quiero = params.location_id != null ? Number(params.location_id) : null;
  const locDe = (x) => { const v = x && (x.location_id ?? (x.location && x.location.id)); return v == null ? null : Number(v); };
  const cuentan = lista.filter(e => e && e.id != null && String(e.status || '').toUpperCase() !== 'LOST' && !e.deleted_at &&
    (quiero == null || locDe(e) == null || locDe(e) === quiero));
  const eventos = new Array(cuentan.length);
  let i = 0;
  async function trabajador() {
    while (i < cuentan.length) {
      const k = i++, e = cuentan[k];
      // `contrato`: el dinero del contrato, comida y bebida SIN impuesto ni
      // servicio (actual_amount), para la caja Events de la pantalla de
      // locaciones; sólo informa, no se suma a Net sales. Axel eligió éste
      // y no grand_total (2026-12-02): se lee igual que el Net sales de
      // Toast. Medido en Crown: actual_amount es la suma de las líneas
      // (866.15) y grand_total le suma impuesto y servicio (1087.27). Lo
      // demás del dinero (depósito, lo que falta por pagar) no viaja. Sin
      // detalle o sin un número, null: no se adivina con otro campo.
      const base = { id: e.id, dia: diaDe(e), invitados: e.guest_count == null ? null : Number(e.guest_count), estado: e.status || null, locacion: locDe(e),
        tipo: tipoDe(e.name), contrato: null, firma: firmaDe(e) };
      const viejo = op.reusar ? op.reusar(e, base.firma) : null;
      if (viejo) {
        if (base.locacion == null) base.locacion = viejo.locacion == null ? null : Number(viejo.locacion);
        if (quiero != null && base.locacion != null && base.locacion !== quiero) { eventos[k] = null; continue; }
        eventos[k] = Object.assign(base, { contrato: viejo.contrato == null ? null : Number(viejo.contrato), paquetes: viejo.paquetes || [],
          sinReconocer: Number(viejo.sinReconocer) || 0, sinLista: !!viejo.sinLista, tipo: base.tipo || viejo.tipo || null, reusado: true });
        continue;
      }
      if (op.hastaMs && Date.now() > op.hastaMs) { eventos[k] = Object.assign(base, { error: true, estadoDetalle: 0, paquetes: [], sinReconocer: 0 }); continue; }
      const { det, status } = await detalleDe(e.id, cab);
      // Sin detalle no se sabe su bar: se dice, con el código que dio
      // TripleSeat, y quien mide no lo cuenta como "sin bebida".
      if (!det) { eventos[k] = Object.assign(base, { error: true, estadoDetalle: status, paquetes: [], sinReconocer: 0 }); continue; }
      // La locación del evento para reconocer con SU lista: la del
      // detalle, la de la búsqueda o la que se pidió.
      const conLocacion = Object.assign({ location_id: e.location_id ?? params.location_id }, det);
      // Si la búsqueda no traía la locación, la del detalle decide.
      if (base.locacion == null) base.locacion = locDe(det);
      if (quiero != null && base.locacion != null && base.locacion !== quiero) { eventos[k] = null; continue; }
      if (base.tipo == null) base.tipo = tipoDe(det.name);
      base.contrato = dinero(det.actual_amount);
      eventos[k] = Object.assign(base, paquetesDe(conLocacion), { detalleLeido: true });
    }
  }
  await Promise.all(Array.from({ length: Math.min(DETALLES_A_LA_VEZ, cuentan.length) }, trabajador));
  const c = r.cuerpo && typeof r.cuerpo === 'object' && !Array.isArray(r.cuerpo) ? r.cuerpo : {};
  return { ok: true, accion: 'eventos', pagina: Number(params.page) || 1,
    paginas: c.total_pages != null ? Number(c.total_pages) : null, eventos: eventos.filter(Boolean) };
}

// Un evento solo llega envuelto ({ event: {...} }) o suelto.
function sacarUno(cuerpo) {
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return null;
  const ks = Object.keys(cuerpo);
  const uno = ks.length === 1 && cuerpo[ks[0]] && typeof cuerpo[ks[0]] === 'object' && !Array.isArray(cuerpo[ks[0]])
    ? cuerpo[ks[0]] : cuerpo;
  return [uno];
}

async function probar(accion, token, params) {
  const intentos = [];
  for (const ruta of RUTAS[accion]) {
    const u = url(ruta, params);
    if (!u) continue;
    const r = await pedir(u, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } });
    const lista = r.ok ? (accion === 'detalle' ? sacarUno(r.cuerpo) : sacarLista(r.cuerpo)) : null;
    intentos.push({ ruta, status: r.status, registros: lista ? lista.length : null });
    if (r.ok && lista) {
      return {
        ok: true, accion, ruta, status: r.status,
        registros: lista.length,
        campos: sinTextoLibre(resumir(lista), accion),
        forma: forma(lista),
        bebidas: CON_CLIENTES.includes(accion) && accion !== 'menu' ? bebidas(lista) : undefined,
        personalizados: CON_CLIENTES.includes(accion) && accion !== 'menu' ? personalizados(lista) : undefined,
        eventosConBebida: accion === 'events' || accion === 'search' ? eventosConBebida(lista) : undefined,
        lineas: accion === 'detalle' ? lineas(lista[0]) : undefined,
        productos: accion === 'catalogo' ? productos(lista) : undefined,
        envoltorio: envoltorio(r.cuerpo),
        cabeceras: r.cabeceras,
        muestra: recortar(lista.slice(0, LIMITE_MUESTRA)),
        intentos
      };
    }
    // Una ruta que contesta pero no es una lista se enseña tal cual, por
    // si es justo la buena con otra forma.
    if (r.ok) {
      return { ok: true, accion, ruta, status: r.status, registros: null, crudo: recortar(r.cuerpo || r.texto), intentos };
    }
    intentos[intentos.length - 1].respuesta = recortar(r.cuerpo || r.texto);
  }
  return { ok: false, accion, error: 'Ninguna ruta contestó bien.', intentos };
}

module.exports = async function handler(req, res) {
  try {
    const falta = faltan(['TRIPLESEAT_CLIENT_ID', 'TRIPLESEAT_CLIENT_SECRET'], /triple/i);
    if (falta) return res.status(200).json(falta);

    const { action, params } = req.body || {};
    const ACCIONES = ['ping', 'eventos', 'refrescar'].concat(Object.keys(RUTAS));
    if (!ACCIONES.includes(action)) {
      return res.status(400).json({ ok: false, error: 'Acción desconocida. Usa: ' + ACCIONES.join(', ') });
    }

    // Refresh de la app: la carga de eventos que guarda en Supabase
    // (tripleseat-cron.js, requerido aquí y no arriba: ese archivo requiere
    // éste). No le pregunta a TripleSeat si la última carga es reciente.
    if (action === 'refrescar') return res.status(200).json(await require('./tripleseat-cron').refrescar());

    // Antes del login: sin lo necesario no se llama a TripleSeat.
    const necesita = (REQUIERE[action] || []).filter(k => pasa(k, params || {}) === null);
    if (necesita.length) {
      return res.status(200).json({ ok: false, accion: action, error: 'Falta ' + necesita.join(', ') + ' (sólo cifras).' });
    }

    const l = await login();
    if (!l.ok) {
      return res.status(200).json({ ok: false, paso: 'login', error: 'TripleSeat no aceptó el login.', tripleseat: l });
    }
    if (action === 'ping') {
      return res.status(200).json({ ok: true, accion: 'ping', expiraEnSegundos: l.expiraEnSegundos, permisos: l.permisos });
    }
    if (action === 'eventos') return res.status(200).json(await eventosConPaquete(l.accessToken, params || {}));
    return res.status(200).json(await probar(action, l.accessToken, params || {}));
  } catch (e) {
    return res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
};

// Para la carga diaria (lib/tripleseat-cron.js): el login y la búsqueda
// con su detalle, con lo ya guardado (op). Lo que escribe en Supabase vive
// allí; esto sigue sin escribir nada.
module.exports.login = login;
module.exports.eventosConPaquete = eventosConPaquete;
module.exports.firmaDe = firmaDe;
