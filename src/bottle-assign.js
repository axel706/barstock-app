(() => {
  if (window.BarStockBottleAssign) return;

  // ── Asignar forma y tamaño de botella ────────────────────────────────
  //
  // Mismo patrón que el botón de categorías, y a propósito: reglas
  // primero, IA solo para lo que las reglas no resuelven, y revisión
  // humana antes de guardar nada.
  //
  // Se apoya en trabajo que ya está hecho. El tamaño casi siempre viene
  // en el nombre (1.75, 1L, 375). Y la forma se deduce de la CATEGORÍA
  // que ya está asignada: si algo es tequila, su botella es de tequila.
  // Así la IA solo ve lo que sobra, que son unas pocas docenas y no 300.

  const SIZES = [50,187,200,250,330,355,375,473,500,700,750,1000,1500,1750,3000];

  // Categoría → forma. Es la regla que más trabajo hace, porque las
  // categorías ya están puestas.
  //
  // Gin, ron y tequila apuntan a la misma forma que el vodka. No es
  // pereza: al medir las botellas de referencia salieron indistinguibles
  // entre sí, y tener cuatro entradas iguales solo daría cuatro sitios
  // donde equivocarse. El día que una de las cuatro merezca la suya, se
  // separa aquí sin tocar las otras tres.
  const BY_CATEGORY = {
    'Vodka':              'vodka',
    'Gin':                'vodka',
    'Tequila & Mezcal':   'vodka',
    'Rum':                'vodka',
    'Whiskey & Bourbon':  'whiskey',
    'Brandy & Cognac':    'brandy',
    'Liqueur':            'liqueur_slim',
    'Wine':               'bordeaux',
    'Beer & Cider':       'none',
    'Non-Alcoholic':      'none'
  };

  // El nombre gana a la categoría cuando dice algo más concreto: dentro
  // de "Wine" caben un burdeos, un borgoña y un espumoso, y sus formas se
  // diferencian en hasta 15 puntos de volumen.
  //
  // Las primeras son marcas cuya botella se midió una por una y no se
  // parece a la de su categoría. Van antes que las varietales y que la
  // categoría porque son la pista más concreta que hay: si el nombre dice
  // "Crown Royal", no hay nada que deducir.
  const BY_NAME = [
    // Crown Royal tiene su silueta desde la tanda 9 (2026-12-02), con sus
    // marcas: la botella es la misma en todos los sabores.
    [/\bcrown\s*royal\b/i,                        'crown_royal'],
    // Maker's Mark y Tanqueray tienen su silueta desde la tanda 11
    // (2026-12-03). El Maker's 46 va en la misma botella; el Tanqueray No.
    // Ten, no (es alta y estriada): sigue con la de antes.
    [/\bmaker['’]?s\s*mark\b/i,                    'makers_mark'],
    // Hendrick's tiene su silueta desde la tanda 13 (2026-12-10), de la foto
    // de 1 L: la de 750 es la misma botella, más chica.
    [/\bhendrick['’]?s\b/i,                        'hendricks'],
    // Absolut tiene su silueta desde la tanda 8 (2026-12-02): la botella es
    // la misma en todos los sabores.
    [/\babsolut\b/i,                              'absolut'],
    [/\btanqueray\b(?![\s\S]*\b(ten|10)\b)/i,        'tanqueray'],
    [/\btanqueray\b/i,                            'shaker_faceted'],
    // Jose Cuervo Especial (Gold y Silver) tiene su silueta desde la tanda
    // 12 (2026-12-10); el Tradicional y la Reserva van en otras botellas.
    [/\b(jose\s*cuervo|cuervo)\b(?![\s\S]*\b(tradicional|reserva|platino)\b)/i, 'jose_cuervo'],
    [/\b(jose\s*cuervo|cuervo)\b/i,               'tequila_tall'],
    // Baileys tiene su forma medida, y va ANTES que la regla de "cream
    // liqueur": "Baileys Irish Cream Liqueur" lleva esas dos palabras y,
    // con la regla de abajo primero, se quedaba en liqueur_cream. El
    // apostrofo puede ser el tipografico (asi lo trae el escaner, ver
    // test-escaner-huerfano).
    [/\bbailey['’]?s\b(?![\s\S]*\bchocolate\b)/i, 'baileys'],
    // RumChata tiene su silueta desde la tanda 12 (2026-12-10).
    [/\brum\s*chata\b/i,                          'rumchata'],
    [/\b(rumchata|cream liqueur)\b/i,             'liqueur_cream'],
    // Cointreau salio de esta lista: tiene su forma medida, mas abajo. Si
    // se quedaba aqui, esta regla, que va antes, le ganaba siempre.
    // St-Germain salio de aqui igual que Cointreau: tiene su forma medida
    // mas abajo, y esta regla, que va antes, le ganaba siempre.
    // Grand Marnier y Chambord tienen su forma medida desde la tanda 9
    // (2026-12-02); van antes que la regla de licores, que les ganaba.
    [/\bgrand\s*marnier\b/i,                     'grand_marnier'],
    [/\bchambord\b/i,                             'chambord'],
    // El Sour Cherry Gin de Luxardo tiene su forma medida desde la tanda 20.
    [/\bluxardo\b(?=[\s\S]*\bcherry\b)(?=[\s\S]*\bgin\b)/i, 'luxardo_cherry_gin'],
    [/\bluxardo\b/i,                              'liqueur_slim'],
    // Medida aparte: cintura baja y cuerpo que se abre hacia el hombro.
    // Sin esta regla caería en liqueur_slim por la categoría.
    [/\baperol\b/i,                              'aperol'],
    // Tambien medida aparte, y por la misma razon: por la categoria
    // caeria en la de vodka, y esta tiene cintura y tapon esferico.
    [/\bclase\s*azul\b[\s\S]*\b(plata|silver|blanco)\b/i, 'clase_azul_plata'],
    [/\bclase\s*azul\b/i,                         'clase_azul'],
    // Solo el Añejo: no se ha medido si el Blanco y el Reposado usan la
    // misma botella, y una forma sin medir es un numero falso con buena
    // pinta.
    [/\bdon\s*julio\s+a[ñn]ejo\b/i,                 'don_julio_anejo'],
    // Por la categoria caeria en la de vodka: misma esbeltez, otra
    // botella (se estrecha hacia la base, hombro corto, cuello largo).
    [/\bblue\s*coat\b/i,                            'bluecoat'],
    // Igual: por la categoria caeria en vodka, y esta es un cilindro con
    // hombro brusco.
    [/\bbotanist\b/i,                               'botanist'],
    // Antes que la regla de "burgundy" de mas abajo: "Carlo Rossi
    // Burgundy" es un garrafon, y esa regla le ponia la botella de vino
    // de 750 ml, que convierte mal un nivel en mililitros.
    [/\bcarlo\s*ross[iy]\b/i,                          'carlo_rossi'],
    // Los Smirnoff, sabores incluidos, comparten botella. Smirnoff Ice y
    // los seltzers NO: van en botellin o lata y se cuentan enteros; sin la
    // excepcion esta regla les ponia un nivel que nunca tienen.
    // El No. 21 tiene la MISMA botella pero su propia clave (tanda 11,
    // 2026-12-03): sus marcas en los sabores mentirían. Sólo cuando el
    // nombre dice 21; "Smirnoff Vodka" a secas sigue en la compartida.
    [/\bsmirnoff\b[\s\S]*\bvanilla\b/i,              'smirnoff_vanilla'],
    [/\bsmirnoff\b[\s\S]*\b(no\.?\s*|#\s*)?21\b/i,       'smirnoff_21'],
    [/\bsmirnoff\b(?![\s\S]*\b(ice|seltzer)\b)/i,       'smirnoff'],
    // Silver, Reposado y Añejo comparten botella. XO Cafe y Citronge van
    // en otras, y no se les pone una forma que no es la suya.
    [/\bpatr[oó]n\b(?![\s\S]*\b(xo|cafe|citr[oó]nge)\b)/i, 'patron'],
    // Las dos mas esbeltas que la de vodka, donde caian por la categoria.
    // Ketel One Botanical va en otra botella, mas redonda.
    [/\bbelvedere\b/i,                              'belvedere'],
    [/\bketel\s*one\b(?![\s\S]*\bbotanical\b)/i,  'ketel_one'],
    // Tres whiskies que caian en la forma generica de whiskey. Todos los
    // Macallan usan la misma botella (Axel).
    [/\bblanton'?s?\b/i,                            'blantons'],
    [/\bjura\b/i,                                   'jura'],
    [/\bmacallan\b/i,                               'macallan'],
    // Glenfiddich caia en la de whiskey, Casa Noble en la de vodka (por
    // ser tequila) y Drambuie en liqueur_slim. Se midieron el 12, el
    // Reposado y el Drambuie normal; la regla toma la marca entera
    // porque la linea comparte botella.
    [/\bglenfiddich\b/i,                            'glenfiddich'],
    [/\bcasa\s*noble\b/i,                          'casa_noble'],
    [/\bdrambuie\b/i,                               'drambuie'],
    // Fireball, Monkey Shoulder y Oban caian en la de whiskey; Boulard en
    // la de brandy. El Boulard XO va en un decantador, no en esta botella.
    [/\bfireball\b/i,                               'fireball'],
    [/\bmonkey\s*shoulder\b/i,                     'monkey_shoulder'],
    [/\boban\b/i,                                   'oban'],
    [/\bboulard\b(?![\s\S]*\bxo\b)/i,              'boulard'],
    // Red Label, Dad's Hat y Balvenie caian en la de whiskey; Cointreau en
    // liqueur_slim. De Johnnie Walker, el Red, el Black de 12 y el Gold
    // Reserve, cada uno con su etiqueta: Double Black, Blue y los demas no se
    // han medido.
    [/\b(?:johnnie\s*walker|jw)\b(?![\s\S]*\bdouble\b)[\s\S]*\bblack\b/i, 'black_label'],
    [/\b(?:johnnie\s*walker|jw)\b[\s\S]*\bgold\b/i, 'gold_label'],
    [/\bjohnnie\s*walker\b[\s\S]*\bred\b|\bred\s*label\b/i, 'red_label'],
    [/\bdad'?s\s*hat\b/i,                          'dads_hat'],
    [/\bcointreau\b/i,                              'cointreau'],
    [/\bbalvenie\b/i,                               'balvenie'],
    // Nikka y WhistlePig caian en la de whiskey; Grey Goose y Ciroc en la
    // de vodka. Acotadas a lo medido: de Nikka, la linea Coffey menos el
    // gin y el vodka, que van en otra botella (From the Barrel es una
    // cuadrada y chica). De WhistlePig, el 10: el 12, el 15 y PiggyBack
    // no se han comprobado. Los Ciroc de sabor comparten botella.
    [/\bnikka\b(?=[\s\S]*\bcoffey\b)(?![\s\S]*\b(gin|vodka)\b)/i, 'nikka_coffey'],
    [/\bnikka\b[\s\S]*\b(taketsuru|pure\s*malt)\b/i, 'nikka_pure'],
    [/\bgrey\s*goose\b/i,                          'grey_goose'],
    [/\bc[iî]roc\b/i,                               'ciroc'],
    [/\bwhistle\s*pig\b(?=[\s\S]*\b10\b)/i,       'whistlepig'],
    // Chivas y Jameson caian en la de whiskey, Empress en la de vodka (por
    // ser gin) y Disaronno en liqueur_slim. Se midieron el Chivas 12 y el
    // Jameson de siempre: los Chivas mayores y los Jameson de linea
    // especial van en otras botellas o no se han comprobado, y se quedan
    // con su categoria.
    [/\bchivas\b(?![\s\S]*\b(18|25|mizunara|xv|extra|ultis)\b)/i, 'chivas'],
    [/\bempress\b/i,                                'empress'],
    [/\bdisaronno\b/i,                              'disaronno'],
    // Tullamore, Elijah Craig y Michter's caian en la de whiskey; Don Julio
    // Blanco en la de vodka (por ser tequila). De Don Julio solo el Blanco:
    // es la botella redonda y la del Anejo es otra; el Reposado no se ha
    // comprobado. De Michter's, la linea US*1: los de 10 y 20 anos van en
    // otra botella.
    [/\btullamore\b/i,                              'tullamore'],
    [/\belijah\s*craig\b/i,                         'elijah_craig'],
    // Blanco y Reposado van en la misma botella (la de 750 se midio del
    // Reposado). El tamano decide si se dibuja la de 750 o la de 1.75 L:
    // ver BY_SIZE en bottle-profiles.js.
    [/\bdon\s*julio\s+(blanco|reposado)\b/i,      'don_julio'],
    [/\bmichter'?s?\b(?![\s\S]*\b(10|20|25)\b)/i,  'michters'],
    // Basil Hayden, Skrewball y Dewar's caian en la de whiskey; Malibu en
    // la de vodka (por ser ron). De Dewar's, el White Label: los de 12
    // anos y mas van en otra botella. Malibu Splash y los RTD van en lata
    // y se cuentan enteros: sin la excepcion esta regla les pondria nivel.
    // Woodford Reserve caia en la de whiskey. Bourbon, Double Oaked y Rye
    // van en la misma botella (2026-11-21).
    [/\bwoodford\b/i,                               'woodford'],
    [/\bbasil\s*hayden'?s?\b/i,                     'basil_hayden'],
    [/\bskrewball\b/i,                              'skrewball'],
    [/\bmalibu\b(?![\s\S]*\b(splash|seltzer|can|rtd)\b)/i, 'malibu'],
    [/\bdewar'?s\b(?![\s\S]*\b(12|15|18|19|21|25|27|32)\b)/i, 'dewars'],
    // Bulleit y Buffalo Trace caian en la de whiskey, Bols en liqueur_slim
    // y Bacardi en la de vodka (por ser ron). De Bols, los licores: el
    // genever y el vodka van en otras botellas. De Bacardi, Superior y los
    // de su botella: el 8, el Reserva, el Gran Reserva y el Cuatro no.
    [/\bbulleit\b/i,                                'bulleit'],
    [/\bbuffalo\s*trace\b/i,                        'buffalo_trace'],
    [/\bbols\b(?![\s\S]*\b(genever|vodka)\b)/i,     'bols'],
    // Despues de "bacardí" no vale \b: para JavaScript la í no es letra de
    // palabra, asi que entre la í y el espacio no hay borde y "Bacardí
    // Superior" no coincidia. Se pide que no siga otra letra.
    [/\bbacard[ií](?![a-zá-ú])(?![\s\S]*\b(8|ocho|reserva|gran|cuatro|10|diez)\b)/i, 'bacardi'],
    // 1800 y 360 caian en la de vodka (tequila y vodka), los cuatro
    // licores en liqueur_slim. De 1800, solo el Reposado: es el medido y
    // no se ha comprobado si el Silver y el Anejo van en la misma botella.
    // "360" a secas es tambien un tamano ("360 ml"): solo cuenta al
    // principio del nombre o seguido de "vodka".
    [/^(?=[\s\S]*\b1800\b)(?=[\s\S]*\breposado\b)/i,  't1800'],
    [/^\s*360\b(?!\s*ml)|\b360\s+vodka\b/i,          'v360'],
    // Tanda 8 (2026-12-02), de las fotos de Axel.
    [/\btito'?s\b/i,                                'titos'],
    // Tanda 9 (2026-12-02). Casamigos: la de tequila (Blanco, Reposado,
    // Añejo); el mezcal va en otra botella y no entra. E&J: la VS tiene la
    // suya, y el Apple va en la del VSOP (Axel: "es la misma botella").
    [/\bcasamigos\b(?!.*\bmezcal\b)/i,                'casamigos'],
    [/\be\s*&\s*j\b.*\b(apple|vsop)\b/i,              'ej_vsop'],
    [/\be\s*&\s*j\b.*\bvs\b/i,                        'ej_vs'],
    [/\bglengoyne\b/i,                              'glengoyne'],
    // Tanda 10 (2026-12-02). Jack Daniel's: los sabores van en la misma
    // botella; el Single Barrel y el Gentleman Jack, no. Jacquin's: los
    // cordiales de 750 comparten botella; el Sloe Gin de 1 L no se midió.
    // Jim Beam: Black, Single Barrel y Devil's Cut van en otras.
    [/\bhigh\s*west\b/i,                            'high_west'],
    [/\bjack\s*daniel'?s?\b(?![\s\S]*\b(single\s*barrel|gentleman)\b)/i, 'jack_daniels'],
    [/\bjacquin'?s?\b(?![\s\S]*\bsloe\b)/i,          'jacquins'],
    [/\bj(a|ä|ae)germeister\b/i,                      'jager'],
    [/\bjim\s*beam\b(?![\s\S]*\b(black|single\s*barrel|devil'?s?)\b)/i, 'jim_beam'],
    [/\bkahl[uú]a\b/i,                              'kahlua'],
    [/\bknob\s*creek\b/i,                           'knob_creek'],
    [/\blillet\b/i,                                 'lillet'],
    // Tanda 11 (2026-12-03). Milagro: Silver, Reposado y Añejo van en la
    // misma botella; el Select Barrel Reserve, no. Seagram's: sólo el 7
    // Crown (el VO y el gin van en otras).
    [/\bmilagro\b(?![\s\S]*\b(select|barrel)\b)/i,  'milagro'],
    [/\bromana\b/i,                                'romana'],
    [/\bseagram['’]?s?\s*(7|seven)\b/i,            'seagrams7'],
    [/\bseagram['’]?s?\s*v\.?\s?o\b/i,            'seagrams_vo'],
    [/\btamdhu\b/i,                                'tamdhu'],
    // "Stateside Vodka Soda Orange" es una lata: sin forma, como siempre.
    [/\bstateside\b(?![\s\S]*\b(soda|seltzer|can)\b)/i, 'stateside'],
    // Tanda 12 (2026-12-10). Revivalist: sólo el Jalapeño, el de la foto
    // (el Garden Gin no se ha comparado). Southern Comfort: la foto es del
    // 100 Proof, la misma botella que el de siempre.
    [/\bkentucky\s*tavern\b/i,                    'kentucky_tavern'],
    [/\bpimm['’]?s\b/i,                            'pimms'],
    [/\brevivalist\b(?=[\s\S]*\bjalape(n|ñ)o\b)/i,  'revivalist'],
    [/\bpadd(y|y['’]?s)\b(?=[\s\S]*\b(irish|whiske?y)\b)/i, 'paddys'],
    [/\b(suntory\s*)?toki\b/i,                     'toki'],
    [/\bsouthern\s*comfort\b/i,                   'southern_comfort'],
    // Tanda 13 (2026-12-10). Cada una sólo en la botella de su foto: de
    // Glenlivet, el 12 (el 18 y el Founder's Reserve van en otras); de
    // Nolet's, el Silver (el Reserve es otra botella); de Courvoisier, el VS
    // (el VSOP y el XO, otras); de Beefeater, el London Dry (el 24 y los de
    // sabor llevan otra etiqueta); de Meiomi, el Pinot Noir (va ANTES que la
    // regla de "pinot noir", que lo mandaba a wine_burgundy); de Lunazul, el
    // Blanco (el Reposado y el Añejo llevan otros colores).
    [/\bglenlivet\b(?=[\s\S]*12)/i,                 'glenlivet'],
    [/\bnolet['’]?s\b(?![\s\S]*\breserve\b)/i,      'nolets'],
    [/\bcourvoisier\b(?=[\s\S]*\bvs\b)/i,           'courvoisier'],
    [/\bmontenegro\b/i,                            'montenegro'],
    [/\bbeefeater\b(?![\s\S]*\b(24|pink|blood|peach|zesty)\b)/i, 'beefeater'],
    [/\bmeiomi\b(?=[\s\S]*\bpinot\s*noir\b)/i,      'meiomi'],
    [/\blunazul\b(?=[\s\S]*\bblanco\b)/i,           'lunazul'],
    // Tanda 14 (2026-12-10), ocho vinos. Van ANTES que las reglas de la uva
    // (riesling, pinot noir, chardonnay, sauvignon blanc, cabernet), que los
    // mandaban a las genéricas. Cada una sólo en la botella de su foto: de
    // Smith & Hook, el Reserve (el Cabernet a secas no se ha visto); de DAOU,
    // el Cabernet de Paso Robles (el Reserve y Soul of a Lion son otras);
    // de Browne, el Cabernet (en el inventario sólo está el Pinot, que es
    // otra botella y se queda en wine_burgundy). White Haven se escribe con
    // espacio en el inventario. Belle Glos lleva la cera y la etiqueta
    // octagonal en todos sus viñedos: la foto es Las Alturas.
    [/\bsmith\s*(&|and)?\s*hook\b(?=[\s\S]*\breserve\b)/i, 'smith_hook'],
    [/\bwhite\s*haven\b(?=[\s\S]*\bsauvignon\s*blanc\b)/i, 'whitehaven'],
    [/\bdaou\b(?=[\s\S]*\bcabernet\b)(?![\s\S]*\b(reserve|soul|patrimony)\b)/i, 'daou'],
    [/\bbrowne\b(?=[\s\S]*\bcabernet\b)/i,          'browne'],
    [/\bjasci\b(?=[\s\S]*\bmontepulciano\b)/i,      'jasci'],
    [/\bwilliam\s*hill\b(?=[\s\S]*\bchardonnay\b)/i, 'william_hill'],
    [/\bj\.?\s*lohr\b(?=[\s\S]*\briesling\b)/i,     'jlohr'],
    [/\bbelle\s*glos\b(?=[\s\S]*\bpinot\s*noir\b)/i, 'belle_glos'],
    [/\bangel'?s\s*envy\b/i,                       'angels_envy'],
    [/\bbombay\s*sap+h?ire\b/i,                    'bombay'],
    [/\bcaravella\b/i,                             'caravella'],
    [/\bfrangelico\b/i,                             'frangelico'],
    [/\bst\.?\s*elder\b/i,                          'st_elder'],
    [/\bst[-. ]?\s*germain\b/i,                      'st_germain'],
    [/\bmozart\b/i,                                 'mozart'],
    // 2 Gingers y Blade and Bow caian en la de whiskey, Averna en
    // liqueur_slim.
    [/\b(2|two)\s*gingers\b/i,                     'two_gingers'],
    [/\baverna\b/i,                                 'averna'],
    [/\bblade\s*(and|&)\s*bow\b/i,                  'blade_and_bow'],
    // Buchanan's y Captain Morgan caian en la de whiskey y en la de vodka
    // (por ser ron), Campari en liqueur_slim. De Buchanan's, el 12: el 18
    // y los demas van en otra botella. De Captain Morgan, sin el Private
    // Stock, que va en otra.
    [/\bbuchanan['’]?s?\b(?![\s\S]*\b(18|21|master|red\s*seal|two\s*souls)\b)/i, 'buchanans'],
    [/\bcampari\b/i,                                'campari'],
    [/\bcaptain\s*morgan\b(?![\s\S]*\bprivate\s*stock\b)/i, 'captain_morgan'],
    [/\bjameson\b(?![\s\S]*\b(black\s*barrel|caskmates|crested|18|12|reserve|blender'?s?)\b)/i, 'jameson'],

    // Triage y Nino Ardevi tienen su silueta desde la tanda 15 (2026-12-30).
    // Blood Orange y Vanilla van en el mismo vidrio, cada uno con su etiqueta:
    // su propia clave, y su regla ANTES que la de Triage a secas. La de Nino Ardevi, ANTES que la de "prosecco".
    // Phillips Triple Sec, la de tapa negra y etiqueta naranja (Axel: "Tapa
    // negra"): con el mismo codigo de barras hay otra, de tapa dorada.
    [/\btriage\b[\s\S]*\bblood\s*orange\b/i,     'triage_blood_orange'],
    [/\btriage\b[\s\S]*\bvanilla\b/i,            'triage_vanilla'],
    [/\btriage\b(?=[\s\S]*\bvodka\b)/i,           'triage'],
    [/\bnino\s*ardevi\b(?=[\s\S]*\bprosecco\b)/i, 'nino_ardevi'],
    [/\bphillips\b(?=[\s\S]*\btriple\s*sec\b)/i,    'phillips'],

    // La tanda 16 (2026-12-30), tambien ANTES que las varietales. Los dos
    // Canyon Oaks y los dos Cinzano comparten vidrio y cada uno lleva su
    // etiqueta. Canyon Oaks es la de 1.5 L: la de 750 es otra botella. De Canal Grando, el
    // Pinot Grigio: su Prosecco va en otra. De Cinzano, no el 1757.
    [/\bcanyon\s*oaks\b(?=[\s\S]*\bcab(ernet)?\b)(?![\s\S]*\b750\b)/i, 'canyon_oaks_cabernet'],
    [/\bcanyon\s*oaks\b(?=[\s\S]*\bchardonnay\b)(?![\s\S]*\b750\b)/i, 'canyon_oaks_chardonnay'],
    [/\bcinzano\b(?=[\s\S]*\b(sweet|rosso)\b)(?![\s\S]*\b1757\b)/i, 'cinzano_rosso'],
    [/\bcinzano\b(?=[\s\S]*\bdry\b)(?![\s\S]*\b1757\b)/i, 'cinzano_extra_dry'],
    [/\bkamora\b/i,                               'kamora'],
    [/\bcanal\s*grando\b(?=[\s\S]*\bpinot\b)/i, 'canal_grando'],
    [/\bpedro\s*morales\b(?=[\s\S]*\b(white|silver|blanco)\b)/i, 'pedro_morales'],
    [/\baviary\b(?=[\s\S]*\bcab(ernet)?\b)(?![\s\S]*\breserve\b)/i, 'aviary'],
    [/\bhigh\s*note\b(?=[\s\S]*\bmalbec\b)/i,  'high_note'],
    // La tanda 17 (2026-12-30), tambien ANTES que las varietales. E.H. Taylor
    // es la Small Batch, y Taylor solo tambien es un oporto. El Combier es la
    // de Mure: sus otros licores llevan otra etiqueta. El Pistachio sin marca
    // es Fabrizia, que es la que factura Crown; Bespoke es otra botella.
    [/\beagle\s*rare\b(?![\s\S]*\b17\b)/i,         'eagle_rare'],
    [/\b(e\.?\s*h\.?|colonel|col\.?)\s*taylor\b(?![\s\S]*\b(single|barrel|rye|wheat)\b)/i, 'eh_taylor'],
    [/\barborist\b/i,                             'arborist'],
    [/\b(mr\.?\s*boston|english\s*market)\b(?=[\s\S]*\bgin\b)/i, 'mr_boston_gin'],
    [/\blabour[eé][\s-]*roi\b(?=[\s\S]*\bchardonnay\b)/i, 'laboure_roi'],
    [/\bmirabeau\b(?=[\s\S]*\bros[eé](?![a-z]))/i, 'mirabeau'],
    [/^(?![\s\S]*\bbespoke\b)(?=[\s\S]*\bpistac(h|ch)io\b)(?=[\s\S]*\b(liqueur|cream|crema|fabrizia)\b)/i, 'fabrizia_pistachio'],
    [/\bcombier\b(?=[\s\S]*\b(m[uû]re|blackberry)(?![a-z]))/i, 'combier_mure'],
    [/\bcross\s*barn\b(?=[\s\S]*\bchardonnay\b)/i, 'crossbarn'],
    [/\bheinz\s*eifel\b(?=[\s\S]*\briesling\b)/i,  'heinz_eifel'],
    // La tanda 18 (2026-12-30), tambien ANTES que las varietales. El Taylor de
    // Crown es la garrafa de 3 L: la de 750 y la de 1.5 son otras botellas, y
    // el Cream otra etiqueta. Calypso es la de 1 L, no la Spiced. De
    // Laurent-Perrier, La Cuvee: el rose y el Grand Siecle van en otra.
    [/\bluccio\b(?=[\s\S]*\bmoscato\b)(?![\s\S]*\b(peach|pink|red)\b)/i, 'luccio'],
    [/\btaylor\b(?=[\s\S]*\bsherry\b)(?=[\s\S]*\bdry\b)(?![\s\S]*\b(750|1\.5|cooking)\s*(ml|l)?\b)/i, 'taylor_sherry'],
    [/\bcalypso\b(?=[\s\S]*\b(silver|white|blanco)\b)(?![\s\S]*\b1\.75)/i, 'calypso'],
    [/\blaurent[\s-]*perrier\b(?![\s\S]*(\bros[eé](?![a-z])|\bgrand\s*si[eè]cle|\bultra\b|\bharmony\b|\bblanc\b))/i, 'laurent_perrier'],
    [/\bgabbiano\b(?=[\s\S]*\bris(erva)?\b)/i,     'gabbiano'],
    [/\bcadrans\b(?=[\s\S]*\blass[eè]gue\b)/i,     'cadrans'],
    [/\bproverb\b(?=[\s\S]*\bmerlot\b)/i,          'proverb'],
    [/^(?=[\s\S]*\bcakebread\b)(?=[\s\S]*\bchardonnay\b)(?![\s\S]*\breserve\b)/i, 'cakebread'],
    [/\bfleur\s*de\s*mer\b/i,                      'fleur_de_mer'],
    [/\bline\s*39\b(?=[\s\S]*\bmerlot\b)/i,        'line39'],
    // La tanda 19 (2026-12-30), tambien ANTES que las varietales. Los dos Pucker
    // de DeKuyper van en vidrios distintos: el de manzana de Crown es de 1 L y el
    // de sandia de 750. La Creme de Cacao de Mr. Boston, oscura o blanca, lleva
    // la misma etiqueta. "Zinfandel Ridge Vineyards" es el East Bench de sus
    // facturas: los otros vinedos de Ridge, y Red Tail Ridge, no.
    [/\bbentley'?s?\b(?=[\s\S]*\bpeach\b)/i,       'bentleys_peach'],
    [/\bde\s*kuyper\b(?=[\s\S]*\bapple\b)(?![\s\S]*\b(750|1\.75)\s*(ml|l)?\b)/i, 'dekuyper_apple'],
    [/\bde\s*kuyper\b(?=[\s\S]*\bwatermelon\b)(?![\s\S]*\b(1|1\.0|1\.75)\s*(l|lt|ltr|liter)\b)/i, 'dekuyper_watermelon'],
    [/\bmr\.?\s*boston\b(?=[\s\S]*\bcacao\b)/i,    'mr_boston_cacao'],
    [/\bbrady\b(?=[\s\S]*\bpetite?\s*(sirah|syrah)\b)/i, 'brady_sirah'],
    [/\bred\s*schooner\b(?![\s\S]*\b(voyage|voyague)\s*([1-9]|10|11)\b)/i, 'red_schooner'],
    [/\bsan\s*angelo\b(?=[\s\S]*\bpinot\b)/i,      'san_angelo'],
    [/^(?=[\s\S]*\bridge\b)(?=[\s\S]*\bzinfandel\b)(?=[\s\S]*\b(vineyards?|east\s*bench)\b)(?![\s\S]*\b(red\s*tail|lytton|geyserville|three\s*valleys|pagani|benito|paso|ponzo)\b)/i, 'ridge_east_bench'],
    [/\broederer\b(?=[\s\S]*\b(estate|anderson)\b)(?![\s\S]*(\bros[eé](?![a-z])|\bermitage\b|\bcristal\b))/i, 'roederer'],
    // La tanda 20 (2026-12-30). Hennessy, solo el V.S; Remy, solo el V.S.O.P.
    // De Stolichnaya, la vodka sola y la Razberi, las dos de 1 L: los otros
    // sabores llevan otra etiqueta. Wild Turkey 101 es el de 8 anos, el de su
    // codigo de barras; ni el 81 ni el Rye. Writers Tears, solo el Copper Pot.
    [/\bhennessy\b(?=[\s\S]*(\bv\.?\s*s\b(?!\.?\s*o)|\bvery\s*special\b))/i, 'hennessy'],
    [/\bstoli(chnaya|shnaya)?\b(?=[\s\S]*\b(razb|raspb)err?(y|i)\b)(?![\s\S]*\b(750|1\.75)\s*(ml|l)?\b)/i, 'stoli_raspberry'],
    [/\bstoli(chnaya|shnaya)?\b(?![\s\S]*\b(vanil\w*|blueb\w*|bluber\w*|cucumber|citros|oh?ranj|orange|peach\w*|persik|strasb\w*|strawb\w*|cranb\w*|apple\w*|gala|salted|karamel|caramel|choco\w*|coco\w*|lime|ginger|hot|jalape\w*|crushed|mango|pineapple|elit|gold|gluten|razb\w*|raspb\w*|750|1\.75)\b)/i, 'stoli'],
    [/\bmonte\s*alb[aá]n\b(?![\s\S]*\b(tequila|silver|reposado|a[nñ]ejo)\b)/i, 'monte_alban'],
    [/\br[eé]my\s*martin\b(?=[\s\S]*\bv\.?\s*s\.?\s*o\.?\s*p\b)/i, 'remy_vsop'],
    [/\bwild\s*turkey\b(?=[\s\S]*\b101\b)(?![\s\S]*\b(rye|honey|12)\b)/i, 'wild_turkey_101'],
    [/\bwriter'?s'?\s*tears\b(?=[\s\S]*\bcopper\s*pot\b)/i, 'writers_tears'],
    // La tanda 21 (2026-12-31). De cada marca, solo el sabor que se midio: los
    // demas llevan otra etiqueta. New Amsterdam Mango es la de 1 L (la de 750
    // es otro vidrio); de Real McCoy, el de 3 anos.
    [/\bgrande?\s*absente\b/i, 'grande_absente'],
    [/\bsvedka\b(?=[\s\S]*\bblue\s*raspberry\b)/i, 'svedka_blue_raspberry'],
    [/\b(mr\.?|old\s*mr\.?)\s*boston\b(?=[\s\S]*\bmelon\b)(?![\s\S]*\bwatermelon\b)/i, 'mr_boston_melon'],
    [/\bdomaine\s*de\s*canton\b/i, 'domaine_canton'],
    [/\bpink\s*whitney\b/i, 'pink_whitney'],
    [/\bnew\s*amsterdam\b(?=[\s\S]*\bmango\b)(?![\s\S]*\b(750|1\.75)\s*(ml|l)?\b)/i, 'new_amsterdam_mango'],
    [/\bstoli(chnaya|shnaya)?\b(?=[\s\S]*\bcucumber\b)/i, 'stoli_cucumber'],
    [/\breal\s*mccoy\b(?=[\s\S]*\b3\s*-?\s*(y|yr|yrs|year|years)\b)/i, 'real_mccoy_3'],
    [/\btaaka\b(?=[\s\S]*\bgrape\b)/i, 'taaka_grape'],
    // La tanda 22 (2026-12-31). El Argiano de Crown que Axel mando rehacer y once
    // de Will's & Bill's. De cada marca, solo la uva que se midio. Canyon Road es
    // la de 1.5 L (la de 750 es otra botella); J. Moreau, el Chardonnay y no el
    // Chablis.
    [/\bargiano\b(?=[\s\S]*(\bnon\s*confunditur\b|\bnc\b))/i, 'argiano_nc'],
    [/\bca\W*\s*del\s*sarto\b(?=[\s\S]*\bpinot\s*gri(gio|s)\b)/i, 'ca_del_sarto'],
    [/\bcanal\s*grando\b(?=[\s\S]*\bprosecco\b)/i, 'canal_grando_prosecco'],
    [/\bj\.?\s*moreau\b(?=[\s\S]*\bchardonnay\b)(?![\s\S]*\b(chablis|bourgogne)\b)/i, 'j_moreau'],
    [/\bbentley'?s?\b(?=[\s\S]*\btriple\s*sec\b)/i, 'bentleys_triple_sec'],
    [/\bcanyon\s*road\b(?=[\s\S]*\bchardonnay\b)(?![\s\S]*\b750\b)/i, 'canyon_road_chardonnay'],
    [/\bjohn\s*sloat\b(?=[\s\S]*\bcab(ernet)?\b)/i, 'john_sloat'],
    [/\bglass\s*blower\b(?=[\s\S]*\bcab(ernet)?\b)/i, 'glassblower'],
    [/\bsanta\s*margherita\b(?=[\s\S]*\bpinot\s*gri(gio|s)\b)/i, 'santa_margherita'],
    [/\bbutter\b(?=[\s\S]*\bchardonnay\b)/i, 'butter'],
    [/\bfrench\s*blue\b(?=[\s\S]*\bsauvignon\s*blanc\b)/i, 'french_blue'],
    [/\bpenny\s*island\b(?=[\s\S]*\bpinot\s*noir\b)/i, 'penny_island'],

    // La tanda 23 (2026-12-31), nueve de Will's & Bill's. De cada marca, solo lo que
    // se midio. "Canadian Club Canadian Whisky" es como se llama en su inventario la
    // de 15 anos en jerez: lo dice su codigo de barras. Los Martini, los de 2025.
    [/\bresurgent\b(?=[\s\S]*\bbourbon\b)/i, 'resurgent'],
    [/\bmidori\b/i, 'midori'],
    [/\b(saint|st)\W*cosme\b(?=[\s\S]*\bdu\W*rh[oô]ne\b)(?![\s\S]*\b(blanc|white|villages?)\b)/i, 'saint_cosme'],
    [/\bcanadian\s*club\b(?=[\s\S]*(\b15\s*(y|yr|yrs|year|years)?\b|\bsherry\b)|\s+canadian\s+whisk(e)?y\s*$)/i, 'canadian_club'],
    [/\bnonino\b(?=[\s\S]*\bamaro\b)|\bamaro\s*nonino\b/i, 'nonino'],
    [/\bwyc?k?liff?e?\b(?=[\s\S]*\bbrut\b)(?![\s\S]*\bros[eé])/i, 'wycliff'],
    [/\bmartini\W*(and|e|y)?\s*rossi\b(?=[\s\S]*\b(sweet|rosso)\b)/i, 'martini_rosso'],
    [/\bmartini\W*(and|e|y)?\s*rossi\b(?=[\s\S]*\bdry\b)/i, 'martini_dry'],
    [/\bgosling\W*s?\b(?=[\s\S]*\bblack\s*seal\b)(?![\s\S]*\b151\b)/i, 'goslings'],

    // La tanda 24 (2026-12-31), casi todas de Will's & Bill's. "Planteray", a
    // secas, es la Barbados 5 Year: lo dice su codigo de barras.
    [/\bbrancaia\b(?=[\s\S]*\btre\b)/i, 'brancaia_tre'],
    [/\brevivalist\b(?=[\s\S]*\bgarden\b)/i, 'revivalist_garden'],
    [/\bcarolans?\b(?![\s\S]*\b(caramel|coffee|peanut|chocolate)\b)/i, 'carolans'],
    [/\b(mr\.?|old\s*mr\.?)\s*boston\b(?=[\s\S]*\bpeach\b)/i, 'mr_boston_peach'],
    [/\bbutter\s*shots?\b/i, 'dekuyper_buttershots'],
    [/\brumple\s*min[zt]e\b(?![\s\S]*\b(cinnamon|berry|lime|starry)\b)/i, 'rumple_minze'],
    [/\bplanteray\b(?=\s*$|[\s\S]*\b(barbados|5\s*(y|yr|yrs|year|years))\b)(?![\s\S]*\b(xo|20th|pineapple|dark|3\s*stars?)\b)/i, 'planteray'],
    [/\bstoli(chnaya|shnaya)?\b(?=[\s\S]*\b(blueb\w*|bluber\w*)\b)/i, 'stoli_blueberry'],
    [/\bstoli(chnaya|shnaya)?\b(?=[\s\S]*\b(oh?ranj|orange)\b)/i, 'stoli_ohranj'],
    [/\bstoli(chnaya|shnaya)?\b(?=[\s\S]*\bvanil\w*\b)/i, 'stoli_vanil'],
    [/\bbailey['’]?s\b(?=[\s\S]*\bchocolate\b)/i, 'baileys_chocolate'],

    // La tanda 25 (2026-12-31), las de Crown que estan en cero. "Casillo", como
    // esta escrita en Crown, es Castillo; "H Walker", Hiram Walker.
    [/\b(mr\.?|old\s*mr\.?)\s*boston\b(?=[\s\S]*\bamaretto\b)/i, 'mr_boston_amaretto'],
    [/\b(mr\.?|old\s*mr\.?)\s*boston\b(?=[\s\S]*\b(sour\s*)?apple\b)/i, 'mr_boston_sour_apple'],
    [/\beffen\b(?=[\s\S]*\borange\b)/i, 'effen_blood_orange'],
    [/\bpinnacle\b(?=[\s\S]*\bcaramel\b)/i, 'pinnacle_salted_caramel'],
    [/\b(hiram|h\.?)\s*walker\b(?=[\s\S]*\bamaretto\b)/i, 'hiram_walker_amaretto'],
    [/\bkapali\b/i, 'kapali'],
    [/\btribuno\b(?=[\s\S]*\bdry\b)/i, 'tribuno_dry'],
    [/\btribuno\b(?=[\s\S]*\b(sweet|rosso)\b)/i, 'tribuno_sweet'],
    [/\bcast?illo\b(?=[\s\S]*\brum\b)(?![\s\S]*\b(gold|spiced)\b)/i, 'castillo'],

    // La tanda 26 (2026-12-31): los vinos que faltaban, y cuatro sin foto exacta
    // (Clos du Val The District, Villa Brici 1.5 L, Northbound y Whatever de 1 L).
    [/\bla\s*crema\b(?=[\s\S]*\bros[eé](?![a-z]))/i, 'la_crema_rose'],
    [/\bliberty\s*creek\b(?=[\s\S]*\bpinot\s*gri(gio|s)\b)/i, 'liberty_creek'],
    [/\brhiannon\b/i, 'rhiannon'],
    [/\brutherford\s*ranch\b(?=[\s\S]*\bmerlot\b)/i, 'rutherford_ranch'],
    [/\bclos\s*du\s*val\b(?![\s\S]*\b(chardonnay|pinot|merlot|ros[eé])(?![a-z]))/i, 'clos_du_val'],
    [/\bvilla\s*brici\b/i, 'villa_brici'],
    [/\bnorthbound\b(?=[\s\S]*\brye\b)(?![\s\S]*\b750)/i, 'northbound_rye'],
    [/\bwhatever\b(?=[\s\S]*\bvodka\b)/i, 'whatever_vodka'],

    // La tanda 27 (2026-12-31): las tres que Axel mando rehacer, con el vidrio liso.
    [/\bwindsor\b(?=[\s\S]*\bcanadian\b)(?![\s\S]*\b(apple|cherry|maple|vanilla)\b)/i, 'windsor'],
    [/\bfaber\b(?=[\s\S]*\bcura[cç]ao\b)/i, 'faber'],
    [/\bcrown\s*russe\b(?![\s\S]*\bgin\b)/i, 'crown_russe'],

    [/\b(champagne|prosecco|cava|sparkling|brut|spumante)\b/i, 'sparkling'],
    // Riesling y Gewurztraminer vienen en flauta, no en Burgundy: iban
    // en esa regla de abajo y se contaban con una botella mas ancha y de
    // hombro mas alto. Va antes para ganarle.
    [/\b(riesling|gew[uü]rztraminer)\b/i,           'wine_flute'],
    // "sauvignon" a secas no vale: un Cabernet Sauvignon viene en botella
    // de Burdeos y un Sauvignon Blanc en una de hombro caído. La palabra
    // que decide es la segunda, así que el blanco se caza entero y antes.
    [/\b(sauvignon blanc|pinot noir|pinot grigio|pinot gris|chardonnay|burgundy|bourgogne|viognier)\b/i, 'wine_burgundy'],
    [/\b(cabernet|merlot|bordeaux|malbec|syrah|shiraz|zinfandel|petite sirah|rioja|chianti|tempranillo)\b/i, 'bordeaux'],
    [/\b(keg|draft|draught)\b/i, 'none'],
    [/\b(can|cans|seltzer|soda|juice|syrup|puree|mix)\b/i, 'none']
  ];

  // Tamaño desde el nombre. El orden importa: 1.75 tiene que probarse
  // antes que 75, o "1.75L" se leería como 750 ml.
  const SIZE_RULES = [
    [/\b1\.75\s*l?\b|\b175cl\b/i, 1750],
    [/\b1\.5\s*l?\b|\b150cl\b|\bmagnum\b/i, 1500],
    [/\b1\s*l(?:t|iter|itre)?\b|\b100cl\b|\b1000\s*ml\b/i, 1000],
    [/\b750\s*ml\b|\b75cl\b|\b\.75l\b/i, 750],
    [/\b700\s*ml\b|\b70cl\b/i, 700],
    [/\b500\s*ml\b|\b50cl\b/i, 500],
    [/\b375\s*ml\b|\b37\.5cl\b|\bhalf\b/i, 375],
    [/\b200\s*ml\b/i, 200],
    [/\b187\s*ml\b/i, 187],
    [/\b50\s*ml\b|\bmini\b/i, 50]
  ];

  let _rows = [];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, c =>
      ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
  }

  // ── Reglas ───────────────────────────────────────────────────────────
  function byRules(row) {
    const name = String(row.item || '');
    let shape = null, size = null;

    for (const [re, s] of BY_NAME) { if (re.test(name)) { shape = s; break; } }
    if (!shape && row.category && BY_CATEGORY[row.category]) shape = BY_CATEGORY[row.category];

    for (const [re, v] of SIZE_RULES) { if (re.test(name)) { size = v; break; } }

    // Sin pista en el nombre, 750 ml es la apuesta correcta para todo lo
    // destilado: es lo que se compra por defecto. Para cerveza y demás no
    // se adivina, porque ahí no hay talla dominante.
    if (!size && shape && shape !== 'none') size = 750;

    return { shape, size, src: (shape || size) ? 'rule' : null };
  }

  async function byAI(rows) {
    // pickable() y no keys(): 'generic' es el respaldo cuando no hay nada
    // asignado, y ofrecérsela a la IA sería darle una salida cómoda para
    // todo lo que no reconozca. Si no está segura, que omita el producto.
    const shapes = (window.BarStockBottleProfiles
      ? window.BarStockBottleProfiles.pickable()
      : ['bordeaux','wine_burgundy','sparkling','vodka','whiskey','tequila_tall','brandy',
         'squat','crown','apothecary_tall','apothecary_squat','shaker_faceted',
         'liqueur_slim','liqueur_cream','decanter_flared','none']);
    try {
      const res = await fetch('/api/categorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'bottle',
          names: rows.map(r => r.item),
          shapes,
          sizes: SIZES
        })
      });
      const data = await res.json();
      return (data && data.ok && data.map) ? data.map : {};
    } catch (e) {
      console.warn('[botellas] la IA no respondio', e);
      return {};
    }
  }

  // ── Ejecutar ─────────────────────────────────────────────────────────
  async function run() {
    const master = (window.state && state.master) || [];
    if (!master.length) {
      if (typeof setStatus === 'function') setStatus('Load inventory first.');
      return;
    }

    open();
    body(`<div class="ac-status"><i class="ti ti-loader" aria-hidden="true"></i> Reading names…</div>`);

    // Pendiente es lo que no tiene forma NI aqui ni en el mapa global. Un
    // articulo cuya silueta se asigno en la otra barra ya esta resuelto, y
    // volver a ofrecerlo seria pedir que se decida dos veces lo mismo.
    if (window.BarStockItemShapes) {
      await window.BarStockItemShapes.load();
      window.BarStockItemShapes.applyTo(master);
    }
    const pending = master.filter(r => !r.bottleShape);

    if (!pending.length) {
      body(`<div class="ac-status">Every item already has its bottle shape.</div>`);
      setTimeout(close, 2200);
      return;
    }

    _rows = pending.map(r => {
      // La forma que ya tenia se RESPETA. Volver a deducirla pisaria
      // cualquier correccion hecha a mano en la pasada anterior.
      if (r.bottleShape) {
        return { item: r.item, code: r.code || '', category: r.category || null,
                 shape: r.bottleShape, size: r.bottleSizeMl || 750,
                 src: 'kept', on: true };
      }
      const g = byRules(r);
      return { item: r.item, code: r.code || '', category: r.category || null,
               shape: g.shape, size: g.size, src: g.src, on: !!g.shape };
    });

    const unresolved = _rows.filter(r => !r.shape);
    if (unresolved.length) {
      body(`<div class="ac-status"><i class="ti ti-loader" aria-hidden="true"></i> Asking AI about ${unresolved.length}…</div>`);
      const map = await byAI(unresolved);
      unresolved.forEach(r => {
        const g = map[r.item];
        if (g && g.shape) {
          r.shape = g.shape;
          if (!r.size && g.size) r.size = g.size;
          r.src = 'ai';
          r.on = true;
        }
      });
    }

    // Aquí venía un segundo paso: pedirle a la IA la silueta concreta de
    // cada producto. Se retiró. Prometía la botella exacta de cada marca
    // y devolvía un contorno aproximado que había que revisar uno por
    // uno, y además el resultado se guardaba en una columna que nadie
    // volvía a leer — al recargar la página el conteo usaba la forma de
    // familia igualmente. Una familia bien medida acierta más y no
    // cuesta trabajo a nadie.
    review();
  }

  // ── Revisión ─────────────────────────────────────────────────────────
  function review() {
    const withShape = _rows.filter(r => r.shape);
    const without = _rows.filter(r => !r.shape);
    const shapes = window.BarStockBottleProfiles ? window.BarStockBottleProfiles.PROFILES : {};

    if (!withShape.length) {
      body(`<div class="ac-status">Nothing could be resolved. Assign by hand.</div>`);
      return;
    }

    const opts = (sel) => Object.entries(shapes).map(([k, v]) =>
      `<option value="${esc(k)}"${k === sel ? ' selected' : ''}>${esc(v.name)}</option>`).join('');
    const sizeOpts = (sel) => SIZES.map(s =>
      `<option value="${s}"${Number(s) === Number(sel) ? ' selected' : ''}>${s} ml</option>`).join('');

    const V = window.BarStockBottleProfiles;

    // La revision es VISUAL. Revisar un desplegable con nombres de formas
    // no dice nada; ver la silueta dibujada al lado del producto si: "esa
    // no es la botella de Patron" se detecta de un vistazo, y es
    // exactamente el error que hay que cazar antes de guardar.
    const svg = (r) => `<svg viewBox="0 0 60 90" class="ac-sil" aria-hidden="true">
        <path d="${V.pathFor(r.shape || 'generic', 60, 90, 5)}"/>${V.asaFor && V.asaFor(r.shape || 'generic', 60, 90, 5)
        ? `<path d="${V.asaFor(r.shape || 'generic', 60, 90, 5)}"/>` : ''}
      </svg>`;

    body(`
      <div class="ac-sum">
        ${withShape.length} item${withShape.length === 1 ? '' : 's'}${without.length ? ` · ${without.length} left blank` : ''}.
        Uncheck anything whose bottle does not look like that.
      </div>
      <div class="ac-grid">
        ${withShape.map((r, i) => `
          <label class="ac-cell">
            <input type="checkbox" data-i="${i}" ${r.on ? 'checked' : ''}>
            ${svg(r)}
            <span class="ac-cell-name">${esc(r.item)}</span>
            <span class="ac-cell-sub">${esc((shapes[r.shape] || {}).name || r.shape)} · ${r.size || 750} ml</span>
          </label>`).join('')}
      </div>
      <div class="ac-foot">
        <button class="ac-cancel" type="button">Cancel</button>
        <button class="ac-ok" type="button">Save</button>
      </div>`);

    const el = document.getElementById('baBody');
    el.querySelectorAll('input[type=checkbox]').forEach(c => {
      c.onchange = () => { withShape[Number(c.dataset.i)].on = c.checked; };
    });
    el.querySelector('.ac-cancel').onclick = close;
    el.querySelector('.ac-ok').onclick = () => apply(withShape);
  }

  // ── Guardar ──────────────────────────────────────────────────────────
  async function apply(rows) {
    const chosen = rows.filter(r => r.on && r.shape);
    if (!chosen.length) { close(); return; }

    body(`<div class="ac-status"><i class="ti ti-loader" aria-hidden="true"></i> Saving ${chosen.length}…</div>`);

    const c = window.BARSTOCK_CONFIG || {};
    const url = c.SUPABASE_URL, key = c.SUPABASE_KEY;
    let locationId = null;
    try { locationId = await window.BarStockInventoryCloud.fetchLocationId(); }
    catch (e) {
      body(`<div class="ac-status">Could not reach the database.</div>`);
      return;
    }

    let done = 0, failed = 0;
    // De cinco en cinco, como en categorias: en serie tarda una eternidad
    // con 300 articulos y todas a la vez Supabase las rechaza.
    for (let i = 0; i < chosen.length; i += 5) {
      await Promise.all(chosen.slice(i, i + 5).map(async r => {
        try {
          let u = `${url}/rest/v1/inventory_items?location_id=eq.${locationId}` +
                  `&item_name=eq.${encodeURIComponent(r.item)}`;
          if (r.code) u += `&code=eq.${encodeURIComponent(r.code)}`;
          const res = await fetch(u, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              apikey: key, Authorization: `Bearer ${key}`,
              Prefer: 'return=minimal'
            },
            body: JSON.stringify({
              bottle_shape: r.shape,
              bottle_size_ml: r.shape === 'none' ? null : (r.size || 750)
            })
          });
          if (!res.ok) throw new Error(await res.text());
          // Se refleja en memoria para que la pantalla no mienta hasta la
          // siguiente recarga.
          const row = ((window.state && state.master) || []).find(m => m.item === r.item);
          if (row) {
            row.bottleShape = r.shape;
            row.bottleSizeMl = r.shape === 'none' ? null : (r.size || 750);
          }
          done++;
        } catch (e) { failed++; console.warn('[botellas] fallo', r.item, e); }
      }));
      body(`<div class="ac-status"><i class="ti ti-loader" aria-hidden="true"></i> Saving ${done + failed} of ${chosen.length}…</div>`);
    }

    // ── Y al mapa GLOBAL ──────────────────────────────────────────────
    //
    // Lo de arriba escribe la fila de inventario de ESTA locacion. Sin
    // esto, asignar 260 siluetas en The Crown dejaba Will's & Bill's
    // igual de vacia, aunque los codigos de barras si se compartieran.
    //
    // Va despues y no en la misma peticion porque son dos tablas con
    // claves distintas: una por locacion, otra por cuenta.
    if (window.BarStockItemShapes) {
      body(`<div class="ac-status"><i class="ti ti-loader" aria-hidden="true"></i> Sharing across locations…</div>`);
      await window.BarStockItemShapes.saveMany(chosen.map(r => ({
        item: r.item, code: r.code || '', shape: r.shape,
        size: r.shape === 'none' ? null : (r.size || 750)
      })));
    }

    close();
    if (typeof render === 'function') render();
    if (typeof setStatus === 'function') {
      setStatus(`${done} bottle shapes assigned${failed ? `, ${failed} failed` : ''}.`);
    }
  }

  // ── Modal ────────────────────────────────────────────────────────────
  function open() {
    let bg = document.getElementById('baModalBg');
    if (!bg) {
      bg = document.createElement('div');
      bg.id = 'baModalBg';
      bg.className = 'modalbg';
      bg.innerHTML = `<div class="modal ac-modal">
        <div class="ac-head"><i class="ti ti-bottle" aria-hidden="true"></i> Assign bottle shapes</div>
        <div id="baBody"></div>
      </div>`;
      document.body.appendChild(bg);
      bg.addEventListener('click', e => { if (e.target === bg) close(); });
    }
    bg.classList.remove('hidden');
  }
  function close() {
    const bg = document.getElementById('baModalBg');
    if (bg) bg.classList.add('hidden');
  }
  function body(html) {
    const el = document.getElementById('baBody');
    if (el) el.innerHTML = html;
  }

  window.BarStockBottleAssign = { run, byRules, SIZES };
})();
