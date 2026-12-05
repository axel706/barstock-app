/*
 * ── Los datos INVENTADOS de las capturas ──────────────────────────────
 *
 * El repo es público: aquí no va nada de una locación de verdad. Las
 * cantidades, precios, órdenes y códigos son inventados; los nombres de
 * los productos son marcas que vende cualquier tienda. La locación es
 * DEVELOP, la de pruebas.
 *
 * El reloj de las capturas está quieto en AHORA (un miércoles por la
 * tarde, con el conteo del domingo cerrado): todo lo de aquí cuelga de
 * esa fecha, para que una captura de hoy y una de dentro de un mes
 * enseñen lo mismo.
 */

const AHORA = '2026-12-02T23:00:00.000Z'; // miércoles 6:00 PM en Nueva York
const CONTEO = '2026-11-30T02:10:00.000Z'; // domingo 29, 9:10 PM

const LOC = '00000000-0000-4000-8000-0000000000d1';
const CUENTA = 'wjm-hospitality';
const USUARIO = {
  id: '00000000-0000-4000-8000-0000000000a1',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'capturas@ejemplo.test',
  app_metadata: { provider: 'email' },
  user_metadata: { name: 'Sam' },
  created_at: '2026-01-01T00:00:00Z'
};

const LOCACION = {
  id: LOC, account_id: CUENTA, name: 'DEVELOP',
  weekly_reset_at: CONTEO, counting_since: null,
  zones: ['Bar', 'Back room'], default_zone: 'Bar',
  toast_restaurant_guid: null, marginedge_unit_id: null,
  archived_at: null, pours: null,
  reply_to_email: 'barra@ejemplo.test', morning_recipients: '',
  sender_profile: { name: 'Sam', title: 'Bar manager', email: 'barra@ejemplo.test', phone: '' }
};

// [código, nombre, proveedor, contado, par, precio, categoría, botella]
const P = [
  ['LP1001', "Tito's Handmade Vodka", 'LOOP', 3.4, 8, 22.99, 'Vodka', 'vodka'],
  ['LP1002', 'Grey Goose Vodka', 'LOOP', 1.2, 3, 33.5, 'Vodka', 'vodka'],
  ['LP1003', 'Ketel One Vodka', 'LOOP', 2.0, 3, 27.25, 'Vodka', 'vodka'],
  ['LP1004', 'Bombay Sapphire Gin', 'LOOP', 0.6, 3, 26.0, 'Gin', null],
  ['LP1005', 'Tanqueray Gin', 'LOOP', 2.8, 2, 24.75, 'Gin', null],
  ['LP1006', 'Bacardi Superior Rum', 'LOOP', 4.1, 4, 15.5, 'Rum', null],
  ['LP1007', 'Captain Morgan Spiced Rum', 'LOOP', 1.0, 2, 18.0, 'Rum', null],
  ['LP1008', 'Jameson Irish Whiskey', 'LOOP', 2.3, 4, 29.99, 'Whiskey', null],
  ['LP1009', "Maker's Mark Bourbon", 'LOOP', 1.7, 3, 31.0, 'Whiskey', null],
  ['LP1010', 'Buffalo Trace Bourbon', 'LOOP', 0.4, 2, 28.5, 'Whiskey', null],
  ['LP1011', 'Patron Silver Tequila', 'LOOP', 1.5, 3, 42.0, 'Tequila', null],
  ['LP1012', 'Casamigos Blanco Tequila', 'LOOP', 2.0, 2, 45.0, 'Tequila', null],
  ['LP1013', 'Aperol', 'LOOP', 1.1, 2, 24.0, 'Liqueur', null],
  ['LP1014', 'Campari', 'LOOP', 0.9, 1, 29.0, 'Liqueur', null],
  ['LP1015', 'Cointreau', 'LOOP', 0.3, 2, 36.0, 'Liqueur', null],
  ['ST2001', 'Kahlua Coffee Liqueur', 'SOUTHERN', 1.4, 2, 23.0, 'Liqueur', null],
  ['ST2002', 'Baileys Irish Cream', 'SOUTHERN', 0.8, 2, 27.0, 'Liqueur', null],
  ['ST2003', 'Fireball Cinnamon Whisky', 'SOUTHERN', 3.0, 2, 17.5, 'Whiskey', null],
  ['ST2004', 'Jack Daniels Tennessee Whiskey', 'SOUTHERN', 1.9, 4, 27.5, 'Whiskey', null],
  ['ST2005', 'Don Julio Blanco Tequila', 'SOUTHERN', 0.7, 2, 48.0, 'Tequila', null],
  ['BT3001', 'Crown Royal Canadian Whisky', 'BREAKTHRU', 1.3, 3, 30.0, 'Whiskey', null],
  ['BT3002', 'Johnnie Walker Red Label', 'BREAKTHRU', 2.2, 2, 26.5, 'Whiskey', null],
  ['BT3003', 'Hendricks Gin', 'BREAKTHRU', 0.5, 2, 35.0, 'Gin', null],
  ['BT3004', 'Malibu Coconut Rum', 'BREAKTHRU', 1.0, 1, 16.0, 'Rum', null],
  ['WM4001', 'Prosecco DOC Extra Dry', 'WINE MERCHANT', 6, 18, 11.5, 'Wine', null],
  ['WM4002', 'Sauvignon Blanc Marlborough', 'WINE MERCHANT', 9, 12, 13.0, 'Wine', null],
  ['WM4003', 'Pinot Noir Central Coast', 'WINE MERCHANT', 4, 12, 14.5, 'Wine', null],
  ['WM4004', 'Cabernet Sauvignon Paso Robles', 'WINE MERCHANT', 11, 12, 16.0, 'Wine', null],
  ['WM4005', 'Rose Cotes de Provence', 'WINE MERCHANT', 2, 6, 15.0, 'Wine', null],
  ['WM4006', 'Chardonnay Sonoma', 'WINE MERCHANT', 7, 6, 15.5, 'Wine', null]
];

