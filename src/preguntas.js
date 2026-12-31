(() => {
  if (typeof window !== 'undefined' && window.BarStockPreguntas) return;

  // ── Entender una pregunta con reglas, sin IA (Axel, 2026-12-30) ───────
  //
  // "¿Podamos hacer preguntas sobre la aplicación como, cuánto he vendido
  // de esto?" La lámina "El buscador que contesta" (opción 1: reglas,
  // nada de internet ni de costo) y su elección: "La tarjeta".
  //
  // Este archivo sólo ENTIENDE: recibe lo escrito y los nombres que
  // conoce la app, y dice qué se pregunta, de qué producto y de qué días.
  // No lee datos ni pinta nada: las respuestas son de
  // mobile-preguntas.js, con los números de las pantallas de siempre.
  //
  // ── La regla que manda ───────────────────────────────────────────────
  //
  // Nunca contesta con un número si no está segura:
  //   · una palabra que no conoce → 'no', con la palabra. Saltársela
  //     podría contestar otra cosa ("how much titos did ana sell");
  //   · mal escrita → 'quisiste', y se confirma tocando;
  //   · varias botellas → 'cual';
  //   · lo que la app no guarda → 'imposible'.
  // Por eso el vocabulario de abajo es largo: cada palabra corriente que
  // falte es una pregunta sin contestar, y cada una que sobre, una que
  // podría contestarse mal.
  //
  // Las que se entienden y no se pueden contestar salen como 'luego'.
  //
  // Se probó con 230 preguntas en inglés y español escritas como en un
  // turno, y no con las que uno pondría de ejemplo: tools/test-preguntas.js
  // guarda las que no pueden volver a leerse mal.

  // Minúsculas, sin acentos ni apóstrofes. "W&B" es una palabra.
  const N = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`´]/g, '').replace(/w ?& ?b\b/g, 'wb').replace(/will?s? (&|and|y) bill?s?/g, 'wb')
    .replace(/\bbreakthrough\b/g, 'breakthru')
    .replace(/[^a-z0-9%$+#]+/g, ' ').trim();
  const set = (s) => new Set(s.trim().split(/\s+/));

  const V = {
    VENDER: set('uso usamos usaron usado usando fue fueron go went gone mueve mueven revenue ingresos ingreso facturado made hicimos sell sold sells selling sales sale venta ventas vendi vendio vendimos vendido vendidos vendida vendidas vendieron vende vendemos venden vendiste vendo vendiendo move moved poured pour pours serve served movio movimos salio salieron salen'),
    ORDENAR: set('pide pideme ordename order ordered orders ordering orden ordenes ordena ordenar ordene ordenamos ordenado pedir pedi pedimos pedido pedidos pido pida pides compre bought buy buying comprar compramos compra compro reorder'),
    PRECIO: set('price prices priced cost costs costing cuesta cuestan cuestas costo costos precio precios pago pagamos pagando pay paying paid caro cara expensive cheap cheaper cheapest barato'),
    GASTAR: set('pagado invertido invertimos bill billed owe debemos spend spent spending gaste gastamos gastado gasto gastos gastando'),
    ACABA: set('acabo acabaron acabado acabarse termino terminaron finish finished gone acaba acabar acabe acabando acaban acabara termina terminar terminando terminan dura durar durara lasts alcanza alcanzar alcanzan alcanzara enough suficiente'),
    POCO: set('bajito bajitos bajita lowest low bajo baja bajos poco poca pocos'),
    AGOTADO: set('cero zero agotado agotada agotados empty vacio falta faltan'),
    PORQUE: set('why porque'),
    CUANDO: set('when cuando whens'),
    DONDE: set('where donde wheres'),
    QUIEN: set('who quien quienes whos'),
    LLEGA: set('arrive arrives arriving arrived coming come comes delivery deliveries deliver delivered llega llegan llegar llego llegaron llegado entrega entregas entregaron viene vienen received recibimos recibi truck camion trajeron missing got way camino incompleta incompleto complete completa completo'),
    CORTO: set('corto cortos corta faltando short shorts faltante faltantes falto faltaron shortage variance perdimos lost missing over sobro'),
    CONTEO: set('count counts counted conteo conteos contamos contado conte conto counting inventory inventario'),
    EVENTO: set('party parties event events fiesta fiestas evento eventos guests guest invitados banquet banquete banquetes reservas booked'),
    RECETA: set('pongo echo pone recipe recipes receta recetas lleva llevan uses use used ingredients ingredientes ingrediente contiene hace hacen made make usa usan drinks cocktails cocktail cocteles coctel tragos'),
    SUBE: set('summer winter verano invierno spring fall primavera otono disparo dispara spike spiking trend trends trending tendencia tendencias subiendo sube suben temporada season seasonal hot popular creciendo rising rise rises eleva elevan elevo elevaron elevar elevado elevados seasons temporadas'),
    TOP: set('top best mejor mejores bestseller bestsellers seller sellers most'),
    PEOR: set('worst least peor peores slowest slow lento lentos moved'),
    COMPARA: set('better beat ahead behind worse vs versus compared compare comparado comparada comparison contra than'),
    CAMBIO: set('change changed changes cambio cambiaron cambios went gone subio subieron bajo bajaron increase increased up higher aumento'),
    HAY: set('have hay tenemos tengo tienen quedan queda left stock any still hand tiene has queda quedaron'),
    PAR: set('par pars'),
    META: set('budget presupuesto'),
    ANADIR: set('agregale add agrega agregar agregame anade anadir pon ponle ponme ponlo mete metele put suma'),
    AVISA: set('tell avisa avisale dile avisar report reporta notify'),
    TRANSFER: set('mande mandaron mando enviamos envie prestamos prestaron transfer transfers transferir transferencia transfiere send manda mandale mandar pasa pasale mueve mover sent mandamos'),
    CAMBIA: set('change cambia cambiar sube subir raise lower set'),
    ABRE: set('open abre abrir go show muestra muestrame ver ensename enseñame ve take llevame'),
    LICOR: set('liquor licor spirits'),
    VINO: set('wine vino wines vinos'),
    QUIETO: set('moving moverse movido movida movidos muerto muertos dead sitting dust polvo collecting parado parada parados paradas quieto quieta quietos quietas'),
    PRUEBA: set('test tests testing prueba pruebas probando'),
    BARATO: set('cheap cheaper cheapest barato barata economico'),
    REPITE: set('keeps keep repite repiten always siempre streak seguidas seguidos'),
    HORA: set('hora horas hour hours busiest'),
    PORC: set('% percent percentage porcentaje porciento cogs'),
    ESTANTE: set('shelf estante valor value worth vale'),
    // Lo que la app no guarda: quién vendió, sueldos, la cocina, el clima.
    IMPOSIBLE: set('lose losing profit profits profitable ganancia ganancias gane ganamos margin margen utilidad weather clima lluvia rain nieve snow tips tip propina propinas bartender bartenders mesero meseros mesera server servers waiter waitress staff empleado empleados employee schedule horario horarios shift shifts turno turnos food comida cocina kitchen burger burgers wings alitas fries papas robo robando stole stealing steal steals robaron roba customers customer clientes cliente rating reviews review quejas venderemos vendere predict prediccion forecast pronostico trabaja works working clean beer cerveza beers cervezas renta rent'),
    // Palabras corrientes que no cambian la pregunta.
    RELLENO: set('ocupada ocupado occupied tough estuvo tal us factura facturas invoice invoices peak busy worth al anda andan ahorita rn tendran tendra presten preste presta casi vayan down will kill oz drink some sobra came same net anyone anybody someone alguien private privada personas persona people gente pa good bien dame rapido fast quick quickly encuentro find extra far goes thru through sure think creo hacer done get gets give gives me into over every estado estar tan asi algun ningun ninguna lot lots kind type tipo tipos clase havent hasnt didnt dont doesnt isnt arent cant wont im ive weve theres thats were wasnt lets yet also tambien pero but if si full lleno entero whole entire house casa barra bars tavern place mil grand diff difference diferencia check checar revisar mira necesitas ocupo ocupamos toca tocaba tengan tenga teniamos had kiero cuantaz knto cto cta ctas the a an of de del la el los las lo le un una unos unas i we you my our nosotros yo mi mis nuestro is are was am be been do does did to for in on at from by with y and o or en con por para q que ke k cual cuales what whats which how much many cuanto cuanta cuantos cuantas cuant hows it its this that these those este esta esto estos estas ese esa eso there here aqui ahi please porfa porfavor favor se nos les no not ya ahora right now currently ha he hemos all todo toda todos todas total totals need needs necesito necesitamos necesita should debo deberia quiero want can puedo puede podemos could decir say said about sobre like como bottle bottles botella botellas btl btls case cases caja cajas bar just solo out thing things cosa cosas product productos producto item items money dinero bucks dolares $ last ultima ultimo ultimas ultimos past pasada pasado previous since desde hasta until till til before antes after despues next proxima proximo per so van va voy ir vamos going long tiempo time times veces vez everything anything something algo nada alguna alguno more mas less menos list lista estan estamos usual usually normal normalmente day days dia dias week weeks semana semanas month months mes meses year years ano anos today hoy yesterday ayer tonight tonite noche night anoche weekend finde fin tomorrow manana morning ytd running run runs ran runnin goin gonna screen pantalla reporte reportes each cada uno one two dos tres average promedio es son era hubo sin mucho muchos muy too tanto otra otro again team equipo off back lately recently recientemente ultimamente pq xq x d aun todavia deja dejame ok hey oye amount cantidad number numero stuff vendor proveedor location locacion restaurant restaurante other otros otras ones them they ellos deliverys orderd dime hizo order2 products week2')
  };
  const MES = { jan: 0, january: 0, enero: 0, feb: 1, february: 1, febrero: 1, mar: 2, march: 2, marzo: 2, apr: 3, april: 3, abril: 3, may: 4, mayo: 4,
    jun: 5, june: 5, junio: 5, jul: 6, july: 6, julio: 6, aug: 7, august: 7, agosto: 7, sep: 8, sept: 8, september: 8, septiembre: 8,
    oct: 9, october: 9, octubre: 9, nov: 10, november: 10, noviembre: 10, dec: 11, december: 11, diciembre: 11, dic: 11 };
  const DIA = { sunday: 0, sun: 0, domingo: 0, monday: 1, mon: 1, lunes: 1, tuesday: 2, tue: 2, tues: 2, martes: 2, wednesday: 3, wed: 3, miercoles: 3,
    thursday: 4, thu: 4, thurs: 4, jueves: 4, friday: 5, fri: 5, viernes: 5, saturday: 6, sat: 6, sabado: 6 };
  const FEST = set('christmas navidad thanksgiving halloween nye eve newyears');
  const LOC = { crown: 'The Crown Tavern', wb: "Will's & Bill's", wills: "Will's & Bill's", bills: "Will's & Bill's", jockey: 'The Jockey Tavern' };
  // Las clases que son una categoría del inventario: se suman enteras.
  const CLASES = set('ginebra vodka gin rum ron tequila mezcal bourbon whiskey whisky scotch rye brandy cognac liqueur');
  const CAT = set('ginebra vodka gin rum ron tequila mezcal bourbon whiskey whisky scotch rye brandy cognac liqueur wine wines vino vinos liquor licor prosecco cabernet chardonnay merlot riesling');

  // Cuántas letras hay que cambiar para ir de una palabra a otra.
  function dist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const d = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      let p = d[0]; d[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const t = d[j];
        d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1));
        p = t;
      }
    }
    return d[b.length];
  }

  // La misma palabra: igual, el principio (de cuatro letras o más) o su
  // plural.
  const pega = (x, y) => x === y || (x.length >= 4 && y.startsWith(x)) ||
    (x.length > 3 && x.endsWith('s') && x.slice(0, -1) === y) || (y.length > 3 && y.endsWith('s') && y.slice(0, -1) === x);

  // ── De qué días habla ────────────────────────────────────────────────
  // Devuelve la clase de periodo, no fechas: las pone fechas(), que
  // necesita saber qué día es hoy. `usa`: las palabras que ya dijo.
  function periodo(t, w) {
    const h = (...x) => x.some(y => (' ' + t + ' ').includes(' ' + y + ' '));
    let m;
    if ((m = t.match(/\b(?:last|past|ultimos|ultimas) (\d+|two|three|four|dos|tres|cuatro) (days?|dias?|weeks?|semanas?|months?|mes(?:es)?)\b/))) {
      return { k: 'ultimos', n: ({ two: 2, three: 3, four: 4, dos: 2, tres: 3, cuatro: 4 })[m[1]] || +m[1],
        u: /^d/.test(m[2]) ? 'dias' : /^(w|s)/.test(m[2]) ? 'semanas' : 'meses', usa: [m[1]] };
    }
    let f = null;
    for (let i = 0; i < w.length; i++) {
      // "Don Julio" no es julio, "mar" suelto no es marzo y "may" es
      // "puede" si no lleva número o "in".
      if (!(w[i] in MES) || (w[i] === 'julio' && w[i - 1] === 'don') || (w[i] === 'mar' && w[i - 1] !== 'in')) continue;
      const a = w[i + 1], b = w[i - 1], c = w[i - 2], n = /^\d{1,2}(st|nd|rd|th)?$/;
      const d = n.test(a || '') ? a : n.test(b || '') ? b : (b === 'de' && n.test(c || '')) ? c : null;
      f = d ? { k: 'fecha', mes: MES[w[i]], dia: parseInt(d, 10), usa: [w[i], d] } : { k: 'mes', mes: MES[w[i]], usa: [w[i]] };
    }
    const ano = h('last year', 'ano pasado', 'a year ago') || /\b20\d\d\b/.test(t);
    if (f) { if (ano) f.ano = -1; return f; }
    if (w.some(x => FEST.has(x))) {
      const cual = h('eve', 'nye') ? (h('christmas', 'navidad') ? 'nochebuena' : 'fin') : h('halloween') ? 'halloween'
        : h('thanksgiving') ? 'gracias' : h('newyears') ? 'nuevo' : 'navidad';
      return { k: 'fiesta', cual, ano: ano ? -1 : 0, usa: w.filter(y => FEST.has(y) || y === 'years') };
    }
    // "The 24th", "el 24": ese día del mes, sin decir cuál.
    if ((m = t.match(/\b(?:the|el|del|on|dia) (\d{1,2})(?:st|nd|rd|th)?\b/)) && +m[1] >= 1 && +m[1] <= 31) {
      return { k: 'diames', dia: +m[1], usa: [m[1], m[1] + 'st', m[1] + 'nd', m[1] + 'rd', m[1] + 'th'] };
    }
    for (const x of w) if (x in DIA) return { k: 'dia', dia: DIA[x], ano: ano ? -1 : 0, usa: [x] };
    if (h('yesterday', 'ayer', 'last night', 'anoche')) return { k: 'ayer', usa: [] };
    if (h('today', 'hoy', 'tonight')) return { k: 'hoy', ano: ano ? -1 : 0, usa: [] };
    if (h('weekend', 'finde', 'fin de semana')) return { k: 'finde', antes: h('last', 'pasado', 'past'), usa: [] };
    if (h('last week', 'semana pasada', 'past week', 'ultima semana', 'la pasada')) return { k: 'semana', atras: 1, usa: [] };
    if (h('this week', 'esta semana', 'week', 'semana')) return { k: 'semana', atras: 0, ano: ano ? -1 : 0, usa: [] };
    if (h('last month', 'mes pasado')) return { k: 'mespasado', usa: [] };
    if (h('this month', 'este mes', 'month', 'mes')) return { k: 'estemes', usa: [] };
    if (ano) return { k: 'ano', atras: 1, usa: (t.match(/\b20\d\d\b/) || []) };
    if (h('this year', 'este ano', 'ytd')) return { k: 'ano', atras: 0, usa: [] };
    if (h('tomorrow', 'manana')) return { k: 'manana', usa: [] };
    return null;
  }

  // ── De qué meses habla una pregunta de temporada ─────────────────────
  //
  // "What's in season" es AHORA: sin decir otra cosa, el mes de hoy (Axel,
  // 2026-12-31, al ver los 28 de todo el año: "debería mostrarme qué se
  // elevó en esta temporada, NO TODAS"). La lista entera, sólo si la pide.
  // → { k: 'ahora' } | { k: 'mas', n } (el mes que viene, el pasado) |
  //   { k: 'meses', m: [5, 6, 7], txt } | { k: 'todo' }
  const ESTACION = { summer: [5, 6, 7], verano: [5, 6, 7], fall: [8, 9, 10], autumn: [8, 9, 10], otono: [8, 9, 10],
    winter: [11, 0, 1], invierno: [11, 0, 1], spring: [2, 3, 4], primavera: [2, 3, 4], holiday: [10, 11], holidays: [10, 11] };
  const EST_TXT = { 5: 'the summer', 8: 'the fall', 11: 'the winter', 2: 'the spring', 10: 'the holidays' };
  function meses(t, w, per) {
    const f = (re) => re.test(' ' + t + ' ');
    const M = w.map((x, i) => (x in MES && !(x === 'julio' && w[i - 1] === 'don') && !(x === 'mar' && w[i - 1] !== 'in') &&
      !(x === 'may' && ['we', 'i', 'it', 'they'].includes(w[i + 1]))) ? { i, m: MES[x] } : null).filter(Boolean);
    if (M.length) {
      const m = [];
      M.forEach((x, k) => {
        // "March to June": los de en medio también.
        const y = M[k - 1];
        if (y && w.slice(y.i + 1, x.i).some(z => ['to', 'a', 'al', 'through', 'thru', 'until', 'till', 'hasta'].includes(z))) for (let q = (y.m + 1) % 12; q !== x.m; q = (q + 1) % 12) m.push(q);
        m.push(x.m);
      });
      return { k: 'meses', m: [...new Set(m)] };
    }
    const e = w.filter(x => x in ESTACION);
    if (e.length) return { k: 'meses', m: [...new Set([].concat(...e.map(x => ESTACION[x])))], txt: [...new Set(e.map(x => EST_TXT[ESTACION[x][0]]))].join(' and ') };
    if (per && per.k === 'fiesta') return { k: 'meses', m: [{ halloween: 9, gracias: 10, nuevo: 0 }[per.cual] == null ? 11 : { halloween: 9, gracias: 10, nuevo: 0 }[per.cual]] };
    if (f(/ time of (the )?year | epoca | estas fechas /)) return { k: 'ahora' };
    if (f(/ (next month|next season|coming season|coming up|upcoming|proximo mes|proxima temporada|(mes|temporada) (que|q) viene|siguiente (mes|temporada)) /)) return { k: 'mas', n: 1 };
    if (f(/ (last month|mes pasado) /)) return { k: 'mas', n: -1 };
    if (f(/ (years?|anos?|seasons|temporadas|when|cuando|(certain|every|each|which|what|by) months?|(ciertos|todos los|cada|que|cuales|por) mes(es)?|last season|temporada pasada|tienen temporada|(full|whole|complete) list|lista (completa|entera)|all (the )?(seasonal|products that)) /)) return { k: 'todo' };
    return { k: 'ahora' };
  }

  // ── Las fechas de un periodo ─────────────────────────────────────────
  //
  // hoy 'AAAA-MM-DD'. `futuro`: "¿qué llega el jueves?" es el jueves que
  // viene; "¿cuánto vendí el jueves?", el que pasó. Devuelve { de, a, txt,
  // k, enCurso } o null si no se sabe. La semana es de lunes a domingo,
  // la de Toast y la de la tarjeta del Home.
  const M3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ML = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const D3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const at = (d) => new Date(d + 'T12:00:00Z');
  const mas = (d, k) => new Date(at(d).getTime() + k * 864e5).toISOString().slice(0, 10);
  const sem = (d) => at(d).getUTCDay();
  const pon = (a, m, d) => new Date(Date.UTC(a, m, d, 12)).toISOString().slice(0, 10);
  const corta = (d) => M3[at(d).getUTCMonth()] + ' ' + at(d).getUTCDate();
  const larga = (d) => D3[sem(d)] + ' ' + corta(d);
  const lunesDe = (d) => mas(d, -((sem(d) + 6) % 7));
  const tramo = (a, b) => corta(a) + ' – ' + (at(a).getUTCMonth() === at(b).getUTCMonth() ? '' : M3[at(b).getUTCMonth()] + ' ') + at(b).getUTCDate();

  function fechas(per, hoy, futuro) {
    if (!per || !hoy) return null;
    const A = at(hoy).getUTCFullYear(), Mh = at(hoy).getUTCMonth();
    const un = (d, txt) => ({ de: d, a: d, txt: txt ? txt + ', ' + larga(d) : larga(d), k: 'dia', enCurso: d === hoy });
    const recorta = (de, a, txt, k) => {
      const curso = !futuro && de <= hoy && a >= hoy;
      return { de, a: curso ? hoy : a, txt, k, enCurso: curso };
    };
    // Un día del calendario sin año: el último que pasó, o el próximo.
    const cerca = (f) => {
      let d = f(A);
      if (futuro) { if (d < hoy) d = f(A + 1); } else if (d > hoy) d = f(A - 1);
      if (per.ano < 0) { d = f(A - 1); }
      return d;
    };
    switch (per.k) {
      case 'hoy': return un(per.ano < 0 ? mas(hoy, -364) : hoy, per.ano < 0 ? '' : 'Today');
      case 'ayer': return un(mas(hoy, -1), 'Yesterday');
      case 'manana': return un(mas(hoy, 1), 'Tomorrow');
      case 'dia': {
        const d = futuro ? mas(hoy, (per.dia - sem(hoy) + 7) % 7) : mas(hoy, -(((sem(hoy) - per.dia + 6) % 7) + 1));
        return un(per.ano < 0 ? mas(d, -364) : d);
      }
      case 'fecha': return un(cerca((a) => pon(a, per.mes, per.dia)));
      case 'diames': {
        // El más cercano que exista (no hay 31 de noviembre).
        for (let i = 0; i < 4; i++) {
          const m = Mh + (futuro ? i : -i), d = pon(A, m, per.dia);
          if (at(d).getUTCDate() === per.dia && (futuro ? d >= hoy : d <= hoy)) return un(d);
        }
        return null;
      }
      case 'fiesta': {
        const q = per.cual;
        const f = (a) => q === 'halloween' ? pon(a, 9, 31) : q === 'nochebuena' ? pon(a, 11, 24) : q === 'fin' ? pon(a, 11, 31)
          : q === 'nuevo' ? pon(a, 0, 1) : q === 'gracias' ? pon(a, 10, 1 + (4 - at(pon(a, 10, 1)).getUTCDay() + 7) % 7 + 21) : pon(a, 11, 25);
        return un(cerca(f));
      }
      case 'finde': {
        // De viernes a domingo. El que está en curso, salvo "last".
        const v = mas(hoy, -((sem(hoy) + 2) % 7));             // el viernes de hoy hacia atrás
        const curso = v <= hoy && mas(v, 2) >= hoy;
        const de = futuro ? (curso ? v : mas(v, 7)) : (curso && per.antes ? mas(v, -7) : v);
        return recorta(de, mas(de, 2), 'Fri ' + corta(de) + ' – Sun ' + corta(mas(de, 2)), 'finde');
      }
      case 'semana': {
        const l = mas(lunesDe(hoy), -7 * (per.atras || 0) - (per.ano < 0 ? 364 : 0));
        const txt = per.ano < 0 ? tramo(l, mas(l, 6)) : (per.atras ? 'Last week, ' : 'This week, ') + tramo(l, mas(l, 6));
        return recorta(l, mas(l, 6), txt, 'semana');
      }
      case 'mes': {
        const de = cerca((a) => pon(a, per.mes, 1));
        const a = at(de).getUTCFullYear();
        return recorta(de, pon(a, per.mes + 1, 0), ML[per.mes] + ' ' + a, 'mes');
      }
      case 'mespasado': return recorta(pon(A, Mh - 1, 1), pon(A, Mh, 0), ML[(Mh + 11) % 12] + ' ' + (Mh ? A : A - 1), 'mes');
      case 'estemes': return recorta(pon(A, Mh, 1), pon(A, Mh + 1, 0), ML[Mh] + ' ' + A, 'mes');
      case 'ultimos': {
        const n = per.n * (per.u === 'semanas' ? 7 : per.u === 'meses' ? 30 : 1);
        if (!(n > 0)) return null;
        return { de: mas(hoy, -n), a: mas(hoy, -1), txt: 'Last ' + (per.u === 'meses' ? n + ' days' : per.n + ' ' + (per.u === 'semanas' ? 'week' : 'day') + (per.n === 1 ? '' : 's')),
          k: 'ultimos', enCurso: false };
      }
      case 'ano': return per.atras ? { de: pon(A - 1, 0, 1), a: pon(A - 1, 11, 31), txt: String(A - 1), k: 'ano', enCurso: false }
        : recorta(pon(A, 0, 1), pon(A, 11, 31), String(A), 'ano');
    }
    return null;
  }

  // ── Un nombre es un nombre ───────────────────────────────────────────
  //
  // Axel, 2026-12-30, desde su iPhone: "How much is Jasci Montepulciano
  // 2017?" contestó lo vendido contra el año pasado. El 2017 es de la
  // etiqueta y se leyó como un año, y con un año la pregunta era de ventas.
  // Igual "Hennessy VS" (versus), "Forever Summer" (temporada), "10 Year"
  // o "Southern Comfort" (el proveedor). Las sugerencias escriben el nombre
  // entero, así que tocar una bastaba.
  //
  // Por eso el nombre se quita ANTES de leer lo demás: su sitio lo ocupa
  // una ficha (zq0, zq1…) que sólo tienen esas botellas o ese cóctel, y
  // ninguna palabra suya puede cambiar la pregunta. Entero, siempre. A
  // medias ("jasci 2017", "high west 10 year"), si lleva una palabra que
  // sólo puede ser de una botella y otra que se prestaría a confusión; sin
  // eso no hace falta, y lo de abajo ya lo busca.
  const PEGAN = set('vs versus or o y and e the el la los las un una a an de del of to for con with en in on from is at by');
  const VERBO = /^(do|does|did|are|is|was|were|should|have|has|left|run|runs|cost|costs|sell|sold|order|price|queda|quedan|cuesta|precio|pedimos|pido|se|vend\w*|hay|on|in|en)$/;
  const ANO4 = /^(19|20)\d\d$/;
  const comun = (x) => /^\d+$/.test(x) || x.length < 2 || CAT.has(x) || x in DIA || x in MES || x in LOC || FEST.has(x) || Object.values(V).some(s => s.has(x));

  // ¿Es w[i…j) este nombre, o un trozo suyo en orden? 2 entero, 1 trozo, 0 no.
  const igual = (x, y) => x === y || (x.length > 3 && (x === y + 's' || y === x + 's'));
  function trozo(ws, n, sig) {
    if (ws.length === n.length && ws.every((x, k) => igual(x, n[k]))) return 2;
    let l = ws.slice();
    // "The 2017 Jasci", "jasci del 2017".
    let ano = 0;
    if (l.length > 1 && ANO4.test(l[0]) && n.includes(l[0]) && l[0] !== n[0]) { l = l.slice(1); ano = 1; }
    if (l.length > 2 && ANO4.test(l[l.length - 1]) && /^del?$/.test(l[l.length - 2]) && n.includes(l[l.length - 1])) { l = l.slice(0, -2); ano = 1; }
    const p = [];
    for (const x of l) { const k0 = p.length ? p[p.length - 1] + 1 : 0, k = n.findIndex((y, m) => m >= k0 && igual(x, y)); if (k < 0) return 0; p.push(k); }
    if (!l.some(x => !comun(x)) || !(ano || l.some(comun))) return 0;
    // En la orilla, una palabra corriente sólo si en el nombre va pegada.
    const suelta = (k, v) => comun(l[k]) && !/^\d+$/.test(l[k]) && (PEGAN.has(l[k]) || v < 0 || v >= l.length || Math.abs(p[v] - p[k]) !== 1);
    const u = l.length - 1;
    // "How much Hennessy VS did we sell": sin otra botella ni fecha detrás,
    // "vs" es la clase de coñac.
    if (l[u] === 'vs' && !(sig && !VERBO.test(sig))) return suelta(0, 1) ? 0 : 1;
    return suelta(0, 1) || suelta(u, u - 1) ? 0 : 1;
  }

  // Quita los nombres de w. Devuelve las palabras y, por ficha, sus nombres.
  function tapar(w, nombres) {
    const fichas = [];
    let out = w.slice();
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      let mejor = null;
      for (let i = 0; i < out.length; i++) {
        for (let j = Math.min(out.length, i + 14); j > i; j--) {
          const ws = out.slice(i, j).filter(x => x !== '+');
          if (ws.length < 2 || out[i] === '+' || out[j - 1] === '+' || (mejor && ws.length < mejor.k)) continue;
          // "Sold in 2025 jasci": ese año es de la pregunta.
          if (ANO4.test(ws[0]) && /^(in|en|since|desde|of|from|de|del)$/.test(out[i - 1] || '')) continue;
          // "Courvoisier vs Hennessy": ahí "vs" las compara.
          if (ws[ws.length - 1] === 'vs' && out[j] && !comun(out[j])) continue;
          let g = 0, de = [];
          for (const n of nombres) { const x = trozo(ws, n.t, out[j]); if (x > g) { g = x; de = []; } if (x && x === g) de.push(n); }
          if (g && (!mejor || ws.length > mejor.k || g > mejor.g)) mejor = { i, j, k: ws.length, g, de };
        }
      }
      if (!mejor) {
        // "How much Clase did we sell": "clase", "grand" o "crown" ahí son
        // el principio de una botella, no la casa entera.
        const i = out.findIndex((x, k) => k > 0 && x.length > 3 && !/^\d|^zq/.test(x) && !PEGAN.has(x) && !CAT.has(x) && comun(x) &&
          (/^(much|many|cuant[oa]s?|cuestan?|vale|have|any)$/.test(out[k - 1]) || (/^(is|es|does)$/.test(out[k - 1]) && !(x in LOC))) && nombres.some(n => !n.b && n.t.length > 1 && n.t[0] === x));
        if (i < 0 || fichas.length) break;
        mejor = { i, j: i + 1, de: nombres.filter(n => !n.b && n.t[0] === out[i]) };
      }
      const id = 'zq' + fichas.length;
      out = out.slice(0, mejor.i).concat(id, out.slice(mejor.j));
      fichas.push({ id, de: mejor.de });
    }
    return { w: out, fichas };
  }

  // ── Entender ─────────────────────────────────────────────────────────
  //
  // C = { productos, tragos, proveedores, aqui, fijo, bebida }. `fijo`: las
  // botellas que se tocaron (en "Which one?", en una sugerencia), y
  // `bebida`, el cóctel: ya no se buscan.
  //
  // Devuelve { tipo, producto, productos, bebida, vendor, loc, per, … }.
  function entender(q, C) {
    // "today's sales" → "today sales".
    const T = (s) => N(s).replace(/\bnew years? eve\b/g, 'nye').replace(/\bnew years?( day)?\b/g, 'newyears').replace(/\bano nuevo\b/g, 'newyears')
      .replace(/\b(today|yesterday|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month|year|weekend)s\b/g, '$1');
    // "E.H. Taylor" se escribe "eh taylor"; "E&J", "ej".
    const letras = new Set();
    const junta = (s, ap) => s.replace(/\b([a-z]) ([a-z])(?= |$)/g, (x, a, b) => { if (ap) letras.add(a + b); return letras.has(a + b) ? a + b : x; });
    const trocear = (n, b) => ({ n, b, t: junta(T(n), true).split(' ').filter(x => x && x !== '+') });
    const prod = (C.productos || []).map(n => trocear(n, false));
    const tragos = (C.tragos || []).map(n => trocear(n, true));
    const tapado = tapar(junta(T(q)).split(' ').filter(Boolean), prod.concat(tragos));
    for (const f of tapado.fichas) for (const d of f.de) d.t = d.b ? [f.id] : d.t.concat(f.id);
    const w = tapado.w, t = w.join(' ');
    if (!w.length) return { tipo: 'vacio' };
    const has = (k) => w.some(x => V[k].has(x));
    const fr = (re) => re.test(' ' + t + ' ');
    let per = periodo(t, w);
    const usados = new Set(per ? per.usa : []);
    // "12/24", como lo escribe aquí la gente: mes/día.
    const barra = String(q || '').match(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|\?|$)/);
    const anoDicho = t.match(/\b20\d\d\b/);
    if (anoDicho && per) usados.add(anoDicho[0]);
    if (barra && !per && +barra[1] >= 1 && +barra[1] <= 12 && +barra[2] >= 1 && +barra[2] <= 31) {
      per = { k: 'fecha', mes: +barra[1] - 1, dia: +barra[2], usa: [] };
      usados.add(barra[1]); usados.add(barra[2]);
    }

    // ── De qué habla ──
    const trago = tragos.filter(d => d.t.length && !d.t.every(x => CAT.has(x)));
    const vend = (C.proveedores || []).map(n => trocear(n)).filter(v => v.t.length);
    const fijo = C.fijo && C.fijo.length ? C.fijo : null;
    // Un número con nombre (1800, 360, 101) es de su botella; un año, no.
    const numDe = (x) => /^\d{3,}$/.test(x) && !/^(19|20)\d\d$/.test(x) && prod.some(p => p.t.includes(x));
    const conocido = (x) => usados.has(x) || (/^\d+$/.test(x) && !numDe(x)) || Object.values(V).some(s => s.has(x)) || x in DIA || FEST.has(x);

    // El proveedor. "Triage" es también una botella: es el proveedor sólo
    // si la frase lo trata como tal ("the triage order", "from triage").
    let vendor = null;
    for (const v of vend) {
      if (!v.t.every(y => w.includes(y))) continue;
      const nom = v.t.join(' ');
      const nr = nom.replace(/[$+]/g, '\\$&');
      const comoVendor = new RegExp(' (order|orden|pedido|delivery|entrega|from|de|llega|llegan|viene|vienen|does|is) (de |del |from |a |la |el )?' + nr + ' | ' +
        nr + ' (order|orden|delivery|truck|come|comes|coming|arrive|arrives|arriving|llega|viene) ').test(' ' + t + ' ');
      const esBotella = prod.some(p => v.t.every(y => p.t.includes(y)));
      if (esBotella && !(comoVendor && (has('ORDENAR') || has('LLEGA') || has('GASTAR')))) continue;
      vendor = v.n; v.t.forEach(y => usados.add(y));
      break;
    }

    // Un cóctel, si está su nombre entero.
    let bebida = null, bebidas = [];
    const igualB = (x, y) => pega(x, y) || (y.length > 4 && x.length > 4 && dist(x, y) <= 1);
    const usaB = (d) => w.forEach(x => { if (d.t.some(y => igualB(x, y))) usados.add(x); });
    if (C.bebida) { bebida = C.bebida; usaB(tragos.find(d => d.n === bebida) || trocear(bebida)); }
    if (!fijo && !bebida) for (const d of trago.slice().sort((a, b) => b.t.length - a.t.length || (w.includes(b.t[0]) ? 1 : 0) - (w.includes(a.t[0]) ? 1 : 0))) {
      if (!d.t.every(y => w.some(x => igualB(x, y)))) continue;
      bebida = d.n;
      usaB(d);
      break;
    }

    // Un restaurante. "Crown Royal" y "Crown Apple" son botellas.
    const deCrown = prod.some(p => p.t.includes('crown') && w.some(x => x !== 'crown' && !conocido(x) && p.t.some(y => y !== 'crown' && pega(x, y))));
    let loc = null;
    for (const x of w) if (x in LOC && !(x === 'crown' && deCrown)) { loc = LOC[x]; usados.add(x); }

    let cand = [], duda = null, raras = [];
    const c = (l) => prod.filter(p => l.every(x => p.t.some(y => pega(x, y))));
    // "will" y "long" están en nombres de vinos y en media pregunta.
    const enProd = (x) => x !== 'will' && x !== 'long' && x !== 'us' && prod.some(p => p.t.some(y => pega(x, y)));
    const suelta = (l) => l.filter(x => !usados.has(x) && enProd(x) && !CAT.has(x) && !conocido(x) && x.length > 1);
    const buscarEn = (l) => {
      const de = suelta(l);
      if (!de.length) return [];
      const todas = de.concat(l.filter(x => CAT.has(x) && !usados.has(x)));
      let r = c(todas);
      if (!r.length) r = c(de);
      if (!r.length) r = [...new Set(de.flatMap(x => c([x])))];
      // Con la palabra entera, ésas antes que las que sólo empiezan igual.
      const ex = r.filter(p => de.every(x => p.t.some(y => y === x || y === x + 's' || y + 's' === x)));
      if (ex.length) r = ex;
      // "Seagram's 7": con el número, la que lo lleva.
      const nums = l.filter(x => /^\d+$/.test(x) && !usados.has(x));
      if (nums.length && r.length > 1) { const cn = r.filter(p => nums.every(x => p.t.includes(x))); if (cn.length) r = cn; }
      // El nombre exacto gana: "don julio" con "Don Julio" y "Don Julio 1942".
      const justo = r.filter(p => p.t.length && p.t.every(y => l.includes(y)) && de.every(x => p.t.includes(x)));
      return justo.length === 1 ? justo : r;
    };
    const deNombre = suelta(w);
    // "How many martinis" son los tragos, no la Martini & Rossi: la palabra
    // con la que acaba el nombre de un cóctel es su clase.
    const deTrago = !fijo && !bebida && has('VENDER') && deNombre.length && deNombre.every(x => trago.some(d => d.t.length > 1 && pega(x, d.t[d.t.length - 1])))
      ? trago.filter(d => deNombre.every(x => d.t.some(y => pega(x, y)))) : [];
    if (deTrago.length) {
      bebidas = deTrago.map(d => d.n);
      raras = w.filter(x => !conocido(x) && !deNombre.includes(x) && !CAT.has(x));
    } else if (fijo) {
      cand = prod.filter(p => fijo.includes(p.n));
    } else {
      cand = buscarEn(w);
      raras = w.filter(x => !conocido(x) && !deNombre.includes(x) && !CAT.has(x));
      // "How many martinis": ninguno se llama así a secas. Se pregunta cuál.
      if (raras.length && !cand.length && !bebida) {
        const b = trago.filter(d => raras.every(x => d.t.some(y => pega(x, y))));
        if (b.length) { bebidas = b.map(d => d.n); raras = []; }
      }
      // ¿Está mal escrito? Sólo se propone; nunca se contesta por él.
      if (raras.length) {
        const base = cand.length ? cand : prod, dudas = [];
        for (const x of raras) {
          if (x.length < 4) continue;
          const mx = x.length >= 7 ? 2 : 1;
          let mejor = 9, l = [];
          for (const p of base) for (const y of p.t) {
            if (y.length < 4 || CAT.has(y)) continue;
            const d = dist(x, y);
            if (d > mx) continue;
            if (d < mejor) { mejor = d; l = []; }
            if (d === mejor && !l.includes(p)) l.push(p);
          }
          if (l.length) dudas.push([x, l]);
        }
        // Dos palabras pegadas: "greygoose".
        if (!dudas.length) for (const p of prod) for (let i = 0; i < p.t.length - 1; i++) {
          const j = p.t[i] + p.t[i + 1];
          for (const x of raras) if (x.length >= 6 && dist(x, j) <= 1) dudas.push([x, [p]]);
        }
        if (dudas.length) {
          cand = [];
          duda = [...new Set(dudas.flatMap(b => b[1].map(p => p.n)))];
          const q0 = dudas.map(b => b[0]);
          raras = raras.filter(x => !q0.includes(x));
        }
      }
    }
    // Sólo la clase ("how much tequila…"): las botellas con esa palabra en
    // el nombre. Si son pocas se pregunta cuál; si son muchas, sumarlas es
    // otra respuesta y se dice que aún no está (abajo). El licor y el vino
    // sí se saben: son las dos mitades de lo que vende la casa.
    const clases = w.filter(x => CAT.has(x) && !usados.has(x));
    const casaCat = clases.find(x => V.LICOR.has(x)) ? 'licor' : clases.find(x => V.VINO.has(x)) ? 'vino' : null;
    const porClase = !fijo && !cand.length && !duda && !bebida && !bebidas.length && !raras.length && clases.length > 0 && !casaCat;
    if (porClase) cand = c(clases);
    const productos = cand.map(p => p.n);
    const sujeto = () => productos.length > 0 || !!duda;

    // ── "¿Se vende más Bulleit o Woodford?" ──
    // Dos botellas distintas, una a cada lado, y nada raro: se comparan.
    if (!fijo && has('VENDER') && !raras.length && !duda) {
      const i = w.findIndex((x, k) => k > 0 && ['o', 'or', 'vs', 'versus', 'y', 'and', 'que', 'than'].includes(x) &&
        suelta(w.slice(0, k)).length && suelta(w.slice(k + 1)).length);
      if (i > 0 && !w.slice(0, i).concat(w.slice(i + 1)).some(x => /^\d+$/.test(x) && !usados.has(x) && !enProd(x))) {
        const a = buscarEn(w.slice(0, i)), b = buscarEn(w.slice(i + 1));
        const uno = (l) => l.length === 1 ? l[0].n : null;
        if (uno(a) && uno(b) && uno(a) !== uno(b)) return { tipo: 'dos', productos: [uno(a), uno(b)], producto: null, per };
        if (a.length && b.length && !(uno(a) && uno(a) === uno(b))) return { tipo: 'cual', de: 'vendido', opciones: (a.length > 1 ? a : b).map(p => p.n), per, dos: true };
      }
    }

    // ── Lo que se pide hacer ──
    // Nada se hace al preguntar: la respuesta enseña el botón.
    const PANT = [['prueba', /pour tests?|prueba|test/], ['costs', /costs?|costos?/], ['trends', /trend|tendencia/], ['transfers', /transfer/], ['pouriq', /pour ?iq|piq/],
      ['tripleseat', /part(y|ies)|events?|fiestas?|eventos?|tripleseat/], ['conteos', /counts?|conteos?/], ['sent', /sent|enviad/], ['facturas', /invoices?|facturas?/],
      ['orders', /orders?|orden(es)?|pedidos?/], ['toast', /sales|ventas|toast/], ['running', /running|acab/], ['alerts', /alerts?|alertas?|avisos/], ['settings', /settings|ajustes|configuracion/],
      ['quick', /quick/], ['inventory', /inventory|inventario/], ['home', /home|inicio/]];
    const accion = () => {
      const nums = w.filter(x => /^\d+$/.test(x) && !cand.some(p => !p.t.some(y => /^zq/.test(y)) && p.t.includes(x))).map(Number);
      const hace = (has('TRANSFER') || fr(/ move \d+ /)) && (loc || fr(/ transfer/)) ? 'transferir'
        : has('PAR') ? 'par' : has('AVISA') ? 'avisar' : has('ABRE') && !sujeto() ? 'abrir' : 'anadir';
      const pantalla = hace === 'abrir' ? (PANT.find(x => x[1].test(t)) || [null])[0] : null;
      if (hace === 'abrir') return { tipo: pantalla ? 'accion' : 'no', hace, pantalla, raras: [], casi: 'accion', pregunta: true, productos: [] };
      if (duda && !productos.length) return { tipo: 'quisiste', de: 'accion', opciones: duda.slice(0, 5), per };
      if (productos.length > 1 && !fijo) return { tipo: 'cual', de: 'accion', opciones: productos, per };
      return { tipo: 'accion', hace, n: nums.length === 1 ? nums[0] : null, suma: has('ANADIR'), producto: productos[0] || null, productos, loc, per };
    };

    // Los meses de una pregunta de temporada.
    const enMeses = () => meses(t, w, per);

    // ── Qué quiere ──
    let tipo = null;
    // "Titos last 7 days" es un periodo, no "cuántos días dura".
    const fin = !(per && per.k === 'ultimos') && fr(/ (run|runs|running|ran|runnin) (out|low)| se (nos )?(esta |va a |estan |van a )?acab| (se )?termin| last me| lasts?\b.*\bdays| dura| alcanz| how long .*last| (para|pa) cuantos dias| how many (more )?days| enough| suficiente| will .* last | (llego|llegamos|llegar) al? /);
    const futuro = fr(/ (will|gonna|going to) (we |i )?(sell|make)| (voy|vamos|va) a (vender|ganar)| venderemos| vendere /);
    // Lo que alguien mandó ("what did we send to W&B") no es pedir que se
    // mande: con un verbo en pasado, o sin botella, se pregunta.
    const pasoT = fr(/ (did|sent|mande|mandamos|mandaron|mando|transferimos|transferi|transferred|transferido|enviamos|envie|received|recibimos|prestamos|preste) /) ||
      (!sujeto() && fr(/ (what|que|cuales|which|any|hay|show|last|ultimos?|recent|recientes) /));
    const niega = fr(/ (not|dont|doesnt|didnt|havent|hasnt|isnt|arent|wont|no|sin|nada|nothing|never|nunca) /);
    if (has('HORA') && !has('GASTAR') && !sujeto() && !fr(/ (delivery|llega|arrive|entrega|open|close|abrimos|cerramos) /) &&
        (has('VENDER') || has('TOP') || fr(/ (busiest|ocupad[oa]s?|busy|peak) /))) tipo = 'hora';
    else if (has('CUANDO') && !sujeto() && !vendor && fr(/ (busy|busiest|ocupad[oa]s?) /)) tipo = 'hora';
    // "The best saturday": el mejor de los sábados, no el sábado pasado.
    else if (!sujeto() && !bebida && fr(/ (best|worst|slowest|busiest|mejor|peor|biggest) (day|dia|night|noche|sunday|monday|tuesday|wednesday|thursday|friday|saturday|domingo|lunes|martes|miercoles|jueves|viernes|sabado) /)) tipo = 'topDia';
    else if (!sujeto() && !vendor && fr(/ (last|the|el|ultimo|our) (last )?(count|conteo) /) && fr(/ (go|went|off|como|fue|estuvo|salio) /) && !fr(/ (cuando|when|long|tardo|duro) /)) tipo = 'corto';
    else if (sujeto() && !porClase && !has('CONTEO') && !has('ORDENAR') && !has('AVISA') && fr(/ (short|low|bajos?) (on|de|of) /)) tipo = 'acaba';
    else if (sujeto() && !porClase && !has('LLEGA') && !has('VENDER') && fr(/ (do i|do we|i|we|que|cuant[oa]s?|how many|how much) .*(need|necesito|necesitamos|ocupo|ocupamos) /) && !fr(/ (count|contar) /)) tipo = 'pedir';
    else if (!sujeto() && !bebida && per && !vendor && !has('PRECIO') && !has('ORDENAR') && !has('EVENTO') && fr(/ (are|were|did|is) (we|sales) (doing )?(up|down|ahead|behind|beat|better|worse) | (vamos|estamos|estuvimos) (mejor|peor|arriba|abajo) /)) tipo = 'comparar';
    else if (!sujeto() && !bebida && !vendor && per && fr(/ (how was|how were|how did we do|how are we doing|que tal|como estuvo|como nos fue|como vamos|como fue) /) && !has('CONTEO') && !has('EVENTO') && !has('COMPARA') && !(per.ano < 0)) tipo = 'casa';
    else if (has('PRUEBA') && !has('ABRE') && !fr(/ (sell|sold|sale|sales|vend\w*) /)) tipo = 'prueba';
    // "Went up in price", "salió corto": went y salió también son vender.
    else if (has('PRECIO') && has('CAMBIO') && !fr(/ (sell|sold|vend\w*) /) && !has('CAMBIA') | fr(/ (subio|subieron|bajo|bajaron) de precio /)) tipo = 'precio';
    else if (!vendor && !has('ORDENAR') && !fr(/ (delivery|entrega|invoice|factura|truck) /) &&
        fr(/ (salio|sale|salieron|salen|came|comes|coming|come|was|were|is|keeps?|always|estuvo) (\w+ )?(up |out )?(short|corto|cortos|corta|cortas|over) | (short|corto|cortos) (on|in) the count /)) tipo = 'corto';
    else if (sujeto() && fr(/ (when|cuando|month|mes|months|meses) .*(sube|suben|subir|go up|goes up|rise|rises|pick up|picks up|peak|peaks) /)) tipo = 'tendencia';
    // "What goes up in December", "qué sube en mayo". "Sube" sola es también
    // "súbele el par": con un mes, o con "qué" delante, pregunta. "This
    // month" y "this week" siguen siendo lo que sube ahora (Rising).
    else if (!sujeto() && !bebida && !vendor && !has('PRECIO') && !has('PAR') && !fr(/ (sell|sells|sold|selling|sales?|vend\w*) /) && !has('ORDENAR') && !has('LLEGA') && !has('CONTEO') && !has('EVENTO') && !has('GASTAR') &&
        (fr(/ (goes up|go up|going up|went up|picks up|pick up|rises?|rising|sub(e|en|io|ieron)|elev(a|an|o|aron)|spikes?|peaks?) /) || (fr(/ (is|whats|what is) up in /))) &&
        (enMeses().k !== 'ahora' || fr(/ (que|cual|cuales|what|whats|which) .*(sub(e|en)|elev(a|an|o|aron)|rises?|goes up) /))) tipo = 'tendencia';
    else if (loc && loc !== C.aqui && fr(/ (get|got|receive|received|recibimos|recibi|llego|mando|mandaron|nos dio|borrow|borrowed|lend|lent|prestaron|prestamos) /) && !has('VENDER')) tipo = 'transfers';
    else if (fr(/ transfers? | transferencias? /) && !has('ABRE') || (has('TRANSFER') && pasoT && (loc || fr(/ transfer/)))) {
      tipo = pasoT || !sujeto() ? 'transfers' : 'accion';
    }
    else if (!sujeto() && !bebida && (has('QUIETO') || (niega && fr(/ (move|moves|moved|mueve|mueven|movio|movieron) /)))) tipo = 'quieto';
    else if ((has('IMPOSIBLE') && !(has('CONTEO') && !has('VENDER'))) || futuro ||
        (has('QUIEN') && !has('CONTEO') && !(has('BARATO') && sujeto()) && !fr(/ (has|tiene|sells|vende|trae|brings) /) && !has('ANADIR'))) tipo = 'imposible';
    else if (has('BARATO') && sujeto()) tipo = 'barato';
    else if (bebida && !has('VENDER') && fr(/ how (much|expensive) (is|are|was|for) /)) tipo = 'costoTrago';
    // "How much is Titos", con fecha o sin ella, es el precio: para lo vendido
    // hace falta decirlo ("sold"). "Cuánto vale", "cuánto sale", igual.
    else if (sujeto() && !has('HAY') && !fr(/ (order|on the way|coming|short|there) /) && ((!has('VENDER') && fr(/ how much (is|are|was|were) /)) ||
        (!has('VENDER') && fr(/ cuanto (me |nos )?(vale|valen|es|son|esta|estan|estaba|estuvo|valia) /) && !fr(/ \w+(ando|iendo) /)) ||
        (!per && fr(/ (en )?cuanto (me |nos )?(sale|salen|salio) (?!de |por |cada )| (whats|what is|what are) .* worth /)))) tipo = 'precio';
    else if (!sujeto() && !bebida && fr(/ (falta|faltan|left|queda|quedan|pendiente|pendientes|still) .*(mandar|enviar|pedir|send|order|ordenar) /)) tipo = 'pedirTodo';
    else if (has('ESTANTE') && !sujeto() && has('CONTEO') && !has('CUANDO')) tipo = 'estante';
    else if ((bebida || bebidas.length) && has('PRECIO') && !has('VENDER') && !has('ORDENAR')) tipo = 'costoTrago';
    else if (has('DONDE') && sujeto() && !has('VENDER') && !has('ORDENAR') && !has('PRECIO') && !has('LLEGA')) tipo = 'donde';
    else if ((has('TRANSFER') || fr(/ move \d+ /)) && (loc || fr(/ transfer/))) tipo = 'accion';
    else if (has('AVISA') && (has('ACABA') || has('POCO') || fr(/ (low|bajo|acab|poco|out|casi) /)) && sujeto()) tipo = 'accion';
    else if ((has('ANADIR') || fr(/ order \d+ | (ordena|pide|pideme|ordename) \d+ /)) && sujeto()) tipo = 'accion';
    else if (has('PAR') && (has('CAMBIA') || fr(/ to \d+ | a \d+ /))) tipo = 'accion';
    else if (has('ABRE') && !has('HAY') && !has('VENDER') && !sujeto() && fr(/ (open|abre|abrir|go to|take me|llevame|ve a|pantalla|screen) /)) tipo = 'accion';
    else if ((has('LICOR') || has('VINO') || has('PORC') || fr(/ pour cost| beverage cost| costo de bebida/)) &&
        fr(/ (liquor|wine|pour|beverage|bar) costs? | costo (de |del )?(l |el |la )?(licor|vino|bebida|barra)| cogs| %| porcentaje| percent/)) tipo = 'costo';
    else if ((has('EVENTO') || (per && !sujeto() && fr(/ how many (people|guests) | cuant[oa]s (personas|invitados) /))) && !has('VENDER')) tipo = 'eventos';
    else if ((has('PORQUE') && !fr(/ porque /)) || fr(/ (por que|how come|pq|xq) /)) {
      tipo = (fin || fr(/ (no|left|quedan?|hay) /) || has('POCO') || has('ACABA') || has('AGOTADO') || fr(/ out /)) ? 'porque'
        : (has('ORDENAR') || fr(/ sugier| suggest/)) ? 'pedir' : 'imposible';
    }
    else if (has('META')) tipo = 'imposible';
    else if ((bebida || bebidas.length) && !per && fr(/ (pour|pours) (on|for|of|in|is) | (is|goes|are|hay) in (a|an|the) | (pongo|pone|echo) /)) tipo = 'receta';
    else if (casaCat && has('ORDENAR') && per && !productos.length && fr(/ (did|bought|spent|compramos|compre|compro|pedimos|ordered|buy) /)) tipo = 'gasto';
    else if (has('CONTEO') && (has('CORTO') || has('AGOTADO'))) tipo = 'corto';
    else if (has('CONTEO') && !has('HAY') && !bebida && (!has('VENDER') || has('CUANDO') || has('QUIEN'))) tipo = 'conteo';
    else if ((has('SUBE') && !has('PRECIO') && !has('CAMBIA') && !(has('TOP') && per)) ||
        (fr(/ (picking up|going up|subiendo|on the rise) /) && !has('PRECIO'))) tipo = 'tendencia';
    else if (has('RECETA') && (!has('VENDER') || fr(/ (en que|which|what) (tragos|drinks|cocteles|cocktails) /)) && !has('ORDENAR') && (bebida || bebidas.length || sujeto()) &&
        (bebida || fr(/ (drinks|cocktails|cocteles|cocktail|coctel|tragos|recipe|recipes|receta|recetas|lleva|llevan|usa|usan|uses|use) /)) && !per) tipo = 'receta';
    else if (bebida && fr(/ (oz|onza|onzas|ounce|ounces) /)) tipo = 'receta';
    else if (bebida && !per && fr(/ (whats in|goes in|what goes in|que tiene|que trae|how (do|to) .*make|how is) /)) tipo = 'receta';
    else if (fr(/ (what|cuanto|cuantas|cuantos|how much|how many|should i|debo|need|necesito|hay que|que) .*(should|debo|deberia|need to|necesito|hay que|tengo que|pido|pedir|ordenar) /) &&
        (has('ORDENAR') || sujeto())) tipo = 'pedir';
    else if ((fr(/ (last|ultima vez|ultimo|ultima|vez pasada|last time) /) && has('ORDENAR') && !has('LLEGA')) ||
        (has('CUANDO') && has('ORDENAR') && !has('LLEGA'))) tipo = 'ultima';
    else if ((has('LLEGA') || has('CORTO')) && !has('VENDER') && !fin) tipo = 'llegada';
    else if (has('ESTANTE') && !sujeto() && !has('VENDER') && !fr(/ (invoice|factura)/)) tipo = 'estante';
    else if (has('GASTAR')) tipo = 'gasto';
    else if (fr(/ a (como|cuanto) (nos |me )?(sale|esta|dan|dejan) /) || (has('PRECIO') && !has('VENDER') && !has('ORDENAR')) ||
        (sujeto() && has('CAMBIO') && has('PRECIO'))) tipo = 'precio';
    else if (has('ORDENAR') && !has('VENDER') && has('PRECIO')) tipo = 'gasto';
    else if (has('VENDER') || fr(/ (did we do|we did|hicimos) /) || ((sujeto() || bebida || (casaCat && !fr(/ (how much|cuanto) (is|are|es|vale|cuesta) /))) && per && !has('ORDENAR') && !has('HAY') && !fin && !has('DONDE'))) {
      const comp = has('COMPARA') || fr(/ (more|less|mas|menos) .*(than|que) | than | usual| que (el|la) .*pasad/) ||
        (per && /last year|ano pasado/.test(t) && fr(/ (vs|than|que|same|mismo|misma) /));
      const masV = has('TOP') || (fr(/ (mas|most) /) && !has('COMPARA') && (!sujeto() || porClase) && !per) || (has('PEOR') && (!sujeto() || porClase)) || fr(/ (menos|least|less) (vendid\w*|sold|popular) /) ||
        fr(/ mas (se )?(vendid|vend)| (mas|most) (vendid|popular|sold)| (se vende|vendemos|vendimos|vendio|vendi|sell|sold) (el |la )?(mas|most|menos|least) /);
      tipo = masV && (!sujeto() || porClase) && !bebida && !bebidas.length ? 'top' : comp ? 'comparar'
        : (bebida || bebidas.length) && !productos.length ? 'trago' : sujeto() ? 'vendido' : 'casa';
    }
    else if (has('TOP') && (!sujeto() || porClase)) tipo = 'top';
    else if (has('COMPARA') && per && !sujeto()) tipo = 'comparar';
    else if (has('ORDENAR')) tipo = sujeto() ? (per ? 'ultima' : 'pedir') : (vendor || per) && !has('LLEGA') ? 'ultima' : 'llegada';
    else if (fin || has('ACABA')) tipo = sujeto() && !porClase ? 'acaba' : 'porAcabar';
    else if (has('AGOTADO') || (fr(/ (out of|are we out|out|no hay|no tenemos|sin) /) && !sujeto()) || (has('POCO') && (!sujeto() || porClase))) tipo = 'porAcabar';
    else if ((has('ESTANTE') || (has('GASTAR') || has('PRECIO')) && fr(/ (shelf|estante) /)) && !sujeto()) tipo = 'estante';
    else if (sujeto()) tipo = 'hay';
    if (tipo === 'hay' && ((loc && loc !== C.aqui) || fr(/ (restaurant|restaurante|location|locacion) | who has | quien tiene /))) tipo = 'otra';
    // Lo vendido o pedido en OTRO restaurante: aquí sólo está éste.
    if (loc && loc !== C.aqui && ['vendido', 'trago', 'casa', 'comparar', 'acaba', 'porAcabar', 'porque', 'ultima', 'llegada'].includes(tipo)) tipo = 'otra';

    // "¿Vendimos más que la semana pasada?" pregunta por ésta contra aquélla.
    if (tipo === 'comparar' && per && per.k === 'semana' && per.atras === 1 &&
        (fr(/ (this week|esta semana) /) || fr(/ (than|que|vs|contra|from|beat) (el |la )?(last week|semana pasada|pasada) /))) per = { k: 'semana', atras: 0, usa: [] };

    // "In March and April", "this time of year": esas palabras son meses.
    if (tipo === 'tendencia') raras = raras.filter(x => !(x in MES) && !(x in ESTACION) && !['epoca', 'fechas'].includes(x));
    if (!tipo) return { tipo: 'no', raras, bebida, productos, pregunta: false };
    if (tipo === 'imposible') return { tipo: 'imposible', bebida, productos, per };
    // Una palabra que no conoce, y ya no contesta: puede cambiar la pregunta.
    if (raras.length) return { tipo: 'no', casi: tipo, raras, productos, pregunta: tipo !== 'hay' };
    // Un número que no se sabe a qué va ("sold the first 15") también.
    const sueltos = w.filter(x => /^\d+$/.test(x) && !usados.has(x) && !cand.some(p => !p.t.some(y => /^zq/.test(y)) && p.t.some(y => y === x || (x.length > 1 && !ANO4.test(y) && y.startsWith(x)))) &&
      !(bebida && N(bebida).split(' ').includes(x)) && !(vendor && N(vendor).split(' ').includes(x)));
    if (sueltos.length && ['vendido', 'casa', 'trago', 'comparar', 'ultima', 'llegada', 'acaba', 'porAcabar'].includes(tipo)) {
      return { tipo: 'no', casi: tipo, raras: sueltos, productos, pregunta: true };
    }

    // ── Preguntas que se entienden y que esta parte aún no contesta ──
    // Contestarlas con el número de al lado sería lo peor: "how much
    // tequila" no es lo que vendió la casa entera.
    const venta = ['casa', 'comparar', 'top', 'vendido'].includes(tipo);
    const cat = clases.find(x => !V.LICOR.has(x) && !V.VINO.has(x)) || null;
    const extra = { vendor, loc, clase: casaCat, cat: porClase ? cat : null };
    const cocteles = fr(/ (tragos?|drinks?|cocktails?|cocteles|coctel) /);
    const cualDia = fr(/ (where|which|what|que|cual) (day|dia|night|noche) /) && !fr(/ (sell|vend\w*|sold) .* (what|which) /);
    const nDias = new Set(w.filter(x => x in DIA).map(x => DIA[x])).size;
    // Dos periodos a la vez: cada lado de "vs", "than", "o" dice el suyo.
    if (['comparar', 'casa', 'vendido', 'trago'].concat(has('TOP') || cocteles ? [] : 'top').includes(tipo) && !raras.length && nDias < 3) {
      const i = w.findIndex((x, k) => k > 0 && ['vs', 'versus', 'than', 'que', 'contra', 'o', 'or', 'y', 'and', 'con', 'to'].includes(x) &&
        periodo(w.slice(0, k).join(' '), w.slice(0, k)) && periodo(w.slice(k + 1).join(' '), w.slice(k + 1)));
      const pa = i > 0 && periodo(w.slice(0, i).join(' '), w.slice(0, i)), pb = i > 0 && periodo(w.slice(i + 1).join(' '), w.slice(i + 1));
      const de = (p) => JSON.stringify(Object.assign({}, p, { usa: 0 }));
      const semanal = (p) => p.k === 'semana' && !(p.ano < 0);
      if (pa && pb && de(pa) !== de(pb) && !(semanal(pa) && semanal(pb))) {
        if (pb.ano < 0 || (pb.k === 'ano' && pb.atras)) per = pa, tipo = 'ano';
        else if (pa.ano < 0 || (pa.k === 'ano' && pa.atras)) per = pb, tipo = 'ano';
        else if (productos.length <= 1 || fijo || porClase) return { tipo: 'periodos', cat: porClase ? cat : null, pers: [pa, pb], producto: porClase ? null : productos[0] || null, productos, bebida, clase: casaCat, vendor, per };
      }
    }
    // Contra el año pasado, sin decir el otro lado: "same saturday last year".
    if (['comparar', 'casa', 'vendido'].includes(tipo) && per && (per.ano < 0 || (per.k === 'ano' && per.atras))) {
      if (per.ano < 0) per = Object.assign({}, per, { ano: 0 });
      else per = null;
      tipo = 'ano';
    }
    // Tres días, o dos cosas a la vez que no son una comparación: contestar
    // por la primera sería dar el número de otra pregunta.
    if (['comparar', 'casa', 'vendido', 'trago', 'top'].includes(tipo)) {
      const varios = [/ (today|hoy|tonight) /, / (yesterday|ayer|anoche) /, / (weekend|finde) /, / (month|mes) /, / (year|ano) /].filter(re => fr(re)).length + nDias;
      if (varios > 1 && !(per && per.k === 'fecha')) return { tipo: 'luego', de: 'comparar', per };
    }
    if (tipo === 'ano') {
      if (productos.length > 1 && !fijo) return { tipo: 'cual', de: 'vendido', opciones: productos, per };
      return Object.assign({ tipo: 'ano', per, producto: productos[0] || null, productos, bebida }, extra);
    }
    // "How much tequila": la categoría entera. "How much chardonnay": los
    // que lo llevan en el nombre; si son pocos, se pregunta cuál.
    if (venta && porClase && (CLASES.has(cat) || productos.length > 6 || !productos.length)) return Object.assign({ tipo: tipo === 'top' ? 'top' : 'suma', per, menos: false }, extra);
    if (vendor && !sujeto() && (tipo === 'casa' || tipo === 'comparar')) return Object.assign({ tipo: 'suma', per }, extra);
    if (porClase && tipo === 'porAcabar') return Object.assign({ tipo, per, productos: [], cero: has('AGOTADO') }, extra);
    if (porClase && tipo === 'tendencia') productos.length = 0;
    else if (porClase && tipo !== 'hay' && (productos.length > 6 || !productos.length)) return { tipo: 'luego', de: 'clase', per };
    if (casaCat && !productos.length && ['llegada', 'ultima', 'acaba'].includes(tipo)) return { tipo: 'luego', de: 'clase', per };
    if (tipo === 'casa' && niega && !cocteles) return Object.assign({ tipo: 'quieto', per: fr(/ (in|for|hace|en|llevan?|por) (weeks?|semanas|months?|meses) /) ? null : per || { k: 'semana', atras: 0, usa: [] } }, extra);
    if ((tipo === 'casa' || tipo === 'top') && cualDia) return Object.assign({ tipo: 'topDia', per, menos: has('PEOR') || fr(/ (least|menos|worst|peor) /) }, extra);
    if (tipo === 'casa' && cocteles) return Object.assign({ tipo: 'tragos', per }, extra);
    if (tipo === 'top') return Object.assign({ tipo, per, menos: has('PEOR') || fr(/ (least|menos) /), cocteles }, extra);
    if (tipo === 'accion') return accion();

    if (tipo === 'topDia') return Object.assign({ tipo, menos: has('PEOR') || fr(/ (least|menos|worst|peor|slowest) /) }, extra, per && per.k === 'dia' ? { per: null, dia: per.dia } : { per });
    if (['costoTrago', 'receta'].includes(tipo) && !bebida && bebidas.length) return { tipo: 'cual', de: tipo, opciones: bebidas, per, bebidas: true };
    if (tipo === 'trago' && !bebida) return { tipo: 'cual', de: 'trago', opciones: bebidas, per, bebidas: true };

    const deUno = set('hay vendido acaba porque ultima pedir otra llegada donde barato');
    if (deUno.has(tipo) || (sujeto() && ['comparar', 'precio', 'receta', 'tendencia', 'corto', 'prueba'].includes(tipo))) {
      if (duda && !productos.length) return { tipo: 'quisiste', de: tipo, opciones: duda.slice(0, 5), per, solo: w.every(x => CAT.has(x) || !conocido(x)) };
      if (!productos.length && tipo === 'pedir') return { tipo: 'pedirTodo', per, vendor };
      if (!productos.length && ['porque', 'hay', 'otra', 'donde', 'barato'].includes(tipo) && !bebida) {
        return tipo === 'otra' ? { tipo: 'otra', loc } : { tipo: 'no', raras: [], casi: tipo, pregunta: true };
      }
      if (productos.length > 1 && !fijo) return { tipo: 'cual', de: tipo, opciones: productos, per };
    }
    if (per && per.k === 'manana' && ['vendido', 'casa', 'trago', 'comparar'].includes(tipo)) return { tipo: 'imposible', per, productos };
    const cu = tipo === 'tendencia' ? enMeses() : null;
    return { tipo, producto: productos[0] || null, productos, bebida, vendor, loc, per, clase: casaCat, cat: cu && porClase ? cat : null, cuando: cu,
      quien: has('QUIEN'), repite: has('REPITE'), sube: has('CAMBIO') || has('SUBE'),
      prox: has('CUANDO') || fr(/ (next|proxim[oa]s?|siguiente) /),
      // Temporada, o lo que sube ahora: "this month" sin más es lo de ahora.
      temporada: fr(/ (season|seasons|seasonal|temporada|temporadas|summer|winter|spring|fall|autumn|verano|invierno|primavera|otono|when|cuando|epoca) | time of (the )?year /) ||
        !!(cu && (cu.k === 'meses' || cu.k === 'mas' || (cu.k === 'todo' && fr(/ (months?|mes|meses) /)))),
      antes: fr(/ (did|had|hubo|tuvimos|was|were|last|pasado|pasada|yesterday|ayer) /),
      entran: fr(/ (received|recibimos|recibi|from|nos (mando|mandaron)|got|llegaron) /),
      // Para lo que llega: ¿pregunta por lo que YA llegó?
      paso: fr(/ (arrived|arrive|came|did|got|received|delivered|llego|llegaron|llegado|entregaron|recibimos|recibi|trajeron|complete|completa|completo|incompleta|incompleto|short|shorts|missing|falto|faltaron|falta|corto|corta) /) &&
        !fr(/ (when does|when do|when is|when will|cuando llega|will|going to|does) /),
      // ¿Sólo lo que está en cero?
      cero: has('AGOTADO') || fr(/ (out of|are we out|no hay|no tenemos) /) };
  }

  const api = { entender, N, periodo, fechas, pega, dist, larga, corta, mas, lunesDe, semanaDia: sem };
  if (typeof window !== 'undefined') window.BarStockPreguntas = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
