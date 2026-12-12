// ── Los paquetes de bar de cada restaurante (TripleSeat) ─────────────
//
// Axel, 2026-11-29, con la hoja "Beverage Packages" de Crown: lo que
// trae cada paquete y su precio. En TripleSeat el tipo de bar NO es un
// campo: va escrito a mano en las líneas de Beverage del contrato, con el
// nombre pegado a su descripción ("Silver Open Barhand crafted brews…").
// No se puede cortar el nombre con seguridad, así que se RECONOCE: una
// línea es un paquete si su texto EMPIEZA por el nombre de uno de esta
// lista. Lo que no está en la lista sale como no reconocido, sin
// inventarle nombre.
//
// Una vez, para el servidor (lib/tripleseat.js, require) y para la app
// (window.BarStockBarPackages), como permisos.js.
//
// Por locación de TripleSeat: Crown 15361 y, desde el 2026-12-01 con su
// propia hoja, Will's & Bill's 22225 (otros nombres y otras tarifas: un
// "Silver Open Bar" allí NO es un paquete suyo) y, desde el 2026-12-12,
// Jockey 15362. Una locación sin su hoja no reconoce nada y dice que falta
// la lista, no que la línea sea rara.
(function (raiz) {
  // Lo que puede llevar un paquete. Las marcas de cada nivel, de la hoja;
  // el licor de la casa no viene en ella (son los "well" de la barra).
  const NIVELES = {
    platino: ['Grey Goose Vodka', 'Ciroc Vodka', 'Belvedere Vodka', 'Hendricks Gin', 'Botanist Gin',
      'Johnny Walker Black', 'Casamigos Blanco Tequila', 'Knob Creek Rye', 'Bulleit Bourbon'],
    premium: ['Jack Daniels Whiskey', "Tito's Vodka", 'Absolut Vodka', 'Bluecoat Gin', "Dad's Hat Rye",
      'Captain Morgan Rum', 'Dewars White Label'],
    vinoCasa: ['Pinot Grigio', 'Chardonnay', 'Merlot', 'Cabernet Sauvignon'],
    vinoPremium: ['Dry Rose', 'Prosecco', 'Pinot Noir', 'Sauvignon Blanc', 'Cabernet Sauvignon', 'Reisling', 'Malbec']
  };

  // tipo: 'open' (por persona y hora), 'consumo' (lo que se beba) o
  // 'cash' (paga cada invitado). incluye: draught, vinoCasa,
  // vinoPremium, licorCasa, licorPremium, licorPlatino, licorSilver,
  // licorGold, upCocktails, botella (cerveza embotellada), mimosas, bloody.
  const CROWN = [
    { clave: 'silver', nombre: 'Silver Open Bar', tipo: 'open', porHora: 13, incluye: ['draught', 'vinoCasa', 'licorCasa'] },
    { clave: 'tavern', nombre: 'Tavern Open Bar', tipo: 'open', porHora: 10, incluye: ['draught', 'vinoCasa'] },
    { clave: 'gold', nombre: 'Gold Open Bar', tipo: 'open', porHora: 15, incluye: ['draught', 'vinoPremium', 'licorPremium'] },
    { clave: 'platinum', nombre: 'Platinum Open Bar', tipo: 'open', porHora: 17, incluye: ['draught', 'vinoPremium', 'licorPlatino'] },
    { clave: 'brunch', nombre: 'Luxe Brunch Open Bar', tipo: 'open', porHora: 12, incluye: ['vinoCasa', 'draught', 'botella', 'mimosas', 'bloody'] },
    // No viene en la hoja "Beverage Packages": salió de la hoja de cocina de
    // un evento (Axel, 2026-12-07; el Baby Shower del 12 decía "Bar ?").
    // Prosecco y jugos, más lo sin alcohol. La hoja de cocina no dice su
    // precio: sin tarifa, las horas sólo si el texto las dice ("3 hours").
    // Su consumo, medido el mismo día: CONSUMO[15361].mimosa.
    { clave: 'mimosa', nombre: 'Mimosa Open Bar', tipo: 'open', porHora: null, incluye: ['mimosas'] },
    { clave: 'consumo', nombre: 'Consumption Bar', tipo: 'consumo', porHora: null, incluye: [] },
    { clave: 'cash', nombre: 'Cash Bar', tipo: 'cash', porHora: null, incluye: [] }
  ];
  // Will's & Bill's (Axel, 2026-12-01, su hoja "Beverage Packages",
  // mínimo 15 invitados). Sus niveles de licor se llaman Gold y Silver; el
  // Luxe Brunch se llama igual que el de Crown pero cuesta $14.
  const WILLS = [
    { clave: 'seasonal', nombre: 'Seasonal Open Bar', tipo: 'open', porHora: 10, incluye: ['draught', 'vinoCasa'] },
    { clave: 'uptown', nombre: 'Uptown Open Bar', tipo: 'open', porHora: 13, incluye: ['draught', 'vinoCasa', 'licorCasa'] },
    { clave: 'brunch', nombre: 'Luxe Brunch Open Bar', tipo: 'open', porHora: 14, incluye: ['vinoCasa', 'draught', 'mimosas', 'bloody'] },
    { clave: 'mainline', nombre: 'Main Line Open Bar', tipo: 'open', porHora: 15, incluye: ['draught', 'vinoPremium', 'licorSilver', 'upCocktails'] },
    { clave: 'cosmo', nombre: 'Cosmopolitan Open Bar', tipo: 'open', porHora: 17, incluye: ['draught', 'vinoPremium', 'licorGold', 'upCocktails'] },
    { clave: 'consumo', nombre: 'Consumption Bar', tipo: 'consumo', porHora: null, incluye: [] },
    { clave: 'cash', nombre: 'Cash Bar', tipo: 'cash', porHora: null, incluye: [] }
  ];
  // Jockey Tavern (Axel, 2026-12-12, su hoja "Beverage Packages"): con
  // nombres de carreras de caballos. "Craft Draught & Bottled Beers" va en
  // todos, así que todos llevan draught y botella. Sus niveles de licor son
  // Grand Prix (las marcas del Platino de Crown) y Premium (las de Crown
  // más Jose Cuervo). Churchill Downs lleva además un bar de Mint Julep, y
  // el Luxe Brunch los Espresso Martinis.
  const JOCKEY = [
    { clave: 'jtavern', nombre: 'Jockey Tavern Open Bar', tipo: 'open', porHora: 10, incluye: ['draught', 'botella', 'vinoCasa'] },
    { clave: 'pimlico', nombre: 'Pimlico Open Bar', tipo: 'open', porHora: 13, incluye: ['draught', 'botella', 'vinoCasa', 'licorCasa'] },
    { clave: 'belmont', nombre: 'Belmont Park Open Bar', tipo: 'open', porHora: 16, incluye: ['draught', 'botella', 'vinoPremium', 'licorPremium'] },
    { clave: 'churchill', nombre: 'Churchill Downs Open Bar', tipo: 'open', porHora: 18,
      incluye: ['draught', 'botella', 'vinoPremium', 'mintJulep', 'licorGrandPrix'] },
    { clave: 'brunch', nombre: 'Luxe Brunch Open Bar', tipo: 'open', porHora: 15,
      incluye: ['vinoCasa', 'draught', 'botella', 'mimosas', 'bloody', 'espresso'] },
    { clave: 'consumo', nombre: 'Consumption Bar', tipo: 'consumo', porHora: null, incluye: [] },
    { clave: 'cash', nombre: 'Cash Bar', tipo: 'cash', porHora: null, incluye: [] }
  ];
  const POR_LOCACION = { 15361: CROWN, 22225: WILLS, 15362: JOCKEY };
  // Las marcas de cada nivel, por locación (las de Crown siguen en NIVELES).
  const NIVELES_POR = {
    15361: NIVELES,
    22225: {
      gold: ['Grey Goose Vodka', 'Ciroc Vodka', 'Belvedere Vodka', "Hendrick's Gin", 'The Botanist Gin', 'Johnnie Walker Black',
        'Casamigos Blanco Tequila', 'Knob Creek Rye', 'Bulleit Bourbon', 'Woodford Reserve Bourbon'],
      silver: ["Jack Daniel's Whiskey", "Tito's Vodka", 'Absolut Vodka', 'Bluecoat Gin', "Dad's Hat Rye", 'Captain Morgan Rum',
        "Dewar's Scotch", 'Jose Cuervo Tequila', 'Wild Turkey Bourbon'],
      vinoCasa: ['Pinot Grigio', 'Chardonnay', 'Merlot', 'Cabernet Sauvignon'],
      vinoPremium: ['Dry Rose', 'Prosecco', 'Pinot Noir', 'Sauvignon Blanc', 'Cabernet Sauvignon', 'Riesling', 'Malbec']
    },
    15362: {
      grandPrix: NIVELES.platino.slice(),
      premium: NIVELES.premium.concat(['Jose Cuervo Tequila']),
      vinoCasa: NIVELES.vinoCasa.slice(),
      vinoPremium: NIVELES.vinoPremium.slice()
    }
  };

  // De qué locación de TripleSeat es cada restaurante, por su nombre en
  // BarStock. Se emparejan por id porque en TripleSeat el nombre de Crown
  // empieza con un espacio y Will's & Bill's se escribe con "+". Harvest
  // no usa TripleSeat.
  const LOCACIONES = [[/crown/i, 15361], [/jockey/i, 15362], [/will/i, 22225]];
  function locacionDe(nombre) {
    const f = LOCACIONES.find(([re]) => re.test(String(nombre || '')));
    return f ? f[1] : null;
  }

  // Lo que se lleva cada paquete, MEDIDO: botellas de más por cada 100
  // invitados, de la regresión de tools/eventos.js (bsEventos) sobre seis
  // meses. Crown, rehecho el 2026-12-07 (Axel, la primera fue el
  // 2026-11-29) con el Mimosa Open Bar ya reconocido: 205 eventos
  // DEFINITE, ninguno sin detalle, contra 183 días de Toast. Sólo los
  // productos de fiar (su subida pasa de dos errores estándar); por100 es
  // el total de los de fiar, también los de menos de 0.3 que aquí no van.
  // eventos e invitados son los del periodo: con ellos se saca lo que trae
  // una semana TÍPICA de eventos, que la orden normal ya lleva dentro
  // (eventos-pedido.js). Platinum (4 eventos), Luxe Brunch (5) y Mimosa
  // (12, todos sábado o domingo: casi todo es su prosecco) son una
  // primera lectura. Se rehace corriendo bsEventos({ dias: 183 }) cada
  // pocos meses; los nombres son los del inventario, como salen de Toast.
  const CONSUMO = {
    15361: { medido: '2026-12-07', desde: '2026-06-07', hasta: '2026-12-06', dias: 183, paquetes: {
      silver: { eventos: 10, invitados: 396, por100: 23.2, productos: {
        'Nino Ardevi Prosecco Extra Dry Veneto Vintage': 3.46, 'Triage Vodka': 2.75,
        'Canyon Oaks Cabernet Sauvignon 1.5L': 2.04, "Tito's Vodka": 1.83, 'Smirnoff Vanilla Vodka': 1.55,
        'KAMORA COFFEE LIQUEUR': 1.54, 'Phillips Triple Sec': 1.35, 'Villa Brici Pinot Grigio 1.5L': 1.33,
        'Casa Noble Crystal Organic Tequila Blanco': 1.09, 'Triage Vanilla Vodka': 0.88,
        'Triage Blood Orange Vodka': 0.68, 'Laboure Roi Chardonnay': 0.61, 'Bailey’s Irish Cream': 0.58,
        'St  Elder  Natural  Elderflower  Liqueur': 0.49, "Dad's Hat Pennsylvania 90 Proof Rye": 0.48,
        "Hendrick's Gin": 0.44, 'The Arborist': 0.41 } },
      gold: { eventos: 9, invitados: 411, por100: 17.3, productos: {
        'Nino Ardevi Prosecco Extra Dry Veneto Vintage': 4.67, 'White Haven Sauvignon Blanc': 3.04,
        'William Hill Chardonnay': 1.52, "Tito's Vodka": 1.48, 'Canal Grando Pinot Grigio 2021': 1.05,
        'Aviary Cabernet Sauvignon 2021': 0.96, "Maker's Mark Bourbon": 0.87, 'Smirnoff Vanilla Vodka': 0.77,
        'KAMORA COFFEE LIQUEUR': 0.67, 'Milagro Silver Tequila': 0.55, 'Ketel One Vodka': 0.39,
        'Tanqueray Dry Gin': 0.34 } },
      platinum: { eventos: 4, invitados: 229, por100: 21.8, productos: {
        'White Haven Sauvignon Blanc': 6.82, 'William Hill Chardonnay': 3.35, "Tito's Vodka": 2.55,
        'Laboure Roi Chardonnay': 1.61, 'Triage Blood Orange Vodka': 0.77, 'Aperol Aperitivo': 0.75,
        'Tanqueray Dry Gin': 0.61, 'Captain Morgan Spiced Rum': 0.58, 'Woodford Reserve Bourbon': 0.48,
        'Beefeater London Dry Gin': 0.48, 'Casillo Silver Rum': 0.37, 'Patron Silver Tequila': 0.37,
        'Paul Hobbs CrossBarn Sonoma Coast Chardonnay 2007': 0.35, 'Milagro Silver Tequila': 0.33,
        'Rumple Minze Peppermint Schnapps': 0.31, "Angel's Envy Bourbon": 0.31, 'Buffalo Trace': 0.30 } },
      tavern: { eventos: 9, invitados: 372, por100: 9.6, productos: {
        'Villa Brici Pinot Grigio 1.5L': 4.48, 'Canyon Oaks Cabernet Sauvignon 1.5L': 1.84,
        'Canyon Oaks Chardonnay': 1.23, 'Casamigos Tequila Reposado': 0.61,
        'Paul Hobbs CrossBarn Sonoma Coast Chardonnay 2007': 0.38, 'Jack Daniels Black': 0.34,
        'Fleur De Mer Cotes De Provence Rose Blend': 0.31 } },
      brunch: { eventos: 5, invitados: 179, por100: 6.0, productos: {
        'J Lohr Riesling': 2.04, 'Milagro Silver Tequila': 0.95, 'Tanqueray Dry Gin': 0.83, "Hendrick's Gin": 0.67,
        'Cabernet Sauvignon Clos du Val The District': 0.52, 'Stolichnaya Vodka': 0.44 } },
      mimosa: { eventos: 12, invitados: 464, por100: 11.1, productos: {
        'Nino Ardevi Prosecco Extra Dry Veneto Vintage': 8.04, 'Smith Hook Cabernet Sauvignon': 1.11,
        'Crown Royal Regal Apple': 0.54, 'Casamigos Tequila Reposado': 0.52 } },
      consumo: { eventos: 94, invitados: 3742, por100: 12.2, productos: {
        'Nino Ardevi Prosecco Extra Dry Veneto Vintage': 3.04, 'White Haven Sauvignon Blanc': 2.00,
        "Tito's Vodka": 0.99, 'Canal Grando Pinot Grigio 2021': 0.70, 'Aviary Cabernet Sauvignon 2021': 0.41,
        'High Note Malbec 2021': 0.40, 'KAMORA COFFEE LIQUEUR': 0.37, "Maker's Mark Bourbon": 0.37,
        'Smirnoff Vanilla Vodka': 0.36 } },
      cash: { eventos: 41, invitados: 1756, por100: 5.0, productos: {
        "Tito's Vodka": 1.09, 'Villa Brici Pinot Grigio 1.5L': 0.96, 'William Hill Chardonnay': 0.65,
        'Mirabeau Rose': 0.58 } }
    } },
    // Will's & Bill's (Axel, 2026-12-01, bsEventos({ dias: 183 }) en su
    // locación): 63 eventos DEFINITE, pero Toast sólo tiene 109 días
    // cargados ahí, y sólo cuentan los eventos de esos días. Consumption
    // (33 eventos) y Main Line (6) son lo más firme; Seasonal (5 en 3
    // días) y Cash (5 en 4 días; en total salió −1.6, ruido) son una
    // primera lectura. Cosmopolitan (2 días), Uptown y Luxe Brunch (sin
    // eventos) no se midieron: salen como "sin medir", sin botellas. De
    // Seasonal se quitaron Bulleit Rye y Crown Royal Regal Apple: salieron
    // "de fiar" en 3 días, pero ese paquete no lleva licor; por100 es lo
    // de fiar sin ellos.
    22225: { medido: '2026-12-01', desde: '2026-06-01', hasta: '2026-11-30', dias: 109, paquetes: {
      mainline: { eventos: 6, invitados: 143, por100: 14.0, productos: {
        'French Blue Bordeaux Sauvignon Blanc 2022': 5.22, 'William Hill Chardonnay': 3.59, 'Meiomi Pinot Noir': 1.89,
        'Glass Blower Cabernet Sauvignon Napa Valley 2022': 0.82, 'Saint Cosme Cotes Du Rhone 2020': 0.79,
        'Absolut Vodka': 0.45, 'Calypso Silver Rum': 0.33 } },
      seasonal: { eventos: 5, invitados: 84, por100: 6.8, productos: {
        'Canyon Oaks Cabernet Sauvignon 1.5L': 4.55, 'Belle Glos Clark & Telephone Vineyard Pinot Noir 2023': 1.34,
        'Saint Cosme Cotes Du Rhone 2020': 0.96 } },
      consumo: { eventos: 33, invitados: 825, por100: 8.9, productos: {
        'Canal Grando Prosecco Veneto': 3.28, 'White Haven Sauvignon Blanc': 2.62, 'High Note Malbec 2021': 1.37,
        'Ca’ Del Sarto Pinot Grigio': 1.30 } },
      cash: { eventos: 5, invitados: 143, por100: 1.4, productos: {
        'Belle Glos Clark & Telephone Vineyard Pinot Noir 2023': 0.90, 'Glass Blower Cabernet Sauvignon Napa Valley 2022': 0.37 } }
    } }
  };

  // Sin mayúsculas, acentos ni signos, y los espacios juntos: "CONSUMPTION
  // BAR ( after 8pm)" empieza por "consumption bar".
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();

  // Las horas, sólo si se saben: o el texto las dice ("· 2 hours"), o el
  // precio de la línea es un múltiplo exacto de su tarifa por hora ($26 a
  // $13 la hora son 2). El Silver de un contrato real iba a $30: no es
  // un múltiplo de 13 y no se adivina.
  function horasDe(textos, p, precio) {
    for (const t of textos) {
      const m = /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/i.exec(String(t || ''));
      if (m) return Number(m[1]);
    }
    const n = Number(precio);
    if (p && p.porHora && n > 0) {
      const h = n / p.porHora;
      if (Math.abs(h - Math.round(h)) < 1e-9 && Math.round(h) >= 1 && Math.round(h) <= 8) return Math.round(h);
    }
    return null;
  }

  // textos: lo que trae la línea donde puede ir el nombre (display_name,
  // el primer trozo de long_description, description). El más largo de
  // los nombres gana, por si uno empieza como otro.
  function reconocer(locacion, textos, precio) {
    const lista = POR_LOCACION[Number(locacion)];
    if (!lista) return { sinLista: true };
    const ns = (textos || []).map(norm).filter(Boolean);
    const orden = lista.slice().sort((a, b) => b.nombre.length - a.nombre.length);
    for (const p of orden) {
      const k = norm(p.nombre);
      // Pegado o no: "silver open barhand…" empieza por "silver open bar".
      if (ns.some(t => t === k || t.startsWith(k))) {
        return { clave: p.clave, nombre: p.nombre, tipo: p.tipo, porHora: p.porHora,
          horas: p.tipo === 'open' ? horasDe(textos, p, precio) : null, incluye: p.incluye.slice() };
      }
    }
    return { reconocido: false };
  }

  // Las locaciones de TripleSeat que se usan: las lee la carga diaria de
  // eventos (lib/tripleseat-cron.js), una búsqueda por cada una.
  const tsLocaciones = () => [...new Set(LOCACIONES.map(l => l[1]))];

  const api = { reconocer, norm, NIVELES, NIVELES_POR, POR_LOCACION, locacionDe, tsLocaciones, CONSUMO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.BarStockBarPackages = api;
})(typeof window !== 'undefined' ? window : this);