const inventory_items = P.map(([code, item, vendor, on, par, value, category, shape], i) => ({
  id: i + 1, location_id: LOC, location_name: 'DEVELOP', account_id: CUENTA,
  code, item_name: item, vendor, on_hand: on, suggested: par, value, category,
  order_override: null, par_adjusted_week: null, bottle_size_ml: 750,
  bottle_shape: shape, created_at: '2026-06-01T12:00:00Z', last_opens: null
}));

const vendor_code_mappings = [
  { id: 1, location_id: LOC, account_id: CUENTA, prefix: 'LP', vendor: 'LOOP', match_type: 'prefix' },
  { id: 2, location_id: LOC, account_id: CUENTA, prefix: 'ST', vendor: 'SOUTHERN', match_type: 'prefix' },
  { id: 3, location_id: LOC, account_id: CUENTA, prefix: 'BT', vendor: 'BREAKTHRU', match_type: 'prefix' },
  { id: 4, location_id: LOC, account_id: CUENTA, prefix: 'WM', vendor: 'WINE MERCHANT', match_type: 'prefix' }
];

// Dos órdenes de este ciclo: una ya llegó, la otra llega mañana.
const ORD = [
  { app_order_id: 'cap-ord-1', vendor: 'LOOP', created_at: '2026-11-30T15:00:00Z', arrives_at: '2026-12-01T12:00:00Z', po: 'DV-0101',
    lineas: [['LP1001', "Tito's Handmade Vodka", 6, 22.99], ['LP1008', 'Jameson Irish Whiskey', 2, 29.99], ['LP1013', 'Aperol', 2, 24.0]] },
  { app_order_id: 'cap-ord-2', vendor: 'WINE MERCHANT', created_at: '2026-12-01T16:00:00Z', arrives_at: '2026-12-03T21:00:00Z', po: 'DV-0102',
    lineas: [['WM4001', 'Prosecco DOC Extra Dry', 12, 11.5], ['WM4003', 'Pinot Noir Central Coast', 6, 14.5]] }
];
const vendor_orders = ORD.map((o, i) => ({
  id: 'cap-vo-' + (i + 1), location_id: LOC, app_order_id: o.app_order_id, vendor: o.vendor,
  created_at: o.created_at, export_type: 'email', filename: '', po_number: o.po,
  total_units: o.lineas.reduce((s, l) => s + l[2], 0),
  subtotal: Math.round(o.lineas.reduce((s, l) => s + l[2] * l[3], 0) * 100) / 100,
  arrives_at: o.arrives_at, is_quick: false
}));
const vendor_order_items = ORD.flatMap(o => o.lineas.map(([code, item_name, quantity, unit_price]) => ({
  app_order_id: o.app_order_id, vendor: o.vendor, code, item_name, quantity, unit_price,
  line_total: Math.round(quantity * unit_price * 100) / 100
})));

const count_sessions = [
  { id: 'cap-cs-1', location_name: 'DEVELOP', location_id: LOC, started_at: '2026-11-30T00:30:00Z', finished_at: CONTEO, mode: 'zero' },
  { id: 'cap-cs-0', location_name: 'DEVELOP', location_id: LOC, started_at: '2026-11-23T00:40:00Z', finished_at: '2026-11-23T02:20:00Z', mode: 'zero' }
];

const vendor_defaults = [
  { location_id: LOC, vendor: 'LOOP', delivery_day: 2, delivery_time: '07:00', email: '' },
  { location_id: LOC, vendor: 'SOUTHERN', delivery_day: 3, delivery_time: '16:00', email: 'pedidos@ejemplo.test' },
  { location_id: LOC, vendor: 'BREAKTHRU', delivery_day: 2, delivery_time: '16:00', email: 'pedidos@ejemplo.test' },
  { location_id: LOC, vendor: 'WINE MERCHANT', delivery_day: 4, delivery_time: '16:00', email: 'pedidos@ejemplo.test' }
];

function tablas() {
  return {
    locations: [LOCACION],
    user_location_access: [{ user_id: USUARIO.id, role: 'owner', account_id: CUENTA, location_id: LOC, created_at: '2026-01-01T00:00:00Z', locations: LOCACION }],
    location_settings: [{ location_id: LOC, account_id: CUENTA, reply_to_email: LOCACION.reply_to_email, morning_recipients: '', pours: null }],
    inventory_items, vendor_code_mappings, vendor_orders, vendor_order_items, count_sessions, vendor_defaults,
    sender_profile: [{ location_id: LOC, name: 'Sam', title: 'Bar manager', email: 'barra@ejemplo.test', phone: '' }],
    app_config: []
  };
}

module.exports = { AHORA, CONTEO, LOC, CUENTA, USUARIO, tablas };
