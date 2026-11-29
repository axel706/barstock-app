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
// Por locación de TripleSeat (Crown 15361). Will's & Bill's (22225) y
// Jockey (15362) aún no tienen su hoja: sin lista, nada se reconoce y
// se dice que falta la lista, no que la línea sea rara.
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
  // vinoPremium, licorCasa, licorPremium, licorPlatino, botella (cerveza
  // embotellada), mimosas, bloody.
  const CROWN = [
    { clave: 'silver', nombre: 'Silver Open Bar', tipo: 'open', porHora: 13, incluye: ['draught', 'vinoCasa', 'licorCasa'] },
    { clave: 'tavern', nombre: 'Tavern Open Bar', tipo: 'open', porHora: 10, incluye: ['draught', 'vinoCasa'] },
    { clave: 'gold', nombre: 'Gold Open Bar', tipo: 'open', porHora: 15, incluye: ['draught', 'vinoPremium', 'licorPremium'] },
    { clave: 'platinum', nombre: 'Platinum Open Bar', tipo: 'open', porHora: 17, incluye: ['draught', 'vinoPremium', 'licorPlatino'] },
    { clave: 'brunch', nombre: 'Luxe Brunch Open Bar', tipo: 'open', porHora: 12, incluye: ['vinoCasa', 'draught', 'botella', 'mimosas', 'bloody'] },
    { clave: 'consumo', nombre: 'Consumption Bar', tipo: 'consumo', porHora: null, incluye: [] },
    { clave: 'cash', nombre: 'Cash Bar', tipo: 'cash', porHora: null, incluye: [] }
  ];
  const POR_LOCACION = { 15361: CROWN };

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

  const api = { reconocer, norm, NIVELES, POR_LOCACION };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.BarStockBarPackages = api;
})(typeof window !== 'undefined' ? window : this);
