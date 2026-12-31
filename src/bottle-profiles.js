(() => {
  if (window.BarStockBottleProfiles) return;

  // ── Perfiles de botella ──────────────────────────────────────────────
  //
  // ESTE ES EL ÚNICO SITIO donde vive la geometría de las botellas.
  // Tanto el dibujo que se ve como el cálculo del volumen salen de aquí,
  // a propósito: si hubiera una silueta para enseñar y otros números para
  // calcular, una forma mal medida se escondería en el resultado en vez
  // de verse a simple vista.
  //
  // ── De dónde salen estos números ────────────────────────────────────
  //
  // Los treinta y tres perfiles de abajo están MEDIDOS. Cada uno se sacó de
  // una foto o ilustración de una botella real, contando píxeles fila por
  // fila, y después se comprobó superponiendo la silueta reconstruida
  // sobre la imagen original. El desajuste de área quedó entre 0.4% y
  // 2.5% en todos los casos; la cifra concreta de cada uno está anotada
  // en su comentario.
  //
  // Esto sustituye a siete perfiles anteriores que eran PLAUSIBLES PERO
  // INVENTADOS, y que llevaban su propio aviso diciéndolo. Una forma
  // equivocada da un número preciso y falso, que es peor que uno
  // obviamente malo.
  //
  // ── Las reglas que siguen todas ─────────────────────────────────────
  //
  //   1. La CAJA es la misma para todas. Lo que se fija es la ALTURA; el
  //      ancho sale de `asp` (alto ÷ ancho máximo). Por eso una magnum y
  //      una petaca se dibujan igual de altas y distinto de anchas, y el
  //      deslizador mide siempre lo mismo bajo el dedo.
  //
  //   2. El TAMAÑO del envase no se calcula, se mide. Una magnum de 1.5 L
  //      no es una de 750 inflada: también es más alta. Si fuera lo
  //      primero su esbeltez sería 4.03÷√2 ≈ 2.9, y medida da 3.57. Por
  //      eso `wine_magnum` es una entrada propia y no una fórmula.
  //
  //   3. CURVAS CONTINUAS, sin esquinas vivas. Los talones son filetes
  //      circulares o elípticos; los hombros, interpolaciones con
  //      pendiente cero en los dos extremos. Donde la botella real tenía
  //      un escalón pequeño —la tapa más ancha que el cuello, un collar
  //      de vidrio— se conservó como hinchazón redonda, no como escalón.
  //
  // ── Formato ─────────────────────────────────────────────────────────
  //
  // `p` es una lista de puntos [y, r] con y de 0 en la base a 1 en la
  // boca, y r el radio relativo (1 = la parte más ancha). `yFull` es la
  // altura a la que llega el líquido en una botella llena — no es 1,
  // porque encima quedan el cuello y el aire. No se eligió a ojo: es la
  // altura a la que cabe el 95% del volumen, integrada sobre el perfil.
  // Las excepciones son `clase_azul`, `don_julio_anejo`, `bluecoat` y
  // `botanist`: tapón, cuello largo u hombro brusco, y esa regla deja la
  // línea donde no es. Se ajustaron a ojo de Axel sobre una lámina; su
  // comentario cuenta por qué. Y `carlo_rossi`, `casa_noble`,
  // `monkey_shoulder`, `oban`, `boulard`, `red_label`, `dads_hat`,
  // `balvenie`, `nikka_coffey`, `whistlepig`, `chivas`, `empress`,
  // `disaronno`, `tullamore`, `elijah_craig`, `basil_hayden`, `skrewball`,
  // `dewars`, `bulleit`, `buffalo_trace`, `bols`, `t1800`, `frangelico`,
  // `st_elder`, `st_germain`, `two_gingers`, `averna`, `blade_and_bow`,
  // `campari`, `captain_morgan` y `woodford`, medidas viendo el líquido en la foto. `smirnoff`, `patron`,
  // `belvedere`, `ketel_one`, `jura`, `macallan`, `glenfiddich`,
  // `drambuie`, `fireball`, `cointreau`, `grey_goose`, `ciroc`, `jameson`,
  // `don_julio_blanco`, `michters`, `malibu`, `bacardi`, `v360`, `mozart`
  // `baileys`, `don_julio` y `buchanans` siguen el criterio de
  // `botanist`; `wine_flute` y `blantons` las movió Axel a ojo.
  //
  // ── Por qué la sección puede tratarse como circular ─────────────────
  //
  // Lo que se muestra es una FRACCIÓN: volumen(h) / volumen(lleno). Si la
  // sección real es un rectángulo, su área es k·r² con k constante, y esa
  // k aparece arriba y abajo de la división: se cancela. Solo importaría
  // si la forma de la sección cambiara con la altura, cosa que en
  // botellas no pasa. Por eso una petaca cuadrada sale bien igual.

  const PROFILES = {
    bordeaux: {
      name: 'Wine · Bordeaux', asp: 4.03, yFull: 0.74, pourable: true,
      // Vino tinto y blanco de 750: cuerpo recto, hombro marcado.
      p: [[0,0.13], [0.0099,0.7905], [0.0318,0.9352], [0.0633,0.9519], [0.0953,0.9581], [0.1274,0.9603], [0.1594,0.963], [0.1915,0.9663], [0.2236,0.9693], [0.2557,0.9722], [0.2878,0.9749], [0.3199,0.9777], [0.3519,0.9805], [0.384,0.9832], [0.4161,0.9857], [0.4482,0.9879], [0.4803,0.9898], [0.5123,0.9915], [0.5444,0.9929], [0.5765,0.9938], [0.6086,0.994], [0.6406,0.9936], [0.6716,0.9665], [0.7024,0.8311], [0.7324,0.5645], [0.7613,0.3872], [0.7924,0.3665], [0.8245,0.366], [0.8565,0.3653], [0.8886,0.3625], [0.9206,0.3614], [0.9527,0.3601], [0.9843,0.346], [1,0.1]]
    },
    wine_burgundy: {
      name: 'Wine · Burgundy', asp: 3.46, yFull: 0.736, pourable: true,
      // Hombro largo y continuo, sin quiebre.
      p: [[0,0.4], [0.0143,0.873], [0.0424,0.9928], [0.0734,0.9996], [0.1047,0.9997], [0.1359,0.9997], [0.1671,0.9997], [0.1983,0.9997], [0.2295,0.9997], [0.2607,0.9997], [0.292,0.9997], [0.3232,0.9996], [0.3544,0.9985], [0.3855,0.9918], [0.4166,0.9711], [0.4477,0.9365], [0.4788,0.8916], [0.5099,0.836], [0.541,0.767], [0.5721,0.6852], [0.6032,0.6015], [0.6343,0.5303], [0.6654,0.4704], [0.6965,0.42], [0.7276,0.3865], [0.7587,0.3626], [0.7898,0.3421], [0.8209,0.3399], [0.8521,0.3362], [0.8833,0.3329], [0.9145,0.3297], [0.9454,0.3314], [0.9759,0.3161], [1,0.2427]]
    },
    wine_magnum: {
      name: 'Wine · Magnum 1.5 L', asp: 3.57, yFull: 0.697, pourable: true,
      // La magnum es mas ancha Y mas alta: medida aparte, no derivada.
      p: [[0,0.232], [0.011,0.6852], [0.0375,0.9445], [0.0674,0.9847], [0.0992,0.9847], [0.1311,0.9847], [0.1629,0.9847], [0.1948,0.9847], [0.2266,0.9847], [0.2585,0.9847], [0.2893,0.9823], [0.3208,0.9847], [0.3525,0.9882], [0.3842,0.99], [0.4161,0.99], [0.4479,0.99], [0.4798,0.99], [0.5116,0.99], [0.5435,0.99], [0.5747,0.9794], [0.6059,0.952], [0.6373,0.8858], [0.6685,0.7815], [0.6996,0.6313], [0.7298,0.4313], [0.7598,0.3489], [0.7912,0.3235], [0.8225,0.3001], [0.8542,0.2801], [0.8857,0.2643], [0.9171,0.2563], [0.9485,0.2603], [0.9796,0.271], [1,0.2072]]
    },
    sparkling: {
      name: 'Sparkling · Champagne', asp: 3.09, yFull: 0.722, pourable: true,
      // Talon eliptico y hombro de un tercio de la botella.
      p: [[0,0.23], [0.0131,0.7498], [0.0401,0.9847], [0.0705,1], [0.1019,1], [0.1332,1], [0.1646,1], [0.196,1], [0.2273,1], [0.2587,1], [0.2901,1], [0.3214,1], [0.3527,0.9997], [0.3839,0.9823], [0.4151,0.9552], [0.4464,0.9158], [0.4776,0.867], [0.5089,0.8088], [0.54,0.7341], [0.5712,0.6425], [0.6025,0.5531], [0.6338,0.4748], [0.6649,0.4094], [0.696,0.3666], [0.7273,0.3377], [0.7586,0.3164], [0.7898,0.3052], [0.8211,0.2989], [0.8523,0.2949], [0.883,0.3124], [0.9133,0.3611], [0.9445,0.3507], [0.9755,0.3228], [1,0.2449]]
    },
    vodka: {
      name: 'Vodka · Gin · Rum · Tequila', asp: 3.555, yFull: 0.754, pourable: true,
      // El caballo de batalla, y el respaldo de lo que no tiene forma
      // (`generic`). Desde el 2026-12-30 es el vidrio de Phillips Triple Sec
      // (tanda 15), copiado literal y SIN sus marcas: Axel pidió "el puro
      // shape […] quítale etiquetas de ninguna marca" en lugar del de antes,
      // recto y un 4 % más ancho. Se cambió bajo la misma clave, así que
      // ningún producto guardado se toca; la fracción a cada altura se mueve
      // 0.015 como mucho.
      p: [[0,0.3017], [0.0059,0.615], [0.0138,0.802], [0.0191,0.868], [0.0257,0.9118], [0.0415,0.9563], [0.06,0.965], [0.105,0.958], [0.2,0.967], [0.35,0.984], [0.47,0.999], [0.5738,1], [0.6014,0.9624], [0.6265,0.8851], [0.6535,0.7339], [0.6812,0.5123], [0.6983,0.4424], [0.7154,0.4218], [0.8867,0.3491], [0.9117,0.3468], [0.9387,0.3723], [0.9895,0.3532], [0.9934,0.3369], [1,0.2586]]
    },
    whiskey: {
      name: 'Whiskey · Bourbon', asp: 3.05, yFull: 0.788, pourable: true,
      // Collar en la base y en el hombro, hombro casi cuadrado.
      p: [[0,0.804], [0.0179,0.9253], [0.0493,0.93], [0.0798,0.9832], [0.1102,0.9551], [0.1411,0.926], [0.173,0.926], [0.205,0.926], [0.2369,0.926], [0.2688,0.926], [0.3008,0.926], [0.3327,0.926], [0.3647,0.926], [0.3966,0.926], [0.4285,0.926], [0.4605,0.926], [0.4924,0.926], [0.5241,0.9272], [0.555,0.9821], [0.5859,0.9999], [0.6159,0.9596], [0.6438,0.7397], [0.6722,0.4388], [0.7011,0.3965], [0.7326,0.4131], [0.7641,0.4333], [0.7955,0.419], [0.8272,0.3777], [0.8587,0.3534], [0.8896,0.3725], [0.9207,0.392], [0.9526,0.392], [0.9843,0.3909], [1,0.3188]]
    },
    tequila_tall: {
      name: 'Tequila · Tall', asp: 3.83, yFull: 0.766, pourable: true,
      // Mas esbelta que la del vodka, cuello largo.
      p: [[0,0.86], [0.0233,0.9445], [0.0544,0.9634], [0.0858,0.9857], [0.1149,0.9333], [0.1451,0.9082], [0.1768,0.9147], [0.2084,0.917], [0.2399,0.9256], [0.2716,0.9292], [0.3033,0.9376], [0.3351,0.9443], [0.3669,0.9452], [0.3986,0.9472], [0.4302,0.9608], [0.4619,0.9635], [0.4938,0.964], [0.5253,0.9709], [0.5568,0.9737], [0.5885,0.9717], [0.6201,0.979], [0.6512,0.9773], [0.6786,0.8642], [0.7081,0.6282], [0.7378,0.4907], [0.7671,0.3862], [0.798,0.3803], [0.8298,0.3793], [0.8618,0.3793], [0.8935,0.3824], [0.9251,0.3891], [0.9565,0.3836], [0.9877,0.3759], [1,0.318]]
    },
    brandy: {
      name: 'Brandy · Cognac', asp: 2.66, yFull: 0.72, pourable: true,
      // Sin hombro: el cuerpo entero es la curva.
      p: [[0,0.7648], [0.018,0.8063], [0.0444,0.8321], [0.073,0.8951], [0.1048,0.9073], [0.1367,0.9168], [0.1686,0.9256], [0.2004,0.9347], [0.2323,0.9441], [0.2643,0.9524], [0.2962,0.9609], [0.3281,0.9692], [0.36,0.9777], [0.3918,0.9862], [0.4232,0.9871], [0.4545,0.9612], [0.4843,0.904], [0.515,0.7469], [0.5466,0.5648], [0.5769,0.4242], [0.6072,0.3629], [0.6387,0.346], [0.6705,0.3348], [0.7024,0.3259], [0.7343,0.3184], [0.7662,0.3121], [0.7981,0.3063], [0.8301,0.3007], [0.8619,0.2939], [0.8935,0.296], [0.925,0.3054], [0.9563,0.2963], [0.9854,0.2678], [1,0.2145]]
    },
    squat: {
      name: 'Squat · Wide Shoulder', asp: 2.31, yFull: 0.745, pourable: true,
      // Ensancha hacia arriba. Estilo Makers.
      p: [[0,0.615], [0.014,0.7726], [0.042,0.8183], [0.072,0.866], [0.1033,0.88], [0.1341,0.89], [0.1648,0.9], [0.1955,0.91], [0.2262,0.92], [0.257,0.93], [0.2877,0.94], [0.3185,0.9598], [0.3507,0.96], [0.3825,0.9817], [0.4141,0.9988], [0.4455,0.9822], [0.4768,0.9224], [0.505,0.7926], [0.535,0.5578], [0.5638,0.4163], [0.5933,0.3898], [0.6254,0.3875], [0.6579,0.3789], [0.6905,0.3693], [0.723,0.3589], [0.7556,0.3479], [0.7882,0.3368], [0.8208,0.3259], [0.8533,0.3155], [0.8859,0.3061], [0.9184,0.2981], [0.951,0.2915], [0.9802,0.2837], [1,0.2517]]
    },
    flask_flat: {
      name: 'Flask · Flat Shoulder', asp: 2.28, yFull: 0.697, pourable: true,
      // Petaca con hombro de ESTANTE: pierde el 61% del ancho en el 6%
      // de la altura, entre el 66% y el 73%. Estilo Knob Creek.
      //
      // Es la unica cuyo hombro NO sale de una formula. Se probo primero
      // con el smootherstep de las demas y salio mal: una curva simetrica
      // empieza a caer demasiado pronto, y esta botella aguanta el ancho
      // hasta el ultimo momento y luego se desploma. El desajuste bajo de
      // 1.8% a 0.9% al poner ahi la curva medida punto por punto.
      //
      // Comparte esbeltez (2.28) con apothecary_squat y casi con squat
      // (2.31), pero de cerca no se parecen: esta ensancha hacia arriba y
      // corta en seco, la de Hendrick's es recta con hombro redondo, y la
      // de Maker's ensancha con un hombro de curva larga.
      p: [[0,0.3], [0.0111,0.7147], [0.0351,0.9294], [0.0622,0.9609], [0.0905,0.9523], [0.1189,0.9515], [0.1474,0.95], [0.1758,0.9437], [0.2044,0.9437], [0.2328,0.9479], [0.2613,0.9573], [0.2899,0.9626], [0.3184,0.9672], [0.3469,0.9673], [0.3754,0.9711], [0.4039,0.9711], [0.4325,0.9711], [0.461,0.9738], [0.4895,0.975], [0.5181,0.975], [0.5465,0.9789], [0.5751,0.9789], [0.6037,0.9789], [0.632,0.9834], [0.6601,0.9978], [0.6867,0.951], [0.7101,0.7022], [0.7292,0.3444], [0.7553,0.2643], [0.7831,0.2547], [0.8102,0.2782], [0.8382,0.2837], [0.8666,0.2858], [0.8951,0.2819], [0.9236,0.274], [0.9521,0.2679], [0.9785,0.2391], [1,0.1865]]
    },
    crown: {
      name: 'Decanter · Crown style', asp: 1.77, yFull: 0.692, pourable: true,
      // La mas ancha. Se angosta hacia la base.
      p: [[0,0.46], [0.0151,0.7024], [0.0445,0.7465], [0.0755,0.7715], [0.1063,0.8026], [0.1371,0.8199], [0.1686,0.8278], [0.2001,0.8364], [0.2313,0.8493], [0.2622,0.8613], [0.2938,0.877], [0.3255,0.8912], [0.3572,0.9075], [0.389,0.9234], [0.4207,0.9417], [0.4522,0.9539], [0.4838,0.972], [0.5155,0.992], [0.5468,0.9969], [0.5783,0.978], [0.6093,0.9289], [0.6407,0.8611], [0.6698,0.7236], [0.6996,0.5305], [0.7285,0.3086], [0.7584,0.2593], [0.7895,0.2485], [0.8213,0.2485], [0.8528,0.2494], [0.8838,0.2552], [0.9136,0.2776], [0.9444,0.312], [0.9745,0.3202], [1,0.2785]]
    },
    apothecary_tall: {
      name: 'Apothecary · Tall', asp: 2.88, yFull: 0.744, pourable: true,
      // El cilindro mas perfecto del catalogo.
      p: [[0,0.9], [0.0165,0.9799], [0.048,0.9908], [0.0798,0.999], [0.1117,1], [0.1438,1], [0.1759,1], [0.208,1], [0.2401,1], [0.2722,1], [0.3043,1], [0.3364,1], [0.3685,1], [0.4006,1], [0.4327,1], [0.4648,1], [0.4969,1], [0.529,1], [0.5611,1], [0.5932,1], [0.6253,1], [0.6568,0.9909], [0.6874,0.9488], [0.7172,0.8502], [0.7444,0.6699], [0.7714,0.4488], [0.7998,0.3496], [0.8306,0.3381], [0.8626,0.3381], [0.8947,0.3381], [0.9256,0.3509], [0.9568,0.3914], [0.9876,0.3948], [1,0.3516]]
    },
    apothecary_squat: {
      name: 'Apothecary · Squat', asp: 2.28, yFull: 0.775, pourable: true,
      // Recta hasta el 78% y corta en seco.
      p: [[0,0.42], [0.0135,0.7612], [0.0407,0.8952], [0.068,0.9899], [0.0989,0.9968], [0.1299,0.9812], [0.1618,0.9843], [0.1937,0.9854], [0.2256,0.9864], [0.2576,0.9866], [0.2895,0.9855], [0.3213,0.9814], [0.3532,0.9815], [0.385,0.983], [0.4169,0.9839], [0.4487,0.985], [0.4806,0.9825], [0.5125,0.981], [0.5444,0.98], [0.5763,0.9792], [0.6082,0.9772], [0.6401,0.975], [0.672,0.9751], [0.7039,0.9757], [0.7355,0.9917], [0.7646,0.9623], [0.7941,0.7142], [0.8244,0.4335], [0.8534,0.2972], [0.8844,0.2938], [0.9161,0.3025], [0.948,0.3014], [0.9775,0.265], [1,0.227]]
    },
    shaker_faceted: {
      name: 'Shaker · Faceted', asp: 2.84, yFull: 0.77, pourable: true,
      // Cintura arriba, no abajo. Estilo Tanqueray.
      p: [[0,0.46], [0.0137,0.7232], [0.0412,0.8248], [0.0727,0.8467], [0.1045,0.8562], [0.1361,0.8508], [0.1679,0.8575], [0.1999,0.8607], [0.2319,0.8644], [0.2637,0.8704], [0.2957,0.8773], [0.3277,0.8858], [0.3597,0.8945], [0.3915,0.9016], [0.4236,0.9135], [0.4557,0.9232], [0.4876,0.9315], [0.5196,0.9379], [0.5512,0.9592], [0.5825,0.9942], [0.6137,0.9774], [0.6454,0.9395], [0.6773,0.9201], [0.7091,0.8943], [0.7401,0.8369], [0.7681,0.6823], [0.7964,0.454], [0.826,0.3556], [0.8574,0.3462], [0.8894,0.342], [0.9215,0.3383], [0.9534,0.3349], [0.9818,0.2956], [1,0.2542]]
    },
    liqueur_slim: {
      name: 'Liqueur · Slim', asp: 4.27, yFull: 0.796, pourable: true,
      // La mas esbelta: 4.27. Cointreau, Grand Marnier.
      p: [[0,0.35], [0.0144,0.8695], [0.0426,0.9933], [0.0737,0.9867], [0.1051,0.9867], [0.1365,0.9867], [0.1678,0.9867], [0.1992,0.9867], [0.2306,0.9867], [0.262,0.9867], [0.2934,0.9867], [0.3248,0.9867], [0.356,0.9885], [0.3873,0.9918], [0.4187,0.9918], [0.45,0.9926], [0.4814,0.9933], [0.5125,0.9984], [0.5439,1], [0.5752,1], [0.6061,0.967], [0.6371,0.8704], [0.6684,0.7578], [0.6998,0.645], [0.731,0.537], [0.7621,0.4581], [0.7932,0.4176], [0.8239,0.4255], [0.8553,0.4255], [0.8866,0.4194], [0.9174,0.4046], [0.9468,0.4032], [0.9766,0.417], [1,0.3452]]
    },
    liqueur_cream: {
      name: 'Liqueur · Cream', asp: 3.43, yFull: 0.762, pourable: true,
      // Mas ancha justo a la mitad.
      p: [[0,0.39], [0.0134,0.7504], [0.0411,0.8726], [0.0721,0.8863], [0.1038,0.887], [0.1352,0.9005], [0.1666,0.905], [0.1979,0.9147], [0.2291,0.9278], [0.2602,0.9289], [0.2915,0.9455], [0.3229,0.9431], [0.3535,0.9574], [0.3848,0.9689], [0.416,0.9718], [0.4469,0.9858], [0.4778,1], [0.5092,0.9979], [0.5403,0.9371], [0.5714,0.8188], [0.6031,0.6831], [0.6348,0.5434], [0.6659,0.4313], [0.6971,0.3725], [0.7286,0.3563], [0.7601,0.3462], [0.7916,0.3502], [0.8235,0.3502], [0.8553,0.3502], [0.8872,0.3502], [0.9179,0.3458], [0.9491,0.3475], [0.9795,0.3411], [1,0.2905]]
    },
    decanter_flared: {
      name: 'Decanter · Flared', asp: 2.59, yFull: 0.709, pourable: true,
      // Anfora: se angosta hacia los dos extremos.
      p: [[0,0.64], [0.0168,0.7189], [0.0423,0.7589], [0.073,0.728], [0.1043,0.7216], [0.1359,0.7307], [0.1676,0.7517], [0.1995,0.7822], [0.2315,0.8154], [0.2634,0.8519], [0.2955,0.8866], [0.3274,0.9191], [0.3593,0.9468], [0.3913,0.9694], [0.4232,0.9859], [0.4548,0.9967], [0.4865,0.9997], [0.5183,0.9973], [0.5496,0.9781], [0.581,0.9379], [0.6122,0.8739], [0.6436,0.7826], [0.6749,0.6688], [0.7065,0.5348], [0.7379,0.4152], [0.7689,0.3222], [0.7999,0.2663], [0.8313,0.2395], [0.863,0.2274], [0.8932,0.2473], [0.9239,0.2934], [0.9554,0.2971], [0.9869,0.2952], [1,0.2556]]
    },
    prism_arched: {
      name: 'Prism · Arched Shoulder', asp: 3.17, yFull: 0.781, pourable: true,
      // El prisma mas limpio del catalogo. Estilo Bombay Sapphire: seccion
      // de rectangulo redondeado, cuerpo RECTO de verdad —el radio se
      // mantiene entre .975 y .981 desde el 3% hasta el 72% de la altura—
      // y un talon corto abajo.
      //
      // Lo que la distingue no es el cuerpo, es el hombro: un ARCO LARGO
      // que tarda el 13% de la altura en bajar del ancho maximo al cuello.
      // El flask_flat, que es la otra de hombro marcado, lo hace en el 6%.
      // Por eso las dos no se confunden aunque las dos sean rectas.
      //
      // El ancho maximo NO esta en el cuerpo sino en la cresta del hombro
      // (y=.724), unos 7px por encima del cuerpo en la foto. Es un
      // resalte real del vidrio, constante a lo largo de 24 filas, no
      // ruido de borde: se conservo como hinchazon suave.
      //
      // ── Reparto del volumen ──────────────────────────────────────────
      //
      //   cuerpo recto (0-72%)   89.0%
      //   arco del hombro        8.4%
      //   cuello y capsula       2.6%
      //
      // Con casi todo el liquido en un cilindro recto, la relacion
      // altura-contenido sale practicamente lineal: a 1/4 de altura hay el
      // 25%, a la mitad el 51%, a 3/4 el 76%. Es el opuesto exacto de
      // globe_footed (14 / 47 / 82) y la unica forma del catalogo donde
      // contar a ojo en papel no introduce error apreciable.
      //
      // Medida de frente, sin elipse de perspectiva en la base: 1158 px de
      // alto por 365 de ancho maximo, centro constante en x=628. Desajuste
      // de area 0.06%, el mas bajo del catalogo — merito de la botella,
      // que es facil, no del metodo.
      p: [[0,0.7019], [0.0037,0.8442], [0.0074,0.8952], [0.0111,0.9286], [0.0149,0.9515], [0.0186,0.9666], [0.0223,0.9753], [0.026,0.9781], [0.06,0.9945], [0.12,0.9725], [0.2,0.9779], [0.3,0.9807], [0.4,0.9752], [0.5,0.9752], [0.58,0.9779], [0.64,0.9752], [0.68,0.9807], [0.7,0.9917], [0.712,0.9972], [0.724,1], [0.734,0.9752], [0.744,0.9203], [0.754,0.8681], [0.764,0.7857], [0.774,0.7115], [0.784,0.6484], [0.794,0.5714], [0.804,0.5165], [0.814,0.4698], [0.824,0.4368], [0.834,0.4121], [0.846,0.3929], [0.858,0.3791], [0.88,0.3795], [0.91,0.3795], [0.94,0.3795], [0.962,0.3795], [0.974,0.3795], [0.98,0.3941], [0.986,0.4206], [0.991,0.4236], [0.9945,0.4011], [0.9975,0.3359], [1,0.2056]]
    },
    globe_footed: {
      name: 'Globe · Footed', asp: 1.45, yFull: 0.693, pourable: true,
      // La MAS ANCHA del catalogo, y por bastante: 1.45 contra el 1.77 de
      // crown. Estilo Chambord — esfera sobre plinto de vidrio, con
      // corona cilindrica arriba.
      //
      // No es una curva, son cuatro piezas pegadas:
      //
      //   0.00 - 0.03   filete del talon, sube de golpe a r=.564
      //   0.03 - 0.08   plinto RECTO (r constante)
      //   0.08 - 0.71   la esfera, maxima entre .28 y .46
      //   0.71 - 0.99   corona cilindrica (r=.289 constante)
      //   0.99 - 1.00   tapa redondeada
      //
      // Las dos uniones —plinto a esfera y esfera a corona— llevan filete
      // de coseno. El vidrio real tiene ahi esquinas vivas; la regla 3 de
      // arriba dice que no entran.
      //
      // ── Por que esta importa mas que las otras ────────────────────────
      //
      // El 90% del liquido esta en la esfera: el plinto y la corona se
      // reparten un 5% cada uno. Eso hace que la relacion altura-contenido
      // sea la mas torcida del catalogo, en forma de S:
      //
      //   a 1/4 de la altura del liquido hay el 14% del contenido
      //   a la mitad                          el 47%
      //   a 3/4                               el 82%
      //
      // O sea: una botella que se ve a la cuarta parte esta casi vacia, y
      // una que se ve a tres cuartos esta casi llena. En una botella recta
      // esos numeros serian 25, 50 y 75, y estimar a ojo sale bien. Aqui
      // el error de contar por decimas en una hoja de papel es del doble
      // que en cualquier otra forma del catalogo.
      //
      // Desajuste de area 0.8%. Al reducir de 63 puntos medidos a 39, la
      // fraccion de volumen se movio 0.11% como maximo.
      p: [[0,0.34], [0.0037,0.4484], [0.0075,0.4882], [0.0113,0.5149], [0.0151,0.534], [0.0226,0.5569], [0.0302,0.564], [0.0553,0.564], [0.0804,0.564], [0.0965,0.5961], [0.1126,0.6281], [0.1553,0.7797], [0.1981,0.88], [0.2408,0.9502], [0.2836,0.996], [0.3263,0.9976], [0.369,0.9976], [0.4119,0.9942], [0.4546,0.9951], [0.4973,0.952], [0.5401,0.8854], [0.5828,0.7941], [0.6256,0.6586], [0.6683,0.4466], [0.6774,0.3794], [0.6864,0.3192], [0.6955,0.2831], [0.7065,0.2656], [0.7146,0.2721], [0.7226,0.2798], [0.7307,0.2863], [0.7387,0.289], [0.8342,0.289], [0.9347,0.289], [0.9869,0.289], [0.9952,0.286], [0.9981,0.279], [0.9996,0.2711], [1,0.2631]]
    },
    aperol: {
      name: 'Aperol', asp: 4.12, yFull: 0.792, pourable: true,
      // La de Aperol. Medida de una foto de la botella real con fondo
      // transparente: 1000 px de alto por 243 de ancho maximo, el borde
      // leido fila por fila del canal alfa, sin adivinar donde acaba el
      // fondo. Centro estable entre x=491 y x=502. Desajuste de area
      // 0.98 %; lo que mas se separa es la base, por la elipse de
      // perspectiva de la foto, igual que en las demas.
      //
      // Lo que no tiene ninguna otra del catalogo es la CINTURA BAJA: la
      // base se ensancha casi al maximo (.99 al 5 %), se estrecha hasta
      // .86 hacia el 20 % y el cuerpo se va abriendo, sin tramo recto,
      // hasta el hombro estriado (.99 al 57 %). liqueur_slim, la mas
      // parecida en esbeltez (4.27), es recta; la generica, un cilindro.
      //
      // yFull .792 es la altura del 95 % del volumen integrado.
      p: [[0,0.31], [0.0156,0.8165], [0.0469,0.987], [0.0781,0.9741], [0.1094,0.9084], [0.1406,0.8768], [0.1719,0.8645], [0.2031,0.8609], [0.2344,0.8692], [0.2656,0.8819], [0.2969,0.8943], [0.3281,0.9039], [0.3594,0.9161], [0.3906,0.9266], [0.4219,0.9401], [0.4531,0.9522], [0.4844,0.9655], [0.5156,0.9766], [0.5469,0.9873], [0.5781,0.9905], [0.6094,0.9462], [0.6406,0.8037], [0.6719,0.5731], [0.7031,0.4694], [0.7344,0.4476], [0.7656,0.4346], [0.7969,0.4097], [0.8281,0.396], [0.8594,0.3904], [0.8906,0.3868], [0.9219,0.3835], [0.9531,0.3852], [0.9844,0.3684], [1,0.1948]],
      // Las marcas (Axel, 2026-11-22, tanda 1, estilo A2·7): la etiqueta del cuello, la grande con el nombre y lo de debajo, y el medallón.
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'etiqueta', y: [0.85, 0.91], ancho: 0.9, renglones: [{g: 0.02, largo: 0.7, palabras: [6]}]},
        {tipo: 'etiqueta', y: [0.3435, 0.5215], ancho: 1.5, rot: 14, renglones: []},
        {tipo: 'texto', y: [0.44, 0.5], ancho: 0.85, rot: 14, renglones: [{g: 0.055, largo: 0.85, palabras: [6]}]},
        {tipo: 'texto', y: [0.395, 0.425], ancho: 0.8, rot: 14, renglones: [{g: 0.016, largo: 0.8, palabras: [9, 5, 4]}]},
        {tipo: 'sello', y: 0.174, r: 0.045, x: 0.25, renglones: []}
      ]
    },
    clase_azul: {
      name: 'Clase Azul', asp: 3.97, yFull: 0.75, pourable: true,
      // La de Clase Azul. Medida de una foto con fondo transparente, 538 px
      // de alto por 135 de ancho maximo, fila por fila sobre el canal
      // alfa. Desajuste de area 1.22 %: algo mas que Aperol porque la
      // foto es pequeña y cada pixel de ancho pesa mas.
      //
      // Cinco piezas: base ancha (.99 al 5 %), un cuerpo que se estrecha
      // hacia arriba, una CINTURA encima del pie azul (.54 al 36 %), la
      // panza del medallon (.75 al 48 %), un cuello fino (.38 al 77 %) y
      // el TAPON esferico. La cintura parecia un fallo de medicion —vidrio
      // transparente comido por el corte del canal alfa— y se comprobo
      // que no: mide lo mismo con cualquier umbral.
      //
      // ── yFull NO es el 95 % del volumen ──────────────────────────────
      //
      // Es la unica del catalogo donde esa regla falla. El tapon es
      // macizo y ocupa el 17 % del contorno; y aun midiendo solo hasta el
      // cuello, el tramo de arriba es tan largo y estrecho que el ultimo
      // 5 % del volumen ocupa casi un tercio de la altura. La regla ponia
      // la linea de llena al 66 %, en mitad del cuerpo, y Axel lo vio en
      // la lamina: "dejas el lleno muy abajo". En una Clase Azul llena el
      // tequila llega hasta el tapon, asi que la linea va justo debajo
      // del cuello: .75, donde ya cabe el 99.4 % de lo que hay hasta el.
      p: [[0,0.3556], [0.0156,0.7673], [0.0469,0.9956], [0.0781,0.9834], [0.1094,0.9514], [0.1406,0.9159], [0.1719,0.8702], [0.2031,0.8292], [0.2344,0.7949], [0.2656,0.7617], [0.2969,0.7259], [0.3281,0.6495], [0.3594,0.5429], [0.3906,0.6131], [0.4219,0.7011], [0.4531,0.744], [0.4844,0.7464], [0.5156,0.7229], [0.5469,0.6727], [0.5781,0.6222], [0.6094,0.5821], [0.6406,0.542], [0.6719,0.4986], [0.7031,0.4545], [0.7344,0.4126], [0.7656,0.3829], [0.7969,0.4405], [0.8281,0.5146], [0.8594,0.5847], [0.8906,0.7519], [0.9219,0.756], [0.9531,0.6619], [0.9844,0.4287], [1,0.2123]]
    },
    don_julio_anejo: {
      name: 'Don Julio Añejo', asp: 1.86, yFull: 0.70, pourable: true,
      // La de Don Julio Añejo. Medida de una foto con fondo transparente,
      // 425 px de alto por 228 de ancho maximo, fila por fila sobre el
      // canal alfa. Desajuste de area 1.04 %; solo se separa la base, por
      // la perspectiva (las dos ultimas filas se van de centro).
      //
      // Casi igual de ancha que crown (1.86 contra 1.77) y, como ella, se
      // estrecha hacia la base. Lo que la separa: un hombro CORTO y casi
      // plano (de .97 a .35 entre el 58 % y el 67 %), un cuello recto con
      // la banda de "Añejo Tequila" y un tapon de madera mas ancho que el
      // cuello. En crown el hombro es largo y el cuello sale sin escalon.
      //
      // ── yFull NO es el 95 % del volumen ──────────────────────────────
      //
      // Como en clase_azul. La regla la ponia al 63 %, en mitad del
      // hombro. El primer intento la subio justo debajo de la madera
      // (79 %) y Axel lo vio en la lamina: "te estas yendo al tapon". El
      // aro oscuro del tapon mide lo mismo que el cuello y un corte por
      // ancho no lo distingue. El corcho entra por el cuello, asi que la
      // linea va donde termina el hombro y empieza el cuello: .70, donde
      // ya cabe el 98 % de lo que hay hasta el tapon.
      p: [[0,0.4971], [0.0156,0.8117], [0.0469,0.9177], [0.0781,0.9258], [0.1094,0.9352], [0.1406,0.9433], [0.1719,0.9501], [0.2031,0.9561], [0.2344,0.9605], [0.2656,0.9633], [0.2969,0.9693], [0.3281,0.974], [0.3594,0.9781], [0.3906,0.9825], [0.4219,0.9868], [0.4531,0.9926], [0.4844,0.9956], [0.5156,0.9991], [0.5469,0.9949], [0.5781,0.9676], [0.6094,0.8762], [0.6406,0.6093], [0.6719,0.3451], [0.7031,0.3266], [0.7344,0.3246], [0.7656,0.3236], [0.7969,0.3229], [0.8281,0.4207], [0.8594,0.4437], [0.8906,0.4248], [0.9219,0.4426], [0.9531,0.416], [0.9844,0.2908], [1,0.1564]],
      // Las marcas (tanda 5, 2026-11-24, calcadas de la foto del Añejo, dj.png, con
      // tools/marcas/calcar.py): la etiqueta crema, calcada de la mitad derecha y
      // reflejada (por la izquierda se pegaba a las letras en relieve), más angosta
      // que la botella porque la rodea el marco oscuro del vidrio, con 1942,
      // TEQUILA, DonJulio y AÑEJO en su pastilla; TEQUILA DON JULIO en relieve, en
      // arco sobre la etiqueta (grande: va); y la banda de cuero del cuello, que
      // ENVUELVE, con AÑEJO y TEQUILA. No van: el sombrero y el sello dorado
      // (dibujos chicos), RESERVA DE, la línea de 100% de agave, la firma y el
      // número de botella (letra chica), ni el 1942 chico de los lados del cuello.
      marcas: [
        // La etiqueta crema, calcada (la mitad derecha reflejada: por la
        // izquierda se pegaba a las letras en relieve del hombro). Es más
        // angosta que la botella: el marco oscuro del vidrio la rodea.
        {tipo: 'dibujo', puntos: [[0.0, 0.508], [0.031, 0.5059], [0.216, 0.5083], [0.242, 0.5012], [0.304, 0.5012], [0.401, 0.4894], [0.454, 0.48], [0.564, 0.4481], [0.634, 0.4009], [0.643, 0.2594], [0.634, 0.2406], [0.608, 0.2288], [0.608, 0.2123], [0.52, 0.1745], [0.427, 0.1521], [0.26, 0.1333], [0.11, 0.1262], [-0.11, 0.1262], [-0.26, 0.1333], [-0.427, 0.1521], [-0.52, 0.1745], [-0.608, 0.2123], [-0.608, 0.2288], [-0.634, 0.2406], [-0.643, 0.2594], [-0.634, 0.4009], [-0.564, 0.4481], [-0.454, 0.48], [-0.401, 0.4894], [-0.304, 0.5012], [-0.242, 0.5012], [-0.216, 0.5083], [-0.031, 0.5059], [-0.004, 0.513]]},
        // La banda de cuero del cuello ENVUELVE, de 0.70 a 0.815.
        {tipo: 'dibujo', puntos: [[-1.15, 0.7], [1.15, 0.7], [1.15, 0.815], [-1.15, 0.815]]},
        // La pastilla roja de AÑEJO, medida en la rejilla.
        {tipo: 'etiqueta', y: [0.193, 0.218], ancho: 0.205, x: 0.128, renglones: []},
        // TEQUILA DON JULIO en relieve, en arco sobre la etiqueta: grande,
        // va (se coloca por sus puntas).
        {tipo: 'texto', y: [0.435, 0.455], ancho: 0.283, renglones: [{g: 0.02, largo: 1, palabras: [2, 2]}]},
        {tipo: 'texto', y: [0.398, 0.412], ancho: 0.263, renglones: [{g: 0.014, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.305, 0.37], ancho: 0.582, renglones: [{g: 0.065, largo: 1, palabras: [3, 5]}]},
        {tipo: 'texto', y: [0.199, 0.213], ancho: 0.163, x: 0.124, renglones: [{g: 0.014, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.445, 0.475], ancho: 0.781, arco: 0.217, renglones: [{g: 0.03, largo: 1, palabras: [7, 3, 5]}]},
        {tipo: 'texto', y: [0.768, 0.787], ancho: 0.519, x: -0.076, renglones: [{g: 0.019, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.722, 0.742], ancho: 0.544, x: 0.143, renglones: [{g: 0.02, largo: 1, palabras: [7]}]}
      ],
    },
    bluecoat: {
      name: 'Bluecoat', asp: 3.44, yFull: 0.73, pourable: true,
      // La de Bluecoat. Medida de una foto con fondo transparente, 426 px
      // de alto por 124 de ancho maximo, fila por fila sobre el canal
      // alfa, centro estable (x 60-63). Desajuste de area 0.72 %, de los
      // mas bajos; lo que mas se separa es el hombro.
      //
      // Casi la misma esbeltez que vodka (3.44 contra 3.41), pero no es
      // la misma botella: se ESTRECHA hacia la base (.90 abajo, 1 en el
      // hombro), el hombro es cuadrado y corto (de .99 a .37 entre el 65 %
      // y el 75 %) y el cuello es largo y se afina hacia el corcho.
      //
      // ── yFull NO es el 95 % del volumen ──────────────────────────────
      //
      // La regla la ponia al 71 %. Con el criterio de don_julio_anejo
      // (donde termina el hombro y empieza el cuello) quedaba al 75 %, y
      // Axel la vio "un poco, solo un poco" alta: .73, en lo alto del
      // hombro.
      p: [[0,0.8763], [0.0156,0.9147], [0.0469,0.9107], [0.0781,0.9032], [0.1094,0.9032], [0.1406,0.9088], [0.1719,0.8976], [0.2031,0.9032], [0.2344,0.9078], [0.2656,0.9113], [0.2969,0.9237], [0.3281,0.9274], [0.3594,0.9305], [0.3906,0.9392], [0.4219,0.946], [0.4531,0.9516], [0.4844,0.9622], [0.5156,0.969], [0.5469,0.977], [0.5781,0.9882], [0.6094,0.9919], [0.6406,0.9957], [0.6719,0.9631], [0.7031,0.7177], [0.7344,0.4237], [0.7656,0.3514], [0.7969,0.3368], [0.8281,0.3189], [0.8594,0.299], [0.8906,0.2823], [0.9219,0.3089], [0.9531,0.3226], [0.9844,0.322], [1,0.2608]],
      // Las marcas (tanda 6, 2026-11-24, medidas sobre la foto con tools/marcas;
      // 123 px de ancho). No lleva etiqueta: lo impreso va en blanco sobre el vidrio
      // azul. Bluecoat, AMERICAN y DRY GIN (renglones medidos por su tinta), el
      // sello cobrizo del hombro (su disco, de 0.638 a 0.678) y el rombo blanco de
      // abajo, con sus cuatro vértices medidos en la rejilla (bordes rectos). No
      // van: el bloque de texto en relieve del cuerpo (párrafos chicos), el texto
      // dentro del rombo (chico) y la tira del cuello.
      marcas: [
        {tipo: 'texto', y: [0.522, 0.581], ancho: 0.891, x: 0.026, renglones: [{g: 0.059, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.499, 0.511], ancho: 0.367, x: 0.026, renglones: [{g: 0.012, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.475, 0.492], ancho: 0.62, x: 0.016, renglones: [{g: 0.017, largo: 1, palabras: [3, 3]}]},
        {tipo: 'sello', y: 0.658, r: 0.021, x: 0.045, renglones: []},
        {tipo: 'dibujo', puntos: [[0.03, 0.1745], [0.53, 0.139], [0.03, 0.104], [-0.465, 0.139]]}
      ],
    },
    botanist: {
      name: 'The Botanist', asp: 3.1, yFull: 0.69, base: [0.042, 0.048], pourable: true,
      // La de The Botanist. Medida de una foto con fondo transparente,
      // 385 px de alto por 124 de ancho maximo, fila por fila sobre el
      // canal alfa. Desajuste de area 0.95 %; solo se separan las cuatro
      // filas de la base, por la sombra.
      //
      // Cilindro recto del 5 % al 66 % y un hombro MUY corto: del cuerpo
      // al cuello en ~6 % de la altura (de .99 a .36 entre el 66 % y el
      // 73 %). Vodka tiene un hombro largo en pendiente y whiskey, que es
      // igual de ancha (3.05), lleva collares en la base y el hombro.
      //
      // ── yFull NO es el 95 % del volumen ──────────────────────────────
      //
      // Aqui la regla se pasaba por ARRIBA: 75 %, ya dentro del cuello.
      // Se ajusto sobre la lamina con Axel: 71 % "muy arriba", 67 % le
      // faltaba "que cubra los hombros", .69 si.
      p: [[0,0.4624], [0.0156,0.8192], [0.0469,0.9899], [0.0781,0.9758], [0.1094,0.9805], [0.1406,0.9825], [0.1719,0.9758], [0.2031,0.9819], [0.2344,0.9839], [0.2656,0.9839], [0.2969,0.9839], [0.3281,0.9886], [0.3594,0.9919], [0.3906,0.9866], [0.4219,0.9839], [0.4531,0.9839], [0.4844,0.9839], [0.5156,0.9852], [0.5469,0.9919], [0.5781,0.9919], [0.6094,0.9919], [0.6406,0.9926], [0.6719,0.9805], [0.7031,0.5155], [0.7344,0.3495], [0.7656,0.3448], [0.7969,0.371], [0.8281,0.371], [0.8594,0.371], [0.8906,0.373], [0.9219,0.3952], [0.9531,0.3878], [0.9844,0.3837], [1,0.3522]],
      // Las marcas (tanda 6, 2026-11-24, medidas sobre la foto con tools/marcas;
      // 123 px de ancho). El panel blanco esmerilado, que ENVUELVE (de 0.47 a 0.648,
      // de borde a borde), con THE BOTANIST, ISLAY DRY GIN y el 22; la banda roja
      // del cuello, que también envuelve. Y los once renglones de nombres de
      // plantas EN RELIEVE que cubren el cuerpo: son lo GRANDE de esta botella (como
      // TULLAMORE), van de canto a canto y la silueta los recorta. Sus alturas, de
      // la textura de cada fila; sus palabras, las letras que se leen de frente (el
      // texto sigue por los lados). No van: la letra chica de encima y de debajo del
      // nombre ni el relieve de plantas del cuello.
      marcas: [
        {tipo: 'dibujo', puntos: [[-1.15, 0.648], [1.15, 0.648], [1.15, 0.47], [-1.15, 0.47]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.944], [1.15, 0.944], [1.15, 0.9335], [-1.15, 0.9335]]},
        {tipo: 'texto', y: [0.562, 0.594], ancho: 0.806, renglones: [{g: 0.032, largo: 1, palabras: [3, 8]}]},
        {tipo: 'texto', y: [0.542, 0.555], ancho: 0.378, renglones: [{g: 0.013, largo: 1, palabras: [5, 3, 3]}]},
        {tipo: 'texto', y: [0.51, 0.526], ancho: 0.081, x: -0.01, renglones: [{g: 0.016, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.438, 0.461], ancho: 1, renglones: [{g: 0.023, largo: 1, palabras: [7, 5]}]},
        {tipo: 'texto', y: [0.401, 0.424], ancho: 1, renglones: [{g: 0.023, largo: 1, palabras: [6, 6]}]},
        {tipo: 'texto', y: [0.365, 0.388], ancho: 1, renglones: [{g: 0.023, largo: 1, palabras: [4, 10]}]},
        {tipo: 'texto', y: [0.331, 0.352], ancho: 1, renglones: [{g: 0.021, largo: 1, palabras: [4, 9]}]},
        {tipo: 'texto', y: [0.292, 0.315], ancho: 1, renglones: [{g: 0.023, largo: 1, palabras: [5, 1, 6]}]},
        {tipo: 'texto', y: [0.258, 0.279], ancho: 1, renglones: [{g: 0.021, largo: 1, palabras: [4, 8]}]},
        {tipo: 'texto', y: [0.221, 0.242], ancho: 1, renglones: [{g: 0.021, largo: 1, palabras: [7, 5]}]},
        {tipo: 'texto', y: [0.185, 0.206], ancho: 1, renglones: [{g: 0.021, largo: 1, palabras: [4, 7]}]},
        {tipo: 'texto', y: [0.148, 0.169], ancho: 1, renglones: [{g: 0.021, largo: 1, palabras: [5, 7]}]},
        {tipo: 'texto', y: [0.112, 0.135], ancho: 1, renglones: [{g: 0.023, largo: 1, palabras: [7, 7]}]},
        {tipo: 'texto', y: [0.076, 0.099], ancho: 1, renglones: [{g: 0.023, largo: 1, palabras: [5, 7]}]}
      ],
    },
    carlo_rossi: {
      name: 'Carlo Rossi', asp: 1.95, yFull: 0.79, pourable: true,
      // El garrafon de Carlo Rossi, y la primera con ASA. Medida de una
      // foto con fondo transparente (453 px de alto), pero SOLO la mitad
      // izquierda —del borde al eje, x=117.4— reflejada: el asa va a la
      // derecha y, medida de borde a borde, habria inflado el ancho y el
      // volumen. Desajuste de area 0.67 %.
      //
      // Cuerpo recto y ancho, hombro redondo y largo, cuello que se afina
      // hacia la tapa. Ancha como crown (1.95 contra 1.77).
      //
      // ── yFull esta MEDIDA ────────────────────────────────────────────
      //
      // La primera del catalogo en la que se ve el liquido: el vino es
      // rojo oscuro y el vidrio vacio del cuello, claro. Por la columna
      // del centro el cambio cae entre el 78 % y el 80 % de la altura.
      //
      // ── El asa ───────────────────────────────────────────────────────
      //
      // Las siluetas son de revolucion: un radio por altura, reflejado,
      // y asi se integra el volumen. Un asa no cabe en eso, asi que va
      // aparte: `borde` es su lado de fuera y `interior` el borde del
      // hueco, en las mismas unidades que `p` (y de 0 a 1, r relativo al
      // ancho maximo, siempre a la derecha). La traza `asaFor`; no entra
      // en `radiusAt` ni en el volumen. En la foto el asa esta vacia
      // —vidrio claro, sin vino— y se dibuja asi, sin liquido.
      asa: {
        borde:    [[0.896,0.426], [0.8827,0.572], [0.8673,0.632], [0.854,0.658], [0.8385,0.667], [0.8252,0.675], [0.8097,0.675], [0.7965,0.675], [0.781,0.675], [0.7677,0.667], [0.7522,0.658], [0.7389,0.649], [0.7235,0.632], [0.7102,0.615]],
        interior: [[0.854,0.486], [0.8407,0.529], [0.8252,0.538], [0.8119,0.546], [0.7965,0.546], [0.7832,0.538], [0.7699,0.521], [0.7544,0.495], [0.7412,0.435]]
      },
      p: [[0,0.3728], [0.0156,0.6581], [0.0469,0.8496], [0.0781,0.9116], [0.1094,0.9497], [0.1406,0.9669], [0.1719,0.9742], [0.2031,0.9742], [0.2344,0.9742], [0.2656,0.9742], [0.2969,0.9742], [0.3281,0.9742], [0.3594,0.9797], [0.3906,0.9828], [0.4219,0.9896], [0.4531,0.9914], [0.4844,0.9914], [0.5156,0.9937], [0.5469,1], [0.5781,0.9963], [0.6094,0.9662], [0.6406,0.9073], [0.6719,0.8048], [0.7031,0.6306], [0.7344,0.4268], [0.7656,0.339], [0.7969,0.309], [0.8281,0.285], [0.8594,0.2574], [0.8906,0.2353], [0.9219,0.2298], [0.9531,0.2261], [0.9844,0.2145], [1,0.138]],
      // Las marcas (tanda 6, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py;
      // el eje es el de la silueta, x=117.4, no el centro de la caja: el asa va a
      // la derecha). La etiqueta blanca, más angosta que el garrafón (va pegada al
      // frente, no da la vuelta), la cinta roja de BURGUNDY y el sello rojo del 40.
      // Texto: Carlo Rossi y BURGUNDY. No van: el dibujo de Carlo y la viña, la
      // línea de debajo de la cinta, el párrafo y el código de barras (letra chica).
      marcas: [
        {tipo: 'dibujo', puntos: [[0.332, 0.1405], [-0.304, 0.1405], [-0.678, 0.146], [-0.682, 0.5166], [0.082, 0.5188], [0.649, 0.5166], [0.671, 0.5133], [0.671, 0.146]]},
        {tipo: 'dibujo', puntos: [[0.375, 0.2732], [-0.407, 0.2732], [-0.433, 0.2777], [-0.485, 0.2777], [-0.506, 0.292], [-0.497, 0.3031], [-0.476, 0.3086], [-0.424, 0.3108], [0.495, 0.3108], [0.516, 0.2987], [0.499, 0.2788]]},
        {tipo: 'dibujo', puntos: [[0.555, 0.3241], [0.469, 0.3263], [0.396, 0.3473], [0.405, 0.3827], [0.46, 0.3971], [0.521, 0.4015], [0.581, 0.3971], [0.611, 0.3894], [0.645, 0.3695], [0.645, 0.354], [0.619, 0.3363]]},
        {tipo: 'texto', y: [0.427, 0.491], ancho: 0.545, renglones: [{g: 0.064, largo: 1, palabras: [5, 5]}]},
        {tipo: 'texto', y: [0.283, 0.299], ancho: 0.267, x: -0.01, renglones: [{g: 0.016, largo: 1, palabras: [8]}]}
      ],
    },
    smirnoff: {
      name: 'Smirnoff', asp: 3.93, yFull: 0.75, pourable: true,
      // La de Smirnoff (la foto era la de vainilla; los sabores comparten
      // botella). Medida de una foto con fondo transparente, 554 px de
      // alto por 141 de ancho maximo, fila por fila sobre el canal alfa,
      // centro estable. Desajuste de area 0.66 %.
      //
      // Caia en la de vodka, que es recta y de hombro largo. Esta tiene
      // la base ensanchada, una cintura suave hacia el 15 %, un cuerpo que
      // se abre hasta un hombro CORTO al 70 % (de .99 a .45 en el 8 % de
      // la altura) y un cuello recto. La mas parecida es aperol, que tiene
      // el cuello mas largo y el hombro mas arriba.
      //
      // yFull .75: a media bajada del hombro, el criterio que Axel fijo
      // con botanist ("que cubra los hombros"). La regla del 95 % daba .77.
      p: [[0,0.6028], [0.0156,0.8467], [0.0469,0.99], [0.0781,0.9967], [0.1094,0.9196], [0.1406,0.9024], [0.1719,0.9078], [0.2031,0.9128], [0.2344,0.9216], [0.2656,0.9212], [0.2969,0.9303], [0.3281,0.9381], [0.3594,0.9433], [0.3906,0.9458], [0.4219,0.9537], [0.4531,0.9574], [0.4844,0.9654], [0.5156,0.9716], [0.5469,0.9716], [0.5781,0.9716], [0.6094,0.975], [0.6406,0.9921], [0.6719,0.9929], [0.7031,0.995], [0.7344,0.806], [0.7656,0.5457], [0.7969,0.3938], [0.8281,0.3901], [0.8594,0.3901], [0.8906,0.3885], [0.9219,0.3922], [0.9531,0.3963], [0.9844,0.3821], [1,0.3475]]
    },
    patron: {
      name: 'Patrón', asp: 1.72, yFull: 0.56, pourable: true,
      // La de Patron (Silver, Reposado y Añejo comparten botella). Medida
      // de una foto con fondo transparente, 445 px de alto por 259 de
      // ancho maximo, fila por fila sobre el canal alfa. Desajuste de area
      // 1.05 %; solo se van de centro las tres filas de la base, la sombra.
      //
      // La segunda mas ancha (1.72; solo globe_footed la pasa). Cuerpo casi
      // recto y una CUPULA de hombro larga, del 35 % al 60 % de la altura,
      // que ninguna otra tiene: crown baja en pendiente con un cuello alto,
      // don_julio_anejo tiene el hombro casi plano. Cuello corto con la
      // banda verde y corcho en bola.
      //
      // yFull .56: cubre la cupula casi hasta el cuello. La regla del 95 %
      // la ponia al .77, debajo del corcho, el mismo fallo que en
      // clase_azul y don_julio_anejo.
      p: [[0,0.4994], [0.0156,0.824], [0.0469,0.9746], [0.0781,0.9931], [0.1094,0.9848], [0.1406,0.9945], [0.1719,0.9694], [0.2031,0.9708], [0.2344,0.9688], [0.2656,0.9509], [0.2969,0.9548], [0.3281,0.9404], [0.3594,0.9266], [0.3906,0.9197], [0.4219,0.8977], [0.4531,0.8682], [0.4844,0.8209], [0.5156,0.749], [0.5469,0.6362], [0.5781,0.4757], [0.6094,0.3398], [0.6406,0.3045], [0.6719,0.3001], [0.7031,0.2951], [0.7344,0.2902], [0.7656,0.2832], [0.7969,0.3362], [0.8281,0.4049], [0.8594,0.3439], [0.8906,0.3646], [0.9219,0.3616], [0.9531,0.326], [0.9844,0.2278], [1,0.112]],
      // Las marcas (tanda 2, 2026-11-22, medidas sobre la foto con tools/marcas):
      // la banda verde del cuello; la abeja (un óvalo); PATRÓN, SILVER,
      // TEQUILA 100% DE AGAVE y la tira verde de HECHO EN MÉXICO, impresos en
      // el vidrio. Los grados y los mililitros de los lados no van.
      marcas: [
        {tipo: 'etiqueta', y: [0.652, 0.756], ancho: 1, renglones: []},
        {tipo: 'etiqueta', y: [0.29, 0.373], ancho: 0.25, forma: 'ovalo', renglones: []},
        {tipo: 'texto', y: [0.216, 0.262], ancho: 0.52, renglones: [{g: 0.046, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.176, 0.201], ancho: 0.23, renglones: [{g: 0.025, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.139, 0.153], ancho: 0.39, renglones: [{g: 0.013, largo: 1, palabras: [7, 4, 2, 5]}]},
        {tipo: 'texto', y: [0.115, 0.13], ancho: 0.28, renglones: [{g: 0.014, largo: 1, palabras: [5, 2, 6]}]}
      ]
    },
    wine_flute: {
      name: 'Wine · Flute', asp: 4.33, yFull: 0.70, pourable: true,
      // La flauta: Riesling, Gewurztraminer y los vinos que vienen en ella.
      // Medida de una foto de un J. Lohr Bay Mist White Riesling, fondo
      // transparente, 554 px de alto por 128 de ancho maximo, centro
      // constante. Desajuste de area 0.77 %.
      //
      // La mas esbelta del catalogo (4.33, por delante de liqueur_slim).
      // Cuerpo recto hasta la mitad y un hombro MUY largo, del 45 % al
      // 80 % de la altura, que se funde con el cuello sin escalon. Iba en
      // wine_burgundy, que es mas ancha y cuyo hombro empieza mas arriba:
      // con la misma cantidad, el nivel se ve distinto.
      //
      // yFull .70, a media bajada del hombro. La regla del 95 % daba .77;
      // Axel la bajo sobre la lamina: .77, .74 y "yo diria 70".
      p: [[0,0.3906], [0.0156,0.809], [0.0469,0.9844], [0.0781,0.9931], [0.1094,0.9952], [0.1406,0.9922], [0.1719,0.9922], [0.2031,0.9922], [0.2344,0.9822], [0.2656,0.9775], [0.2969,0.9775], [0.3281,0.9779], [0.3594,0.9775], [0.3906,0.971], [0.4219,0.9674], [0.4531,0.9492], [0.4844,0.9127], [0.5156,0.8727], [0.5469,0.8225], [0.5781,0.756], [0.6094,0.6769], [0.6406,0.6131], [0.6719,0.5534], [0.7031,0.4954], [0.7344,0.4494], [0.7656,0.411], [0.7969,0.3764], [0.8281,0.3608], [0.8594,0.3594], [0.8906,0.3611], [0.9219,0.3663], [0.9531,0.3631], [0.9844,0.341], [1,0.2708]]
    },
    belvedere: {
      name: 'Belvedere', asp: 4.81, yFull: 0.68, pourable: true,
      // La de Belvedere. Medida de una foto con fondo transparente, 447 px
      // de alto por 93 de ancho maximo, centro constante. Desajuste de area
      // 0.44 %. Foto pequeña: cada pixel de ancho pesa mas del 1 %.
      //
      // La mas esbelta del catalogo (4.81). Iba en la de vodka (3.41), que
      // es bastante mas ancha. Cilindro recto hasta el 63 %, hombro corto
      // hasta el 72 % y un cuello recto y largo. Parecida a ketel_one, que
      // tiene el hombro mas arriba y el cuello mas corto: Axel, "similares
      // pero no iguales".
      //
      // yFull .68, a media bajada del hombro (el criterio de botanist).
      p: [[0,0.767], [0.0156,0.9255], [0.0469,0.9892], [0.0781,0.9892], [0.1094,0.9892], [0.1406,0.9892], [0.1719,0.9892], [0.2031,0.9892], [0.2344,0.9892], [0.2656,0.9892], [0.2969,0.9892], [0.3281,0.9892], [0.3594,0.9892], [0.3906,0.9892], [0.4219,0.9892], [0.4531,0.9923], [0.4844,1], [0.5156,1], [0.5469,1], [0.5781,0.9969], [0.6094,0.9962], [0.6406,0.9439], [0.6719,0.7834], [0.7031,0.5046], [0.7344,0.4094], [0.7656,0.4194], [0.7969,0.4194], [0.8281,0.4147], [0.8594,0.4009], [0.8906,0.3978], [0.9219,0.3986], [0.9531,0.4378], [0.9844,0.4359], [1,0.4014]],
      // Las marcas (tanda 7, 2026-11-25, de la foto de Total Wine que mandó
      // Axel, 220 × 220 con la botella de 48 px de ancho: el grueso de las
      // letras es aproximado por el tamaño). La foto es la ORGANIC, la que
      // tienen (Axel, 2026-11-25: "le falta el texto organic que está entre
      // las 2 líneas"). Todo va impreso en el vidrio esmerilado: el palacio
      // (lo GRANDE de la botella, calcado por su gris, la mitad izquierda
      // reflejada), BELVEDERE, ORGANIC (de 0.211 a 0.226, la mitad del ancho,
      // leído en la rejilla del 1 %) y VODKA,
      // la tira vertical del cuello (girada 90°) y la cápsula de arriba, que
      // ENVUELVE, de 0.925 a la punta (medida en la rejilla: sólo se ven sus
      // cantos dorados, el centro es un brillo). No van: los árboles del
      // palacio (muy tenues) ni la letra chica de abajo.
      marcas: [
        {tipo: 'dibujo', puntos: [[-0.787, 0.2854], [-0.851, 0.2968], [-0.809, 0.3562], [-0.894, 0.3699], [-0.66, 0.3904], [-0.362, 0.3858], [-0.021, 0.4041], [0.021, 0.4041], [0.362, 0.3858], [0.66, 0.3904], [0.894, 0.3699], [0.809, 0.3562], [0.851, 0.2968], [0.787, 0.2854]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.925], [1.15, 0.925], [1.15, 0.998], [-1.15, 0.998]]},
        {tipo: 'texto', y: [0.233, 0.282], ancho: 0.87, renglones: [{g: 0.04, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.211, 0.226], ancho: 0.5, renglones: [{g: 0.014, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.192, 0.208], ancho: 0.4, x: -0.01, renglones: [{g: 0.016, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.885, 0.915], ancho: 1.09, rot: 90, renglones: [{g: 0.025, largo: 1, palabras: [9]}]}
      ],
    },
    ketel_one: {
      name: 'Ketel One', asp: 4.63, yFull: 0.75, pourable: true,
      // La de Ketel One. Medida de una foto con fondo transparente, 384 px
      // de alto por 83 de ancho maximo; solo las dos filas de la base se
      // van de centro. Desajuste de area 0.92 %. Foto pequeña, como la de
      // belvedere.
      //
      // Recta hasta el 71 %, con un surco pequeño cerca de la base, hombro
      // hasta el 79 % y cuello recto. Respecto a belvedere: el hombro mas
      // alto y el cuello mas corto.
      //
      // yFull .75, a media bajada del hombro.
      p: [[0,0.4337], [0.0156,0.7892], [0.0469,0.999], [0.0781,1], [0.1094,0.99], [0.1406,0.9558], [0.1719,0.9649], [0.2031,0.988], [0.2344,0.988], [0.2656,0.988], [0.2969,0.993], [0.3281,1], [0.3594,1], [0.3906,1], [0.4219,1], [0.4531,1], [0.4844,1], [0.5156,1], [0.5469,1], [0.5781,0.9789], [0.6094,0.9859], [0.6406,0.9679], [0.6719,0.9759], [0.7031,0.9398], [0.7344,0.7992], [0.7656,0.509], [0.7969,0.4137], [0.8281,0.4016], [0.8594,0.4006], [0.8906,0.3976], [0.9219,0.3956], [0.9531,0.3976], [0.9844,0.3834], [1,0.3012]],
      // Las marcas (tanda 2, 2026-11-22, medidas sobre la foto con tools/marcas):
      // la etiqueta del cuello (en la cápsula negra) con su renglón en arco y
      // HOLLAND; la etiqueta grande con el cuadro de arriba, el nombre, VODKA,
      // FAMILY MADE y NOLET DISTILLERY; la banda oscura de abajo con su sello.
      // La firma y lo grabado en el vidrio (el hombro, IMPORTED) no van: no
      // tienen un borde que se vea.
      marcas: [
        {tipo: 'etiqueta', y: [0.834, 0.91], ancho: 1, renglones: []},
        {tipo: 'texto', y: [0.877, 0.893], ancho: 0.69, arco: 0.1, renglones: [{g: 0.012, largo: 1, palabras: [4, 2]}]},
        {tipo: 'texto', y: [0.846, 0.861], ancho: 0.79, renglones: [{g: 0.015, largo: 1, palabras: [7]}]},
        {tipo: 'etiqueta', y: [0.25, 0.603], ancho: 1, renglones: []},
        {tipo: 'etiqueta', y: [0.496, 0.582], ancho: 0.37, renglones: []},
        {tipo: 'texto', y: [0.418, 0.468], ancho: 0.86, renglones: [{g: 0.046, largo: 1, palabras: [5, 3]}]},
        {tipo: 'texto', y: [0.393, 0.409], ancho: 0.38, renglones: [{g: 0.016, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.362, 0.372], ancho: 0.57, renglones: [{g: 0.01, largo: 1, palabras: [6, 4]}]},
        {tipo: 'texto', y: [0.33, 0.338], ancho: 0.48, renglones: [{g: 0.008, largo: 1, palabras: [5, 10]}]},
        {tipo: 'etiqueta', y: [0.111, 0.166], ancho: 1, renglones: []},
        {tipo: 'sello', y: 0.139, r: 0.019, renglones: []}
      ]
    },
    blantons: {
      name: "Blanton's", asp: 1.98, yFull: 0.59, pourable: true,
      // La de Blanton's: granada ancha, cupula de hombro larga, cuello corto
      // y el caballito del tapon. Medida de una foto con fondo transparente,
      // 530 px de alto por 269 de ancho maximo. Desajuste de area 1.63 %:
      // el caballito no es simetrico y la silueta, que es de revolucion, lo
      // dibuja como un tapon con relieve; lo que mas se separa es arriba.
      //
      // yFull .59: cubre la cupula hasta el cuello. Se propuso .56 (el
      // criterio de patron) y Axel la quiso "un poco mas llena".
      p: [[0,0.3483], [0.0156,0.5818], [0.0469,0.739], [0.0781,0.8074], [0.1094,0.8717], [0.1406,0.9297], [0.1719,0.9813], [0.2031,0.9971], [0.2344,1], [0.2656,1], [0.2969,1], [0.3281,1], [0.3594,1], [0.3906,0.9978], [0.4219,0.9951], [0.4531,0.9647], [0.4844,0.8958], [0.5156,0.8196], [0.5469,0.7282], [0.5781,0.579], [0.6094,0.3322], [0.6406,0.31], [0.6719,0.3109], [0.7031,0.3109], [0.7344,0.3134], [0.7656,0.4098], [0.7969,0.4562], [0.8281,0.4391], [0.8594,0.3474], [0.8906,0.3547], [0.9219,0.2502], [0.9531,0.2963], [0.9844,0.1971], [1,0.0462]],
      // Las marcas (tanda 3, 2026-11-23, medidas sobre la foto con tools/marcas):
      // la etiqueta del cuello con Blanton's, THE ORIGINAL, SINGLE BARREL,
      // BOURBON WHISKEY; la del cuerpo con sus tres renglones en cursiva (lo
      // impreso y lo escrito a mano juntos: fecha, barril, bodega, estante y
      // graduación) y STRAIGHT BOURBON WHISKEY / 46½% ALC./VOL. (93 PROOF).
      // Las dos llevan el borde ondulado, dibujado con el estilo roto. No van:
      // el caballo con el jinete del tapón y el lacre de debajo.
      marcas: [
        {tipo: 'etiqueta', y: [0.634, 0.789], ancho: 1, renglones: [], forma: 'roto'},
        {tipo: 'texto', y: [0.721, 0.758], ancho: 0.77, renglones: [{g: 0.037, largo: 1, palabras: [8]}], x: -0.1},
        {tipo: 'texto', y: [0.701, 0.71], ancho: 0.59, renglones: [{g: 0.009, largo: 1, palabras: [3, 8]}], x: -0.08},
        {tipo: 'texto', y: [0.685, 0.695], ancho: 0.66, renglones: [{g: 0.01, largo: 1, palabras: [6, 6]}], x: -0.07},
        {tipo: 'texto', y: [0.667, 0.678], ancho: 0.78, renglones: [{g: 0.011, largo: 1, palabras: [7, 7]}], x: -0.07},
        {tipo: 'etiqueta', y: [0.205, 0.385], ancho: 1, renglones: [], forma: 'roto'},
        {tipo: 'texto', y: [0.328, 0.35], ancho: 0.94, renglones: [{g: 0.022, largo: 1, palabras: [4, 7, 6, 2, 8, 4, 6, 2, 3]}]},
        {tipo: 'texto', y: [0.292, 0.312], ancho: 0.73, renglones: [{g: 0.018, largo: 1, palabras: [6, 2, 9, 1, 2, 4, 3, 1]}], x: -0.12},
        {tipo: 'texto', y: [0.255, 0.277], ancho: 0.84, renglones: [{g: 0.02, largo: 1, palabras: [8, 8, 3, 7, 2, 4, 2, 2, 5]}], x: -0.05},
        {tipo: 'texto', y: [0.221, 0.231], ancho: 0.31, renglones: [{g: 0.01, largo: 1, palabras: [8, 7, 7]}], x: -0.63},
        {tipo: 'texto', y: [0.221, 0.231], ancho: 0.37, renglones: [{g: 0.01, largo: 1, palabras: [4, 8, 3, 6]}], x: 0.44}
      ]
    },
    jura: {
      name: 'Jura', asp: 2.87, yFull: 0.68, pourable: true,
      // La de Jura. La foto traia el tubo de carton a la izquierda; se midio
      // solo la botella (x >= 195), 508 px de alto por 177 de ancho, centro
      // constante. Desajuste de area 0.71 %.
      //
      // Cuerpo con una cintura suave entre la base y el hombro, hombro corto
      // del 65 % al 75 % y cuello recto. yFull .68, a media bajada.
      p: [[0,0.4953], [0.0156,0.7592], [0.0469,0.923], [0.0781,0.9735], [0.1094,0.9961], [0.1406,0.9968], [0.1719,0.9901], [0.2031,0.9751], [0.2344,0.9523], [0.2656,0.929], [0.2969,0.91], [0.3281,0.8965], [0.3594,0.8927], [0.3906,0.8927], [0.4219,0.8987], [0.4531,0.9181], [0.4844,0.9389], [0.5156,0.9647], [0.5469,0.9869], [0.5781,0.9944], [0.6094,0.9876], [0.6406,0.9421], [0.6719,0.81], [0.7031,0.5516], [0.7344,0.4615], [0.7656,0.4477], [0.7969,0.4147], [0.8281,0.3715], [0.8594,0.3482], [0.8906,0.339], [0.9219,0.3552], [0.9531,0.3616], [0.9844,0.3469], [1,0.2448]],
      // Las marcas (tanda 5, 2026-11-24, medidas sobre la foto con tools/marcas):
      // las dos etiquetas del frente, más angostas que la botella, con sus cuatro
      // esquinas medidas sobre el calco (son rectángulos; la sombra de la izquierda
      // dentaba el calco), con JURA, SINGLE MALT SCOTCH WHISKY, el 12 y SHERRY CASK
      // FINISH; la cápsula granate del cuello, que ENVUELVE, con su JURA; y THE
      // ISLE OF JURA en relieve en el hombro (grande: va). No van: AGED / YEARS, las
      // notas de cata, el texto de la etiqueta de abajo y la firma (letra chica), ni
      // el DISTILLERY CO en relieve de abajo (tenue).
      marcas: [
        // Las dos etiquetas del frente, más angostas que la botella: son
        // rectángulos y van con sus cuatro esquinas, medidas sobre el calco
        // (la sombra de la izquierda mordía el borde: con el calco tal cual
        // salía dentado).
        {tipo: 'dibujo', puntos: [[-0.607, 0.308], [0.584, 0.308], [0.584, 0.532], [-0.607, 0.532]]},
        {tipo: 'dibujo', puntos: [[-0.607, 0.205], [0.584, 0.205], [0.584, 0.288], [-0.607, 0.288]]},
        // La cápsula granate del cuello ENVUELVE, de 0.792 a la boca.
        {tipo: 'dibujo', puntos: [[-1.15, 0.792], [1.15, 0.792], [1.15, 0.995], [-1.15, 0.995]]},
        // THE ISLE OF JURA, en relieve en el hombro: grande, va.
        {tipo: 'texto', y: [0.465, 0.511], ancho: 0.564, renglones: [{g: 0.046, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.44, 0.453], ancho: 0.618, renglones: [{g: 0.013, largo: 1, palabras: [6, 4, 6, 6]}]},
        {tipo: 'texto', y: [0.37, 0.424], ancho: 0.17, renglones: [{g: 0.054, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.343, 0.353], ancho: 0.44, renglones: [{g: 0.01, largo: 1, palabras: [6, 4, 6]}]},
        {tipo: 'texto', y: [0.638, 0.66], ancho: 0.784, renglones: [{g: 0.022, largo: 1, palabras: [3, 4, 2, 4]}]},
        {tipo: 'texto', y: [0.808, 0.827], ancho: 0.604, renglones: [{g: 0.019, largo: 1, palabras: [4]}]}
      ],
    },
    macallan: {
      name: 'Macallan', asp: 3.94, yFull: 0.75, pourable: true,
      // La de Macallan; Axel: "todos los Macallan son iguales". Rehecha el
      // 2026-11-25 de la foto de Total Wine que mandó Axel (Macallan 12
      // Double Cask, 281 × 1017, fondo transparente; la botella mide 1000 px
      // de alto por 254 de ancho máximo, asp 3.94): desajuste de área 0.61 %.
      // La de antes salía de una foto DIMINUTA (la edición David Carson, 182
      // px de alto por 47 de ancho, 1.20 %), y cada píxel era un escalón:
      // Axel, "la botella tiene contorno muy irregular". La de verdad se
      // ABRE hacia arriba (0.85 en la base, 1.0 a 0.67) antes del hombro, que
      // va del 70 % al 80 %, y el cuello es recto. Con la nueva, la fracción
      // de la botella a cada altura cambia 1.2 puntos como mucho (al 10 % de
      // alto, 9.6 % → 10.8 %; al 50 %, 62.0 % → 63.1 %).
      //
      // yFull .75: el licor se ve en la foto hasta 0.755, a media bajada del
      // hombro; encima, el vidrio vacío del cuello.
      p: [[0, 0.2815], [0.0156, 0.8307], [0.0469, 0.8543], [0.0781, 0.8543], [0.1094, 0.8583], [0.1406, 0.8661], [0.1719, 0.8661], [0.2031, 0.874], [0.2344, 0.8819], [0.2656, 0.8898], [0.2969, 0.9042], [0.3281, 0.9121], [0.3594, 0.9213], [0.3906, 0.9318], [0.4219, 0.9409], [0.4531, 0.9528], [0.4844, 0.9606], [0.5156, 0.9685], [0.5469, 0.9764], [0.5781, 0.9843], [0.6094, 0.9882], [0.6406, 0.9961], [0.6719, 1.0], [0.7031, 0.9829], [0.7344, 0.8071], [0.7656, 0.5472], [0.7969, 0.3911], [0.8281, 0.3701], [0.8594, 0.3583], [0.8906, 0.3583], [0.9219, 0.3583], [0.9531, 0.3622], [0.9844, 0.3622], [1, 0.122]],
      // Las marcas (tanda 7, 2026-11-25, de la foto de Total Wine que mandó
      // Axel, Macallan 12 Double Cask, 281 × 1017; calcadas con
      // tools/marcas/calcar.py): la etiqueta entera, que ENVUELVE (blanca, con
      // la banda azul y dorada arriba y abajo: arriba en arco, de 0.581 en
      // ±0.89 a 0.590 en el eje; abajo de 0.175 a 0.171; el calco salía con
      // dientes por los puntos dorados de la banda y se dejó en ese arco
      // medido), la cápsula dorada del cuello (de 0.81 a la punta, envuelve)
      // y el triángulo azul del hombro, armado por sus tres vértices medidos en
      // los píxeles (un triángulo; calcado se comía el licor, del mismo tono
      // que su filo dorado). Los renglones: The, MACALLAN, HIGHLAND SINGLE
      // MALT, SCOTCH WHISKY, el 12 y DOUBLE CASK, y lo chico en bloques (al
      // final). No van: el castillo (chico), los barriles y el 12 del
      // triángulo (no se separa de él en la foto).
      marcas: [
        {tipo: 'dibujo', puntos: [[-1.15, 0.581], [-0.889, 0.581], [-0.6, 0.5859], [-0.3, 0.589], [0, 0.59], [0.3, 0.589], [0.6, 0.5859], [0.889, 0.581], [1.15, 0.581], [1.15, 0.1752], [0.779, 0.1752], [0.4, 0.1723], [0, 0.1712], [-0.4, 0.1723], [-0.779, 0.1752], [-1.15, 0.1752]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.81], [1.15, 0.81], [1.15, 0.998], [-1.15, 0.998]]},
        {tipo: 'dibujo', puntos: [[-0.47, 0.748], [0.33, 0.748], [-0.05, 0.665]]},
        {tipo: 'texto', y: [0.474, 0.504], ancho: 0.16, x: -0.043, renglones: [{g: 0.029, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.437, 0.468], ancho: 0.77, x: -0.011, renglones: [{g: 0.031, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.417, 0.427], ancho: 0.635, x: -0.022, renglones: [{g: 0.01, largo: 1, palabras: [8, 6, 4]}]},
        {tipo: 'texto', y: [0.404, 0.414], ancho: 0.475, x: -0.011, renglones: [{g: 0.01, largo: 1, palabras: [6, 6]}]},
        {tipo: 'texto', y: [0.345, 0.385], ancho: 0.2, x: 0.022, renglones: [{g: 0.04, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.278, 0.29], ancho: 0.42, renglones: [{g: 0.012, largo: 1, palabras: [6, 4]}]},
        // Lo chico de la etiqueta, en bloques (Axel, 2026-11-25: "le falta
        // texto, en especial el inferior de la etiqueta; sé que es muy
        // pequeño pero lo puedes concentrar como un solo bloque"). Leído en la
        // rejilla del 1 %: YEARS OLD bajo el 12; el párrafo MATURED
        // EXCLUSIVELY… en sus tres renglones, de 0.240 a 0.264 (un bloque,
        // los renglones a partes iguales: medidos, caen a 0.2615, 0.2515 y
        // 0.2425); NATURAL COLOUR / PRODUCT OF SCOTLAND, de 0.200 a 0.214
        // (otro bloque: entre los dos hay un hueco limpio de 0.214 a 0.240), y
        // a los lados el 700ml y el abv.
        {tipo: 'texto', y: [0.336, 0.343], ancho: 0.205, renglones: [{g: 0.007, largo: 1, palabras: [5, 3]}]},
        {tipo: 'texto', y: [0.24, 0.264], ancho: 0.713, renglones: [
          {g: 0.005, largo: 0.868, palabras: [7, 11, 2, 3, 7]},
          {g: 0.005, largo: 1, palabras: [7, 2, 11, 6, 8]},
          {g: 0.005, largo: 0.841, palabras: [8, 3, 8, 3, 5]}]},
        {tipo: 'texto', y: [0.2, 0.214], ancho: 0.389, renglones: [
          {g: 0.005, largo: 0.759, palabras: [7, 6]},
          {g: 0.005, largo: 1, palabras: [7, 2, 8]}]},
        {tipo: 'texto', y: [0.205, 0.215], ancho: 0.103, x: -0.86, renglones: [{g: 0.009, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.205, 0.215], ancho: 0.12, x: 0.846, renglones: [{g: 0.009, largo: 1, palabras: [4, 3, 3]}]}
      ],
    },
    glenfiddich: {
      name: 'Glenfiddich', asp: 3.93, yFull: 0.75, base: [0.033, 0.045], pourable: true,
      // La de Glenfiddich 12. Medida de una foto con fondo transparente,
      // 1162 px de alto por 296 de ancho maximo. Desajuste de area 0.73 %;
      // lo que mas se separa es la base redondeada.
      //
      // La botella real es de tres caras; la silueta, de revolucion, la
      // trata como redonda. Lo que se pierde ahi es una constante que no
      // cambia el nivel relativo. Alta y recta, hombro corto del 64 % al
      // 77 % y cuello recto. yFull .75: cubre el hombro.
      p: [[0,0.1622], [0.0156,0.7267], [0.0469,0.9886], [0.0781,0.9686], [0.1094,0.93], [0.1406,0.9299], [0.1719,0.9324], [0.2031,0.936], [0.2344,0.9392], [0.2656,0.9425], [0.2969,0.9447], [0.3281,0.9485], [0.3594,0.9522], [0.3906,0.9546], [0.4219,0.9605], [0.4531,0.9637], [0.4844,0.9673], [0.5156,0.9731], [0.5469,0.9789], [0.5781,0.9845], [0.6094,0.9892], [0.6406,0.9905], [0.6719,0.9421], [0.7031,0.7296], [0.7344,0.5135], [0.7656,0.4541], [0.7969,0.4626], [0.8281,0.4462], [0.8594,0.4236], [0.8906,0.4142], [0.9219,0.4339], [0.9531,0.4314], [0.9844,0.4197], [1,0.3412]],
      // Las marcas (tanda 3, 2026-11-23, medidas sobre la foto con tools/marcas):
      // el escudo rojo del cuello; la etiqueta blanca con Glenfiddich, SINGLE
      // MALT SCOTCH WHISKY, OUR ORIGINAL TWELVE, sus tres renglones y el 12
      // grande detrás, From the Valley of the Deer; la banda oscura de abajo
      // con sus dos renglones; el venado (al final). No van: la firma de la
      // cápsula y la letra chica de los lados. Los renglones se
      // ven curvos en la foto sólo porque la etiqueta rodea la botella: van
      // rectos.
      marcas: [
        {tipo: 'etiqueta', y: [0.81, 0.881], ancho: 0.24, renglones: []},
        {tipo: 'etiqueta', y: [0.158, 0.407], ancho: 1, renglones: []},
        {tipo: 'etiqueta', y: [0.122, 0.158], ancho: 1, renglones: []},
        {tipo: 'texto', y: [0.333, 0.388], ancho: 0.71, renglones: [{g: 0.055, largo: 1, palabras: [11]}]},
        {tipo: 'texto', y: [0.309, 0.319], ancho: 0.86, renglones: [{g: 0.01, largo: 1, palabras: [6, 4, 6, 6]}]},
        {tipo: 'texto', y: [0.267, 0.277], ancho: 0.69, renglones: [{g: 0.01, largo: 1, palabras: [3, 8, 6]}]},
        {tipo: 'texto', y: [0.249, 0.256], ancho: 0.71, renglones: [{g: 0.006, largo: 1, palabras: [4, 6, 3, 8, 6, 4, 2, 7]}]},
        {tipo: 'texto', y: [0.235, 0.241], ancho: 0.75, renglones: [{g: 0.006, largo: 1, palabras: [3, 2, 5, 2, 7, 6, 3, 7, 5]}]},
        {tipo: 'texto', y: [0.22, 0.225], ancho: 0.58, renglones: [{g: 0.005, largo: 1, palabras: [6, 9, 2, 3, 7, 5]}]},
        {tipo: 'texto', y: [0.205, 0.288], ancho: 0.4, renglones: [{g: 0.083, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.17, 0.187], ancho: 0.52, renglones: [{g: 0.016, largo: 1, palabras: [4, 3, 6, 2, 3, 4]}]},
        {tipo: 'texto', y: [0.139, 0.146], ancho: 0.83, renglones: [{g: 0.007, largo: 1, palabras: [3, 11, 10, 8, 10, 8]}]},
        {tipo: 'texto', y: [0.132, 0.138], ancho: 0.5, renglones: [{g: 0.006, largo: 1, palabras: [4, 5, 2, 7, 5, 1, 6]}]},
        // El venado dorado (Axel, 2026-11-24: un dibujo que sí va: es grande
        // y se ve). Su contorno, sacado de la foto: los píxeles dorados
        // (R ≥ 0.95 G, R > 110, R − B > 45) entre 0.48 y 0.626, la mancha
        // más grande, su borde simplificado a 1.2 px. Dos óvalos fueron la
        // primera versión y Axel pidió "una shape más cercana al venado".
        {tipo: 'dibujo', puntos: [[0.122, 0.4849], [0.078, 0.4948], [0.02, 0.5022], [-0.061, 0.5073], [-0.17, 0.5099], [-0.282, 0.5095], [-0.245, 0.5142], [-0.184, 0.5185], [-0.082, 0.5185], [-0.034, 0.5297], [-0.017, 0.5241], [0.099, 0.5103], [0.122, 0.5047], [0.146, 0.5103], [0.146, 0.5164], [0.126, 0.5232], [0.075, 0.5314], [0.0, 0.5374], [-0.112, 0.5404], [-0.112, 0.5456], [-0.126, 0.5482], [-0.119, 0.5534], [-0.061, 0.5555], [-0.017, 0.5602], [-0.136, 0.5676], [-0.248, 0.5826], [-0.248, 0.5921], [-0.221, 0.5972], [-0.221, 0.6059], [-0.17, 0.6132], [-0.18, 0.6059], [-0.194, 0.6041], [-0.194, 0.5998], [-0.177, 0.5985], [-0.15, 0.6089], [-0.095, 0.6106], [-0.058, 0.6145], [-0.054, 0.6175], [-0.017, 0.6136], [-0.092, 0.605], [-0.082, 0.6011], [-0.054, 0.6028], [-0.017, 0.6024], [-0.051, 0.5981], [-0.054, 0.5951], [-0.082, 0.5951], [-0.105, 0.5921], [-0.102, 0.5891], [-0.122, 0.5917], [-0.139, 0.5904], [-0.139, 0.5792], [-0.109, 0.5744], [-0.099, 0.5757], [-0.112, 0.5783], [-0.105, 0.5835], [-0.075, 0.5891], [-0.071, 0.5783], [-0.024, 0.5688], [0.041, 0.5633], [0.065, 0.5663], [0.037, 0.5775], [0.061, 0.5891], [0.071, 0.5886], [0.065, 0.5818], [0.078, 0.5757], [0.116, 0.571], [0.15, 0.571], [0.207, 0.5818], [0.207, 0.5878], [0.231, 0.596], [0.262, 0.5929], [0.255, 0.5826], [0.241, 0.5809], [0.252, 0.577], [0.299, 0.5796], [0.323, 0.5835], [0.35, 0.5921], [0.354, 0.5985], [0.378, 0.5981], [0.371, 0.5861], [0.381, 0.5848], [0.398, 0.5869], [0.418, 0.5904], [0.418, 0.6007], [0.405, 0.6041], [0.34, 0.6089], [0.279, 0.6089], [0.241, 0.6119], [0.286, 0.6157], [0.333, 0.6132], [0.364, 0.6145], [0.333, 0.6183], [0.296, 0.6179], [0.327, 0.6244], [0.391, 0.6188], [0.442, 0.608], [0.452, 0.6093], [0.442, 0.6244], [0.473, 0.6188], [0.486, 0.6093], [0.459, 0.5955], [0.469, 0.5942], [0.5, 0.5955], [0.473, 0.5869], [0.401, 0.577], [0.293, 0.5693], [0.269, 0.5697], [0.323, 0.574], [0.313, 0.577], [0.224, 0.5744], [0.218, 0.5787], [0.18, 0.5714], [0.187, 0.5688], [0.197, 0.5676], [0.211, 0.5693], [0.252, 0.5693], [0.255, 0.568], [0.163, 0.565], [0.133, 0.5594], [0.143, 0.5572], [0.197, 0.5607], [0.265, 0.5607], [0.269, 0.5559], [0.211, 0.5486], [0.163, 0.5486], [0.153, 0.5473], [0.214, 0.5258], [0.214, 0.506], [0.18, 0.4948]]}
      ]
    },
    casa_noble: {
      name: 'Casa Noble', asp: 4.1, yFull: 0.73, base: [0.031, 0.035], pourable: true,
      // La de Casa Noble (foto del Reposado). 1940 px de alto por 473 de
      // ancho maximo, desajuste de area 0.55 %. Hombros biselados, cuello
      // angosto y la bola del tapon.
      //
      // yFull .73 no es a ojo: es donde empieza el liquido naranja en la
      // foto, fila por fila, justo donde terminan los hombros. Por la
      // categoria caia en la de vodka, que tiene el hombro mas alto.
      p: [[0,0.828], [0.0156,0.8789], [0.0469,0.9148], [0.0781,0.9447], [0.1094,0.9703], [0.1406,0.9746], [0.1719,0.9762], [0.2031,0.9789], [0.2344,0.9792], [0.2656,0.9823], [0.2969,0.9831], [0.3281,0.9845], [0.3594,0.9869], [0.3906,0.9875], [0.4219,0.9905], [0.4531,0.9915], [0.4844,0.9938], [0.5156,0.9958], [0.5469,0.9965], [0.5781,0.9995], [0.6094,1], [0.6406,0.9884], [0.6719,0.9424], [0.7031,0.807], [0.7344,0.4777], [0.7656,0.4017], [0.7969,0.4017], [0.8281,0.4017], [0.8594,0.4116], [0.8906,0.5185], [0.9219,0.5354], [0.9531,0.5203], [0.9844,0.3283], [1,0.0747]],
      // Las marcas (tanda 3, 2026-11-23, medidas sobre la foto con tools/marcas):
      // la etiqueta del cuello con el sello del centro, los dos sellos de los
      // lados y REPOSADO; el medallón de metal del hombro; las dos etiquetas
      // de borde roto con CASA NOBLE, TEQUILA, REPOSADO, la línea de 750ml /
      // 100% AGAVE AZUL / 40% y MAESTRO TEQUILERO. No van: la firma, el corcho
      // y el tapón de vidrio, y la raya fina bajo TEQUILA.
      marcas: [
        {tipo: 'etiqueta', y: [0.756, 0.846], ancho: 1, renglones: []},
        {tipo: 'sello', y: 0.814, r: 0.029, renglones: []},
        {tipo: 'sello', y: 0.816, r: 0.0195, renglones: [], x: -0.7},
        {tipo: 'sello', y: 0.816, r: 0.0195, renglones: [], x: 0.7},
        {tipo: 'texto', y: [0.771, 0.78], ancho: 0.62, renglones: [{g: 0.009, largo: 1, palabras: [8]}]},
        {tipo: 'sello', y: 0.56, r: 0.054, renglones: []},
        {tipo: 'etiqueta', y: [0.186, 0.289], ancho: 0.76, renglones: [], forma: 'roto'},
        {tipo: 'etiqueta', y: [0.121, 0.167], ancho: 0.76, renglones: [], forma: 'roto'},
        {tipo: 'texto', y: [0.253, 0.275], ancho: 0.64, renglones: [{g: 0.022, largo: 1, palabras: [4, 5]}]},
        {tipo: 'texto', y: [0.239, 0.246], ancho: 0.19, renglones: [{g: 0.007, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.208, 0.215], ancho: 0.23, renglones: [{g: 0.007, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.197, 0.207], ancho: 0.69, renglones: [{g: 0.007, largo: 1, palabras: [5, 4, 5, 4, 3, 4, 4]}]},
        {tipo: 'texto', y: [0.129, 0.134], ancho: 0.26, renglones: [{g: 0.005, largo: 1, palabras: [7, 9]}]}
      ]
    },
    drambuie: {
      name: 'Drambuie', asp: 2.44, yFull: 0.72, pourable: true,
      // La de Drambuie. 500 px de alto por 205 de ancho maximo, desajuste
      // de area 0.46 %. Baja y ancha, hombro largo y redondo del 58 % al
      // 73 %, cuello con la capsula. Por la categoria caia en liqueur_slim,
      // que es esbelta: la mitad de ancha para la misma altura. yFull
      // .72: cubre el hombro.
      p: [[0,0.7935], [0.0156,0.8405], [0.0469,0.8872], [0.0781,0.9011], [0.1094,0.9122], [0.1406,0.9213], [0.1719,0.9296], [0.2031,0.9387], [0.2344,0.9447], [0.2656,0.9518], [0.2969,0.9607], [0.3281,0.9662], [0.3594,0.9716], [0.3906,0.9798], [0.4219,0.9826], [0.4531,0.9902], [0.4844,0.9902], [0.5156,0.9951], [0.5469,1], [0.5781,0.9936], [0.6094,0.945], [0.6406,0.8439], [0.6719,0.6793], [0.7031,0.4667], [0.7344,0.3756], [0.7656,0.3629], [0.7969,0.3503], [0.8281,0.3393], [0.8594,0.347], [0.8906,0.3561], [0.9219,0.3828], [0.9531,0.428], [0.9844,0.415], [1,0.348]],
      // Las marcas (tanda 5, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la banda blanca con su medallón redondo arriba, calcada, con DRAMBUIE; el
      // pergamino de debajo, más angosto que la botella, con sus cuatro esquinas
      // medidas sobre el calco (es un rectángulo; calcado, se le pegaba un pico de
      // la banda), con THE ISLE of SKYE, LIQUEUR, AGED SCOTCH WHISKY, HEATHER HONEY
      // y HERBS & SPICES; y la banda roja del cuello, que ENVUELVE, con SINCE 1745.
      // No van: SINCE 1745 y A UNIQUE BLEND OF del pergamino, las líneas de abajo
      // (letra chica), el enrejado de letras de la banda del cuello (adorno) ni la
      // tapa gris.
      marcas: [
        // La banda blanca con su medallón redondo arriba, calcada.
        {tipo: 'dibujo', puntos: [[0.775, 0.3216], [0.76, 0.3226], [0.77, 0.3667], [0.725, 0.3758], [0.382, 0.3758], [0.225, 0.3477], [0.059, 0.3377], [-0.118, 0.3437], [-0.216, 0.3537], [-0.314, 0.3737], [-0.471, 0.3758], [-0.676, 0.3758], [-0.711, 0.3707], [-0.711, 0.3226], [-0.725, 0.3216], [-0.74, 0.3667], [-0.765, 0.3737], [-0.809, 0.3768], [-0.828, 0.4609], [-0.814, 0.4639], [-0.324, 0.4639], [-0.206, 0.486], [-0.02, 0.5], [0.069, 0.5], [0.216, 0.492], [0.382, 0.4639], [0.853, 0.4639], [0.848, 0.3788], [0.779, 0.3667]]},
        // El pergamino de debajo: un rectángulo (su borde de arriba queda
        // bajo la banda), con sus cuatro esquinas medidas sobre el calco:
        // calcado, se le pegaba un pico de la banda y el borde salía ondulado.
        {tipo: 'dibujo', puntos: [[-0.706, 0.114], [0.752, 0.114], [0.752, 0.372], [-0.706, 0.372]]},
        // La banda roja del cuello ENVUELVE, de 0.756 a 0.862.
        {tipo: 'dibujo', puntos: [[-1.15, 0.756], [1.15, 0.756], [1.15, 0.862], [-1.15, 0.862]]},
        {tipo: 'texto', y: [0.395, 0.435], ancho: 0.755, x: 0.03, renglones: [{g: 0.04, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.285, 0.302], ancho: 0.574, x: 0.037, renglones: [{g: 0.017, largo: 1, palabras: [3, 4, 2, 4]}]},
        {tipo: 'texto', y: [0.258, 0.275], ancho: 0.318, x: 0.037, renglones: [{g: 0.017, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.212, 0.226], ancho: 0.476, x: 0.035, renglones: [{g: 0.014, largo: 1, palabras: [4, 6, 6]}]},
        {tipo: 'texto', y: [0.195, 0.209], ancho: 0.356, x: 0.031, renglones: [{g: 0.014, largo: 1, palabras: [7, 5]}]},
        {tipo: 'texto', y: [0.177, 0.191], ancho: 0.398, renglones: [{g: 0.014, largo: 1, palabras: [5, 1, 6]}]},
        {tipo: 'texto', y: [0.771, 0.784], ancho: 0.572, x: 0.241, renglones: [{g: 0.013, largo: 1, palabras: [5, 4]}]}
      ],
    },
    fireball: {
      name: 'Fireball', asp: 3.06, yFull: 0.75, pourable: true,
      // La de Fireball. Medida de una foto con fondo transparente, 521 px
      // de alto por 170 de ancho maximo. Desajuste de area 0.71 %. La foto
      // parece la botella de plastico; si la de 750 ml de vidrio resulta
      // ser otra, la regla por nombre se acota a la que es.
      //
      // Recta de base a hombro, hombro del 64 % al 77 %, cuello largo. En
      // la foto el liquido sube casi hasta la tapa, pero la etiqueta del
      // cuello tapa donde acaba: yFull .75 sigue el criterio de botanist,
      // que cubra el hombro.
      p: [[0,0.3961], [0.0156,0.7938], [0.0469,0.9776], [0.0781,0.993], [0.1094,0.9941], [0.1406,0.9941], [0.1719,0.9941], [0.2031,0.9941], [0.2344,0.9956], [0.2656,1], [0.2969,1], [0.3281,1], [0.3594,1], [0.3906,1], [0.4219,1], [0.4531,1], [0.4844,1], [0.5156,1], [0.5469,1], [0.5781,1], [0.6094,1], [0.6406,0.9958], [0.6719,0.9419], [0.7031,0.8114], [0.7344,0.5632], [0.7656,0.399], [0.7969,0.3621], [0.8281,0.354], [0.8594,0.3529], [0.8906,0.3429], [0.9219,0.3312], [0.9531,0.3239], [0.9844,0.3151], [1,0.2765]],
      // Las marcas (Axel, 2026-11-22, tanda 1, estilo A2·7, corregidas sobre
      // la lámina): la etiqueta del cuello, la grande de borde quemado, FIREBALL en arco simétrico (no inclinado) y "Cinnamon Whisky".
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'etiqueta', y: [0.8, 0.87], ancho: 0.8, renglones: []},
        {tipo: 'etiqueta', y: [0.17, 0.59], ancho: 0.92, forma: 'roto', renglones: []},
        {tipo: 'texto', y: [0.43, 0.54], ancho: 0.85, arco: 0.2, renglones: [{g: 0.055, largo: 0.85, palabras: [8]}]},
        {tipo: 'texto', y: [0.22, 0.26], ancho: 0.75, renglones: [{g: 0.02, largo: 0.7, palabras: [8, 6]}]}
      ]
    },
    monkey_shoulder: {
      name: 'Monkey Shoulder', asp: 2.56, yFull: 0.65, pourable: true,
      // La de Monkey Shoulder. 1082 px de alto por 422 de ancho maximo,
      // desajuste de area 0.85 %. Medida con la mitad IZQUIERDA reflejada:
      // los monos de metal van en el hombro derecho y podian ensanchar la
      // silueta. Al final apenas la cambian (0.83 % con las dos mitades).
      //
      // Baja y ancha, hombro del 52 % al 66 %. yFull .65 medida viendo el
      // liquido en la foto: empieza al 64 %, encima hay vidrio vacio y la
      // capsula gris.
      p: [[0,0.1643], [0.0156,0.7979], [0.0469,0.9996], [0.0781,0.9898], [0.1094,0.9858], [0.1406,0.9858], [0.1719,0.9858], [0.2031,0.9858], [0.2344,0.9858], [0.2656,0.9858], [0.2969,0.9858], [0.3281,0.9858], [0.3594,0.9858], [0.3906,0.9858], [0.4219,0.9836], [0.4531,0.9837], [0.4844,1], [0.5156,0.9919], [0.5469,0.9455], [0.5781,0.8578], [0.6094,0.706], [0.6406,0.4474], [0.6719,0.356], [0.7031,0.3577], [0.7344,0.3791], [0.7656,0.3791], [0.7969,0.3791], [0.8281,0.3739], [0.8594,0.3421], [0.8906,0.3606], [0.9219,0.3649], [0.9531,0.3649], [0.9844,0.3544], [1,0.2622]],
      // Las marcas (tanda 3, 2026-11-23, medidas sobre la foto con tools/marcas):
      // el borde de la cápsula impresa con THE ORIGINAL; la etiqueta de arriba
      // con MONKEY, SHOULDER, BLENDED MALT SCOTCH WHISKY y el renglón BATCH 27
      // / THE ORIGINAL; la de abajo con sus dos bloques de tres renglones. No
      // van: los tres monos de metal del hombro (un adorno), los monos
      // dibujados de la etiqueta de abajo, la firma y SELECTED BY OUR MALT
      // MASTER, las rayas punteadas y las líneas de 750ml / 43%.
      marcas: [
        {tipo: 'etiqueta', y: [0.713, 0.99], ancho: 1, renglones: []},
        {tipo: 'texto', y: [0.907, 0.918], ancho: 0.54, renglones: [{g: 0.011, largo: 1, palabras: [3, 8]}]},
        {tipo: 'etiqueta', y: [0.244, 0.443], ancho: 0.92, renglones: []},
        {tipo: 'etiqueta', y: [0.107, 0.213], ancho: 0.92, renglones: []},
        {tipo: 'texto', y: [0.376, 0.421], ancho: 0.65, renglones: [{g: 0.045, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.325, 0.371], ancho: 0.72, renglones: [{g: 0.045, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.301, 0.315], ancho: 0.79, renglones: [{g: 0.014, largo: 1, palabras: [7, 4, 6, 6]}]},
        {tipo: 'texto', y: [0.262, 0.28], ancho: 0.55, renglones: [{g: 0.018, largo: 1, palabras: [5, 2, 3, 8]}], x: -0.2},
        {tipo: 'texto', y: [0.192, 0.2], ancho: 0.28, renglones: [{g: 0.007, largo: 1, palabras: [6, 8, 2, 7, 2, 5]}], x: -0.61},
        {tipo: 'texto', y: [0.18, 0.189], ancho: 0.28, renglones: [{g: 0.008, largo: 1, palabras: [7, 2, 9, 6, 6, 4]}], x: -0.61},
        {tipo: 'texto', y: [0.169, 0.177], ancho: 0.28, renglones: [{g: 0.008, largo: 1, palabras: [9, 4, 7, 9]}], x: -0.61},
        {tipo: 'texto', y: [0.192, 0.2], ancho: 0.29, renglones: [{g: 0.007, largo: 1, palabras: [5, 6, 3, 7, 3, 8]}], x: 0.62},
        {tipo: 'texto', y: [0.18, 0.189], ancho: 0.29, renglones: [{g: 0.008, largo: 1, palabras: [5, 2, 4, 6, 2, 2, 6, 3]}], x: 0.62},
        {tipo: 'texto', y: [0.169, 0.177], ancho: 0.29, renglones: [{g: 0.008, largo: 1, palabras: [3, 8, 6, 2, 5, 5]}], x: 0.62}
      ]
    },
    oban: {
      name: 'Oban', asp: 3.95, yFull: 0.71, pourable: true,
      // La de Oban (foto del 14). 1162 px de alto por 294 de ancho maximo,
      // desajuste de area 0.76 %. Alta, hombro corto del 57 % al 67 % y
      // cuello largo. yFull .71 medida viendo el liquido en la foto: ya
      // dentro del cuello.
      p: [[0,0.3322], [0.0156,0.7867], [0.0469,0.9356], [0.0781,0.9382], [0.1094,0.942], [0.1406,0.9451], [0.1719,0.9495], [0.2031,0.9524], [0.2344,0.9548], [0.2656,0.9592], [0.2969,0.9643], [0.3281,0.9685], [0.3594,0.9728], [0.3906,0.9755], [0.4219,0.9796], [0.4531,0.9827], [0.4844,0.9874], [0.5156,0.9929], [0.5469,0.998], [0.5781,0.9828], [0.6094,0.8898], [0.6406,0.6767], [0.6719,0.4757], [0.7031,0.4387], [0.7344,0.4351], [0.7656,0.4327], [0.7969,0.4219], [0.8281,0.3875], [0.8594,0.366], [0.8906,0.3461], [0.9219,0.3593], [0.9531,0.3612], [0.9844,0.3624], [1,0.2551]],
      // Las marcas (tanda 4, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la etiqueta del cuello (el óvalo y sus alas) y la grande del cuerpo, con
      // su contorno; OBAN, y los tres renglones de abajo (WEST HIGHLAND, SINGLE
      // MALT, SCOTCH WHISKY); en el cuello, OBAN y 1794. No van: los párrafos de
      // letra chica de la etiqueta y de sus lados, el 14 y las gaviotas (impresos
      // muy tenues, casi del color del papel) y 'Little Bay of Caves'.
      marcas: [
        {tipo: 'dibujo', puntos: [[0.061, 0.7526], [0.051, 0.753], [0.078, 0.759], [0.041, 0.7638], [0.014, 0.7629], [-0.054, 0.7655], [-0.099, 0.7599], [-0.058, 0.7539], [-0.102, 0.756], [-0.163, 0.7698], [-0.235, 0.7719], [-0.207, 0.7797], [-0.231, 0.7827], [-0.395, 0.7818], [-0.435, 0.7801], [-0.446, 0.7771], [-0.459, 0.7771], [-0.452, 0.7883], [-0.439, 0.7909], [-0.446, 0.7926], [-0.425, 0.7986], [-0.418, 0.8072], [-0.408, 0.8085], [-0.391, 0.8064], [-0.418, 0.8021], [-0.395, 0.7982], [-0.367, 0.7991], [-0.33, 0.8046], [-0.34, 0.8068], [-0.371, 0.8072], [-0.357, 0.8107], [-0.367, 0.8137], [-0.395, 0.8137], [-0.412, 0.8098], [-0.391, 0.8193], [-0.398, 0.8219], [-0.34, 0.8154], [-0.31, 0.8184], [-0.337, 0.8219], [-0.323, 0.8244], [-0.337, 0.8287], [-0.289, 0.8348], [-0.313, 0.8378], [-0.347, 0.8369], [-0.371, 0.8348], [-0.381, 0.8292], [-0.391, 0.833], [-0.364, 0.8382], [-0.378, 0.8425], [-0.313, 0.8472], [-0.224, 0.8481], [-0.197, 0.8498], [-0.167, 0.8563], [-0.109, 0.8636], [-0.014, 0.8688], [0.041, 0.8688], [0.122, 0.8645], [0.238, 0.849], [0.361, 0.8481], [0.378, 0.846], [0.364, 0.8425], [0.384, 0.8382], [0.378, 0.827], [0.398, 0.8236], [0.391, 0.8107], [0.412, 0.8064], [0.398, 0.8029], [0.418, 0.7978], [0.405, 0.7952], [0.415, 0.781], [0.388, 0.7801], [0.361, 0.7818], [0.333, 0.7784], [0.313, 0.781], [0.231, 0.781], [0.126, 0.7582]]},
        {tipo: 'dibujo', puntos: [[-0.939, 0.1287], [-0.942, 0.1472], [-0.912, 0.1519], [-0.881, 0.1532], [-0.888, 0.1575], [-0.874, 0.1601], [-0.895, 0.1644], [-0.888, 0.1695], [-0.912, 0.1717], [-0.949, 0.1695], [-0.949, 0.1885], [-0.905, 0.1898], [-0.888, 0.1928], [-0.908, 0.1971], [-0.874, 0.2031], [-0.901, 0.2083], [-0.881, 0.2117], [-0.895, 0.216], [-0.867, 0.2203], [-0.895, 0.2255], [-0.881, 0.2289], [-0.915, 0.2341], [-0.915, 0.2375], [-0.956, 0.2401], [-0.956, 0.2633], [-0.918, 0.2646], [-0.901, 0.2702], [-0.915, 0.2737], [-0.895, 0.2771], [-0.908, 0.2917], [-0.895, 0.2969], [-0.918, 0.3042], [-0.932, 0.3051], [-0.963, 0.3021], [-0.963, 0.3158], [-0.918, 0.3154], [-0.888, 0.3219], [-0.929, 0.327], [-0.895, 0.333], [-0.908, 0.3391], [-0.939, 0.3447], [-0.969, 0.3451], [-0.969, 0.3769], [-0.946, 0.3774], [-0.901, 0.3847], [-0.929, 0.395], [-0.915, 0.3976], [-0.929, 0.4036], [-0.915, 0.4114], [-0.929, 0.4139], [-0.901, 0.4269], [-0.929, 0.4355], [-0.922, 0.4389], [-0.949, 0.4423], [-0.915, 0.4492], [-0.949, 0.4587], [-0.949, 0.4639], [-0.922, 0.4682], [-0.935, 0.4742], [-0.956, 0.4759], [-0.929, 0.4811], [-0.963, 0.4871], [-0.735, 0.4849], [0.721, 0.4849], [0.959, 0.4867], [0.935, 0.4828], [0.929, 0.4742], [0.949, 0.4699], [0.935, 0.4656], [0.949, 0.4587], [0.929, 0.4501], [0.942, 0.4458], [0.929, 0.4406], [0.929, 0.4312], [0.942, 0.4286], [0.929, 0.4225], [0.942, 0.42], [0.922, 0.4165], [0.929, 0.4071], [0.946, 0.404], [0.969, 0.4036], [0.969, 0.383], [0.949, 0.3812], [0.935, 0.3744], [0.969, 0.3701], [0.949, 0.3666], [0.963, 0.364], [0.963, 0.327], [0.929, 0.3253], [0.915, 0.3201], [0.956, 0.3124], [0.956, 0.2892], [0.915, 0.2831], [0.915, 0.278], [0.949, 0.2737], [0.949, 0.2685], [0.922, 0.2651], [0.949, 0.2616], [0.949, 0.2358], [0.908, 0.2306], [0.929, 0.2229], [0.949, 0.2212], [0.929, 0.2177], [0.942, 0.2151], [0.942, 0.1824], [0.908, 0.1781], [0.935, 0.173], [0.895, 0.1609], [0.901, 0.1558], [0.935, 0.1532], [0.935, 0.1463], [0.891, 0.1424], [0.782, 0.139], [0.395, 0.1347], [-0.435, 0.1355], [-0.605, 0.1373], [-0.905, 0.1441], [-0.935, 0.1403]]},
        {tipo: 'texto', y: [0.37, 0.393], ancho: 0.493, renglones: [{g: 0.023, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.22, 0.225], ancho: 0.346, renglones: [{g: 0.005, largo: 1, palabras: [4, 8]}]},
        {tipo: 'texto', y: [0.207, 0.215], ancho: 0.304, renglones: [{g: 0.008, largo: 1, palabras: [6, 4]}]},
        {tipo: 'texto', y: [0.193, 0.201], ancho: 0.42, renglones: [{g: 0.008, largo: 1, palabras: [6, 6]}]},
        {tipo: 'texto', y: [0.813, 0.822], ancho: 0.432, renglones: [{g: 0.009, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.799, 0.811], ancho: 0.27, renglones: [{g: 0.012, largo: 1, palabras: [4]}]}
      ],
    },
    boulard: {
      name: 'Boulard', asp: 3.71, yFull: 0.73, pourable: true,
      // La de Boulard VSOP. 1038 px de alto por 280 de ancho maximo,
      // desajuste de area 0.98 %. Hombro bajo, del 44 % al 58 %, y un
      // cuello muy largo. yFull .73 medida viendo el liquido en la foto:
      // llega bien arriba del cuello, que es estrecho y pesa poco en el
      // volumen.
      p: [[0,0.3536], [0.0156,0.7273], [0.0469,0.8866], [0.0781,0.8957], [0.1094,0.9056], [0.1406,0.9144], [0.1719,0.9262], [0.2031,0.9362], [0.2344,0.945], [0.2656,0.9549], [0.2969,0.965], [0.3281,0.9756], [0.3594,0.9868], [0.3906,0.9959], [0.4219,1], [0.4531,0.985], [0.4844,0.8843], [0.5156,0.6271], [0.5469,0.5029], [0.5781,0.442], [0.6094,0.4042], [0.6406,0.3845], [0.6719,0.3642], [0.7031,0.3404], [0.7344,0.3357], [0.7656,0.3281], [0.7969,0.3154], [0.8281,0.3083], [0.8594,0.3073], [0.8906,0.3421], [0.9219,0.3698], [0.9531,0.3435], [0.9844,0.3068], [1,0.1631]],
      // Las marcas (tanda 4, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la etiqueta naranja con su panel blanco y su marco dorado, y la cinta
      // V.S.O.P. del cuello, inclinada, con su contorno. La banda oscura del retrato
      // es un rectángulo (lo es); el sello redondo del cuello, blanco sobre vidrio
      // blanco, no se pudo calcar y va como óvalo medido en la rejilla, medio fuera
      // de la silueta porque rodea el cuello. Los renglones: Boulard, Calvados,
      // Pays d'Auge, V.S.O.P., L'excellence depuis 1825 y el V.S.O.P. de la cinta
      // (44°). No van: la letra chica (Appellation…, Produit de France) ni el
      // manzano.
      marcas: [
        {tipo: 'dibujo', puntos: [[0.713, 0.0457], [-0.717, 0.0462], [-0.717, 0.051], [-0.631, 0.0635], [-0.645, 0.0674], [-0.613, 0.0679], [-0.595, 0.0712], [-0.588, 0.0818], [-0.588, 0.1049], [-0.609, 0.127], [-0.602, 0.1684], [-0.624, 0.2156], [-0.649, 0.3768], [-0.591, 0.373], [-0.538, 0.3725], [-0.538, 0.3311], [-0.552, 0.3282], [-0.538, 0.2772], [-0.552, 0.2772], [-0.552, 0.2868], [-0.591, 0.2883], [-0.609, 0.2849], [-0.609, 0.2666], [-0.591, 0.2632], [-0.552, 0.2628], [-0.538, 0.256], [-0.552, 0.2464], [-0.505, 0.2382], [-0.459, 0.2454], [-0.473, 0.2483], [-0.473, 0.3754], [-0.434, 0.3758], [-0.401, 0.3802], [-0.462, 0.3864], [-0.384, 0.3855], [-0.348, 0.3797], [-0.312, 0.3845], [-0.276, 0.3845], [-0.233, 0.3778], [-0.204, 0.3778], [-0.176, 0.3816], [-0.125, 0.3739], [0.226, 0.3739], [0.258, 0.3782], [0.247, 0.3826], [0.434, 0.3864], [0.444, 0.3802], [0.473, 0.3773], [0.466, 0.3176], [0.505, 0.3123], [0.538, 0.3167], [0.538, 0.3744], [0.57, 0.3768], [0.638, 0.3754], [0.573, 0.0693], [0.609, 0.0635], [0.616, 0.0577]]},
        {tipo: 'dibujo', puntos: [[-0.391, 0.6405], [-0.394, 0.6439], [-0.366, 0.6497], [-0.38, 0.6526], [-0.38, 0.6728], [-0.366, 0.6747], [-0.366, 0.6805], [-0.323, 0.6978], [-0.258, 0.7064], [-0.262, 0.7098], [0.018, 0.7377], [0.05, 0.7209], [0.122, 0.7074], [0.108, 0.7045], [0.125, 0.7021], [0.14, 0.704], [0.151, 0.7026], [0.004, 0.6867], [-0.111, 0.6771], [-0.269, 0.6578], [-0.29, 0.6588], [-0.319, 0.655], [-0.326, 0.6559], [-0.344, 0.6535], [-0.33, 0.6516], [-0.38, 0.6449]]},
        {tipo: 'etiqueta', y: [0.107, 0.136], ancho: 0.627, renglones: []},
        {tipo: 'etiqueta', y: [0.699, 0.779], ancho: 0.89, x: 0.92, forma: 'ovalo', renglones: []},
        {tipo: 'texto', y: [0.685, 0.698], ancho: 0.6, x: -0.45, rot: 44, renglones: [{g: 0.014, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.333, 0.357], ancho: 0.409, renglones: [{g: 0.024, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.311, 0.323], ancho: 0.247, renglones: [{g: 0.012, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.296, 0.309], ancho: 0.311, renglones: [{g: 0.013, largo: 1, palabras: [4, 6]}]},
        {tipo: 'texto', y: [0.193, 0.216], ancho: 0.289, renglones: [{g: 0.023, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.144, 0.16], ancho: 0.371, renglones: [{g: 0.016, largo: 1, palabras: [11, 6, 4]}]}
      ],
    },
    red_label: {
      name: "Red Label", asp: 3.99, yFull: 0.76, pourable: true,
      // La de Johnnie Walker Red Label. 543 px de alto por 136 de ancho
      // maximo, desajuste de area 0.45 %. La botella real es cuadrada; la
      // silueta, de revolucion, la trata como redonda, que es una
      // constante y no cambia el nivel relativo. Recta, hombro del 70 % al
      // 83 %, cuello corto. yFull .76 medida viendo el liquido en la foto,
      // a mitad del hombro: encima, cuello vacio y la tapa dorada.
      p: [[0,0.8015], [0.0156,0.9416], [0.0469,0.9987], [0.0781,1], [0.1094,1], [0.1406,1], [0.1719,1], [0.2031,1], [0.2344,1], [0.2656,1], [0.2969,1], [0.3281,1], [0.3594,1], [0.3906,1], [0.4219,1], [0.4531,1], [0.4844,1], [0.5156,1], [0.5469,1], [0.5781,1], [0.6094,1], [0.6406,1], [0.6719,1], [0.7031,0.9516], [0.7344,0.7971], [0.7656,0.6116], [0.7969,0.471], [0.8281,0.3936], [0.8594,0.3663], [0.8906,0.404], [0.9219,0.4079], [0.9531,0.4005], [0.9844,0.369], [1,0.1838]],
      // Las marcas (Axel, 2026-11-22, tanda 1, estilo A2·7, corregidas sobre
      // la lámina): el escudo, la banda roja a 19° (medida en la foto por sus píxeles rojos: sube 19°, centrada al 47.7 % y de 16 % de grueso) que cruza la botella de lado a lado (la recorta la silueta), con sus cuatro renglones a las alturas medidas, y la etiqueta de abajo.
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'sello', y: 0.63, r: 0.04, renglones: []},
        {tipo: 'etiqueta', y: [0.396, 0.558], ancho: 1.8, rot: 19, renglones: []},
        {tipo: 'texto', y: [0.3975, 0.5535], ancho: 1.0, rot: 19, renglones: [{g: 0.014, largo: 0.62, palabras: [7, 6]}, {g: 0.027, largo: 0.85, palabras: [3, 5]}, {g: 0.009, largo: 0.78, palabras: [7, 6, 6]}, {g: 0.02, largo: 0.82, palabras: [4, 6, 1, 4]}]},
        {tipo: 'etiqueta', y: [0.083, 0.133], ancho: 0.6, renglones: [{g: 0.012, largo: 0.8, palabras: [11, 4]}]}
      ]
    },
    dads_hat: {
      name: "Dad's Hat", asp: 3.18, yFull: 0.72, base: [0.043, 0.016], pourable: true,
      // La de Dad's Hat. 670 px de alto por 211 de ancho maximo, desajuste
      // de area 0.58 %. Recta, hombro corto del 64 % al 73 %, cuello recto.
      // yFull .72 medida viendo el liquido en la foto, justo arriba del
      // hombro.
      p: [[0,0.5513], [0.0156,0.8775], [0.0469,0.9941], [0.0781,0.9932], [0.1094,0.9953], [0.1406,0.9953], [0.1719,0.9986], [0.2031,0.9989], [0.2344,0.9998], [0.2656,1], [0.2969,1], [0.3281,1], [0.3594,1], [0.3906,1], [0.4219,1], [0.4531,1], [0.4844,1], [0.5156,1], [0.5469,0.9968], [0.5781,0.9953], [0.6094,0.9935], [0.6406,0.9562], [0.6719,0.8559], [0.7031,0.6427], [0.7344,0.3963], [0.7656,0.3791], [0.7969,0.3791], [0.8281,0.3791], [0.8594,0.3782], [0.8906,0.3956], [0.9219,0.4076], [0.9531,0.4076], [0.9844,0.4059], [1,0.3744]],
      // Las marcas (tanda 4, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la etiqueta entera (la oscura con la clave de arriba), el panel claro con su
      // borde rojo, la cinta roja y el sello de 90 PROOF, y el sombrero (un dibujo
      // grande), con su contorno. Los renglones: Monongahela, MASH, Dad's Hat,
      // PENNSYLVANIA, RYE WHISKEY, CLASSIC SMALL BATCH, PENNSYLVANIA RYE WHISKEY,
      // 45% ALC/VOL, 750 MILLILITERS, 90, PROOF y los dos de la destilería. No van:
      // las espigas y las rayas decorativas.
      marcas: [
        {tipo: 'dibujo', puntos: [[0.838, 0.1502], [-0.895, 0.1502], [-0.929, 0.1584], [-0.929, 0.5426], [-0.571, 0.5419], [-0.505, 0.5448], [-0.471, 0.5531], [-0.51, 0.5815], [-0.495, 0.5927], [0.524, 0.5927], [0.538, 0.5859], [0.5, 0.5546], [0.533, 0.5463], [0.667, 0.5433], [0.929, 0.5456], [0.929, 0.1614], [0.876, 0.1592]]},
        {tipo: 'dibujo', puntos: [[0.229, 0.2055], [-0.19, 0.2055], [-0.248, 0.2175], [-0.771, 0.219], [-0.852, 0.2287], [-0.881, 0.2556], [-0.867, 0.2623], [-0.819, 0.2593], [-0.79, 0.2623], [-0.743, 0.2534], [-0.648, 0.2534], [-0.605, 0.2601], [-0.643, 0.2735], [-0.662, 0.3064], [-0.7, 0.3259], [-0.881, 0.5411], [-0.486, 0.5433], [-0.462, 0.5516], [-0.51, 0.5815], [-0.495, 0.5927], [0.524, 0.5927], [0.538, 0.5859], [0.5, 0.5575], [0.524, 0.5448], [0.9, 0.5426], [0.852, 0.4634], [0.748, 0.3572], [0.757, 0.3498], [0.71, 0.3184], [0.681, 0.2706], [0.652, 0.2631], [0.686, 0.2564], [0.733, 0.2549], [0.79, 0.2578], [0.819, 0.2653], [0.848, 0.2623], [0.905, 0.2653], [0.89, 0.2332], [0.829, 0.222], [0.8, 0.2235], [0.733, 0.219], [0.295, 0.219]]},
        {tipo: 'dibujo', puntos: [[-0.333, 0.3206], [-0.362, 0.3206], [-0.381, 0.3251], [-0.419, 0.3266], [-0.443, 0.3303], [-0.443, 0.3363], [-0.381, 0.3445], [-0.262, 0.3528], [-0.252, 0.3707], [-0.233, 0.3752], [-0.243, 0.3886], [-0.219, 0.3924], [-0.076, 0.3969], [0.076, 0.3969], [0.324, 0.3879], [0.338, 0.3617], [0.381, 0.358], [0.476, 0.3565], [0.5, 0.3528], [0.49, 0.3468], [0.457, 0.3416], [0.39, 0.3371], [0.314, 0.3386], [0.219, 0.3341], [0.124, 0.3356], [0.048, 0.3311], [-0.086, 0.3326], [-0.229, 0.3266], [-0.295, 0.3266]]},
        {tipo: 'texto', y: [0.463, 0.523], ancho: 0.58, renglones: [{g: 0.06, largo: 1, palabras: [5, 3]}]},
        {tipo: 'texto', y: [0.433, 0.452], ancho: 0.65, renglones: [{g: 0.019, largo: 1, palabras: [12]}]},
        {tipo: 'texto', y: [0.408, 0.428], ancho: 0.6, renglones: [{g: 0.02, largo: 1, palabras: [3, 7]}]},
        {tipo: 'texto', y: [0.555, 0.57], ancho: 0.331, renglones: [{g: 0.015, largo: 1, palabras: [11]}]},
        {tipo: 'texto', y: [0.54, 0.552], ancho: 0.161, renglones: [{g: 0.012, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.302, 0.313], ancho: 0.32, renglones: [{g: 0.011, largo: 1, palabras: [7, 5, 5]}]},
        {tipo: 'texto', y: [0.288, 0.299], ancho: 0.41, renglones: [{g: 0.011, largo: 1, palabras: [12, 3, 7]}]},
        {tipo: 'texto', y: [0.228, 0.24], ancho: 0.2, x: -0.52, renglones: [{g: 0.012, largo: 1, palabras: [3, 7]}]},
        {tipo: 'texto', y: [0.228, 0.24], ancho: 0.23, x: 0.55, renglones: [{g: 0.012, largo: 1, palabras: [3, 11]}]},
        {tipo: 'texto', y: [0.235, 0.262], ancho: 0.1, renglones: [{g: 0.027, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.215, 0.222], ancho: 0.08, renglones: [{g: 0.007, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.186, 0.193], ancho: 0.36, renglones: [{g: 0.007, largo: 1, palabras: [9, 3, 7, 2]}]},
        {tipo: 'texto', y: [0.175, 0.183], ancho: 0.711, renglones: [{g: 0.008, largo: 1, palabras: [8, 6, 8, 3, 2, 7, 2, 3]}]}
      ],
    },
    cointreau: {
      name: "Cointreau", asp: 2.43, yFull: 0.72, pourable: true,
      // La de Cointreau (foto del litro). 990 px de alto por 408 de ancho
      // maximo, desajuste de area 0.76 %. Botella cuadrada, tratada como
      // redonda igual que Red Label. Baja y ancha, hombro del 58 % al 73 %.
      // Con el vidrio naranja y la tapa cobre el liquido no se distingue:
      // yFull .72 sigue el criterio de botanist, que cubra el hombro.
      p: [[0,0.2761], [0.0156,0.7793], [0.0469,0.9812], [0.0781,0.9995], [0.1094,1], [0.1406,0.9986], [0.1719,0.9951], [0.2031,0.9951], [0.2344,0.9951], [0.2656,0.9951], [0.2969,0.9949], [0.3281,0.9905], [0.3594,0.9945], [0.3906,0.9951], [0.4219,0.9951], [0.4531,0.9983], [0.4844,1], [0.5156,0.9973], [0.5469,0.9867], [0.5781,0.9774], [0.6094,0.9469], [0.6406,0.8748], [0.6719,0.7435], [0.7031,0.476], [0.7344,0.3511], [0.7656,0.3306], [0.7969,0.3183], [0.8281,0.3137], [0.8594,0.3109], [0.8906,0.3137], [0.9219,0.314], [0.9531,0.314], [0.9844,0.3065], [1,0.2386]],
      // Las marcas (tanda 2, 2026-11-22, medidas sobre la foto con tools/marcas):
      // el anillo de cobre del cuello con el nombre; el medallón de 1849 (un
      // óvalo); la etiqueta (papel del 7.7 al 52.8 %), la cinta de cobre con
      // COINTREAU, inclinada 11° (sus bordes, medidos de punta a punta sobre
      // la foto), MAISON COINTREAU, L'UNIQUE, los tres renglones de debajo y
      // LIQUEUR. La franja naranja del cuello, las naranjas y el 40 % / 1 L de
      // los lados no van.
      marcas: [
        {tipo: 'etiqueta', y: [0.816, 0.856], ancho: 1, renglones: []},
        {tipo: 'texto', y: [0.826, 0.844], ancho: 0.72, renglones: [{g: 0.015, largo: 1, palabras: [9]}]},
        {tipo: 'etiqueta', y: [0.648, 0.69], ancho: 0.4, forma: 'ovalo', renglones: []},
        {tipo: 'etiqueta', y: [0.077, 0.528], ancho: 0.58, renglones: []},
        {tipo: 'etiqueta', y: [0.398, 0.487], ancho: 0.58, rot: 11, renglones: []},
        {tipo: 'texto', y: [0.416, 0.469], ancho: 0.55, rot: 11, renglones: [{g: 0.052, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.289, 0.301], ancho: 0.32, renglones: [{g: 0.012, largo: 1, palabras: [6, 9]}]},
        {tipo: 'texto', y: [0.194, 0.21], ancho: 0.24, renglones: [{g: 0.016, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.163, 0.172], ancho: 0.2, renglones: [{g: 0.009, largo: 1, palabras: [8, 7]}]},
        {tipo: 'texto', y: [0.148, 0.158], ancho: 0.22, renglones: [{g: 0.009, largo: 1, palabras: [9, 9]}]},
        {tipo: 'texto', y: [0.134, 0.143], ancho: 0.2, renglones: [{g: 0.009, largo: 1, palabras: [6, 2, 6]}]},
        {tipo: 'texto', y: [0.093, 0.105], ancho: 0.17, renglones: [{g: 0.012, largo: 1, palabras: [7]}]}
      ]
    },
    balvenie: {
      name: "Balvenie", asp: 2.98, yFull: 0.72, pourable: true,
      // La de Balvenie (foto del DoubleWood 12). 978 px de alto por 328 de
      // ancho maximo, desajuste de area 0.90 %. Hombro del 56 % al 67 % y
      // cuello con un anillo. yFull .72 medida viendo el liquido en la
      // foto, debajo de la franja de vidrio vacio.
      p: [[0,0.2419], [0.0156,0.7696], [0.0469,0.997], [0.0781,0.9603], [0.1094,0.9374], [0.1406,0.9488], [0.1719,0.9512], [0.2031,0.9512], [0.2344,0.9565], [0.2656,0.963], [0.2969,0.9648], [0.3281,0.9748], [0.3594,0.9784], [0.3906,0.983], [0.4219,0.9878], [0.4531,0.988], [0.4844,0.9939], [0.5156,0.9939], [0.5469,0.9919], [0.5781,0.9532], [0.6094,0.8571], [0.6406,0.67], [0.6719,0.4596], [0.7031,0.4435], [0.7344,0.4818], [0.7656,0.485], [0.7969,0.4382], [0.8281,0.3701], [0.8594,0.3326], [0.8906,0.3313], [0.9219,0.3895], [0.9531,0.3751], [0.9844,0.3593], [1,0.2581]],
      // Las marcas (tanda 4, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la etiqueta grande con su contorno; SINGLE MALT SCOTCH WHISKY en arco, EST
      // 1892, Distilled at, THE BALVENIE, Distillery Banffshire, SCOTLAND,
      // DOUBLEWOOD, MATURED IN TWO DISTINCT CASKS, AGED 12 YEARS (el 12 aparte, más
      // alto), los tres renglones del párrafo, THE BALVENIE MALT MASTER y los tres
      // de la destilería. No van: la firma, la línea de puntos, la letra chica de
      // los lados y los sellitos de cera de las esquinas.
      marcas: [
        {tipo: 'dibujo', puntos: [[0.94, 0.1108], [0.924, 0.1113], [0.931, 0.1236], [0.903, 0.1282], [0.686, 0.12], [0.148, 0.1159], [0.118, 0.1108], [-0.565, 0.1108], [-0.595, 0.1159], [-0.813, 0.119], [-0.909, 0.1231], [-0.937, 0.1185], [-0.931, 0.1113], [-0.949, 0.1113], [-0.955, 0.1348], [-0.967, 0.1379], [-0.967, 0.1512], [-0.949, 0.1553], [-0.949, 0.1624], [-0.967, 0.1716], [-0.973, 0.3606], [-0.961, 0.3636], [-0.973, 0.3698], [-0.961, 0.381], [-0.973, 0.3841], [-0.973, 0.3984], [-0.961, 0.4025], [-0.973, 0.4065], [-0.961, 0.4137], [-0.973, 0.4178], [-0.973, 0.4801], [-0.937, 0.4821], [-0.906, 0.4913], [-0.918, 0.4974], [-0.958, 0.501], [-0.973, 0.5056], [-0.943, 0.5138], [-0.973, 0.5199], [-0.97, 0.547], [0.882, 0.5455], [0.894, 0.5322], [0.882, 0.525], [0.894, 0.5209], [0.87, 0.5158], [0.87, 0.4954], [0.9, 0.4893], [0.888, 0.4862], [0.918, 0.4729], [0.894, 0.4678], [0.918, 0.4637], [0.906, 0.4597], [0.906, 0.4382], [0.934, 0.4336], [0.955, 0.4362], [0.967, 0.4443], [0.967, 0.4597], [0.943, 0.4637], [0.967, 0.4678], [0.943, 0.4719], [0.967, 0.476], [0.973, 0.4913], [0.973, 0.4035], [0.967, 0.3626], [0.955, 0.3555], [0.955, 0.3309], [0.973, 0.3136], [0.949, 0.2901], [0.955, 0.2758], [0.943, 0.2727], [0.955, 0.2686], [0.955, 0.2492], [0.967, 0.2462], [0.949, 0.2411], [0.961, 0.2196], [0.943, 0.1318], [0.955, 0.1205], [0.937, 0.1164]]},
        {tipo: 'texto', y: [0.4915, 0.5085], ancho: 0.714, renglones: [{g: 0.017, largo: 1, palabras: [6, 4, 6, 6]}], arco: 0.1},
        {tipo: 'texto', y: [0.532, 0.543], ancho: 0.151, x: 0.705, renglones: [{g: 0.011, largo: 1, palabras: [4, 4]}]},
        {tipo: 'texto', y: [0.468, 0.49], ancho: 0.313, x: 0.292, renglones: [{g: 0.022, largo: 1, palabras: [9, 2]}]},
        {tipo: 'texto', y: [0.433, 0.465], ancho: 0.698, renglones: [{g: 0.032, largo: 1, palabras: [3, 8]}]},
        {tipo: 'texto', y: [0.403, 0.425], ancho: 0.518, x: 0.294, renglones: [{g: 0.022, largo: 1, palabras: [10, 10]}]},
        {tipo: 'texto', y: [0.391, 0.398], ancho: 0.153, x: 0.569, renglones: [{g: 0.007, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.35, 0.379], ancho: 0.604, renglones: [{g: 0.029, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.333, 0.342], ancho: 0.625, renglones: [{g: 0.009, largo: 1, palabras: [7, 2, 3, 8, 5]}]},
        {tipo: 'texto', y: [0.291, 0.324], ancho: 0.133, renglones: [{g: 0.033, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.31, 0.319], ancho: 0.114, x: -0.299, renglones: [{g: 0.009, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.31, 0.319], ancho: 0.15, x: 0.319, renglones: [{g: 0.009, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.259, 0.268], ancho: 0.655, renglones: [{g: 0.009, largo: 1, palabras: [3, 8, 10, 8, 3]}]},
        {tipo: 'texto', y: [0.243, 0.254], ancho: 0.762, renglones: [{g: 0.011, largo: 1, palabras: [7, 3, 4, 3, 6, 5, 4, 3, 10]}]},
        {tipo: 'texto', y: [0.228, 0.238], ancho: 0.503, renglones: [{g: 0.01, largo: 1, palabras: [2, 3, 9, 5, 2, 3, 5]}]},
        {tipo: 'texto', y: [0.17, 0.177], ancho: 0.368, renglones: [{g: 0.007, largo: 1, palabras: [3, 8, 4, 6]}]},
        {tipo: 'texto', y: [0.15, 0.156], ancho: 0.463, renglones: [{g: 0.006, largo: 1, palabras: [3, 8, 10, 7]}]},
        {tipo: 'texto', y: [0.141, 0.147], ancho: 0.58, renglones: [{g: 0.006, largo: 1, palabras: [8, 9, 8, 10]}]},
        {tipo: 'texto', y: [0.132, 0.138], ancho: 0.264, renglones: [{g: 0.006, largo: 1, palabras: [8, 4, 3]}]}
      ],
    },
    nikka_coffey: {
      name: 'Nikka Coffey', asp: 3.15, yFull: 0.71, pourable: true,
      // La de Nikka Coffey Grain. 554 px de alto por 176 de ancho maximo,
      // desajuste de area 0.53 %. Recta, hombro del 64 % al 77 %, cuello
      // recto. yFull .71 medida viendo el liquido en la foto, justo debajo
      // de la franja de vidrio vacio.
      p: [[0,0.6496], [0.0156,0.8763], [0.0469,0.983], [0.0781,0.9773], [0.1094,0.9773], [0.1406,0.9773], [0.1719,0.9836], [0.2031,0.9886], [0.2344,0.9886], [0.2656,0.9886], [0.2969,0.9886], [0.3281,0.9886], [0.3594,0.9886], [0.3906,0.9933], [0.4219,0.9943], [0.4531,0.9943], [0.4844,0.9943], [0.5156,0.995], [0.5469,1], [0.5781,1], [0.6094,1], [0.6406,0.9923], [0.6719,0.9391], [0.7031,0.8145], [0.7344,0.5521], [0.7656,0.3952], [0.7969,0.3864], [0.8281,0.381], [0.8594,0.3737], [0.8906,0.3832], [0.9219,0.4071], [0.9531,0.4017], [0.9844,0.3783], [1,0.303]],
      // Las marcas (tanda 5, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la etiqueta rosa, que ENVUELVE la botella (calcada por su tono, de la mitad
      // izquierda reflejada: la sombra de la derecha la lleva a otro color), con
      // NIKKA, COFFEY GRAIN, WHISKY, el renglón en katakana y el sello rojo; y la
      // cápsula negra del cuello, que también envuelve, con sus tres renglones. No
      // van: PRODUCED BY… y la línea de abajo (alc. 45%, NIKKA WHISKY, en letra
      // chica) ni la raya de debajo de JAPAN.
      marcas: [
        // La etiqueta rosa ENVUELVE la botella (de 0.297 a 0.564): calcada
        // por su tono, de la mitad izquierda reflejada (la sombra de la
        // derecha la oscurece hasta otro color).
        {tipo: 'dibujo', puntos: [[-1.15, 0.5642], [-0.897, 0.5642], [0.897, 0.5642], [1.15, 0.5642], [1.15, 0.3002], [0.886, 0.3002], [0.669, 0.2966], [0.577, 0.3002], [0.246, 0.3002], [0.177, 0.2966], [-0.177, 0.2966], [-0.246, 0.3002], [-0.577, 0.3002], [-0.669, 0.2966], [-0.886, 0.3002], [-1.15, 0.3002]]},
        // La cápsula negra del cuello ENVUELVE, de 0.798 a la boca.
        {tipo: 'dibujo', puntos: [[-1.15, 0.798], [1.15, 0.798], [1.15, 0.995], [-1.15, 0.995]]},
        // El sello rojo de la derecha.
        {tipo: 'sello', y: 0.415, r: 0.033, x: 0.64, renglones: []},
        {tipo: 'texto', y: [0.508, 0.528], ancho: 0.335, x: -0.417, renglones: [{g: 0.02, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.477, 0.498], ancho: 0.771, renglones: [{g: 0.021, largo: 1, palabras: [6, 5]}]},
        {tipo: 'texto', y: [0.447, 0.468], ancho: 0.425, x: -0.328, renglones: [{g: 0.021, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.362, 0.383], ancho: 0.315, x: -0.442, renglones: [{g: 0.021, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.846, 0.854], ancho: 0.432, x: -0.532, renglones: [{g: 0.008, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.83, 0.84], ancho: 0.985, renglones: [{g: 0.01, largo: 1, palabras: [6, 5]}]},
        {tipo: 'texto', y: [0.813, 0.823], ancho: 0.53, x: -0.427, renglones: [{g: 0.01, largo: 1, palabras: [6]}]}
      ],
    },
    grey_goose: {
      name: 'Grey Goose', asp: 4.76, yFull: 0.68, pourable: true,
      // La de Grey Goose, medida de la foto de frente que mandó Axel el
      // 2026-11-22 (fondo transparente: el borde exacto por el canal alfa,
      // fila por fila; 564 px de alto). Desajuste de área 0.33 %.
      //
      // Axel: "en la parte de abajo ni siquiera te estás acercando a la
      // forma correcta". La de antes salía de otra foto, de 1000 px, con un
      // escalón a media botella: de la mitad para abajo un 7 % más ancha.
      // Se arregló con un cono (r 1 en la base a .928 en el hombro), pero lo
      // verdadero era la mitad de ARRIBA: el cuerpo es un cilindro (0.995
      // del 3 al 55 %, con un píxel de ruido: va a 1) y la base se redondea
      // en el primer 2.5 % (de ahí los puntos extra en 0.005, 0.01 y 0.025).
      // Con el ancho de arriba, la foto vieja daba 1000/208 = 4.8 de
      // esbeltez; ésta, 4.76. El cono contaba de más hasta 2.7 % de botella
      // a media altura.
      //
      // Hombro del 58 % al 70 %, cuello largo. El vidrio esmerilado no deja
      // ver el liquido: yFull .68 sigue el criterio de botanist.
      p: [[0,0.1886], [0.005,0.6874], [0.01,0.8963], [0.025,0.9935], [0.0469,1], [0.0781,1], [0.1094,1], [0.1406,1], [0.1719,1], [0.2031,1], [0.2344,1], [0.2656,1], [0.2969,1], [0.3281,1], [0.3594,1], [0.3906,1], [0.4219,1], [0.4531,1], [0.4844,1], [0.5156,1], [0.5469,1], [0.5781,0.9952], [0.6094,0.9495], [0.6406,0.7948], [0.6719,0.5107], [0.7031,0.4238], [0.7344,0.4086], [0.7656,0.4], [0.7969,0.3945], [0.8281,0.3988], [0.8594,0.3913], [0.8906,0.3821], [0.9219,0.3743], [0.9531,0.4007], [0.9844,0.3846], [1,0.2067]],
      // Las marcas (tanda 2, 2026-11-22, medidas sobre la foto con tools/marcas):
      // medidas sobre la foto de frente de Axel (2026-11-22), la misma de la
      // silueta: la cápsula azul del cuello con su nombre; el lago (un óvalo);
      // GREY GOOSE, VODKA, DISTILLED AND BOTTLED, FRANCE e IMPORTED, impresos
      // en el vidrio esmerilado (sin papel; los tres de abajo, algo a la
      // derecha: x). Los gansos y la bandera no van.
      marcas: [
        {tipo: 'etiqueta', y: [0.802, 0.942], ancho: 1, renglones: []},
        {tipo: 'texto', y: [0.909, 0.919], ancho: 0.6, renglones: [{g: 0.01, largo: 1, palabras: [4, 5]}]},
        {tipo: 'etiqueta', y: [0.31, 0.41], ancho: 0.9, forma: 'ovalo', renglones: []},
        {tipo: 'texto', y: [0.208, 0.242], ancho: 0.91, arco: -0.02, renglones: [{g: 0.034, largo: 1, palabras: [4, 5]}]},
        {tipo: 'texto', y: [0.176, 0.195], ancho: 0.53, x: 0.03, renglones: [{g: 0.019, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.149, 0.158], ancho: 0.58, x: 0.06, renglones: [{g: 0.009, largo: 1, palabras: [9, 3, 7]}]},
        {tipo: 'texto', y: [0.121, 0.133], ancho: 0.27, x: 0.07, renglones: [{g: 0.012, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.067, 0.08], ancho: 0.58, x: 0.06, arco: -0.02, renglones: [{g: 0.012, largo: 1, palabras: [8]}]}
      ]
    },
    ciroc: {
      name: 'Cîroc', asp: 4.47, yFull: 0.81, base: [0.037, 0.043], pourable: true,
      // La de Ciroc (foto del Apple; los sabores comparten botella y solo
      // cambia el color). 554 px de alto por 124 de ancho maximo, desajuste
      // de area 0.73 %. Se estrecha poco a poco desde la base y cierra con
      // un hombro brusco al 80 %: por eso la linea va tan alta. Vidrio
      // esmerilado, el liquido no se ve: yFull .81 por el criterio de
      // botanist.
      p: [[0,0.414], [0.0156,0.8015], [0.0469,1], [0.0781,1], [0.1094,1], [0.1406,0.9962], [0.1719,0.9853], [0.2031,0.9824], [0.2344,0.9758], [0.2656,0.9696], [0.2969,0.9592], [0.3281,0.9462], [0.3594,0.9355], [0.3906,0.9317], [0.4219,0.9274], [0.4531,0.9194], [0.4844,0.9122], [0.5156,0.9075], [0.5469,0.9032], [0.5781,0.8952], [0.6094,0.8871], [0.6406,0.8838], [0.6719,0.879], [0.7031,0.87], [0.7344,0.8629], [0.7656,0.8566], [0.7969,0.8373], [0.8281,0.5389], [0.8594,0.4379], [0.8906,0.4413], [0.9219,0.463], [0.9531,0.4597], [0.9844,0.444], [1,0.3522]],
      // Las marcas (tanda 3, 2026-11-23, medidas sobre la foto con tools/marcas):
      // Cîroc Apple va impreso directo en el vidrio: CÎROC en el cuello, el
      // medallón de la manzana, CÎROC y APPLE, los tres renglones de debajo,
      // PRODUCT OF FRANCE y los tres renglones de abajo. No van: las uvas (en
      // relieve), el verde del cuello (es el vidrio, no una etiqueta) y el
      // acento de la Î.
      marcas: [
        {tipo: 'texto', y: [0.883, 0.896], ancho: 0.55, renglones: [{g: 0.013, largo: 1, palabras: [5]}]},
        {tipo: 'sello', y: 0.704, r: 0.048, renglones: []},
        {tipo: 'texto', y: [0.562, 0.597], ancho: 0.8, renglones: [{g: 0.035, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.532, 0.553], ancho: 0.4, renglones: [{g: 0.021, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.438, 0.448], ancho: 0.32, renglones: [{g: 0.01, largo: 1, palabras: [4, 4, 2]}]},
        {tipo: 'texto', y: [0.423, 0.434], ancho: 0.49, renglones: [{g: 0.011, largo: 1, palabras: [9, 5, 4]}]},
        {tipo: 'texto', y: [0.409, 0.418], ancho: 0.45, renglones: [{g: 0.009, largo: 1, palabras: [4, 6, 6]}]},
        {tipo: 'texto', y: [0.161, 0.172], ancho: 0.68, renglones: [{g: 0.011, largo: 1, palabras: [7, 2, 6]}]},
        {tipo: 'texto', y: [0.121, 0.132], ancho: 0.57, renglones: [{g: 0.011, largo: 1, palabras: [5, 7, 4, 5]}]},
        {tipo: 'texto', y: [0.107, 0.118], ancho: 0.58, renglones: [{g: 0.011, largo: 1, palabras: [3, 5, 7, 7]}]},
        {tipo: 'texto', y: [0.08, 0.096], ancho: 0.55, renglones: [{g: 0.016, largo: 1, palabras: [3, 9, 3, 2]}]}
      ]
    },
    whistlepig: {
      name: 'WhistlePig', asp: 2.05, yFull: 0.72, base: [0.062, 0.085], pourable: true,
      // La de WhistlePig 10. 554 px de alto por 270 de ancho maximo,
      // desajuste de area 0.57 %. Baja y redonda, hombro del 58 % al 75 %,
      // cuello corto. yFull .72 medida viendo el liquido en la foto.
      p: [[0,0.5642], [0.0156,0.6792], [0.0469,0.7691], [0.0781,0.7963], [0.1094,0.8128], [0.1406,0.8425], [0.1719,0.8695], [0.2031,0.8871], [0.2344,0.9041], [0.2656,0.9222], [0.2969,0.9414], [0.3281,0.9535], [0.3594,0.9603], [0.3906,0.9691], [0.4219,0.9776], [0.4531,0.985], [0.4844,0.9913], [0.5156,0.9939], [0.5469,0.9996], [0.5781,0.993], [0.6094,0.981], [0.6406,0.9425], [0.6719,0.8652], [0.7031,0.7172], [0.7344,0.4157], [0.7656,0.2988], [0.7969,0.2963], [0.8281,0.2952], [0.8594,0.2943], [0.8906,0.2977], [0.9219,0.3272], [0.9531,0.3394], [0.9844,0.3131], [1,0.1951]],
      // Las marcas (tanda 4, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la etiqueta crema (rehecha el mismo día: Axel, "no tiene el shape
      // correcto": el primer calco la cortaba plana arriba y es un ARCO, con
      // su filo dorado, de 0.38 en las esquinas a 0.442 al centro; el borde
      // de abajo, 0.11, medido por color en dos columnas. Calcada la mitad
      // izquierda y reflejada: la sombra del lado derecho mordía el calco.
      // Y la etiqueta ENVUELVE la botella (Axel: "debe envolver la botella,
      // no cortarse"): sus lados van más allá del borde, a ±1.15, y la
      // silueta la recorta; el arco sigue bajando hasta 0.37 en el borde), y la placa oscura de abajo, con su contorno. Del cuello,
      // la banda (rectángulo) y el medallón (óvalo) medidos en la rejilla: oscuro
      // sobre oscuro, el calco se comía la banda. El 100 en su rombo (girado 45°).
      // El WP en relieve del vidrio es grande y va como su caja, medida en la foto:
      // un relieve no se calca por color. Los renglones: WHISTLEPIG, ORIGINAL MASTER
      // DISTILLERS SELECT, SMALL BATCH RYE, Aged, 10, Years, el 10 del medallón y
      // los dos de la placa. No van: el cerdo de encima del nombre (dibujo de línea
      // fina) ni la letra chica de los lados.
      marcas: [
        {tipo: 'dibujo', puntos: [[0.0, 0.4421], [-0.151, 0.4421], [-0.506, 0.4222], [-0.653, 0.406], [-0.697, 0.4042], [-0.742, 0.3933], [-0.786, 0.3879], [-0.88, 0.381], [-1.15, 0.37], [-1.15, 0.11], [0.0, 0.11], [1.15, 0.11], [1.15, 0.37], [0.88, 0.381], [0.786, 0.3879], [0.742, 0.3933], [0.697, 0.4042], [0.653, 0.406], [0.506, 0.4222], [0.151, 0.4421]]},
        {tipo: 'dibujo', puntos: [[0.454, 0.0588], [-0.446, 0.0606], [-0.45, 0.0995], [-0.472, 0.1139], [-0.458, 0.1193], [-0.465, 0.1302], [0.498, 0.1329], [0.502, 0.1212], [0.524, 0.1139], [0.502, 0.0995], [0.502, 0.0615]]},
        {tipo: 'etiqueta', y: [0.79, 0.876], ancho: 1, renglones: []},
        {tipo: 'etiqueta', y: [0.773, 0.888], ancho: 0.686, forma: 'ovalo', renglones: []},
        {tipo: 'texto', y: [0.812, 0.857], ancho: 0.135, renglones: [{g: 0.045, largo: 1, palabras: [2]}]},
        {tipo: 'etiqueta', y: [0.172, 0.208], ancho: 0.098, x: 0.78, rot: 45, renglones: []},
        {tipo: 'etiqueta', y: [0.464, 0.598], ancho: 0.43, renglones: []},
        {tipo: 'texto', y: [0.272, 0.318], ancho: 0.939, renglones: [{g: 0.046, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.238, 0.245], ancho: 0.541, renglones: [{g: 0.007, largo: 1, palabras: [8, 6, 10, 6]}]},
        {tipo: 'texto', y: [0.212, 0.233], ancho: 0.594, renglones: [{g: 0.021, largo: 1, palabras: [5, 5, 3]}]},
        {tipo: 'texto', y: [0.163, 0.185], ancho: 0.182, x: -0.27, renglones: [{g: 0.022, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.15, 0.195], ancho: 0.117, renglones: [{g: 0.045, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.163, 0.185], ancho: 0.17, x: 0.344, renglones: [{g: 0.022, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.103, 0.108], ancho: 0.408, renglones: [{g: 0.005, largo: 1, palabras: [1, 5, 2, 8, 3, 8]}]},
        {tipo: 'texto', y: [0.078, 0.09], ancho: 0.49, renglones: [{g: 0.012, largo: 1, palabras: [5, 3, 3, 3]}]}
      ],
    },
    chivas: {
      name: 'Chivas Regal', asp: 2.67, yFull: 0.75, pourable: true,
      // La de Chivas Regal 12. 872 px de alto por 326 de ancho maximo,
      // desajuste de area 0.68 %. Hombro redondo y ancho del 48 % al 64 %,
      // cuello con la etiqueta roja. yFull .75 medida viendo el liquido en
      // la foto: se ve hasta debajo de esa etiqueta.
      p: [[0,0.4622], [0.0156,0.8466], [0.0469,0.9773], [0.0781,0.9663], [0.1094,0.9705], [0.1406,0.9724], [0.1719,0.9749], [0.2031,0.9785], [0.2344,0.9785], [0.2656,0.9805], [0.2969,0.9847], [0.3281,0.9847], [0.3594,0.9847], [0.3906,0.99], [0.4219,0.9962], [0.4531,0.9989], [0.4844,0.9978], [0.5156,0.9701], [0.5469,0.9041], [0.5781,0.7842], [0.6094,0.5969], [0.6406,0.4431], [0.6719,0.4394], [0.7031,0.4612], [0.7344,0.4485], [0.7656,0.4155], [0.7969,0.3807], [0.8281,0.3491], [0.8594,0.3447], [0.8906,0.3483], [0.9219,0.3499], [0.9531,0.3458], [0.9844,0.334], [1,0.2843]],
      // Las marcas (tanda 3, 2026-11-23, medidas sobre la foto con tools/marcas):
      // la banda de la cápsula con ESTABLISHED 1801 ABERDEEN; el escudo como
      // su caja; CHIVAS REGAL en la cinta, en arco hacia arriba; el óvalo con
      // el 12; BLENDED SCOTCH WHISKY en su cinta, en arco hacia abajo. No van:
      // el emblema del hombro (en relieve), la corona, lanzas y volutas del
      // escudo (dibujos), los AGED / YEARS chicos junto al 12, PRODUCE OF
      // SCOTLAND y la línea de 75cl. Las dos curvas de las cintas se leyeron
      // en la rejilla del 1 %: las herramientas de color daban ruido sobre la
      // plata grabada.
      marcas: [
        {tipo: 'etiqueta', y: [0.763, 0.803], ancho: 1, renglones: []},
        {tipo: 'texto', y: [0.773, 0.798], ancho: 0.9, renglones: [{g: 0.012, largo: 1, palabras: [11, 4, 8]}]},
        // La etiqueta no es un rectángulo (Axel, 2026-11-24: "la etiqueta no
        // es cuadrada, es irregular"): un escudo de plata más angosto, con la
        // cresta arriba y el borde de abajo hacia abajo, y las dos cintas
        // rojas que salen por los lados, la de arriba en arco (∩) y la de
        // abajo hundida (∪). Leído en la rejilla (las herramientas de color
        // se confunden con los adornos rojos; en las puntas de la cinta de
        // arriba dan 0.348/0.342 contra 0.345 de la rejilla). Las espadas
        // cruzadas no van.
        {tipo: 'etiqueta', y: [0.15, 0.405], ancho: 0.595, arco: [0.114, -0.092], renglones: []},
        // El texto de cada cinta va DENTRO de ella y sigue su línea media
        // (Axel, 2026-11-24: "el texto no está centrado en las bandas").
        // Medidos aparte, cada uno con su curva (CHIVAS REGAL con 0.07,
        // su cinta con 0.047 y 0.018), el texto se pegaba a un borde. Y
        // las cintas, vueltas a medir en la rejilla sin sus puntas
        // enrolladas: la de arriba, de 0.335 en las puntas a 0.364 al centro
        // por arriba y de 0.295 a 0.316 por abajo (sa = dy·asp/(ancho·r));
        // la de abajo, de 0.244 a 0.229 y de 0.207 a 0.188. Con las puntas
        // dentro, la curva salía casi plana y el texto caía bajo sus letras.
        {tipo: 'etiqueta', y: [0.295, 0.335], ancho: 0.76, arco: [0.104, 0.075], renglones: [{g: 0.03, largo: 0.92, palabras: [6, 5]}]},
        {tipo: 'etiqueta', y: [0.207, 0.244], ancho: 0.66, arco: [-0.062, -0.078], renglones: [{g: 0.016, largo: 0.925, palabras: [7, 6, 6]}]},
        {tipo: 'etiqueta', y: [0.255, 0.302], ancho: 0.29, renglones: [], forma: 'ovalo'},
        {tipo: 'texto', y: [0.262, 0.295], ancho: 0.11, renglones: [{g: 0.033, largo: 1, palabras: [2]}]},
      ]
    },
    empress: {
      name: 'Empress 1908', asp: 3.29, yFull: 0.72, base: [0.072, 0.082], pourable: true,
      // La de Empress 1908. 543 px de alto por 165 de ancho maximo,
      // desajuste de area 0.90 %. Recta, hombro corto del 67 % al 73 %.
      // yFull .72 medida viendo el liquido (morado) en la foto: llega
      // justo a donde empieza el cuello, que esta vacio.
      p: [[0,0.4364], [0.0156,0.7508], [0.0469,0.9465], [0.0781,0.9793], [0.1094,0.9793], [0.1406,0.9818], [0.1719,0.9818], [0.2031,0.9857], [0.2344,0.9879], [0.2656,0.9879], [0.2969,0.9868], [0.3281,0.9818], [0.3594,0.9818], [0.3906,0.9818], [0.4219,0.9818], [0.4531,0.9818], [0.4844,0.9864], [0.5156,0.9936], [0.5469,0.9943], [0.5781,1], [0.6094,0.9932], [0.6406,0.9857], [0.6719,0.9551], [0.7031,0.7045], [0.7344,0.3676], [0.7656,0.354], [0.7969,0.3558], [0.8281,0.3601], [0.8594,0.3636], [0.8906,0.3679], [0.9219,0.3882], [0.9531,0.3754], [0.9844,0.3239], [1,0.1333]],
      // Las marcas (tanda 3, 2026-11-23, medidas sobre la foto con tools/marcas):
      // las dos etiquetas, las dos inclinadas (7° y 8°, leídas en la rejilla
      // del 1 %: las dos etiquetas blancas casi se tocan y las herramientas de
      // color las mezclaban): la de arriba con EMPRESS y 1908, la de abajo con
      // INDIGO GIN; y la banda oscura impresa de abajo con sus tres renglones.
      // No van: la punta en cola de golondrina de la etiqueta de arriba (va
      // recta), la letra chica de la etiqueta de abajo y su lado derecho
      // (demasiado chicos y borrosos para contar palabras), y la tapa de
      // cobre.
      marcas: [
        {tipo: 'etiqueta', y: [0.529, 0.626], ancho: 0.84, renglones: [], x: -0.16, rot: 7},
        {tipo: 'texto', y: [0.57, 0.592], ancho: 0.45, renglones: [{g: 0.022, largo: 1, palabras: [7]}], rot: 7},
        {tipo: 'texto', y: [0.543, 0.565], ancho: 0.22, renglones: [{g: 0.02, largo: 1, palabras: [4]}], x: -0.21, rot: 7},
        {tipo: 'etiqueta', y: [0.4, 0.499], ancho: 0.775, renglones: [], x: 0.225, rot: 8},
        {tipo: 'texto', y: [0.469, 0.488], ancho: 0.37, renglones: [{g: 0.019, largo: 1, palabras: [6, 3]}], x: -0.09, rot: 8},
        {tipo: 'etiqueta', y: [0.132, 0.228], ancho: 1, renglones: []},
        {tipo: 'texto', y: [0.188, 0.199], ancho: 0.67, renglones: [{g: 0.011, largo: 1, palabras: [5, 5, 7, 2, 5]}], x: 0.04},
        {tipo: 'texto', y: [0.173, 0.184], ancho: 0.78, renglones: [{g: 0.011, largo: 1, palabras: [6, 9, 3, 7, 2, 6]}]},
        {tipo: 'texto', y: [0.163, 0.173], ancho: 0.79, renglones: [{g: 0.01, largo: 1, palabras: [8, 11, 7, 8]}]}
      ]
    },
    disaronno: {
      name: 'Disaronno', asp: 2.06, yFull: 0.72, pourable: true,
      // La de Disaronno. Se midio primero de una foto CORTADA, sin el
      // tapon: salia chata (1.76) y con la linea al 82 %. Axel lo vio en la
      // lamina y mando la foto entera. Esta es de esa: JPG con fondo
      // blanco, sin canal alfa; el alfa se hizo rellenando el blanco desde
      // las esquinas. 606 px de alto por 294 de ancho maximo, desajuste
      // de area 0.65 %.
      //
      // Cuadrada, tratada como redonda igual que Red Label. Cintura muy
      // suave (un 3 %), que es de la botella y es continua; hombro del 64 %
      // al 75 % y el tapon cuadrado, mas ancho que el cuello. yFull .72
      // medida viendo el liquido en la foto.
      p: [[0,0.8946], [0.0156,0.9298], [0.0469,0.9744], [0.0781,0.9932], [0.1094,0.9959], [0.1406,0.9939], [0.1719,0.9891], [0.2031,0.983], [0.2344,0.9803], [0.2656,0.9792], [0.2969,0.9771], [0.3281,0.9752], [0.3594,0.9737], [0.3906,0.9731], [0.4219,0.9703], [0.4531,0.9705], [0.4844,0.969], [0.5156,0.9692], [0.5469,0.9742], [0.5781,0.9757], [0.6094,0.9814], [0.6406,0.9868], [0.6719,0.9618], [0.7031,0.8435], [0.7344,0.4651], [0.7656,0.2902], [0.7969,0.275], [0.8281,0.2719], [0.8594,0.358], [0.8906,0.538], [0.9219,0.5383], [0.9531,0.5378], [0.9844,0.5325], [1,0.5147]],
      // Las marcas (tanda 2, 2026-11-22, medidas sobre la foto con tools/marcas):
      // el tapón negro con el nombre; la banda dorada del cuello; la etiqueta
      // dorada (del 18.4 al 58.4 %), DISARONNO, ORIGINALE, SINCE 1525, los dos
      // renglones de THE WORLD'S FAVOURITE, ILLVA · SARONNO y la de los
      // grados. El escudo y la firma de la derecha no van: no tienen una forma
      // que dibujar sin inventarla.
      marcas: [
        {tipo: 'etiqueta', y: [0.877, 0.995], ancho: 1, renglones: []},
        {tipo: 'texto', y: [0.925, 0.95], ancho: 0.9, renglones: [{g: 0.024, largo: 1, palabras: [9]}]},
        {tipo: 'etiqueta', y: [0.778, 0.842], ancho: 1, renglones: []},
        {tipo: 'etiqueta', y: [0.184, 0.584], ancho: 0.63, renglones: []},
        {tipo: 'texto', y: [0.395, 0.437], ancho: 0.54, renglones: [{g: 0.04, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.361, 0.372], ancho: 0.35, renglones: [{g: 0.011, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.338, 0.348], ancho: 0.19, renglones: [{g: 0.01, largo: 1, palabras: [5, 4]}]},
        {tipo: 'texto', y: [0.302, 0.311], ancho: 0.35, renglones: [{g: 0.009, largo: 1, palabras: [3, 7, 9]}]},
        {tipo: 'texto', y: [0.284, 0.293], ancho: 0.24, renglones: [{g: 0.009, largo: 1, palabras: [7, 7]}]},
        {tipo: 'texto', y: [0.245, 0.255], ancho: 0.22, renglones: [{g: 0.009, largo: 1, palabras: [5, 7]}]},
        {tipo: 'texto', y: [0.2, 0.222], ancho: 0.41, renglones: [{g: 0.02, largo: 1, palabras: [3, 8, 3, 2]}]}
      ]
    },
    jameson: {
      name: 'Jameson', asp: 3.98, yFull: 0.7, pourable: true,
      // La de Jameson. 864 px de alto por 217 de ancho maximo. La foto tenia
      // dos defectos: abajo, entre el 8 % y el 15 %, el recorte se comia el
      // borde izquierdo (donde va el 1780 en relieve), y el cuerpo salia
      // con ondas. Con lo que Axel pidio para Grey Goose ("debe ser
      // continuo"), el cuerpo es una recta ajustada por minimos cuadrados
      // en el tramo limpio, del 20 % al 60 %, y prolongada hasta la base:
      // se abre de r .91 a .98 hacia el hombro. Desajuste de area 1.41 %.
      //
      // Hombro del 61 % al 70 %. El vidrio verde no deja ver el liquido:
      // yFull .70 sigue el criterio de botanist.
      p: [[0,0.1905], [0.0156,0.6377], [0.0469,0.9104], [0.0781,0.9145], [0.1094,0.9186], [0.1406,0.9226], [0.1719,0.9267], [0.2031,0.9308], [0.2344,0.9348], [0.2656,0.9389], [0.2969,0.943], [0.3281,0.947], [0.3594,0.9511], [0.3906,0.9551], [0.4219,0.9592], [0.4531,0.9633], [0.4844,0.9673], [0.5156,0.9714], [0.5469,0.9755], [0.5781,0.9795], [0.6094,0.9836], [0.6406,0.9541], [0.6719,0.7797], [0.7031,0.488], [0.7344,0.4194], [0.7656,0.4054], [0.7969,0.397], [0.8281,0.3847], [0.8594,0.3821], [0.8906,0.3825], [0.9219,0.377], [0.9531,0.3767], [0.9844,0.3644], [1,0.2673]],
      // Las marcas (Axel, 2026-11-22, tanda 1, estilo A2·7): el sello del cuello, la etiqueta blanca con el nombre y lo de debajo, y la banda verde con la firma.
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'sello', y: 0.74, r: 0.035, renglones: [{g: 0.015, largo: 1.0, palabras: [3]}]},
        {tipo: 'etiqueta', y: [0.279, 0.571], ancho: 0.95, arco: [0.07, 0], renglones: []},
        {tipo: 'texto', y: [0.49, 0.555], ancho: 0.9, arco: 0.06, renglones: [{g: 0.05, largo: 0.92, palabras: [7]}]},
        {tipo: 'texto', y: [0.31, 0.355], ancho: 0.75, renglones: [{g: 0.016, largo: 0.85, palabras: [6, 9]}, {g: 0.016, largo: 0.7, palabras: [5, 7]}]},
        {tipo: 'etiqueta', y: [0.17, 0.225], ancho: 1.0, renglones: [{g: 0.018, largo: 0.6, palabras: [4, 9]}]}
      ]
    },
    tullamore: {
      name: "Tullamore D.E.W.", asp: 2.72, yFull: 0.75, pourable: true,
      // La de Tullamore D.E.W. (foto de la de 1.75 L). 992 px de alto por
      // 365 de ancho maximo. En la foto el ancho del cuerpo iba y venia un
      // 5 % (de 348 a 365 px) por la perspectiva del render; con lo que
      // Axel pidio para Grey Goose ("debe ser continuo"), el cuerpo es una
      // recta ajustada por minimos cuadrados del 8 % al 62 %: se abre un
      // poco hacia la base, de r .96 a 1. Desajuste de area 1.34 %.
      //
      // Hombro del 64 % al 77 %. yFull .75 medida viendo el liquido en la
      // foto, justo debajo del cuello vacio.
      p: [[0,0.358], [0.0156,0.6886], [0.0469,0.935], [0.0781,0.9964], [0.1094,0.9941], [0.1406,0.9917], [0.1719,0.9893], [0.2031,0.987], [0.2344,0.9846], [0.2656,0.9823], [0.2969,0.9799], [0.3281,0.9775], [0.3594,0.9752], [0.3906,0.9728], [0.4219,0.9704], [0.4531,0.9681], [0.4844,0.9657], [0.5156,0.9634], [0.5469,0.961], [0.5781,0.9586], [0.6094,0.9563], [0.6406,0.954], [0.6719,0.8884], [0.7031,0.7219], [0.7344,0.4771], [0.7656,0.3703], [0.7969,0.3176], [0.8281,0.2838], [0.8594,0.2884], [0.8906,0.2849], [0.9219,0.2856], [0.9531,0.2862], [0.9844,0.2624], [1,0.1571]],
      // Las marcas (tanda 3, 2026-11-23, medidas sobre la foto con tools/marcas):
      // la cápsula verde del cuello (hasta donde la tapa empieza a
      // redondearse); la etiqueta verde con TULLAMORE, D.E.W., DANIEL E. y
      // WILLIAMS, EST. y 1829, IRISH WHISKEY, TRIPLE BLEND, TRIPLE DISTILLED,
      // MADE, MATURED & / BOTTLED IN IRELAND, y 1.75L y 40% alc./vol. a los
      // lados. No van: el perro (un dibujo), la firma de la cápsula, y
      // TULLAMORE / HEART OF IRELAND de abajo (en relieve).
      marcas: [
        {tipo: 'etiqueta', y: [0.823, 0.98], ancho: 1, renglones: []},
        {tipo: 'etiqueta', y: [0.262, 0.573], ancho: 1, renglones: []},
        {tipo: 'texto', y: [0.503, 0.546], ancho: 0.85, renglones: [{g: 0.043, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.454, 0.495], ancho: 0.35, renglones: [{g: 0.041, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.473, 0.48], ancho: 0.155, renglones: [{g: 0.007, largo: 1, palabras: [6, 1]}], x: -0.55},
        {tipo: 'texto', y: [0.473, 0.48], ancho: 0.15, renglones: [{g: 0.007, largo: 1, palabras: [8]}], x: 0.56},
        {tipo: 'texto', y: [0.391, 0.409], ancho: 0.155, renglones: [{g: 0.018, largo: 1, palabras: [3]}], x: -0.5},
        {tipo: 'texto', y: [0.391, 0.409], ancho: 0.17, renglones: [{g: 0.018, largo: 1, palabras: [4]}], x: 0.5},
        {tipo: 'texto', y: [0.328, 0.345], ancho: 0.655, renglones: [{g: 0.017, largo: 1, palabras: [5, 7]}]},
        {tipo: 'texto', y: [0.311, 0.321], ancho: 0.645, renglones: [{g: 0.01, largo: 1, palabras: [6, 5, 6, 9]}]},
        {tipo: 'texto', y: [0.287, 0.295], ancho: 0.32, renglones: [{g: 0.008, largo: 1, palabras: [4, 7, 1]}]},
        {tipo: 'texto', y: [0.276, 0.284], ancho: 0.37, renglones: [{g: 0.008, largo: 1, palabras: [7, 2, 7]}]},
        {tipo: 'texto', y: [0.278, 0.293], ancho: 0.05, renglones: [{g: 0.015, largo: 1, palabras: [5]}], x: -0.58},
        {tipo: 'texto', y: [0.278, 0.293], ancho: 0.11, renglones: [{g: 0.015, largo: 1, palabras: [3, 9]}], x: 0.66},
        // El grabado de abajo, TULLAMORE / HEART of IRELAND (Axel, 2026-11-24:
        // "es muy grande para dejarlo fuera como referencia"): lo único en
        // relieve que va, por su tamaño. Leído en la rejilla: el relieve no
        // tiene contraste de color para renglones.py ni cortes.py.
        {tipo: 'texto', y: [0.188, 0.232], ancho: 0.825, x: 0.005, renglones: [{g: 0.044, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.147, 0.18], ancho: 0.81, x: 0.02, renglones: [{g: 0.033, largo: 1, palabras: [5, 2, 7]}]}
      ]
    },
    elijah_craig: {
      name: "Elijah Craig", asp: 2.51, yFull: 0.72, base: [0.036, 0.015], pourable: true,
      // La de Elijah Craig. 978 px de alto por 390 de ancho maximo,
      // desajuste de area 0.74 %. Mas angosta en la base (r .82) y ancha en
      // los hombros: es de la botella, no de la foto, y es continua.
      // Hombro del 55 % al 73 %. yFull .72 medida viendo el liquido en la
      // foto.
      p: [[0,0.4778], [0.0156,0.7456], [0.0469,0.8208], [0.0781,0.8363], [0.1094,0.8545], [0.1406,0.8685], [0.1719,0.8842], [0.2031,0.9006], [0.2344,0.9159], [0.2656,0.9318], [0.2969,0.9473], [0.3281,0.9602], [0.3594,0.9749], [0.3906,0.9892], [0.4219,0.9992], [0.4531,1], [0.4844,1], [0.5156,0.9988], [0.5469,0.9872], [0.5781,0.962], [0.6094,0.9122], [0.6406,0.8289], [0.6719,0.704], [0.7031,0.5247], [0.7344,0.3932], [0.7656,0.3341], [0.7969,0.2917], [0.8281,0.277], [0.8594,0.2774], [0.8906,0.3267], [0.9219,0.4097], [0.9531,0.3999], [0.9844,0.3481], [1,0.1838]],
      // Las marcas (Axel, 2026-11-21, A2·7): el nombre (dos renglones), lo de debajo del nombre y la etiqueta de abajo.
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'texto', y: [0.44, 0.61], ancho: 0.8, renglones: [{g: 0.0384, largo: 0.683, palabras: [6]}, {g: 0.0384, largo: 0.569, palabras: [5]}]},
        {tipo: 'texto', y: [0.31, 0.415], ancho: 0.62, renglones: [{g: 0.0295, largo: 0.92, palabras: [5, 5]}, {g: 0.0295, largo: 0.432, palabras: [4]}]},
        {tipo: 'etiqueta', y: [0.05, 0.19], ancho: 0.8, renglones: [{g: 0.0259, largo: 0.84, palabras: [6, 2, 7]}, {g: 0.0259, largo: 0.679, palabras: [2, 5]}]}
      ]
    },
    don_julio_blanco: {
      // La botella redonda. Se midió de una foto de la de 1.75 L, y un
      // tiempo se llamó "Don Julio · 1.75 L" y, con menos de 1.5 L, el
      // conteo la cambiaba por la de 750 (`don_julio`). Axel, 2026-11-09:
      // es la de SU Don Julio Blanco; el selector decía que estaba
      // asignada y el conteo enseñaba otra. Ahora se llama como la botella
      // y, asignada, se dibuja siempre (ver BY_SIZE).
      name: "Don Julio Blanco", asp: 1.56, yFull: 0.65, pourable: true,
      // La de Don Julio Blanco (foto de la de 1.75 L): la botella redonda,
      // que no se parece a la del Anejo. 998 px de alto por 641 de ancho
      // maximo, desajuste de area 0.60 %. Cuerpo redondo que se cierra del
      // 33 % al 66 %, cuello recto y el tapon de madera. El tequila es
      // transparente y no se ve: yFull .65 por el criterio de botanist.
      p: [[0,0.1846], [0.0156,0.4374], [0.0469,0.6647], [0.0781,0.7664], [0.1094,0.8329], [0.1406,0.8869], [0.1719,0.9292], [0.2031,0.9597], [0.2344,0.9818], [0.2656,0.9935], [0.2969,0.9993], [0.3281,0.9993], [0.3594,0.9921], [0.3906,0.9792], [0.4219,0.9603], [0.4531,0.9342], [0.4844,0.8969], [0.5156,0.8453], [0.5469,0.7769], [0.5781,0.6871], [0.6094,0.5579], [0.6406,0.3651], [0.6719,0.2788], [0.7031,0.2692], [0.7344,0.2699], [0.7656,0.2699], [0.7969,0.2692], [0.8281,0.3095], [0.8594,0.3808], [0.8906,0.3508], [0.9219,0.3718], [0.9531,0.3483], [0.9844,0.2381], [1,0.0764]],
      // Las marcas (tanda 2, 2026-11-22, medidas sobre la foto con tools/marcas):
      // la banda azul del cuello con la firma; la etiqueta (lados rectos del
      // 21 al 43 % y arriba y abajo en arco, hasta el 52.4 y el 11.2 % en el
      // centro), HECHO EN MÉXICO en arco, TEQUILA RESERVA DE, el nombre, el
      // sello de la izquierda y TEQUILA / BLANCO a su derecha (corridos, x), y
      // ATOTONILCO. Lo grabado en el vidrio (TEQUILA DON JULIO), el sombrero
      // con 19 42, lo de los lados y la firma de abajo no van.
      marcas: [
        {tipo: 'etiqueta', y: [0.701, 0.815], ancho: 1, renglones: []},
        {tipo: 'etiqueta', y: [0.21, 0.43], ancho: 0.57, arco: [0.267, -0.278], renglones: []},
        {tipo: 'texto', y: [0.467, 0.477], ancho: 0.41, arco: 0.14, renglones: [{g: 0.01, largo: 1, palabras: [5, 2, 6]}]},
        {tipo: 'texto', y: [0.415, 0.424], ancho: 0.27, renglones: [{g: 0.009, largo: 1, palabras: [7, 7, 2]}]},
        {tipo: 'texto', y: [0.345, 0.398], ancho: 0.48, renglones: [{g: 0.048, largo: 1, palabras: [3, 5]}]},
        {tipo: 'sello', y: 0.221, r: 0.037, x: -0.326, renglones: []},
        {tipo: 'texto', y: [0.247, 0.262], ancho: 0.17, x: 0.06, renglones: [{g: 0.015, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.205, 0.235], ancho: 0.285, x: 0.164, renglones: [{g: 0.03, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.165, 0.174], ancho: 0.3, renglones: [{g: 0.009, largo: 1, palabras: [9, 2, 4, 7]}]}
      ]
    },
    michters: {
      name: "Michter's", asp: 3.28, yFull: 0.63, pourable: true,
      // La de Michter's US*1. 996 px de alto por 304 de ancho maximo,
      // desajuste de area 0.76 %. El centro de las filas se mueve arriba
      // por el liston verde del cuello; el cuerpo esta centrado. Hombro del
      // 52 % al 63 %, cuello largo. Las etiquetas de papel tapan el cuello
      // hasta el 63 % y justo debajo ya hay liquido: yFull .63 por el
      // criterio de botanist.
      p: [[0,0.7204], [0.0156,0.8834], [0.0469,0.9829], [0.0781,0.9817], [0.1094,0.977], [0.1406,0.977], [0.1719,0.977], [0.2031,0.977], [0.2344,0.977], [0.2656,0.9805], [0.2969,0.972], [0.3281,0.9585], [0.3594,0.9792], [0.3906,0.9868], [0.4219,0.9913], [0.4531,0.9995], [0.4844,1], [0.5156,0.9823], [0.5469,0.9076], [0.5781,0.7242], [0.6094,0.4828], [0.6406,0.41], [0.6719,0.4051], [0.7031,0.3966], [0.7344,0.3997], [0.7656,0.3883], [0.7969,0.3719], [0.8281,0.3716], [0.8594,0.4096], [0.8906,0.3905], [0.9219,0.3716], [0.9531,0.3594], [0.9844,0.3098], [1,0.0976]],
      // Las marcas (tanda 4, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // el óvalo con su borde gastado, el alambique del centro (un dibujo grande),
      // la banda del cuello y las dos etiquetas de papel (la del hombro y la de
      // abajo), con su contorno. Los renglones siguen el óvalo: MICHTER'S y BARREL
      // STRENGTH en arco hacia arriba, TOASTED BARREL FINISH y KENTUCKY STRAIGHT
      // RYE WHISKEY hacia abajo (parábolas: el óvalo los curva más en las puntas),
      // EST. 1753 y US*1. No van: el texto chico del borde del óvalo ni lo escrito a
      // mano en las etiquetas de papel.
      marcas: [
        {tipo: 'dibujo', puntos: [[0.148, 0.113], [-0.167, 0.113], [-0.187, 0.117], [-0.338, 0.126], [-0.475, 0.1401], [-0.63, 0.1657], [-0.728, 0.1928], [-0.728, 0.1998], [-0.787, 0.2209], [-0.78, 0.2259], [-0.833, 0.258], [-0.839, 0.3193], [-0.826, 0.3233], [-0.839, 0.3363], [-0.82, 0.3424], [-0.826, 0.3504], [-0.807, 0.3564], [-0.8, 0.3705], [-0.748, 0.4006], [-0.695, 0.4157], [-0.656, 0.4217], [-0.623, 0.4347], [-0.495, 0.4543], [-0.351, 0.4694], [-0.089, 0.4794], [0.023, 0.4794], [0.193, 0.4744], [0.207, 0.4694], [0.266, 0.4694], [0.305, 0.4613], [0.331, 0.4644], [0.377, 0.4623], [0.564, 0.4398], [0.695, 0.4096], [0.715, 0.3946], [0.761, 0.3855], [0.807, 0.3544], [0.813, 0.3313], [0.833, 0.3203], [0.833, 0.2871], [0.807, 0.2681], [0.8, 0.241], [0.78, 0.2339], [0.78, 0.2259], [0.656, 0.1777], [0.59, 0.1616], [0.43, 0.136], [0.351, 0.128], [0.167, 0.117]]},
        {tipo: 'dibujo', puntos: [[0.03, 0.2164], [-0.089, 0.2164], [-0.148, 0.2194], [-0.223, 0.2319], [-0.262, 0.242], [-0.302, 0.247], [-0.315, 0.254], [-0.315, 0.2651], [-0.289, 0.2721], [-0.302, 0.2751], [-0.292, 0.2766], [-0.187, 0.2736], [-0.144, 0.2761], [-0.144, 0.2882], [-0.111, 0.2932], [-0.098, 0.2982], [-0.098, 0.3163], [-0.059, 0.3213], [-0.046, 0.3303], [-0.016, 0.3328], [0.007, 0.3233], [0.043, 0.3178], [0.069, 0.3168], [0.105, 0.3223], [0.085, 0.3313], [0.092, 0.3353], [0.141, 0.3368], [0.157, 0.3343], [0.144, 0.3153], [0.115, 0.3087], [0.066, 0.3042], [0.052, 0.3002], [0.098, 0.2882], [0.098, 0.2801], [0.161, 0.2786], [0.17, 0.2691], [0.236, 0.262], [0.249, 0.248], [0.21, 0.244], [0.144, 0.2269], [0.095, 0.2184]]},
        {tipo: 'dibujo', puntos: [[0.377, 0.7174], [0.331, 0.7194], [-0.364, 0.7184], [-0.357, 0.7214], [-0.318, 0.7224], [-0.289, 0.7289], [-0.311, 0.7324], [-0.344, 0.7284], [-0.367, 0.7319], [-0.348, 0.7369], [-0.367, 0.74], [-0.348, 0.7761], [-0.354, 0.7892], [-0.331, 0.7917], [-0.292, 0.7917], [-0.269, 0.7952], [-0.292, 0.7987], [-0.338, 0.7977], [-0.361, 0.8032], [-0.338, 0.8067], [-0.23, 0.8092], [-0.22, 0.8258], [0.134, 0.8258], [0.141, 0.8097], [0.338, 0.8057], [0.354, 0.8022], [0.334, 0.7922], [0.354, 0.7871], [0.374, 0.747], [0.374, 0.7359], [0.348, 0.7289], [0.38, 0.7249]]},
        {tipo: 'dibujo', puntos: [[0.41, 0.624], [0.331, 0.632], [0.174, 0.635], [-0.154, 0.634], [-0.193, 0.631], [-0.344, 0.632], [-0.37, 0.63], [-0.4, 0.6335], [-0.377, 0.6381], [-0.328, 0.6396], [-0.321, 0.6496], [-0.289, 0.6556], [-0.328, 0.6647], [-0.328, 0.6737], [-0.289, 0.6837], [-0.295, 0.6898], [-0.282, 0.6938], [-0.325, 0.6983], [-0.39, 0.6943], [-0.407, 0.6988], [-0.393, 0.7048], [0.364, 0.7053], [0.38, 0.7008], [0.387, 0.6315]]},
        {tipo: 'dibujo', puntos: [[0.187, 0.0387], [-0.534, 0.0417], [-0.718, 0.0487], [-0.738, 0.0477], [-0.715, 0.0552], [-0.728, 0.0592], [-0.721, 0.1104], [0.662, 0.1104], [0.656, 0.0693], [0.672, 0.0477], [0.554, 0.0437], [0.482, 0.0447], [0.449, 0.0417], [0.207, 0.0407]]},
        {tipo: 'texto', y: [0.297, 0.327], ancho: 0.626, renglones: [{g: 0.03, largo: 1, palabras: [9]}], arco: 0.4},
        {tipo: 'texto', y: [0.302, 0.32], ancho: 0.38, renglones: [{g: 0.015, largo: 1, palabras: [6, 8]}], arco: 0.4},
        {tipo: 'texto', y: [0.228, 0.258], ancho: 0.563, renglones: [{g: 0.03, largo: 1, palabras: [7, 6, 6]}], arco: -0.376},
        {tipo: 'texto', y: [0.224, 0.241], ancho: 0.727, renglones: [{g: 0.017, largo: 1, palabras: [8, 8, 3, 7]}], arco: -0.38},
        {tipo: 'texto', y: [0.29, 0.298], ancho: 0.082, x: -0.596, renglones: [{g: 0.008, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.262, 0.288], ancho: 0.138, x: -0.592, renglones: [{g: 0.026, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.27, 0.3], ancho: 0.155, x: 0.512, renglones: [{g: 0.03, largo: 1, palabras: [2, 1]}]}
      ],
    },
    woodford: {
      name: "Woodford Reserve", asp: 1.89, yFull: 0.66, pourable: true,
      // La de Woodford Reserve (foto de Axel, 2026-11-21). 603 px de alto
      // por 319 de ancho maximo, desajuste de area 0.48 %. La petaca ancha
      // y plana: la seccion no es redonda, pero la fraccion se cancela
      // (ver arriba). Cuerpo recto hasta la mitad, hombro redondo del 52 %
      // al 70 %, cuello corto con su tapa. yFull .66 medida viendo el
      // bourbon en la foto, justo antes del hombro.
      p: [[0,0.4932], [0.0156,0.8056], [0.0469,0.9805], [0.0781,1.0], [0.1094,1.0], [0.1406,1.0], [0.1719,1.0], [0.2031,1.0], [0.2344,1.0], [0.2656,1.0], [0.2969,0.9974], [0.3281,0.9981], [0.3594,0.9969], [0.3906,0.9967], [0.4219,0.9937], [0.4531,0.9937], [0.4844,0.9937], [0.5156,0.9918], [0.5469,0.9771], [0.5781,0.9432], [0.6094,0.8845], [0.6406,0.7807], [0.6719,0.6102], [0.7031,0.3197], [0.7344,0.245], [0.7656,0.2445], [0.7969,0.249], [0.8281,0.2673], [0.8594,0.2674], [0.8906,0.2665], [0.9219,0.2681], [0.9531,0.2696], [0.9844,0.2264], [1,0.0627]],
      // Las marcas (Axel, 2026-11-21, A2·7): la etiqueta del cuello, el sello, el nombre y la etiqueta de abajo.
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'etiqueta', y: [0.74, 0.81], ancho: 0.92, renglones: [{g: 0.0276, largo: 0.84, palabras: [4, 4]}]},
        {tipo: 'sello', y: 0.615, r: 0.05, renglones: [{g: 0.03, largo: 1.0, palabras: [2]}]},
        {tipo: 'texto', y: [0.43, 0.47], ancho: 0.86, renglones: [{g: 0.0225, largo: 0.685, palabras: [8, 7]}]},
        {tipo: 'etiqueta', y: [0.13, 0.22], ancho: 0.8, renglones: [{g: 0.0253, largo: 0.72, palabras: [3, 2, 1, 5]}, {g: 0.0253, largo: 0.668, palabras: [5, 7]}]}
      ]
    },
    basil_hayden: {
      name: "Basil Hayden", asp: 3.92, yFull: 0.7, pourable: true,
      // La de Basil Hayden. 992 px de alto. La foto trae la etiqueta de
      // cobre colgando a la derecha y la banda sobresaliendo a la
      // izquierda: se midio el lado izquierdo desde el eje del cuello,
      // saltando la banda (del 25 % al 42 %), y el cuerpo es una recta por
      // minimos cuadrados del 6 % al 58 %, que se abre un poco hacia el
      // hombro. Desajuste de area 3.32 %, casi todo de la banda que se dejo
      // fuera. Hombro del 58 % al 70 %. yFull .70 medida viendo el liquido
      // en la foto, debajo de la etiqueta del cuello.
      p: [[0,0.9442], [0.0156,0.9442], [0.0469,0.9442], [0.0781,0.9461], [0.1094,0.9495], [0.1406,0.9528], [0.1719,0.9562], [0.2031,0.9596], [0.2344,0.963], [0.2656,0.9663], [0.2969,0.9697], [0.3281,0.973], [0.3594,0.9765], [0.3906,0.9798], [0.4219,0.9832], [0.4531,0.9865], [0.4844,0.9899], [0.5156,0.9933], [0.5469,0.9967], [0.5781,1], [0.6094,0.9097], [0.6406,0.7275], [0.6719,0.4919], [0.7031,0.4237], [0.7344,0.4079], [0.7656,0.3965], [0.7969,0.3847], [0.8281,0.3751], [0.8594,0.3644], [0.8906,0.3776], [0.9219,0.3779], [0.9531,0.3883], [0.9844,0.3822], [1,0.1382]],
      // Las marcas (Axel, 2026-11-21, A2·7): la etiqueta del cuello, la grande del frente, la banda y el nombre.
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'etiqueta', y: [0.71, 0.86], ancho: 0.96, renglones: [{g: 0.0287, largo: 0.84, palabras: [4, 6]}]},
        {tipo: 'etiqueta', y: [0.04, 0.57], ancho: 0.9, renglones: []},
        {tipo: 'etiqueta', y: [0.29, 0.35], ancho: 1.06, renglones: []},
        {tipo: 'texto', y: [0.4, 0.46], ancho: 0.78, renglones: [{g: 0.0337, largo: 0.92, palabras: [5, 6]}]}
      ]
    },
    skrewball: {
      name: "Skrewball", asp: 3.37, yFull: 0.75, base: [0.057, 0.07], pourable: true,
      // La de Skrewball. La primera foto traia la etiqueta sobresaliendo y
      // un lado mal recortado, y de ahi salio un cilindro recto que Axel
      // rechazo ("estan mal disenadas"). Esta es de la segunda: JPG con
      // fondo blanco, la mascara va fila por fila del primer al ultimo
      // pixel que no es fondo. 550 px de alto por 163 de ancho maximo,
      // desajuste de area 0.95 %. Se angosta hacia la base (r .88), hombro
      // del 49 % al 62 %, cuello largo. yFull .75 medida viendo el liquido,
      // ya en el cuello.
      p: [[0,0.3742], [0.0156,0.7209], [0.0469,0.8802], [0.0781,0.8885], [0.1094,0.8943], [0.1406,0.9109], [0.1719,0.9127], [0.2031,0.9179], [0.2344,0.9257], [0.2656,0.9365], [0.2969,0.9423], [0.3281,0.9473], [0.3594,0.961], [0.3906,0.9673], [0.4219,0.9765], [0.4531,0.982], [0.4844,0.9917], [0.5156,0.9657], [0.5469,0.8759], [0.5781,0.6795], [0.6094,0.424], [0.6406,0.354], [0.6719,0.3374], [0.7031,0.3374], [0.7344,0.332], [0.7656,0.3223], [0.7969,0.319], [0.8281,0.3194], [0.8594,0.3165], [0.8906,0.3176], [0.9219,0.3212], [0.9531,0.3197], [0.9844,0.3136], [1,0.2025]],
      // Las marcas (tanda 4, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la etiqueta blanca y la oveja (un dibujo grande, con sus gotas), con su
      // contorno; SKREWBALL, PEANUT BUTTER WHISKEY y los dos renglones de TO THE
      // MISFITS. No van: WHISKEY WITH NATURAL FLAVORS ni la línea de 750 ML, letra
      // chica y tenue.
      marcas: [
        {tipo: 'dibujo', puntos: [[0.315, 0.1026], [-0.308, 0.1026], [-0.668, 0.1056], [-0.766, 0.1091], [-0.837, 0.481], [0.112, 0.479], [0.234, 0.481], [0.827, 0.4815], [0.766, 0.1111], [0.729, 0.1076]]},
        {tipo: 'dibujo', puntos: [[0.105, 0.2057], [0.068, 0.2102], [0.088, 0.2282], [0.088, 0.2432], [0.075, 0.2482], [0.037, 0.2528], [-0.044, 0.2528], [-0.088, 0.2482], [-0.108, 0.2382], [-0.108, 0.2262], [-0.088, 0.2202], [-0.112, 0.2157], [-0.132, 0.2157], [-0.142, 0.2232], [-0.129, 0.2262], [-0.129, 0.2402], [-0.163, 0.2533], [-0.186, 0.2578], [-0.22, 0.2578], [-0.258, 0.2513], [-0.258, 0.2392], [-0.285, 0.2402], [-0.278, 0.2513], [-0.359, 0.2623], [-0.373, 0.2683], [-0.373, 0.2793], [-0.42, 0.2893], [-0.441, 0.2983], [-0.441, 0.3093], [-0.373, 0.3253], [-0.373, 0.3373], [-0.346, 0.3463], [-0.275, 0.3539], [-0.193, 0.3539], [-0.153, 0.3569], [-0.132, 0.3609], [0.098, 0.3609], [0.146, 0.3549], [0.227, 0.3549], [0.275, 0.3519], [0.339, 0.3403], [0.353, 0.3233], [0.414, 0.3093], [0.414, 0.2963], [0.339, 0.2773], [0.339, 0.2643], [0.264, 0.2543], [0.251, 0.2503], [0.258, 0.2372], [0.237, 0.2372], [0.231, 0.2422], [0.244, 0.2462], [0.231, 0.2533], [0.207, 0.2578], [0.173, 0.2588], [0.146, 0.2568], [0.122, 0.2513], [0.108, 0.2292], [0.142, 0.2122]]},
        {tipo: 'texto', y: [0.388, 0.416], ancho: 0.703, renglones: [{g: 0.028, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.374, 0.383], ancho: 0.581, renglones: [{g: 0.009, largo: 1, palabras: [6, 6, 7]}]},
        {tipo: 'texto', y: [0.19, 0.197], ancho: 0.605, renglones: [{g: 0.007, largo: 1, palabras: [2, 3, 7, 5, 5]}]},
        {tipo: 'texto', y: [0.183, 0.189], ancho: 0.372, renglones: [{g: 0.006, largo: 1, palabras: [3, 10]}]}
      ],
    },
    malibu: {
      name: "Malibu", asp: 3.51, yFull: 0.74, pourable: true,
      // La de Malibu. Tambien de una segunda foto, tras rechazar la primera.
      // Botella blanca sobre fondo blanco: el hombro izquierdo no se
      // distingue del fondo, asi que se midio el borde derecho, limpio en
      // toda la altura, y se reflejo sobre el eje (x 164, fijo de arriba a
      // abajo). 1140 px de alto, desajuste de area 0.73 %. Cintura suave a
      // un tercio de la altura y hombro largo y caido del 58 % al 77 %. Es
      // opaca: yFull .74 por el criterio de botanist.
      p: [[0,0.3538], [0.0156,0.7436], [0.0469,0.9168], [0.0781,0.9676], [0.1094,0.9901], [0.1406,0.9919], [0.1719,0.9834], [0.2031,0.9759], [0.2344,0.9699], [0.2656,0.9588], [0.2969,0.9525], [0.3281,0.9446], [0.3594,0.9475], [0.3906,0.9508], [0.4219,0.9595], [0.4531,0.9703], [0.4844,0.9793], [0.5156,0.9933], [0.5469,0.9938], [0.5781,0.9694], [0.6094,0.8615], [0.6406,0.7082], [0.6719,0.5803], [0.7031,0.4866], [0.7344,0.4219], [0.7656,0.3873], [0.7969,0.379], [0.8281,0.3757], [0.8594,0.3756], [0.8906,0.394], [0.9219,0.3955], [0.9531,0.3844], [0.9844,0.3693], [1,0.2636]],
      // Las marcas (tanda 2, 2026-11-22, medidas sobre la foto con tools/marcas):
      // la cápsula negra con MALIBU en arco; el MALIBU grande en arco (∩), el
      // sol (un óvalo; en la foto, algo corrido a la izquierda), CARIBBEAN RUM
      // WITH, COCONUT LIQUEUR, ORIGINAL, la línea de los grados e IMPORTED,
      // impresos en el vidrio (sin papel). Las palmeras que salen del sol no
      // van.
      marcas: [
        {tipo: 'etiqueta', y: [0.836, 0.895], ancho: 1, renglones: []},
        {tipo: 'texto', y: [0.845, 0.861], ancho: 0.8, arco: 0.12, renglones: [{g: 0.016, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.464, 0.514], ancho: 0.86, arco: 0.13, renglones: [{g: 0.056, largo: 1, palabras: [6]}]},
        {tipo: 'etiqueta', y: [0.314, 0.445], ancho: 0.56, forma: 'ovalo', renglones: []},
        {tipo: 'texto', y: [0.273, 0.285], ancho: 0.61, renglones: [{g: 0.012, largo: 1, palabras: [9, 3, 4]}]},
        {tipo: 'texto', y: [0.253, 0.264], ancho: 0.54, renglones: [{g: 0.011, largo: 1, palabras: [7, 7]}]},
        {tipo: 'texto', y: [0.221, 0.231], ancho: 0.33, renglones: [{g: 0.01, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.18, 0.191], ancho: 0.54, renglones: [{g: 0.011, largo: 1, palabras: [3, 7, 3, 2]}]},
        {tipo: 'texto', y: [0.165, 0.174], ancho: 0.22, renglones: [{g: 0.009, largo: 1, palabras: [8]}]}
      ]
    },
    dewars: {
      name: "Dewar's", asp: 4.09, yFull: 0.78, pourable: true,
      // La de Dewar's White Label. Tambien de una segunda foto (JPG con
      // fondo blanco). En la primera se le habia quitado el pie; es de la
      // botella y se queda. 446 px de alto por 109 de ancho maximo,
      // desajuste de area 0.93 %; la tapa toca el borde de la foto y le
      // puede faltar algun pixel. Ancha en el hombro, se angosta hacia la
      // base y el pie se abre otra vez. yFull .78 medida viendo el liquido,
      // hasta la etiqueta roja del cuello.
      p: [[0,0.6086], [0.0156,0.8571], [0.0469,0.9882], [0.0781,0.9515], [0.1094,0.9155], [0.1406,0.8997], [0.1719,0.8991], [0.2031,0.8991], [0.2344,0.8991], [0.2656,0.9004], [0.2969,0.9102], [0.3281,0.916], [0.3594,0.9174], [0.3906,0.9312], [0.4219,0.9391], [0.4531,0.9482], [0.4844,0.9561], [0.5156,0.9633], [0.5469,0.9797], [0.5781,0.983], [0.6094,0.9902], [0.6406,0.9528], [0.6719,0.8363], [0.7031,0.6022], [0.7344,0.5098], [0.7656,0.5131], [0.7969,0.4705], [0.8281,0.4227], [0.8594,0.3709], [0.8906,0.3834], [0.9219,0.3965], [0.9531,0.3912], [0.9844,0.386], [1,0.3517]],
      // Las marcas (Axel, 2026-11-22, tanda 1, estilo A2·7): la etiqueta del cuello, la grande (con el borde de arriba hundido en el centro, ∪) con el nombre y "White Label", y la de abajo.
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'etiqueta', y: [0.8, 0.95], ancho: 0.95, renglones: []},
        {tipo: 'etiqueta', y: [0.33, 0.573], ancho: 0.95, arco: [-0.1, 0], renglones: []},
        {tipo: 'texto', y: [0.45, 0.53], ancho: 0.78, renglones: [{g: 0.045, largo: 0.78, palabras: [6]}]},
        {tipo: 'texto', y: [0.4, 0.455], ancho: 0.75, renglones: [{g: 0.03, largo: 0.75, palabras: [5, 5]}]},
        {tipo: 'etiqueta', y: [0.123, 0.265], ancho: 0.95, renglones: [{g: 0.018, largo: 0.85, palabras: [4, 5, 1, 4, 3]}]}
      ]
    },
    bulleit: {
      name: 'Bulleit', asp: 2.46, yFull: 0.74, pourable: true,
      // La de Bulleit. JPG con fondo blanco: la mascara va fila por fila,
      // del primer al ultimo pixel que no es fondo. 554 px de alto por 225
      // de ancho maximo, desajuste de area 0.65 %. Ancha y baja, hombro
      // casi cuadrado del 70 % al 80 %, cuello corto. yFull .74 medida
      // viendo el liquido en la foto.
      p: [[0,0.5185], [0.0156,0.8351], [0.0469,0.9446], [0.0781,0.9386], [0.1094,0.9499], [0.1406,0.9556], [0.1719,0.9556], [0.2031,0.9631], [0.2344,0.9644], [0.2656,0.9668], [0.2969,0.9663], [0.3281,0.9686], [0.3594,0.9733], [0.3906,0.9754], [0.4219,0.9822], [0.4531,0.9822], [0.4844,0.9822], [0.5156,0.9875], [0.5469,0.9911], [0.5781,0.9942], [0.6094,1], [0.6406,1], [0.6719,0.9946], [0.7031,0.9566], [0.7344,0.8708], [0.7656,0.6773], [0.7969,0.3427], [0.8281,0.2837], [0.8594,0.3043], [0.8906,0.3133], [0.9219,0.3156], [0.9531,0.3022], [0.9844,0.2905], [1,0.2059]],
      // Las marcas (Axel, 2026-11-22, tanda 1, estilo A2·7, corregidas sobre
      // la lámina): BULLEIT en relieve en arco suave y BOURBON recto (en la botella sólo el de arriba se curva), la tira oscura de borde roto (una cuña: su borde de arriba baja a la derecha) y la etiqueta, cuyos bordes suben 4.3° y 6° (de los trazos de Axel sobre la foto), con sus cuatro renglones a 5°.
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'texto', y: [0.565, 0.635], ancho: 0.85, arco: 0.05, renglones: [{g: 0.05, largo: 0.8, palabras: [7]}]},
        {tipo: 'texto', y: [0.49, 0.56], ancho: 0.85, renglones: [{g: 0.05, largo: 0.82, palabras: [7]}]},
        {tipo: 'texto', y: [0.365, 0.455], ancho: 0.8, renglones: [{g: 0.026, largo: 0.68, palabras: [8]}, {g: 0.026, largo: 0.64, palabras: [7]}]},
        {tipo: 'etiqueta', y: [0.266, 0.306], ancho: 1.0, forma: 'roto', pend: [-4.7, 4.3], renglones: []},
        {tipo: 'etiqueta', y: [0.089, 0.266], ancho: 1.0, pend: [4.3, 6], renglones: []},
        {tipo: 'texto', y: [0.137, 0.245], ancho: 0.9, rot: 5, renglones: [{g: 0.011, largo: 0.9, palabras: [9, 3, 4, 2, 3, 7, 6]}, {g: 0.028, largo: 0.82, palabras: [7, 7]}, {g: 0.013, largo: 0.6, palabras: [8, 7]}, {g: 0.012, largo: 0.85, palabras: [8, 8, 7, 7]}]}
      ]
    },
    buffalo_trace: {
      name: 'Buffalo Trace', asp: 2.9, yFull: 0.72, pourable: true,
      // La de Buffalo Trace. WEBP con fondo blanco, misma mascara. 1078 px
      // de alto por 372 de ancho maximo, desajuste de area 0.77 %. Un poco
      // mas angosta abajo, hombro redondo del 52 % al 64 % y cuello con
      // anillo. yFull .72 medida viendo el liquido, ya en el cuello.
      p: [[0,0.4122], [0.0156,0.7438], [0.0469,0.9396], [0.0781,0.9375], [0.1094,0.8918], [0.1406,0.8944], [0.1719,0.9031], [0.2031,0.9132], [0.2344,0.9232], [0.2656,0.9329], [0.2969,0.94], [0.3281,0.9497], [0.3594,0.9584], [0.3906,0.969], [0.4219,0.9806], [0.4531,0.9898], [0.4844,0.9957], [0.5156,0.9845], [0.5469,0.9317], [0.5781,0.7815], [0.6094,0.5568], [0.6406,0.4043], [0.6719,0.388], [0.7031,0.4222], [0.7344,0.4196], [0.7656,0.3883], [0.7969,0.3529], [0.8281,0.3179], [0.8594,0.3208], [0.8906,0.3231], [0.9219,0.3088], [0.9531,0.2994], [0.9844,0.3039], [1,0.1935]],
      // Las marcas (Axel, 2026-11-22, tanda 1, estilo A2·7): la etiqueta del bisonte, el nombre y los tres renglones de abajo.
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'etiqueta', y: [0.28, 0.45], ancho: 0.95, forma: 'roto', rot: 4, renglones: []},
        {tipo: 'texto', y: [0.19, 0.235], ancho: 0.92, renglones: [{g: 0.04, largo: 0.9, palabras: [7, 5]}]},
        {tipo: 'texto', y: [0.11, 0.17], ancho: 0.7, renglones: [{g: 0.012, largo: 0.6, palabras: [8]}, {g: 0.012, largo: 0.9, palabras: [8, 7]}, {g: 0.012, largo: 0.55, palabras: [7]}]}
      ]
    },
    bols: {
      name: 'Bols', asp: 3.55, yFull: 0.69, pourable: true,
      // La de los licores Bols (foto del Blue Curacao). WEBP con fondo
      // blanco. 898 px de alto por 253 de ancho maximo, desajuste de area
      // 0.89 %. Una campana: se abre abajo y sube en cono del 27 % al 70 %
      // hasta el cuello. yFull .69 medida viendo el azul en la foto; mas
      // arriba lo tapa la etiqueta del cuello.
      p: [[0,0.2279], [0.0156,0.6343], [0.0469,0.8584], [0.0781,0.8909], [0.1094,0.918], [0.1406,0.9442], [0.1719,0.9681], [0.2031,0.9884], [0.2344,0.9994], [0.2656,0.9977], [0.2969,0.9774], [0.3281,0.9561], [0.3594,0.9219], [0.3906,0.8759], [0.4219,0.7976], [0.4531,0.7316], [0.4844,0.6698], [0.5156,0.6084], [0.5469,0.5597], [0.5781,0.5165], [0.6094,0.4788], [0.6406,0.4496], [0.6719,0.4259], [0.7031,0.415], [0.7344,0.4067], [0.7656,0.3962], [0.7969,0.3855], [0.8281,0.3751], [0.8594,0.3607], [0.8906,0.3636], [0.9219,0.3615], [0.9531,0.3624], [0.9844,0.3403], [1,0.191]],
      // Las marcas (tanda 4, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la etiqueta blanca del cuerpo, la del cuello (BLUE CURAÇAO y las frutas) y la
      // cápsula impresa de arriba, con su contorno. Los renglones: Bols (la firma
      // grande, como un renglón), Amsterdam inclinado (12°), BLUE, CURACAO, NATURAL y
      // BOTANICALS. No van: BOLS, LIQUEUR, CRAFTED WITH y 1575 (chicos), ni el
      // relieve del vidrio de abajo (una firma en el vidrio).
      marcas: [
        {tipo: 'dibujo', puntos: [[0.198, 0.8456], [-0.262, 0.8456], [-0.31, 0.8523], [-0.361, 0.8528], [-0.345, 0.8562], [-0.353, 0.9108], [-0.329, 0.9153], [-0.361, 0.9231], [-0.349, 0.9303], [0.313, 0.9298], [0.321, 0.9242], [0.29, 0.9164], [0.313, 0.9119], [0.321, 0.8528], [0.23, 0.8501]]},
        {tipo: 'dibujo', puntos: [[0.405, 0.7007], [-0.433, 0.7012], [-0.433, 0.7135], [-0.417, 0.7168], [-0.425, 0.7358], [-0.401, 0.7402], [-0.417, 0.7436], [-0.417, 0.7614], [-0.401, 0.7648], [-0.409, 0.7893], [-0.381, 0.7899], [-0.361, 0.7938], [-0.409, 0.8016], [-0.381, 0.8456], [0.345, 0.845], [0.385, 0.757], [0.401, 0.7536]]},
        {tipo: 'dibujo', puntos: [[0.889, 0.3841], [0.861, 0.3857], [0.853, 0.3958], [0.802, 0.3997], [0.484, 0.393], [-0.159, 0.3907], [-0.198, 0.3841], [-0.27, 0.3919], [-0.516, 0.393], [-0.825, 0.3997], [-0.869, 0.3946], [-0.897, 0.3841], [-0.901, 0.3891], [-0.829, 0.4091], [-0.742, 0.4493], [-0.694, 0.4838], [-0.623, 0.5095], [-0.615, 0.524], [-0.599, 0.524], [-0.615, 0.5184], [-0.599, 0.5095], [-0.548, 0.5056], [-0.278, 0.5045], [-0.254, 0.5067], [-0.111, 0.5067], [-0.079, 0.5033], [0.024, 0.5022], [0.063, 0.5067], [0.214, 0.5067], [0.238, 0.5045], [0.524, 0.5056], [0.583, 0.5117], [0.587, 0.5245], [0.607, 0.5017], [0.639, 0.4961], [0.806, 0.4136], [0.877, 0.3946]]},
        {tipo: 'texto', y: [0.435, 0.475], ancho: 0.668, x: -0.307, renglones: [{g: 0.04, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.88, 0.889], ancho: 0.593, x: 0.138, renglones: [{g: 0.009, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.869, 0.878], ancho: 0.692, x: 0.083, renglones: [{g: 0.009, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.806, 0.822], ancho: 0.57, renglones: [{g: 0.016, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.787, 0.803], ancho: 0.652, renglones: [{g: 0.016, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.407, 0.423], ancho: 0.42, x: 0.04, rot: 12, renglones: [{g: 0.014, largo: 1, palabras: [9]}]}
      ],
    },
    bacardi: {
      name: 'Bacardí', asp: 4.13, yFull: 0.71, pourable: true,
      // La de Bacardi Superior. JPG con fondo blanco y vidrio transparente.
      // La foto trae la sombra del piso pegada a la base, un ovalo gris
      // claro (227-232) que con el umbral de siempre (235) salia como un
      // ensanche. Esas filas (la base) se midieron con 215; el resto con
      // 235, porque con 215 el borde del vidrio claro se perdia en medio
      // cuerpo (desajuste 6.2 %). 971 px de alto, desajuste de area 0.91 %.
      // Recta y alta, hombro del 64 % al 73 %. El ron es transparente:
      // yFull .71 por el criterio de botanist.
      p: [[0,0.261], [0.0156,0.7735], [0.0469,0.961], [0.0781,0.9526], [0.1094,0.9341], [0.1406,0.9311], [0.1719,0.9332], [0.2031,0.9366], [0.2344,0.9406], [0.2656,0.9447], [0.2969,0.9507], [0.3281,0.9529], [0.3594,0.9539], [0.3906,0.9553], [0.4219,0.9599], [0.4531,0.961], [0.4844,0.9609], [0.5156,0.9643], [0.5469,0.9633], [0.5781,0.9657], [0.6094,0.9841], [0.6406,0.9942], [0.6719,0.9262], [0.7031,0.6386], [0.7344,0.4226], [0.7656,0.4018], [0.7969,0.4011], [0.8281,0.402], [0.8594,0.4], [0.8906,0.3999], [0.9219,0.3942], [0.9531,0.3946], [0.9844,0.3763], [1,0.173]],
      // Las marcas (Axel, 2026-11-22, tanda 1, estilo A2·7): la etiqueta del cuello, la grande (del 28.3 al 55.9 %, con el medallón del murciélago montado sobre su borde de arriba), el nombre, "Superior" y la pequeña de abajo ("Establecido en Cuba", recta: Axel, la inclinación de sus trazos era del trazo, no de la etiqueta), medidas con los trazos de Axel.
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'etiqueta', y: [0.79, 0.84], ancho: 0.9, renglones: [{g: 0.02, largo: 0.7, palabras: [5, 3]}]},
        {tipo: 'etiqueta', y: [0.283, 0.559], ancho: 0.92, renglones: []},
        {tipo: 'sello', y: 0.553, r: 0.043, renglones: []},
        {tipo: 'etiqueta', y: [0.155, 0.227], ancho: 0.92, renglones: []},
        {tipo: 'texto', y: [0.43, 0.49], ancho: 0.8, renglones: [{g: 0.05, largo: 0.8, palabras: [7]}]},
        {tipo: 'texto', y: [0.39, 0.42], ancho: 0.5, renglones: [{g: 0.02, largo: 0.5, palabras: [8]}]}
      ]
    },
    t1800: {
      name: '1800 Reposado', asp: 2.61, yFull: 0.74, pourable: true,
      // La de 1800 Reposado. JPG con fondo blanco: la mascara va fila por
      // fila, del primer al ultimo pixel que no es fondo. 447 px de alto
      // por 171 de ancho maximo, desajuste de area 0.81 %. Botella de
      // cuatro caras (tratada como redonda, como Red Label) que se abre
      // hacia la base, hombro del 70 % al 77 % y la tapa dorada mas ancha
      // que el cuello. yFull .74 medida viendo el liquido; mas arriba lo
      // tapa la etiqueta del cuello.
      p: [[0,0.8655], [0.0156,0.9261], [0.0469,0.9933], [0.0781,0.9871], [0.1094,0.9804], [0.1406,0.9607], [0.1719,0.9511], [0.2031,0.9332], [0.2344,0.9231], [0.2656,0.9106], [0.2969,0.8981], [0.3281,0.8872], [0.3594,0.8776], [0.3906,0.8684], [0.4219,0.8534], [0.4531,0.8434], [0.4844,0.8349], [0.5156,0.8275], [0.5469,0.8145], [0.5781,0.8041], [0.6094,0.7966], [0.6406,0.7849], [0.6719,0.7698], [0.7031,0.7302], [0.7344,0.5113], [0.7656,0.3158], [0.7969,0.3037], [0.8281,0.3033], [0.8594,0.312], [0.8906,0.444], [0.9219,0.4854], [0.9531,0.4854], [0.9844,0.4395], [1,0.2885]],
      // Las marcas (tanda 2, 2026-11-22, medidas sobre la foto con tools/marcas):
      // la etiqueta del cuello; el medallón (un óvalo) sobre la etiqueta roja
      // (del 38.5 al 57.7 %), sus dos renglones de arriba, 1800, TEQUILA y
      // 100% AGAVE AZUL; la etiqueta blanca de abajo (del 14.1 al 26.7 %) con
      // su sello a la izquierda, Reposado, el TEQUILA de la derecha (corrido,
      // x) y el renglón de abajo. La cinta de bajo Reposado no va.
      marcas: [
        {tipo: 'etiqueta', y: [0.765, 0.87], ancho: 1, renglones: []},
        {tipo: 'etiqueta', y: [0.568, 0.613], ancho: 0.23, forma: 'ovalo', renglones: []},
        {tipo: 'etiqueta', y: [0.385, 0.577], ancho: 0.74, renglones: []},
        {tipo: 'texto', y: [0.536, 0.544], ancho: 0.42, renglones: [{g: 0.008, largo: 1, palabras: [6, 1, 4, 7]}]},
        {tipo: 'texto', y: [0.519, 0.531], ancho: 0.22, renglones: [{g: 0.011, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.452, 0.501], ancho: 0.52, renglones: [{g: 0.049, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.423, 0.432], ancho: 0.31, renglones: [{g: 0.009, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.398, 0.409], ancho: 0.31, renglones: [{g: 0.008, largo: 1, palabras: [4, 5, 4]}]},
        {tipo: 'etiqueta', y: [0.141, 0.267], ancho: 0.74, renglones: []},
        {tipo: 'sello', y: 0.211, r: 0.037, x: -0.54, renglones: []},
        {tipo: 'texto', y: [0.183, 0.243], ancho: 0.41, renglones: [{g: 0.05, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.179, 0.188], ancho: 0.1, x: 0.56, renglones: [{g: 0.008, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.148, 0.156], ancho: 0.65, renglones: [{g: 0.008, largo: 1, palabras: [5, 2, 6, 9, 10]}]}
      ]
    },
    v360: {
      name: '360', asp: 4.208, yFull: 0.735, pourable: true,
      // La de 360 Vodka. REHECHA el 2026-12-02 (tanda 8) de la foto que mandó
      // Axel (Double Chocolate, 281 × 1024, fondo negro): la de antes salía
      // de una de 103 px de ancho y no calzaba con ésta (el hombro corrido y
      // una esbeltez de 3.94 contra 4.21). El cierre de alambre (swing-top)
      // y la placa de cobre del cuello sobresalen por los dos lados y se
      // recortan al ancho del cuello (0.373), como antes: no son vidrio ni
      // guardan líquido. Es transparente: yFull, la altura donde cabe el
      // 95 % del volumen (0.735; era 0.73 a ojo). El cuerpo, recto de 0.03
      // a 0.56 (Axel: "le pusiste un bump y no lleva"): las bajadas a 0.98
      // que daba esta foto son brillos del vidrio sobre el negro.
      p: [[0,0.339], [0.001,0.4492], [0.002,0.4492], [0.003,0.5508], [0.005,0.6695], [0.0071,0.7458], [0.0111,0.8559], [0.0141,0.9068], [0.0212,0.9661], [0.0302,1], [0.5595,1], [0.5726,0.9831], [0.5948,0.9915], [0.623,0.9746], [0.6371,0.9492], [0.6562,0.8898], [0.6694,0.8305], [0.6875,0.7203], [0.7006,0.6102], [0.7107,0.5], [0.7188,0.4322], [0.7349,0.3814], [0.78,0.373], [0.97,0.373], [0.98,0.331], [0.99,0.263], [1,0.153]],
      // Las marcas (tanda 6, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py;
      // foto de 103 px de ancho). Todo va impreso en el vidrio: el medallón del 360
      // (calcada la mitad izquierda y reflejada: el brillo de la derecha la mordía;
      // su base va detrás de la cinta), la cinta de Double Chocolate, que ENVUELVE
      // (arriba medida columna a columna, de 0.42 en el canto a 0.436 al centro;
      // abajo 0.358 en los lados, y al centro la tapan los bombones: 0.366 es la
      // misma curva), el panel marrón de abajo (calcada la mitad derecha: los
      // rayos mordían la izquierda) y el tubo dorado del cuello, que va por DENTRO
      // del vidrio (el vidrio claro se ve a sus lados: no envuelve). Texto: 360 y
      // Double Chocolate en arco. No van: los bombones (una foto), los rayos, el
      // texto del panel (letra chica) y el medallón del cuello (relieve chico).
      marcas: [
        // La etiqueta de los rayos (tanda 8, foto de 281 px de ancho): da la
        // vuelta a la botella, de 0.036 a 0.42 (0.423 a la izquierda, 0.419 a
        // la derecha). Encima van el medallón, la cinta y el panel de antes.
        {tipo: 'dibujo', puntos: [[-1.15, 0.42], [1.15, 0.42], [1.15, 0.036], [-1.15, 0.036]]},
        {tipo: 'dibujo', puntos: [[-0.5, 0.433], [-0.56, 0.46], [-0.583, 0.486], [-0.563, 0.509], [-0.485, 0.5355], [-0.301, 0.5611], [-0.087, 0.5733], [0.087, 0.5733], [0.301, 0.5611], [0.485, 0.5355], [0.563, 0.509], [0.583, 0.486], [0.56, 0.46], [0.5, 0.433]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.42], [-0.85, 0.425], [-0.6, 0.43], [-0.3, 0.434], [0, 0.436], [0.3, 0.434], [0.6, 0.43], [0.85, 0.425], [1.15, 0.42], [1.15, 0.355], [0.85, 0.358], [0.5, 0.363], [0, 0.366], [-0.5, 0.363], [-0.85, 0.358], [-1.15, 0.355]]},
        {tipo: 'dibujo', puntos: [[-0.447, 0.211], [0.447, 0.211], [0.447, 0.1027], [0.408, 0.0978], [0.398, 0.0819], [-0.398, 0.0819], [-0.408, 0.0978], [-0.447, 0.1027]]},
        {tipo: 'dibujo', puntos: [[0, 0.787], [-0.146, 0.7787], [-0.233, 0.7815], [-0.233, 0.94], [-0.2, 0.958], [-0.12, 0.967], [0, 0.9694], [0.12, 0.967], [0.2, 0.958], [0.233, 0.94], [0.233, 0.7815], [0.146, 0.7787]]},
        {tipo: 'texto', y: [0.448, 0.537], ancho: 0.4675, x: 0.0275, renglones: [{g: 0.089, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.3835, 0.4085], ancho: 0.815, x: -0.025, arco: 0.053, renglones: [{g: 0.025, largo: 1, palabras: [6, 9]}]}
      ],
    },
    absolut: {
      name: 'Absolut', asp: 3.105, yFull: 0.765, pourable: true,
      // La de Absolut (tanda 8, 2026-12-02), de la foto de Absolut Raspberri
      // que mandó Axel (340 × 1040, fondo blanco). La botella es la misma en
      // todos los Absolut, y también la distribución de la etiqueta (abajo).
      // yFull: donde llega el líquido rosa.
      p: [[0,0.2216], [0.001,0.4012], [0.0019,0.4012], [0.0029,0.497], [0.0039,0.7365], [0.0048,0.7485], [0.0058,0.7964], [0.0068,0.8144], [0.0087,0.8922], [0.0125,0.9401], [0.0222,0.976], [0.0357,0.994], [0.0878,1], [0.6699,0.994], [0.6988,0.9401], [0.7181,0.8743], [0.7297,0.8144], [0.7432,0.7246], [0.75,0.6647], [0.7577,0.5749], [0.7587,0.5449], [0.7645,0.4671], [0.7683,0.4431], [0.778,0.4251], [0.7896,0.3473], [0.8069,0.3353], [0.9218,0.3293], [0.9237,0.3413], [0.9266,0.3892], [0.9295,0.3952], [0.9952,0.3952], [0.9971,0.3832], [0.9981,0.3473], [0.999,0.3473], [1,0.2515]],
      // Las marcas (tanda 8), de la foto de Raspberri: Axel la mandó a
      // propósito ("el contraste del color hace que el texto se note […] la
      // distribución de la etiqueta es la misma") para Absolut, Citron y
      // Pear: dos textos grandes, ABSOLUT y debajo el sabor, y lo demás en
      // su sitio. Las alturas se midieron por las letras claras sobre el rojo;
      // el SUBTÍTULO es el de Raspberri (9 letras): en Citron o Pear es más
      // corto, pero su ALTURA, que es lo que cuenta para el nivel, es la
      // misma. Anchos de los manuscritos y del panel, leídos en la rejilla.
      marcas: [
        // El sello del retrato.
        {tipo: 'dibujo', puntos: [[0.260, 0.7200], [0.240, 0.7338], [0.184, 0.7455], [0.099, 0.7533], [0.000, 0.7560], [-0.099, 0.7533], [-0.184, 0.7455], [-0.240, 0.7338], [-0.260, 0.7200], [-0.240, 0.7062], [-0.184, 0.6945], [-0.099, 0.6867], [-0.000, 0.6840], [0.099, 0.6867], [0.184, 0.6945], [0.240, 0.7062]]},
        {tipo: 'texto', y: [0.560, 0.627], ancho: 0.95, renglones: [{g: 0.067, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.490, 0.556], ancho: 0.95, renglones: [{g: 0.066, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.463, 0.475], ancho: 0.62, renglones: [{g: 0.012, largo: 1, palabras: [9, 8, 5]}]},
        {tipo: 'texto', y: [0.413, 0.447], ancho: 0.85, x: 0.05, renglones: [{g: 0.034, largo: 1, palabras: [4, 2, 3, 7]}]},
        {tipo: 'texto', y: [0.365, 0.400], ancho: 0.75, x: 0.02, renglones: [{g: 0.035, largo: 1, palabras: [2, 4, 7]}]},
        {tipo: 'texto', y: [0.313, 0.348], ancho: 0.82, x: 0.05, renglones: [{g: 0.035, largo: 1, palabras: [7, 5, 4]}]},
        // El panel blanco de abajo (0.164–0.261 en tres columnas).
        {tipo: 'dibujo', puntos: [[-0.86, 0.164], [0.86, 0.164], [0.86, 0.261], [-0.86, 0.261]]},
        {tipo: 'texto', y: [0.103, 0.123], ancho: 0.85, renglones: [{g: 0.020, largo: 1, palabras: [7, 2, 6]}]},
        // La tapa (envuelve).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.924], [-1.15, 0.924]]}
      ],
    },
    angels_envy: {
      name: "Angel's Envy", asp: 2.752, yFull: 0.775, pourable: true,
      // La de Angel's Envy (tanda 8), de la foto de Axel (1000 × 1000, fondo
      // transparente). yFull: donde llega el ámbar en la foto.
      p: [[0,0.6749], [0.002,0.686], [0.005,0.73], [0.01,0.7466], [0.018,0.7466], [0.0481,0.7025], [0.0882,0.7025], [0.4479,0.9945], [0.521,0.9945], [0.5721,0.9449], [0.6413,0.8072], [0.6894,0.6529], [0.7455,0.405], [0.7635,0.3444], [0.7866,0.2893], [0.8186,0.2672], [0.9098,0.2672], [0.9128,0.2893], [0.995,0.2893], [0.996,0.2837], [0.998,0.2452], [0.999,0.2452], [1,0.1846]],
      // Las marcas (tanda 8). No van: las alas (líneas blancas finas sobre el
      // licor, no se calcan limpias) ni la firma de Lincoln Henderson.
      marcas: [
        // La etiqueta morada de abajo, con las esquinas recortadas (0.160–
        // 0.243 en tres columnas; el morado llega a ±0.57 y el borde blanco
        // a ±0.6).
        {tipo: 'dibujo', puntos: [[-0.6, 0.232], [-0.57, 0.243], [0.57, 0.243], [0.6, 0.232], [0.6, 0.171], [0.57, 0.16], [-0.57, 0.16], [-0.6, 0.171]]},
        // La tira del cuello (±0.105, medida por su rojo) y su medallón.
        {tipo: 'dibujo', puntos: [[-0.105, 0.845], [-0.105, 0.995], [0.105, 0.995], [0.105, 0.845]]},
        {tipo: 'dibujo', puntos: [[0.116, 0.8180], [0.107, 0.8260], [0.082, 0.8328], [0.044, 0.8374], [0.000, 0.8390], [-0.044, 0.8374], [-0.082, 0.8328], [-0.107, 0.8260], [-0.116, 0.8180], [-0.107, 0.8100], [-0.082, 0.8032], [-0.044, 0.7986], [-0.000, 0.7970], [0.044, 0.7986], [0.082, 0.8032], [0.107, 0.8100]]},
        {tipo: 'texto', y: [0.503, 0.544], ancho: 0.75, x: -0.06, renglones: [{g: 0.041, largo: 1, palabras: [6, 4]}]},
        {tipo: 'texto', y: [0.623, 0.632], ancho: 0.30, renglones: [{g: 0.009, largo: 1, palabras: [4, 3, 7, 2]}]},
        {tipo: 'texto', y: [0.124, 0.144], ancho: 0.23, x: -0.10, renglones: [{g: 0.020, largo: 1, palabras: [5]}]}
      ],
    },
    titos: {
      name: "Tito's", asp: 3.71, yFull: 0.771, pourable: true,
      // La de Tito's (tanda 8), de la foto de Axel (1000 × 1000, fondo
      // transparente). Transparente: yFull donde cabe el 95 % del volumen.
      p: [[0,0.316], [0.001,0.3606], [0.002,0.3606], [0.004,0.4944], [0.007,0.6059], [0.008,0.6283], [0.009,0.6803], [0.015,0.7993], [0.0211,0.8662], [0.0271,0.9108], [0.0361,0.948], [0.0471,0.9703], [0.4303,0.9777], [0.5898,1], [0.6229,0.9331], [0.6399,0.8662], [0.659,0.7398], [0.678,0.5836], [0.6901,0.5242], [0.6981,0.5019], [0.8154,0.3978], [0.8857,0.3532], [0.9077,0.3532], [0.9137,0.3829], [0.9218,0.368], [0.9288,0.3978], [0.989,0.3755], [0.994,0.3309], [0.996,0.2937], [0.998,0.2342], [0.999,0.2342], [1,0.2119]],
      // Las marcas (tanda 8, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La etiqueta de papel, que da la vuelta: recta arriba (0.524 en las
        // tres columnas) y abajo baja un poco al centro (0.076 → 0.069).
        {tipo: 'dibujo', puntos: [[-1.15, 0.524], [1.15, 0.524], [1.15, 0.076], [0.7, 0.076], [0.35, 0.071], [0, 0.069], [-0.35, 0.071], [-0.7, 0.076], [-1.15, 0.076]]},
        // La tapa de cobre (envuelve).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.932], [-1.15, 0.932]]},
        // El óvalo del alambique, calcado (mitad izquierda, reflejada: los
        // rayos del sol mordían la derecha).
        {tipo: 'dibujo', puntos: [[-0.089, 0.2934], [-0.216, 0.2964], [-0.394, 0.3054], [-0.491, 0.3144], [-0.554, 0.324], [-0.613, 0.343], [-0.613, 0.3591], [-0.591, 0.3681], [-0.539, 0.3791], [-0.468, 0.3877], [-0.29, 0.3997], [-0.164, 0.4037], [0.0, 0.4047], [0.164, 0.4037], [0.29, 0.3997], [0.468, 0.3877], [0.539, 0.3791], [0.591, 0.3681], [0.613, 0.3591], [0.613, 0.343], [0.554, 0.324], [0.491, 0.3144], [0.394, 0.3054], [0.216, 0.2964], [0.089, 0.2934]]},
        {tipo: 'texto', y: [0.429, 0.499], ancho: 0.74, renglones: [{g: 0.070, largo: 1, palabras: [6]}]},
        // "Handmade": su ancho se LEYÓ en la rejilla (0.62); encima están los
        // rayos y renglones.py no tenía vidrio limpio con qué comparar.
        {tipo: 'texto', y: [0.226, 0.279], ancho: 0.62, renglones: [{g: 0.053, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.185, 0.208], ancho: 0.40, renglones: [{g: 0.023, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.141, 0.175], ancho: 0.71, renglones: [{g: 0.013, largo: 1, palabras: [5, 7, 8, 5]}, {g: 0.013, largo: 1, palabras: [7, 2, 2, 3, 9, 3, 5]}]},
        {tipo: 'texto', y: [0.110, 0.130], ancho: 0.76, renglones: [{g: 0.012, largo: 1, palabras: [6, 1, 5]}]}
      ],
    },
    bombay: {
      name: 'Bombay Sapphire', asp: 3.23, yFull: 0.778, pourable: true,
      // La de Bombay Sapphire (tanda 8), de la foto de Axel. OJO: la foto es
      // la de 1 L y lo que tienen es la de 750 (no se ha comprobado que la
      // 750 tenga la misma proporción). Botella cuadrada vista de frente; la
      // etiqueta "IMPORTED" del cuello sobresale por la derecha y no cuenta
      // (se mide el lado más angosto). Vidrio azul: yFull, el 95 % del volumen.
      p: [[0,0.4045], [0.001,0.877], [0.003,0.8835], [0.006,0.9223], [0.009,0.9288], [0.011,0.9547], [0.015,0.9547], [0.0211,0.9871], [0.0271,0.9806], [0.0471,1], [0.0602,0.9871], [0.0752,0.9417], [0.1494,0.9612], [0.326,0.9547], [0.3551,0.9417], [0.6249,0.9417], [0.679,0.9547], [0.6921,0.9741], [0.6991,0.9676], [0.7292,0.9935], [0.7332,0.9871], [0.7452,0.9159], [0.7472,0.89], [0.7503,0.877], [0.7513,0.8511], [0.7553,0.8382], [0.7573,0.8058], [0.7633,0.7735], [0.7653,0.7476], [0.7673,0.7476], [0.7693,0.7217], [0.7713,0.7217], [0.7723,0.7023], [0.7783,0.6634], [0.7803,0.6375], [0.7944,0.5405], [0.8124,0.4563], [0.8265,0.4175], [0.8506,0.3722], [0.8877,0.3657], [0.8947,0.3463], [0.9037,0.3722], [0.9759,0.3657], [0.9829,0.3916], [0.991,0.3851], [0.995,0.3398], [0.996,0.301], [0.997,0.1974], [0.998,0.1974], [1,0.0809]],
      // Las marcas (tanda 8), de la foto de 1 L: hasta ver la de 750, pueden
      // no caer en su sitio en la botella que tienen.
      marcas: [
        // El panel blanco de la etiqueta, con su arco arriba (calcado y hecho
        // simétrico: la perspectiva lo corría 0.02 a la izquierda).
        {tipo: 'dibujo', puntos: [[-0.57, 0.088], [0.57, 0.088], [0.57, 0.656], [0.45, 0.668], [0.3, 0.676], [0.11, 0.682], [-0.11, 0.682], [-0.3, 0.676], [-0.45, 0.668], [-0.57, 0.656]]},
        // El marco del retrato y la joya de debajo.
        {tipo: 'dibujo', puntos: [[0.320, 0.5320], [0.296, 0.5530], [0.226, 0.5709], [0.122, 0.5828], [0.000, 0.5870], [-0.122, 0.5828], [-0.226, 0.5709], [-0.296, 0.5530], [-0.320, 0.5320], [-0.296, 0.5110], [-0.226, 0.4931], [-0.122, 0.4812], [-0.000, 0.4770], [0.122, 0.4812], [0.226, 0.4931], [0.296, 0.5110]]},
        {tipo: 'dibujo', puntos: [[0.160, 0.4620], [0.148, 0.4716], [0.113, 0.4797], [0.061, 0.4851], [0.000, 0.4870], [-0.061, 0.4851], [-0.113, 0.4797], [-0.148, 0.4716], [-0.160, 0.4620], [-0.148, 0.4524], [-0.113, 0.4443], [-0.061, 0.4389], [-0.000, 0.4370], [0.061, 0.4389], [0.113, 0.4443], [0.148, 0.4524]]},
        // BOMBAY y SAPPHIRE en arco (por la altura de sus puntas; leídos en
        // la rejilla ampliada).
        {tipo: 'texto', y: [0.603, 0.633], ancho: 0.47, arco: 0.014, renglones: [{g: 0.030, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.420, 0.455], ancho: 0.47, arco: -0.015, renglones: [{g: 0.035, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.359, 0.386], ancho: 0.25, renglones: [{g: 0.027, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.342, 0.352], ancho: 0.27, renglones: [{g: 0.010, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.320, 0.335], ancho: 0.35, renglones: [{g: 0.015, largo: 1, palabras: [3, 3]}]},
        {tipo: 'texto', y: [0.289, 0.305], ancho: 0.24, renglones: [{g: 0.016, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.268, 0.278], ancho: 0.33, renglones: [{g: 0.010, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.211, 0.245], ancho: 0.31, renglones: [{g: 0.017, largo: 1, palabras: [4, 8]}, {g: 0.014, largo: 1, palabras: [6, 10]}]},
        {tipo: 'texto', y: [0.170, 0.185], ancho: 0.32, renglones: [{g: 0.015, largo: 1, palabras: [4, 1, 4, 6]}]},
        {tipo: 'texto', y: [0.124, 0.147], ancho: 0.29, renglones: [{g: 0.007, largo: 1, palabras: [8]}, {g: 0.010, largo: 1, palabras: [7, 2, 7]}]}
      ],
    },
    caravella: {
      name: 'Caravella', asp: 4.004, yFull: 0.86, pourable: true,
      // La de Caravella Limoncello (tanda 8), de la foto de Axel (1000 ×
      // 1000, fondo blanco). La rosca de la tapa daba dientes: arriba se
      // dejó el ancho del cuello. yFull: donde llega el amarillo. El CUERPO
      // va recto (Axel: "Caravella tiene bordes muy irregulares"): es un
      // cilindro, y la foto lo daba más angosto abajo (0.90 contra 0.99)
      // porque el vidrio esmerilado claro se confunde con el fondo blanco.
      // El pie, el hombro y el cuello, los de la foto alisados (mediana de
      // 31 filas).
      p: [[0,0.46], [0.004,0.52], [0.01,0.58], [0.017,0.65], [0.042,0.85], [0.06,0.93], [0.085,0.97], [0.11,1], [0.757,1], [0.784,0.95], [0.797,0.885], [0.81,0.8], [0.83,0.65], [0.853,0.48], [0.866,0.42], [0.893,0.388], [0.975,0.388], [0.985,0.41], [0.995,0.36], [1,0.3]],
      // Las marcas (tanda 8), medidas en la misma foto.
      marcas: [
        // La etiqueta de papel, que da la vuelta: arriba recta (0.659 en las
        // tres columnas), abajo baja al centro (0.317 en los lados, 0.302).
        {tipo: 'dibujo', puntos: [[-1.15, 0.659], [1.15, 0.659], [1.15, 0.317], [0.6, 0.315], [0.3, 0.307], [0, 0.302], [-0.3, 0.307], [-0.6, 0.317], [-1.15, 0.319]]},
        // La tapa de rosca (envuelve).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.936], [-1.15, 0.936]]},
        // El limón, calcado por su amarillo (la acuarela da un borde suave).
        {tipo: 'dibujo', puntos: [[0.676, 0.5108], [0.533, 0.5184], [0.549, 0.5246], [0.5, 0.5389], [0.557, 0.5461], [0.582, 0.5615], [0.475, 0.584], [0.582, 0.5984], [0.533, 0.6096], [0.717, 0.6183], [0.828, 0.6045], [0.869, 0.5697], [0.795, 0.5318]]},
        // Alturas medidas; anchos LEÍDOS en la rejilla (el borde de la
        // etiqueta y su sombra confundían a renglones.py).
        {tipo: 'texto', y: [0.444, 0.483], ancho: 0.66, x: 0.02, renglones: [{g: 0.039, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.425, 0.437], ancho: 0.62, x: 0.03, renglones: [{g: 0.012, largo: 1, palabras: [10, 9]}]},
        {tipo: 'texto', y: [0.372, 0.392], ancho: 0.22, x: -0.33, renglones: [{g: 0.020, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.322, 0.356], ancho: 0.45, x: -0.10, renglones: [{g: 0.009, largo: 1, palabras: [8, 4, 5]}, {g: 0.009, largo: 1, palabras: [8, 3, 7, 2, 7, 5]}, {g: 0.009, largo: 1, palabras: [5, 7, 3, 7]}]}
      ],
    },
    casamigos: {
      name: "Casamigos", asp: 3.568, yFull: 0.735, pourable: true,
      // La de Casamigos (tanda 9), de la foto del Reposado de Axel (fondo blanco
      // quitado). Blanco, Reposado y Añejo van en la misma botella; el mezcal no.
      // OJO: la foto es de 750 y en Crown el Blanco y el Reposado son de 1 L.
      // yFull donde llega el tequila en la foto.
      p: [[0,0.6357], [0.003,0.6735], [0.007,0.7592], [0.012,0.8408], [0.019,0.9061], [0.0331,0.9612], [0.0561,1], [0.5591,1], [0.5792,0.9704], [0.5962,0.9133], [0.6363,0.6888], [0.6573,0.598], [0.6824,0.5388], [0.7325,0.4622], [0.8677,0.3643], [0.9018,0.3571], [0.9098,0.3857], [0.9449,0.3857], [0.9559,0.4071], [0.983,0.4071], [1,0.3607]],
      // Las marcas (tanda 9, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La etiqueta de papel, de canto a canto: la envuelve.
        {tipo: 'dibujo', puntos: [[-1.15, 0.528], [1.15, 0.528], [1.15, 0.226], [-1.15, 0.226]]},
        // La tira del cuello ("Tequila 100% de Agave", en vertical: el texto no
        // va, la tira sí) y el tapón de madera.
        {tipo: 'dibujo', puntos: [[-0.2, 0.99], [0.2, 0.99], [0.2, 0.776], [-0.2, 0.776]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.953], [-1.15, 0.953]]},
        {tipo: 'texto', y: [0.508, 0.517], ancho: 0.87, renglones: [{g: 0.009, largo: 1, palabras: [9, 9, 2, 6]}]},
        // Las dos columnas: a la izquierda PROYECTO / CATEGORIA, a la derecha
        // CLASE / HECHO / NUMERO, cada renglón con su alto medido.
        {tipo: 'texto', y: [0.489, 0.496], ancho: 0.2, x: -0.68, renglones: [{g: 0.007, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.489, 0.496], ancho: 0.12, x: 0.1, renglones: [{g: 0.007, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.47, 0.484], ancho: 0.23, x: -0.65, renglones: [{g: 0.014, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.47, 0.484], ancho: 0.28, x: 0.25, renglones: [{g: 0.014, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.452, 0.46], ancho: 0.22, x: -0.66, renglones: [{g: 0.008, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.452, 0.46], ancho: 0.12, x: 0.1, renglones: [{g: 0.008, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.431, 0.447], ancho: 0.37, x: -0.52, renglones: [{g: 0.016, largo: 1, palabras: [7, 4]}]},
        {tipo: 'texto', y: [0.431, 0.447], ancho: 0.45, x: 0.43, renglones: [{g: 0.016, largo: 1, palabras: [8, 6]}]},
        {tipo: 'texto', y: [0.413, 0.425], ancho: 0.24, x: -0.64, renglones: [{g: 0.012, largo: 1, palabras: [5, 4]}]},
        {tipo: 'texto', y: [0.413, 0.425], ancho: 0.3, x: 0.3, renglones: [{g: 0.012, largo: 1, palabras: [6, 5]}]},
        // El agave, calcado por su turquesa.
        {tipo: 'dibujo', puntos: [[0.061, 0.3372], [-0.289, 0.3402], [-0.418, 0.3442], [-0.418, 0.3472], [-0.311, 0.3452], [-0.293, 0.3477], [-0.396, 0.3572], [-0.296, 0.3542], [-0.246, 0.3502], [-0.214, 0.3527], [-0.379, 0.3707], [-0.361, 0.3712], [-0.239, 0.3612], [-0.221, 0.3637], [-0.314, 0.3778], [-0.304, 0.3793], [-0.189, 0.3652], [-0.171, 0.3687], [-0.25, 0.3878], [-0.146, 0.3702], [-0.129, 0.3727], [-0.171, 0.3848], [-0.175, 0.3933], [-0.1, 0.3747], [-0.107, 0.3727], [-0.075, 0.3682], [-0.057, 0.3727], [-0.086, 0.3948], [-0.064, 0.3928], [-0.05, 0.3808], [-0.032, 0.3783], [-0.007, 0.3828], [-0.004, 0.3993], [0.014, 0.3948], [0.007, 0.3758], [0.025, 0.3732], [0.05, 0.3778], [0.064, 0.3928], [0.086, 0.3948], [0.057, 0.3707], [0.075, 0.3672], [0.107, 0.3717], [0.1, 0.3737], [0.161, 0.3873], [0.164, 0.3828], [0.129, 0.3737], [0.146, 0.3702], [0.254, 0.3893], [0.257, 0.3868], [0.157, 0.3657], [0.175, 0.3632], [0.304, 0.3783], [0.314, 0.3768], [0.214, 0.3627], [0.232, 0.3602], [0.361, 0.3712], [0.379, 0.3707], [0.207, 0.3527], [0.239, 0.3502], [0.361, 0.3572], [0.396, 0.3572], [0.286, 0.3477], [0.318, 0.3442], [0.361, 0.3462], [0.429, 0.3447], [0.296, 0.3402]]},
        {tipo: 'texto', y: [0.312, 0.33], ancho: 0.44, renglones: [{g: 0.018, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.29, 0.305], ancho: 0.25, renglones: [{g: 0.015, largo: 1, palabras: [7]}]},
        // La línea del alcohol a la izquierda y 750 ml a la derecha.
        {tipo: 'texto', y: [0.23, 0.24], ancho: 0.36, x: -0.52, renglones: [{g: 0.01, largo: 1, palabras: [3, 4, 4, 2, 6]}]},
        {tipo: 'texto', y: [0.23, 0.24], ancho: 0.08, x: 0.85, renglones: [{g: 0.01, largo: 1, palabras: [5]}]}
      ],
    },
    chambord: {
      name: "Chambord", asp: 1.445, yFull: 0.702, pourable: true,
      // La de Chambord (tanda 9), de la foto de Axel (la de 700 ml de Francia;
      // la de 750 de aquí es la misma esfera). La misma forma que `globe_footed`
      // (1.445 contra 1.45), pero propia para poder llevar sus marcas: la
      // genérica la pueden tener otras botellas. Vidrio oscuro: yFull, el 95 %.
      p: [[0,0.3397], [0.003,0.3603], [0.0152,0.5023], [0.0232,0.5406], [0.0434,0.5598], [0.097,0.561], [0.1283,0.6968], [0.1626,0.803], [0.2354,0.9442], [0.2889,0.9971], [0.4444,1], [0.5212,0.915], [0.5899,0.7668], [0.6141,0.6922], [0.6434,0.5681], [0.6576,0.4952], [0.6818,0.3244], [0.6949,0.2695], [0.7283,0.2915], [0.9818,0.2915], [0.9869,0.2795], [1,0.2055]],
      // Las marcas (tanda 9, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La banda de CHAMBORD, recta (0.318 y 0.427 en las tres columnas), que
        // da la vuelta.
        {tipo: 'dibujo', puntos: [[-1.15, 0.427], [1.15, 0.427], [1.15, 0.318], [-1.15, 0.318]]},
        {tipo: 'texto', y: [0.338, 0.398], ancho: 0.8, renglones: [{g: 0.06, largo: 1, palabras: [8]}]},
        // La tapa dorada, la banda del dibujo y PRODUCT OF FRANCE debajo.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.874], [-1.15, 0.874]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.874], [1.15, 0.874], [1.15, 0.745], [-1.15, 0.745]]},
        {tipo: 'texto', y: [0.729, 0.74], ancho: 0.95, renglones: [{g: 0.011, largo: 1, palabras: [7, 2, 6]}]},
        // El medallón de la corona.
        {tipo: 'dibujo', puntos: [[0.268, 0.588], [0.2476, 0.6079], [0.1895, 0.6248], [0.1026, 0.636], [0, 0.64], [-0.1026, 0.636], [-0.1895, 0.6248], [-0.2476, 0.6079], [-0.268, 0.588], [-0.2476, 0.5681], [-0.1895, 0.5512], [-0.1026, 0.54], [-0, 0.536], [0.1026, 0.54], [0.1895, 0.5512], [0.2476, 0.5681]]},
        // La etiqueta morada de abajo, con sus tres renglones; en la foto va
        // corrida a la izquierda (-0.536 a 0.474) y se deja así.
        {tipo: 'dibujo', puntos: [[-0.536, 0.138], [0.474, 0.135], [0.474, 0.228], [-0.536, 0.218]]},
        {tipo: 'texto', y: [0.187, 0.212], ancho: 0.48, x: -0.03, renglones: [{g: 0.025, largo: 1, palabras: [8, 5, 9, 7]}]},
        {tipo: 'texto', y: [0.16, 0.183], ancho: 0.46, x: -0.03, renglones: [{g: 0.023, largo: 1, palabras: [7, 2, 6, 5, 5, 7]}]},
        {tipo: 'texto', y: [0.143, 0.153], ancho: 0.3, x: -0.1, renglones: [{g: 0.01, largo: 1, palabras: [5, 4, 8, 6]}]}
      ],
    },
    crown_royal: {
      name: "Crown Royal", asp: 1.792, yFull: 0.74, pourable: true,
      // La de Crown Royal (tanda 9), de la foto del Chocolate que mandó Axel:
      // la botella es la misma para todos (Whisky, Regal Apple), y la etiqueta
      // lleva lo mismo en el mismo sitio (la corona sobre el cojín, Crown Royal
      // y el subtítulo). La misma forma que `crown` (1.79 contra 1.77), propia
      // para poder llevar sus marcas. Las facetas del vidrio son relieve: no van.
      // yFull donde llega el whisky en la foto.
      p: [[0,0.6209], [0.0141,0.6895], [0.0323,0.7251], [0.0938,0.7901], [0.5272,0.9964], [0.5615,0.9964], [0.5857,0.9773], [0.6472,0.8247], [0.6653,0.7416], [0.6804,0.6529], [0.7228,0.3394], [0.7329,0.296], [0.747,0.2641], [0.8417,0.2527], [0.8629,0.2708], [0.8851,0.2671], [0.9224,0.3063], [0.9506,0.3703], [0.9617,0.3755], [0.9839,0.313], [1,0.2347]],
      // Las marcas (tanda 9, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La etiqueta de escudo: lados rectos y el arco arriba.
        {tipo: 'dibujo', puntos: [[0, 0.152], [0.6, 0.152], [0.6, 0.46], [0.57, 0.5], [0.53, 0.52], [0.45, 0.543], [0.35, 0.558], [0.2, 0.572], [0, 0.581], [-0.2, 0.572], [-0.35, 0.558], [-0.45, 0.543], [-0.53, 0.52], [-0.57, 0.5], [-0.6, 0.46], [-0.6, 0.152]]},
        // La corona (por su rojo) y el cojín (por su morado), calcados.
        {tipo: 'dibujo', puntos: [[0.096, 0.4753], [-0.034, 0.4753], [-0.036, 0.4879], [-0.063, 0.4934], [-0.087, 0.4879], [-0.072, 0.4829], [-0.076, 0.4768], [-0.101, 0.4829], [-0.094, 0.4919], [-0.123, 0.5], [-0.119, 0.5101], [-0.141, 0.5141], [-0.123, 0.5222], [-0.126, 0.5302], [-0.092, 0.5318], [-0.076, 0.5373], [-0.083, 0.5413], [-0.065, 0.5514], [-0.085, 0.557], [-0.103, 0.5539], [-0.103, 0.561], [-0.058, 0.5605], [-0.038, 0.5328], [0.013, 0.5348], [0.042, 0.5307], [0.078, 0.5348], [0.079, 0.5433], [0.106, 0.5459], [0.094, 0.5343], [0.148, 0.5302], [0.137, 0.5222], [0.159, 0.5151], [0.134, 0.5081], [0.141, 0.499], [0.112, 0.4919], [0.13, 0.4869]]},
        {tipo: 'dibujo', puntos: [[0.013, 0.435], [-0.013, 0.44], [-0.049, 0.436], [-0.125, 0.44], [-0.197, 0.4481], [-0.249, 0.4597], [-0.249, 0.4718], [-0.128, 0.4854], [-0.105, 0.4819], [-0.096, 0.4723], [-0.02, 0.4662], [0.103, 0.4703], [0.123, 0.4748], [0.132, 0.4844], [0.215, 0.4803], [0.264, 0.4718], [0.264, 0.4597], [0.215, 0.4481], [0.11, 0.438]]},
        {tipo: 'texto', y: [0.501, 0.507], ancho: 0.06, x: -0.24, renglones: [{g: 0.006, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.501, 0.507], ancho: 0.065, x: 0.255, renglones: [{g: 0.006, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.355, 0.415], ancho: 0.41, x: -0.01, renglones: [{g: 0.06, largo: 1, palabras: [5, 5]}]},
        // El subtítulo (CHOCOLATE aquí, REGAL APPLE en el Apple) y su renglón a
        // mano. Lo de debajo cambia de un sabor a otro: va sólo la línea del
        // alcohol, que llevan todas.
        {tipo: 'texto', y: [0.307, 0.334], ancho: 0.415, x: 0.005, renglones: [{g: 0.027, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.287, 0.303], ancho: 0.365, renglones: [{g: 0.016, largo: 1, palabras: [9, 8, 6]}]},
        {tipo: 'texto', y: [0.168, 0.174], ancho: 0.2, x: 0.025, renglones: [{g: 0.006, largo: 1, palabras: [3, 8, 2, 5]}]},
        // La banda del cuello con su R, y la tapa con su aro.
        {tipo: 'dibujo', puntos: [[-1.15, 0.832], [1.15, 0.832], [1.15, 0.763], [-1.15, 0.763]]},
        {tipo: 'dibujo', puntos: [[0.085, 0.798], [0.0785, 0.8095], [0.0601, 0.8192], [0.0325, 0.8257], [0, 0.828], [-0.0325, 0.8257], [-0.0601, 0.8192], [-0.0785, 0.8095], [-0.085, 0.798], [-0.0785, 0.7865], [-0.0601, 0.7768], [-0.0325, 0.7703], [-0, 0.768], [0.0325, 0.7703], [0.0601, 0.7768], [0.0785, 0.7865]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.853], [-1.15, 0.853]]}
      ],
    },
    ej_vs: {
      name: "E&J VS", asp: 1.934, yFull: 0.684, pourable: true,
      // La de E&J VS (tanda 9), de la foto de Axel (JPG, fondo blanco quitado).
      // La cápsula roja tapa el cuello: yFull donde empieza a verse el brandy.
      p: [[0,0.5652], [0.0059,0.5992], [0.0166,0.762], [0.0225,0.8176], [0.0261,0.8346], [0.0474,0.8647], [0.2832,0.9908], [0.3803,1], [0.4052,0.9771], [0.4526,0.881], [0.519,0.6358], [0.5391,0.5351], [0.564,0.4475], [0.6019,0.3455], [0.641,0.2769], [0.6979,0.2357], [0.9135,0.222], [0.9514,0.2449], [1,0.2243]],
      // Las marcas (tanda 9, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La ETIQUETA es sólo el panel crema (Axel: "solo la del centro es
        // etiqueta"): lo rojo que lo rodea es el brandy visto por el vidrio,
        // no papel, y se fue con la línea del alcohol que va encima de él.
        // El panel se MIDE fila por fila por su color (±0.472, corrido +0.011,
        // de 0.165 a 0.437, con su arco redondo).
        {tipo: 'dibujo', puntos: [[0.011, 0.165], [0.483, 0.165], [0.483, 0.32], [0.477, 0.33], [0.461, 0.34], [0.447, 0.35], [0.434, 0.36], [0.411, 0.37], [0.389, 0.38], [0.366, 0.39], [0.331, 0.4], [0.289, 0.41], [0.236, 0.42], [0.15, 0.43], [0.011, 0.437], [-0.128, 0.43], [-0.214, 0.42], [-0.267, 0.41], [-0.309, 0.4], [-0.344, 0.39], [-0.367, 0.38], [-0.389, 0.37], [-0.412, 0.36], [-0.425, 0.35], [-0.439, 0.34], [-0.455, 0.33], [-0.461, 0.32], [-0.461, 0.165]]},
        {tipo: 'texto', y: [0.284, 0.33], ancho: 0.195, x: 0.005, renglones: [{g: 0.046, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.281, 0.288], ancho: 0.056, x: -0.294, renglones: [{g: 0.007, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.281, 0.288], ancho: 0.056, x: 0.29, renglones: [{g: 0.007, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.259, 0.27], ancho: 0.175, x: 0.008, renglones: [{g: 0.011, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.203, 0.23], ancho: 0.168, x: 0.02, renglones: [{g: 0.027, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.177, 0.193], ancho: 0.066, x: -0.304, renglones: [{g: 0.0048, largo: 1, palabras: [4]}, {g: 0.0048, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.176, 0.191], ancho: 0.072, x: 0.308, renglones: [{g: 0.0045, largo: 1, palabras: [8]}, {g: 0.0045, largo: 1, palabras: [6]}]},
        // La cápsula roja y el escudo dorado de los leones, calcado.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.684], [-1.15, 0.684]]},
        {tipo: 'dibujo', puntos: [[-0.03, 0.7411], [-0.05, 0.7429], [-0.057, 0.7577], [-0.089, 0.7577], [-0.095, 0.7464], [-0.116, 0.7447], [-0.118, 0.7524], [-0.152, 0.7613], [-0.191, 0.763], [-0.195, 0.7962], [-0.223, 0.8033], [-0.223, 0.8128], [-0.191, 0.8152], [-0.175, 0.8323], [-0.08, 0.8288], [-0.068, 0.8424], [-0.039, 0.8489], [-0.011, 0.8418], [0.025, 0.8513], [0.059, 0.8389], [0.036, 0.8223], [0.045, 0.8175], [0.007, 0.8169], [-0.007, 0.811], [-0.066, 0.8276], [-0.091, 0.8235], [-0.086, 0.814], [-0.059, 0.8116], [-0.052, 0.8027], [-0.016, 0.8027], [-0.002, 0.8098], [0.034, 0.8004], [0.061, 0.8086], [0.095, 0.8104], [0.093, 0.8229], [0.17, 0.8323], [0.195, 0.8258], [0.209, 0.8092], [0.209, 0.782], [0.182, 0.7618], [0.116, 0.7541], [0.102, 0.7459], [0.084, 0.7553], [0.052, 0.7589], [0.027, 0.7524], [0.034, 0.7435], [0.016, 0.7423], [-0.007, 0.7518], [-0.027, 0.7488]]}
      ],
    },
    ej_vsop: {
      name: "E&J VSOP", asp: 2.452, yFull: 0.77, pourable: true,
      // La de E&J VSOP (tanda 9), de la foto de Axel. La MISMA botella que el
      // E&J Apple (Axel: "lo vamos a usar para e&j apple, es la misma
      // botella"); las marcas son las del VSOP. yFull donde empieza a verse
      // el brandy, bajo la cápsula azul.
      p: [[0,0.6102], [0.0104,0.7337], [0.015,0.7716], [0.0369,0.841], [0.1384,0.9968], [0.1961,0.9887], [0.4441,0.866], [0.496,0.7635], [0.6332,0.4213], [0.6655,0.3575], [0.7105,0.2978], [0.7509,0.2655], [0.9746,0.2712], [0.9839,0.2542], [1,0.178]],
      // Las marcas (tanda 9, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La cápsula azul (el escudo de encima casi no se distingue: no va).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.77], [-1.15, 0.77]]},
        // El óvalo de V.S.O.P., con EXTRA SMOOTH y RARE BLEND en arco.
        {tipo: 'dibujo', puntos: [[0.49, 0.486], [0.4527, 0.5059], [0.3465, 0.5228], [0.1875, 0.534], [0, 0.538], [-0.1875, 0.534], [-0.3465, 0.5228], [-0.4527, 0.5059], [-0.49, 0.486], [-0.4527, 0.4661], [-0.3465, 0.4492], [-0.1875, 0.438], [-0, 0.434], [0.1875, 0.438], [0.3465, 0.4492], [0.4527, 0.4661]]},
        {tipo: 'texto', y: [0.505, 0.515], ancho: 0.24, arco: 0.12, renglones: [{g: 0.01, largo: 1, palabras: [5, 6]}]},
        {tipo: 'texto', y: [0.475, 0.497], ancho: 0.3, renglones: [{g: 0.022, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.457, 0.467], ancho: 0.2, arco: -0.12, renglones: [{g: 0.01, largo: 1, palabras: [4, 5]}]},
        // La etiqueta azul de abajo, medida fila por fila por su azul (-0.63 a
        // 0.66, de 0.156 a 0.357; a ojo había salido ancha), y sus renglones.
        {tipo: 'dibujo', puntos: [[-0.63, 0.357], [0.66, 0.357], [0.66, 0.156], [-0.63, 0.156]]},
        {tipo: 'texto', y: [0.262, 0.312], ancho: 0.265, renglones: [{g: 0.05, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.239, 0.251], ancho: 0.19, x: 0.01, renglones: [{g: 0.012, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.194, 0.209], ancho: 0.325, x: 0.005, renglones: [{g: 0.015, largo: 1, palabras: [5, 4]}]},
        {tipo: 'texto', y: [0.176, 0.187], ancho: 0.27, renglones: [{g: 0.011, largo: 1, palabras: [4, 7, 3, 4]}]},
        {tipo: 'texto', y: [0.161, 0.169], ancho: 0.255, x: 0.005, renglones: [{g: 0.008, largo: 1, palabras: [8, 6]}]}
      ],
    },
    glengoyne: {
      name: "Glengoyne", asp: 4.216, yFull: 0.785, pourable: true,
      // La de Glengoyne (tanda 9), de la foto del 12 que mandó Axel (la caja de
      // al lado, fuera). En el inventario está el Cask Strength: misma botella;
      // su etiqueta puede no ser igual. yFull donde llega el whisky en la foto.
      p: [[0,0.6983], [0.0133,0.8645], [0.0297,0.9052], [0.4278,0.9828], [0.6049,1], [0.6336,0.9372], [0.6489,0.8732], [0.6643,0.7685], [0.6899,0.5394], [0.6991,0.4901], [0.7093,0.4618], [0.7195,0.4569], [0.7533,0.5], [0.783,0.5172], [0.8178,0.4865], [0.8741,0.3793], [0.9529,0.3793], [1,0.3578]],
      // Las marcas (tanda 9, 2026-12-02), medidas en la misma foto.
      marcas: [
        // El círculo negro, de frente una elipse.
        {tipo: 'dibujo', puntos: [[0.8, 0.4425], [0.7391, 0.4829], [0.5657, 0.5171], [0.3061, 0.54], [0, 0.548], [-0.3061, 0.54], [-0.5657, 0.5171], [-0.7391, 0.4829], [-0.8, 0.4425], [-0.7391, 0.4021], [-0.5657, 0.3679], [-0.3061, 0.345], [-0, 0.337], [0.3061, 0.345], [0.5657, 0.3679], [0.7391, 0.4021]]},
        {tipo: 'texto', y: [0.422, 0.447], ancho: 0.72, renglones: [{g: 0.025, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.411, 0.418], ancho: 0.67, renglones: [{g: 0.007, largo: 1, palabras: [8, 6, 4, 6, 6]}]},
        {tipo: 'texto', y: [0.362, 0.388], ancho: 0.42, renglones: [{g: 0.026, largo: 1, palabras: [4, 2, 5]}]},
        {tipo: 'texto', y: [0.348, 0.358], ancho: 0.38, arco: -0.066, renglones: [{g: 0.01, largo: 1, palabras: [9, 5, 4]}]},
        // La etiqueta blanca de abajo, de canto a canto, con sus dos columnas
        // de letra chica.
        {tipo: 'dibujo', puntos: [[-1.15, 0.294], [1.15, 0.294], [1.15, 0.155], [-1.15, 0.155]]},
        {tipo: 'texto', y: [0.218, 0.285], ancho: 0.42, x: -0.48, renglones: [{g: 0.0067, largo: 1, palabras: [2, 9, 2, 3, 5]}, {g: 0.0067, largo: 1, palabras: [5, 4, 2, 8, 3]}, {g: 0.0067, largo: 1, palabras: [5, 6, 5, 6]}, {g: 0.0067, largo: 1, palabras: [5, 5, 4, 5, 2]}, {g: 0.0067, largo: 1, palabras: [5, 4, 5, 2, 5]}, {g: 0.0067, largo: 1, palabras: [8, 8, 3, 3, 5]}]},
        {tipo: 'texto', y: [0.218, 0.285], ancho: 0.42, x: 0.48, renglones: [{g: 0.0067, largo: 1, palabras: [3, 9, 3, 3, 4]}, {g: 0.0067, largo: 1, palabras: [3, 6, 1, 7, 7]}, {g: 0.0067, largo: 1, palabras: [2, 4, 9, 3, 6]}, {g: 0.0067, largo: 1, palabras: [11, 3, 1, 7]}, {g: 0.0067, largo: 1, palabras: [2, 6, 7, 2, 5]}, {g: 0.0067, largo: 1, palabras: [4, 3, 6, 3, 6]}]},
        // La cápsula negra con sus rayas rojas.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.848], [-1.15, 0.848]]}
      ],
    },
    grand_marnier: {
      name: "Grand Marnier", asp: 2.079, yFull: 0.69, pourable: true,
      // La de Grand Marnier (tanda 9), de la foto de Axel. yFull donde llega el
      // licor en la foto, bajo la cinta.
      p: [[0,0.4574], [0.004,0.5153], [0.014,0.7475], [0.019,0.8153], [0.035,0.9263], [0.0591,0.9917], [0.3213,0.9875], [0.3714,0.9507], [0.4054,0.8895], [0.4324,0.8188], [0.4464,0.7713], [0.4765,0.6371], [0.4865,0.5735], [0.5115,0.371], [0.5265,0.3341], [0.5395,0.3317], [0.5536,0.3555], [0.6346,0.368], [0.6757,0.3401], [0.7287,0.267], [0.7558,0.2516], [0.8999,0.2432], [0.9099,0.2557], [0.973,0.2557], [0.987,0.2409], [1,0.1684]],
      // Las marcas (tanda 9, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La etiqueta de abajo y sus renglones.
        {tipo: 'dibujo', puntos: [[-0.84, 0.312], [0.82, 0.312], [0.82, 0.073], [-0.84, 0.073]]},
        {tipo: 'texto', y: [0.187, 0.226], ancho: 0.73, renglones: [{g: 0.039, largo: 1, palabras: [5, 7]}]},
        {tipo: 'texto', y: [0.149, 0.159], ancho: 0.69, x: -0.01, renglones: [{g: 0.01, largo: 1, palabras: [4, 4, 6, 1, 6, 7]}]},
        {tipo: 'texto', y: [0.118, 0.134], ancho: 0.245, renglones: [{g: 0.016, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.077, 0.086], ancho: 0.41, x: -0.01, renglones: [{g: 0.009, largo: 1, palabras: [6, 1, 4, 4]}]},
        // La cinta roja: baja por el frente del cuello al sello, y del sello a
        // la etiqueta; el lazo da la vuelta al cuello.
        {tipo: 'dibujo', puntos: [[-0.14, 0.78], [0.14, 0.78], [0.14, 0.312], [-0.14, 0.312]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.559], [1.15, 0.559], [1.15, 0.536], [-1.15, 0.536]]},
        // El sello de lacre.
        {tipo: 'dibujo', puntos: [[0.25, 0.451], [0.231, 0.4701], [0.1768, 0.4864], [0.0957, 0.4972], [0, 0.501], [-0.0957, 0.4972], [-0.1768, 0.4864], [-0.231, 0.4701], [-0.25, 0.451], [-0.231, 0.4319], [-0.1768, 0.4156], [-0.0957, 0.4048], [-0, 0.401], [0.0957, 0.4048], [0.1768, 0.4156], [0.231, 0.4319]]},
        // La banda blanca de PARIS / PRODUITS MARNIER y la tapa roja con 1827.
        {tipo: 'dibujo', puntos: [[-1.15, 0.826], [1.15, 0.826], [1.15, 0.78], [-1.15, 0.78]]},
        {tipo: 'texto', y: [0.795, 0.82], ancho: 0.9, renglones: [{g: 0.0075, largo: 1, palabras: [5]}, {g: 0.0075, largo: 1, palabras: [8, 7]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.826], [-1.15, 0.826]]},
        {tipo: 'texto', y: [0.934, 0.947], ancho: 0.75, renglones: [{g: 0.013, largo: 1, palabras: [6, 1, 4, 1, 6]}]}
      ],
    },
    high_west: {
      name: "High West", asp: 4.343, yFull: 0.757, base: [0.042, 0.055], pourable: true,
      // La de High West (tanda 10), de la foto del Bourbon de Axel. El Double
      // Rye va en la misma botella con otra etiqueta del mismo sitio.
      // yFull, el 95 % del volumen.
      p: [[0,0.8087], [0.003,0.8398], [0.007,0.9118], [0.011,0.9615], [0.023,1], [0.6383,0.9565], [0.6613,0.9193], [0.6774,0.8472], [0.6984,0.7043], [0.7244,0.4547], [0.7415,0.395], [0.8106,0.3652], [0.9018,0.3565], [0.9108,0.405], [0.9168,0.4174], [0.9339,0.4174], [0.9459,0.3913], [0.9749,0.4261], [0.985,0.4], [1,0.3]],
      // Las marcas (tanda 10, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La etiqueta crema, medida por su color (0.136 a 0.488, ±0.85).
        {tipo: 'dibujo', puntos: [[-0.85, 0.488], [0.85, 0.488], [0.85, 0.136], [-0.85, 0.136]]},
        {tipo: 'texto', y: [0.42, 0.463], ancho: 0.64, renglones: [{g: 0.043, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.372, 0.413], ancho: 0.59, renglones: [{g: 0.041, largo: 1, palabras: [4]}]},
        // El grabado de las montañas y el carnero: grande, es referencia.
        {tipo: 'dibujo', puntos: [[-0.66, 0.357], [0.64, 0.357], [0.64, 0.258], [-0.66, 0.258]]},
        {tipo: 'texto', y: [0.224, 0.24], ancho: 0.57, renglones: [{g: 0.016, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.21, 0.219], ancho: 0.54, renglones: [{g: 0.009, largo: 1, palabras: [1, 5, 2, 8]}]},
        {tipo: 'texto', y: [0.2, 0.209], ancho: 0.51, renglones: [{g: 0.009, largo: 1, palabras: [7, 8]}]},
        {tipo: 'texto', y: [0.17, 0.189], ancho: 0.09, x: -0.59, renglones: [{g: 0.0057, largo: 1, palabras: [3]}, {g: 0.0057, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.168, 0.19], ancho: 0.33, x: -0.05, renglones: [{g: 0.0066, largo: 1, palabras: [5]}, {g: 0.0066, largo: 1, palabras: [3, 5]}]},
        {tipo: 'texto', y: [0.172, 0.184], ancho: 0.1, x: 0.58, renglones: [{g: 0.012, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.149, 0.155], ancho: 0.3, renglones: [{g: 0.006, largo: 1, palabras: [4, 4, 4]}]},
        // El tapón de madera.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.944], [-1.15, 0.944]]}
      ],
    },
    jack_daniels: {
      name: "Jack Daniel's", asp: 3.117, yFull: 0.771, pourable: true,
      // La de Jack Daniel's (tanda 10), de la foto de 1.75 L de Axel: la de
      // 750 es la misma botella cuadrada, y su etiqueta puede caer un poco
      // distinta. yFull, el 95 % del volumen.
      p: [[0,0.8984], [0.0214,0.9728], [0.051,0.9937], [0.0917,0.9937], [0.1142,0.9556], [0.5025,0.9556], [0.525,0.9891], [0.5454,1], [0.5617,0.9837], [0.5719,0.9537], [0.58,0.9111], [0.5933,0.815], [0.6035,0.7932], [0.6249,0.5383], [0.6361,0.463], [0.6442,0.4358], [0.6606,0.454], [0.6738,0.4222], [0.7217,0.473], [0.7452,0.473], [0.8247,0.3751], [0.8665,0.346], [0.8858,0.346], [0.897,0.3714], [0.9806,0.3587], [1,0.2921]],
      // Las marcas (tanda 10, 2026-12-02), medidas en la misma foto.
      marcas: [
        // El panel negro, de canto a canto (0.125 a 0.494): la envuelve.
        {tipo: 'dibujo', puntos: [[-1.15, 0.494], [1.15, 0.494], [1.15, 0.125], [-1.15, 0.125]]},
        // JACK DANIEL'S en arco, colocado por las puntas.
        {tipo: 'texto', y: [0.4, 0.445], ancho: 0.75, arco: 0.083, renglones: [{g: 0.045, largo: 1, palabras: [4, 8]}]},
        // El óvalo de Old No. 7 y sus renglones.
        {tipo: 'dibujo', puntos: [[0.33, 0.374], [0.3049, 0.3901], [0.2333, 0.4037], [0.1263, 0.4128], [0, 0.416], [-0.1263, 0.4128], [-0.2333, 0.4037], [-0.3049, 0.3901], [-0.33, 0.374], [-0.3049, 0.3579], [-0.2333, 0.3443], [-0.1263, 0.3352], [-0, 0.332], [0.1263, 0.3352], [0.2333, 0.3443], [0.3049, 0.3579]]},
        {tipo: 'texto', y: [0.389, 0.399], ancho: 0.12, renglones: [{g: 0.01, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.352, 0.381], ancho: 0.3, renglones: [{g: 0.029, largo: 1, palabras: [2, 1]}]},
        {tipo: 'texto', y: [0.338, 0.348], ancho: 0.2, renglones: [{g: 0.01, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.315, 0.324], ancho: 0.17, renglones: [{g: 0.009, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.276, 0.304], ancho: 0.48, renglones: [{g: 0.028, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.262, 0.272], ancho: 0.4, renglones: [{g: 0.01, largo: 1, palabras: [4, 4]}]},
        {tipo: 'texto', y: [0.225, 0.252], ancho: 0.54, renglones: [{g: 0.027, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.208, 0.215], ancho: 0.44, renglones: [{g: 0.007, largo: 1, palabras: [9, 3, 7, 2]}]},
        {tipo: 'texto', y: [0.193, 0.202], ancho: 0.59, renglones: [{g: 0.009, largo: 1, palabras: [4, 6, 10]}]},
        {tipo: 'texto', y: [0.179, 0.188], ancho: 0.5, renglones: [{g: 0.009, largo: 1, palabras: [10, 10, 3]}]},
        {tipo: 'texto', y: [0.168, 0.175], ancho: 0.27, renglones: [{g: 0.007, largo: 1, palabras: [3, 1, 3, 2, 4]}]},
        {tipo: 'texto', y: [0.148, 0.157], ancho: 0.32, renglones: [{g: 0.009, largo: 1, palabras: [3, 3, 3, 2, 5, 5]}]},
        // La funda negra del cuello con la tapa, y OLD / No. 7 / BRAND.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.73], [-1.15, 0.73]]},
        {tipo: 'texto', y: [0.805, 0.815], ancho: 0.11, renglones: [{g: 0.01, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.778, 0.799], ancho: 0.44, renglones: [{g: 0.021, largo: 1, palabras: [2, 1]}]},
        {tipo: 'texto', y: [0.762, 0.773], ancho: 0.38, renglones: [{g: 0.011, largo: 1, palabras: [5]}]}
      ],
    },
    jacquins: {
      name: "Jacquin's", asp: 3.169, yFull: 0.773, pourable: true,
      // La de Jacquin's (tanda 10), de la foto del Creme de Cacao de Axel. Los
      // cordiales de Jacquin's (Apricot, Banana, Creme de Menthe) van en la misma
      // botella; el Sloe Gin de 1 L, no se midió. En la foto la botella va un
      // poco girada (la etiqueta sale 0.08 a la derecha): se centra, como es.
      // yFull, el 95 % del volumen.
      p: [[0,0.639], [0.0141,0.707], [0.0727,0.9023], [0.115,1], [0.4531,0.9553], [0.4743,0.937], [0.4945,0.885], [0.5197,0.759], [0.559,0.5235], [0.5742,0.4514], [0.5873,0.4213], [0.8456,0.361], [0.8668,0.3419], [0.9324,0.3482], [0.9627,0.3355], [0.9839,0.3154], [1,0.2045]],
      // Las marcas (tanda 10, 2026-12-02), medidas en la misma foto.
      marcas: [
        // El marco dorado y el medallón de arriba, de una pieza (±0.77).
        {tipo: 'dibujo', puntos: [[-0.77, 0.105], [0.77, 0.105], [0.77, 0.4], [0.2758, 0.4], [0.348, 0.4147], [0.3697, 0.4317], [0.3378, 0.4484], [0.2567, 0.4624], [0.1384, 0.4717], [-0, 0.475], [-0.1384, 0.4717], [-0.2567, 0.4624], [-0.3378, 0.4484], [-0.3697, 0.4317], [-0.348, 0.4147], [-0.2758, 0.4], [-0.77, 0.4]]},
        {tipo: 'texto', y: [0.318, 0.357], ancho: 0.51, renglones: [{g: 0.039, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.282, 0.302], ancho: 0.45, renglones: [{g: 0.02, largo: 1, palabras: [5, 2]}]},
        {tipo: 'texto', y: [0.259, 0.28], ancho: 0.28, renglones: [{g: 0.021, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.233, 0.24], ancho: 0.28, renglones: [{g: 0.007, largo: 1, palabras: [1, 2, 7]}]},
        // Los tres renglones de la franja de abajo.
        {tipo: 'texto', y: [0.143, 0.152], ancho: 0.58, renglones: [{g: 0.009, largo: 1, palabras: [7, 5, 5, 5, 7, 3, 6]}]},
        {tipo: 'texto', y: [0.13, 0.139], ancho: 0.57, renglones: [{g: 0.009, largo: 1, palabras: [4, 3, 7, 2, 7, 7, 2, 3, 2]}]},
        {tipo: 'texto', y: [0.118, 0.127], ancho: 0.21, renglones: [{g: 0.009, largo: 1, palabras: [12, 2]}]},
        // La lámina dorada del cuello y la tapa, con sus renglones.
        {tipo: 'dibujo', puntos: [[-1.15, 0.912], [1.15, 0.912], [1.15, 0.6], [-1.15, 0.6]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.915], [-1.15, 0.915]]},
        {tipo: 'texto', y: [0.858, 0.868], ancho: 0.3, renglones: [{g: 0.01, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.842, 0.855], ancho: 0.3, renglones: [{g: 0.013, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.733, 0.765], ancho: 0.92, renglones: [{g: 0.032, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.703, 0.714], ancho: 0.87, renglones: [{g: 0.011, largo: 1, palabras: [8, 6]}]},
        {tipo: 'texto', y: [0.684, 0.697], ancho: 0.92, renglones: [{g: 0.013, largo: 1, palabras: [7, 8]}]},
        {tipo: 'texto', y: [0.625, 0.642], ancho: 0.8, renglones: [{g: 0.017, largo: 1, palabras: [3, 7, 6]}]}
      ],
    },
    jager: {
      name: "Jägermeister", asp: 2.612, yFull: 0.761, pourable: true,
      // La de Jägermeister (tanda 10), de la foto de 750 de Axel. Vidrio verde
      // con el licor oscuro: yFull, el 95 % del volumen.
      p: [[0,0.9278], [0.0154,0.9694], [0.0379,0.9893], [0.3914,0.984], [0.6332,1], [0.7039,0.9893], [0.7223,0.9748], [0.7398,0.9412], [0.7531,0.903], [0.7633,0.851], [0.7818,0.6921], [0.8002,0.4018], [0.8064,0.3598], [0.8186,0.3178], [0.8443,0.2781], [0.8494,0.2781], [0.8566,0.3224], [0.8637,0.3316], [0.9467,0.3262], [0.958,0.3102], [0.9887,0.3209], [1,0.2968]],
      // Las marcas (tanda 10, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca con su marco verde (0.117 a 0.695, ±0.735).
        {tipo: 'dibujo', puntos: [[-0.735, 0.695], [0.735, 0.695], [0.735, 0.117], [-0.735, 0.117]]},
        {tipo: 'texto', y: [0.664, 0.674], ancho: 0.58, renglones: [{g: 0.01, largo: 1, palabras: [4, 5, 12, 4]}]},
        // El círculo del ciervo: grande, es referencia.
        {tipo: 'dibujo', puntos: [[0.5, 0.555], [0.4619, 0.5914], [0.3536, 0.6222], [0.1913, 0.6428], [0, 0.65], [-0.1913, 0.6428], [-0.3536, 0.6222], [-0.4619, 0.5914], [-0.5, 0.555], [-0.4619, 0.5186], [-0.3536, 0.4878], [-0.1913, 0.4672], [-0, 0.46], [0.1913, 0.4672], [0.3536, 0.4878], [0.4619, 0.5186]]},
        // La banda naranja y Jägermeister.
        {tipo: 'dibujo', puntos: [[-0.74, 0.459], [0.74, 0.459], [0.74, 0.358], [-0.74, 0.358]]},
        {tipo: 'texto', y: [0.377, 0.44], ancho: 0.68, renglones: [{g: 0.063, largo: 1, palabras: [12]}]},
        {tipo: 'texto', y: [0.318, 0.329], ancho: 0.16, x: -0.32, renglones: [{g: 0.011, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.307, 0.346], ancho: 0.12, renglones: [{g: 0.039, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.318, 0.329], ancho: 0.18, x: 0.3, renglones: [{g: 0.011, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.282, 0.292], ancho: 0.37, renglones: [{g: 0.01, largo: 1, palabras: [4, 9, 7]}]},
        {tipo: 'texto', y: [0.266, 0.276], ancho: 0.22, renglones: [{g: 0.01, largo: 1, palabras: [7, 2, 3]}]},
        {tipo: 'texto', y: [0.218, 0.228], ancho: 0.22, renglones: [{g: 0.01, largo: 1, palabras: [7, 2]}]},
        {tipo: 'texto', y: [0.2, 0.212], ancho: 0.4, renglones: [{g: 0.012, largo: 1, palabras: [18, 2]}]},
        {tipo: 'texto', y: [0.183, 0.195], ancho: 0.19, renglones: [{g: 0.012, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.163, 0.18], ancho: 0.07, x: -0.43, renglones: [{g: 0.017, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.165, 0.176], ancho: 0.19, renglones: [{g: 0.011, largo: 1, palabras: [5, 4]}]},
        {tipo: 'texto', y: [0.163, 0.18], ancho: 0.11, x: 0.39, renglones: [{g: 0.017, largo: 1, palabras: [3, 3, 3]}]},
        // DER KRÄUTER-LIQUEUR en su recuadro naranja.
        {tipo: 'dibujo', puntos: [[-0.47, 0.15], [0.47, 0.15], [0.47, 0.132], [-0.47, 0.132]]},
        {tipo: 'texto', y: [0.136, 0.146], ancho: 0.42, renglones: [{g: 0.01, largo: 1, palabras: [3, 7, 7]}]},
        // La tapa verde y su banda naranja de SINCE 1878. La firma no va.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.857], [-1.15, 0.857]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.897], [1.15, 0.897], [1.15, 0.883], [-1.15, 0.883]]},
        {tipo: 'texto', y: [0.885, 0.895], ancho: 0.55, renglones: [{g: 0.01, largo: 1, palabras: [5, 4]}]}
      ],
    },
    jim_beam: {
      name: "Jim Beam", asp: 3.381, yFull: 0.751, pourable: true,
      // La de Jim Beam (tanda 10), de la foto de Axel. yFull, el 95 % del
      // volumen.
      p: [[0,0.8591], [0.0061,0.8733], [0.0142,0.9234], [0.0224,0.9509], [0.0519,1], [0.0855,1], [0.0987,0.9725], [0.1099,0.9863], [0.5331,0.9863], [0.5666,0.9725], [0.5809,1], [0.6104,0.9931], [0.6348,0.9568], [0.646,0.8999], [0.6521,0.84], [0.6623,0.6672], [0.6734,0.5297], [0.6958,0.5042], [0.7131,0.4453], [0.765,0.4502], [0.8128,0.3579], [0.825,0.3471], [0.8342,0.3608], [0.9308,0.3608], [1,0.3436]],
      // Las marcas (tanda 10, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca, de canto a canto: la envuelve.
        {tipo: 'dibujo', puntos: [[-1.15, 0.565], [1.15, 0.565], [1.15, 0.098], [-1.15, 0.098]]},
        {tipo: 'texto', y: [0.535, 0.548], ancho: 0.69, renglones: [{g: 0.013, largo: 1, palabras: [3, 7, 3, 7, 7]}]},
        // JIM BEAM en arco, colocado por las puntas.
        {tipo: 'texto', y: [0.42, 0.475], ancho: 0.84, arco: 0.1, renglones: [{g: 0.055, largo: 1, palabras: [3, 4]}]},
        // El sello rojo de la B.
        {tipo: 'dibujo', puntos: [[0.24, 0.39], [0.2217, 0.4061], [0.1697, 0.4197], [0.0918, 0.4288], [0, 0.432], [-0.0918, 0.4288], [-0.1697, 0.4197], [-0.2217, 0.4061], [-0.24, 0.39], [-0.2217, 0.3739], [-0.1697, 0.3603], [-0.0918, 0.3512], [-0, 0.348], [0.0918, 0.3512], [0.1697, 0.3603], [0.2217, 0.3739]]},
        {tipo: 'texto', y: [0.282, 0.3], ancho: 0.54, renglones: [{g: 0.018, largo: 1, palabras: [8, 8]}]},
        {tipo: 'texto', y: [0.225, 0.275], ancho: 0.7, renglones: [{g: 0.05, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.203, 0.212], ancho: 0.125, x: -0.46, renglones: [{g: 0.009, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.198, 0.222], ancho: 0.3, renglones: [{g: 0.024, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.203, 0.212], ancho: 0.125, x: 0.46, renglones: [{g: 0.009, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.15, 0.158], ancho: 0.49, renglones: [{g: 0.008, largo: 1, palabras: [4, 7, 7, 2, 9]}]},
        {tipo: 'texto', y: [0.125, 0.137], ancho: 0.45, renglones: [{g: 0.012, largo: 1, palabras: [3, 7, 3, 6]}]},
        // La tapa blanca con JAMES B. BEAM / DISTILLING CO. La firma no va.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.83], [-1.15, 0.83]]},
        {tipo: 'texto', y: [0.875, 0.895], ancho: 0.93, renglones: [{g: 0.02, largo: 1, palabras: [5, 2, 4]}]},
        {tipo: 'texto', y: [0.862, 0.871], ancho: 0.58, renglones: [{g: 0.009, largo: 1, palabras: [10, 3]}]}
      ],
    },
    kahlua: {
      name: "Kahlúa", asp: 3.511, yFull: 0.764, pourable: true,
      // La de Kahlúa (tanda 10), de la foto de Axel. El Salted Caramel va en
      // la misma botella. Vidrio oscuro: yFull, el 95 % del volumen.
      p: [[0,0.4645], [0.004,0.5005], [0.0152,0.7568], [0.0222,0.8582], [0.0344,0.9463], [0.0485,0.9787], [0.0698,0.9645], [0.092,1], [0.1041,0.9858], [0.1203,0.925], [0.1577,0.9149], [0.6097,0.9929], [0.6552,0.9463], [0.6946,0.8541], [0.7219,0.7497], [0.7614,0.5491], [0.7695,0.5319], [0.7887,0.5248], [0.7968,0.4833], [0.8079,0.4002], [0.82,0.3597], [0.8483,0.3475], [0.8615,0.3688], [0.8847,0.3688], [0.91,0.3333], [0.9454,0.3475], [0.9636,0.3262], [0.9869,0.3404], [1,0.266]],
      // Las marcas (tanda 10, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La etiqueta amarilla en arco, con la pestaña del emblema arriba.
        {tipo: 'dibujo', puntos: [[-0.8, 0.15], [0.8, 0.15], [0.8, 0.49], [0.73, 0.52], [0.65, 0.55], [0.5, 0.58], [0.39, 0.59], [0.24, 0.598], [0.24, 0.612], [-0.24, 0.612], [-0.24, 0.598], [-0.39, 0.59], [-0.5, 0.58], [-0.65, 0.55], [-0.73, 0.52], [-0.8, 0.49]]},
        {tipo: 'texto', y: [0.412, 0.478], ancho: 0.76, renglones: [{g: 0.066, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.393, 0.407], ancho: 0.48, x: 0.12, renglones: [{g: 0.014, largo: 1, palabras: [3, 8]}]},
        {tipo: 'texto', y: [0.328, 0.345], ancho: 0.31, renglones: [{g: 0.017, largo: 1, palabras: [3, 1]}]},
        {tipo: 'texto', y: [0.296, 0.315], ancho: 0.34, renglones: [{g: 0.019, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.262, 0.283], ancho: 0.39, renglones: [{g: 0.021, largo: 1, palabras: [7]}]},
        // El recuadro rojo de abajo y sus tres renglones.
        {tipo: 'dibujo', puntos: [[-0.53, 0.205], [0.53, 0.205], [0.53, 0.15], [-0.53, 0.15]]},
        {tipo: 'texto', y: [0.19, 0.196], ancho: 0.14, renglones: [{g: 0.006, largo: 1, palabras: [4, 4]}]},
        {tipo: 'texto', y: [0.172, 0.182], ancho: 0.33, renglones: [{g: 0.01, largo: 1, palabras: [4, 7, 6]}]},
        {tipo: 'texto', y: [0.157, 0.164], ancho: 0.2, renglones: [{g: 0.007, largo: 1, palabras: [4, 8]}]},
        // La banda tejida del cuello y la tapa.
        {tipo: 'dibujo', puntos: [[-1.15, 0.893], [1.15, 0.893], [1.15, 0.853], [-1.15, 0.853]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.905], [-1.15, 0.905]]}
      ],
    },
    knob_creek: {
      name: "Knob Creek", asp: 2.253, yFull: 0.702, pourable: true,
      // La de Knob Creek (tanda 10), de la foto del Small Batch de Axel; el Rye
      // y el Single Barrel van en la misma botella. La pestaña de cera de la
      // tapa (a la izquierda) queda fuera: la silueta usa el lado sin ella.
      // yFull, el 95 % del volumen.
      p: [[0,0.8555], [0.0191,0.9529], [0.0401,0.9865], [0.1474,0.9594], [0.2217,0.9819], [0.6028,0.9774], [0.657,1], [0.682,0.9594], [0.6971,0.8833], [0.7061,0.7749], [0.7141,0.6079], [0.7202,0.5305], [0.7272,0.3989], [0.7332,0.3467], [0.7442,0.3073], [0.7793,0.2777], [0.8295,0.3093], [0.9829,0.3047], [1,0.2709]],
      // Las marcas (tanda 10, 2026-12-02), medidas en la misma foto.
      marcas: [
        // El panel oscuro de la izquierda (da la vuelta al canto) y la
        // etiqueta de papel, CALCADA: su borde de abajo va roto, en dientes
        // (Axel: "la etiqueta" estaba mal; eran dos rectángulos a ojo, el
        // papel 0.302-0.596 y metido bajo el panel). Sigue por la derecha.
        {tipo: 'dibujo', puntos: [[-1.15, 0.596], [-0.7, 0.596], [-0.7, 0.292], [-1.15, 0.292]]},
        {tipo: 'dibujo', puntos: [[-0.7, 0.589], [1.15, 0.589], [1.15, 0.299], [0.76, 0.299], [0.731, 0.2994], [0.7, 0.2974], [0.628, 0.2994], [0.6, 0.2964], [0.551, 0.3014], [0.519, 0.2974], [0.451, 0.3004], [0.411, 0.2964], [0.379, 0.3024], [0.352, 0.3004], [0.339, 0.2964], [0.307, 0.2994], [0.284, 0.2974], [0.262, 0.2994], [0.221, 0.2974], [0.203, 0.2994], [0.149, 0.2964], [0.095, 0.3004], [0.041, 0.2974], [0, 0.3014], [-0.027, 0.2974], [-0.063, 0.2974], [-0.09, 0.3004], [-0.117, 0.2964], [-0.163, 0.2994], [-0.226, 0.2964], [-0.239, 0.2994], [-0.271, 0.3004], [-0.312, 0.2964], [-0.357, 0.3014], [-0.388, 0.2964], [-0.442, 0.3014], [-0.488, 0.2964], [-0.519, 0.3004], [-0.573, 0.2974], [-0.623, 0.2984], [-0.7, 0.299]]},
        {tipo: 'texto', y: [0.452, 0.565], ancho: 0.55, x: -0.06, renglones: [{g: 0.113, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.405, 0.44], ancho: 0.57, x: 0.17, renglones: [{g: 0.035, largo: 1, palabras: [5]}]},
        {tipo: 'dibujo', puntos: [[1.06, 0.505], [1.0463, 0.5241], [1.0073, 0.5404], [0.9489, 0.5512], [0.88, 0.555], [0.8111, 0.5512], [0.7527, 0.5404], [0.7137, 0.5241], [0.7, 0.505], [0.7137, 0.4859], [0.7527, 0.4696], [0.8111, 0.4588], [0.88, 0.455], [0.9489, 0.4588], [1.0073, 0.4696], [1.0463, 0.4859]]},
        {tipo: 'texto', y: [0.343, 0.362], ancho: 0.63, x: 0.06, renglones: [{g: 0.019, largo: 1, palabras: [8, 8, 7]}]},
        {tipo: 'texto', y: [0.32, 0.338], ancho: 0.2, x: 0.35, renglones: [{g: 0.018, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.315, 0.385], ancho: 0.07, x: 0.78, renglones: [{g: 0.07, largo: 1, palabras: [1]}]},
        // KNOB CREEK / SMALL BATCH del vidrio: relieve, pero GRANDE.
        {tipo: 'texto', y: [0.232, 0.255], ancho: 0.71, renglones: [{g: 0.023, largo: 1, palabras: [4, 5]}]},
        {tipo: 'texto', y: [0.188, 0.212], ancho: 0.7, renglones: [{g: 0.024, largo: 1, palabras: [5, 5]}]},
        // La etiqueta negra de abajo.
        {tipo: 'dibujo', puntos: [[-0.66, 0.158], [0.68, 0.158], [0.68, 0.098], [-0.66, 0.098]]},
        {tipo: 'texto', y: [0.132, 0.143], ancho: 0.11, x: -0.51, renglones: [{g: 0.011, largo: 1, palabras: [3, 5]}]},
        {tipo: 'texto', y: [0.105, 0.122], ancho: 0.13, x: -0.5, renglones: [{g: 0.017, largo: 1, palabras: [3, 7]}]},
        {tipo: 'texto', y: [0.14, 0.147], ancho: 0.31, x: 0.03, renglones: [{g: 0.007, largo: 1, palabras: [7, 3, 7]}]},
        {tipo: 'texto', y: [0.127, 0.134], ancho: 0.19, x: 0.03, renglones: [{g: 0.007, largo: 1, palabras: [1, 4, 6]}]},
        {tipo: 'texto', y: [0.105, 0.122], ancho: 0.33, x: 0.03, renglones: [{g: 0.017, largo: 1, palabras: [3, 5]}]},
        {tipo: 'texto', y: [0.115, 0.145], ancho: 0.09, x: 0.5, renglones: [{g: 0.009, largo: 1, palabras: [5]}, {g: 0.009, largo: 1, palabras: [4]}]},
        // La tapa de cera.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.795], [-1.15, 0.795]]}
      ],
    },
    lillet: {
      name: "Lillet", asp: 4.386, yFull: 0.764, pourable: true,
      // La de Lillet (tanda 10), de la foto del Blanc de Axel. yFull, el 95 %
      // del volumen.
      p: [[0,0.807], [0.009,0.901], [0.013,0.9273], [0.025,0.9674], [0.046,1], [0.6627,1], [0.6857,0.9674], [0.7057,0.906], [0.7277,0.7694], [0.7528,0.5388], [0.7668,0.4699], [0.7788,0.4361], [0.8098,0.4035], [0.9079,0.4035], [0.9209,0.386], [0.9379,0.4023], [0.955,0.3947], [0.966,0.3684], [0.984,0.3947], [1,0.3289]],
      // Las marcas (tanda 10, 2026-12-02), medidas en la misma foto.
      marcas: [
        // La etiqueta ovalada (0.318 a 0.608, ±0.89).
        {tipo: 'dibujo', puntos: [[0.89, 0.463], [0.8597, 0.5005], [0.7708, 0.5355], [0.6293, 0.5655], [0.445, 0.5886], [0.2303, 0.6031], [0, 0.608], [-0.2303, 0.6031], [-0.445, 0.5886], [-0.6293, 0.5655], [-0.7708, 0.5355], [-0.8597, 0.5005], [-0.89, 0.463], [-0.8597, 0.4255], [-0.7708, 0.3905], [-0.6293, 0.3605], [-0.445, 0.3374], [-0.2303, 0.3229], [-0, 0.318], [0.2303, 0.3229], [0.445, 0.3374], [0.6293, 0.3605], [0.7708, 0.3905], [0.8597, 0.4255]]},
        {tipo: 'texto', y: [0.555, 0.565], ancho: 0.2, renglones: [{g: 0.01, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.468, 0.508], ancho: 0.85, renglones: [{g: 0.04, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.436, 0.448], ancho: 0.71, renglones: [{g: 0.012, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.322, 0.34], ancho: 0.21, renglones: [{g: 0.018, largo: 1, palabras: [5]}]},
        // La cápsula dorada del cuello, con LILLET y sus rayas rojas.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.818], [-1.15, 0.818]]},
        {tipo: 'texto', y: [0.865, 0.885], ancho: 0.82, renglones: [{g: 0.02, largo: 1, palabras: [6]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.845], [1.15, 0.845], [1.15, 0.825], [-1.15, 0.825]]}
      ],
    },
    makers_mark: {
      name: "Maker's Mark", asp: 2.491, yFull: 0.771, pourable: true,
      // La de Maker's Mark (tanda 11), de la foto de 1 L de Axel; la de 750 es
      // la misma botella cuadrada y baja. yFull, el 95 % del volumen.
      p: [[0,0.7257], [0.013,0.7763], [0.0321,0.8254], [0.0772,0.8853], [0.3617,0.995], [0.4198,1], [0.4569,0.9601], [0.485,0.8803], [0.509,0.7549], [0.5561,0.4136], [0.5701,0.363], [0.5862,0.3637], [0.6022,0.3994], [0.6142,0.4015], [0.6553,0.3815], [0.7445,0.3865], [0.8607,0.3317], [0.8868,0.3466], [0.9739,0.3089], [0.986,0.2875], [1,0.2394]],
      // Las marcas (tanda 11, 2026-12-03), medidas en la misma foto.
      marcas: [
        // La etiqueta de papel, de canto a canto con su borde rasgado: CALCADA.
        {tipo: 'dibujo', puntos: [[-1.15, 0.4048], [-0.863, 0.4018], [-0.779, 0.4008], [-0.704, 0.4048], [-0.59, 0.4018], [-0.396, 0.4008], [-0.236, 0.4008], [-0.062, 0.4028], [0.002, 0.4008], [0.147, 0.4028], [0.211, 0.4008], [0.336, 0.4038], [0.485, 0.4008], [0.62, 0.4038], [0.85, 0.4048], [1.15, 0.4048], [1.15, 0.0852], [0.853, 0.0882], [0.803, 0.0842], [0.6, 0.0822], [0.45, 0.0842], [0.346, 0.0812], [0.201, 0.0812], [0.112, 0.0832], [0.032, 0.0812], [-0.46, 0.0812], [-0.535, 0.0802], [-0.669, 0.0812], [-0.754, 0.0802], [-0.833, 0.0832], [-1.15, 0.0852]]},
        {tipo: 'texto', y: [0.314, 0.365], ancho: 0.67, x: 0.04, renglones: [{g: 0.051, largo: 1, palabras: [7]}]},
        // El sello S IV en su círculo y Mark.
        {tipo: 'dibujo', puntos: [[-0.45, 0.272], [-0.4614, 0.2858], [-0.4939, 0.2975], [-0.5426, 0.3053], [-0.6, 0.308], [-0.6574, 0.3053], [-0.7061, 0.2975], [-0.7386, 0.2858], [-0.75, 0.272], [-0.7386, 0.2582], [-0.7061, 0.2465], [-0.6574, 0.2387], [-0.6, 0.236], [-0.5426, 0.2387], [-0.4939, 0.2465], [-0.4614, 0.2582]]},
        {tipo: 'texto', y: [0.252, 0.305], ancho: 0.47, x: 0.25, renglones: [{g: 0.053, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.217, 0.229], ancho: 0.69, renglones: [{g: 0.012, largo: 1, palabras: [8, 8, 7]}]},
        {tipo: 'texto', y: [0.186, 0.21], ancho: 0.46, renglones: [{g: 0.024, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.156, 0.17], ancho: 0.44, renglones: [{g: 0.014, largo: 1, palabras: [9, 5, 4]}]},
        {tipo: 'texto', y: [0.14, 0.149], ancho: 0.72, renglones: [{g: 0.009, largo: 1, palabras: [4, 2, 3, 6, 4, 10, 4, 4, 4, 5]}]},
        {tipo: 'texto', y: [0.124, 0.136], ancho: 0.75, renglones: [{g: 0.012, largo: 1, palabras: [7, 3, 5, 3, 8, 11, 2, 3, 7]}]},
        {tipo: 'texto', y: [0.108, 0.119], ancho: 0.43, renglones: [{g: 0.011, largo: 1, palabras: [1, 5, 1, 3, 8]}]},
        // La cera roja, CALCADA con sus gotas. El sello S IV del vidrio es
        // relieve chico: no va.
        {tipo: 'dibujo', puntos: [[-0.435, 0.5526], [-0.463, 0.5571], [-0.468, 0.5631], [-0.403, 0.5752], [-0.428, 0.5952], [-0.428, 0.6052], [-0.383, 0.6653], [-0.373, 0.6964], [-0.378, 0.7425], [-0.353, 0.7605], [-0.348, 0.7976], [-0.328, 0.8397], [-0.313, 0.8487], [-0.328, 0.8697], [-0.328, 0.8968], [-0.299, 0.9739], [-0.279, 0.985], [-0.241, 0.9955], [-0.192, 0.9965], [-0.162, 1.0005], [0.167, 1.0005], [0.182, 0.9975], [0.276, 0.9925], [0.294, 0.989], [0.318, 0.976], [0.348, 0.8868], [0.333, 0.8597], [0.338, 0.8367], [0.378, 0.7535], [0.398, 0.7355], [0.383, 0.7044], [0.408, 0.6683], [0.396, 0.6648], [0.371, 0.6638], [0.348, 0.6703], [0.358, 0.6723], [0.343, 0.6764], [0.348, 0.7114], [0.328, 0.7255], [0.286, 0.732], [0.239, 0.7234], [0.229, 0.7134], [0.234, 0.6533], [0.254, 0.6383], [0.249, 0.6283], [0.216, 0.6207], [0.197, 0.6207], [0.159, 0.6273], [0.169, 0.6343], [0.149, 0.6373], [0.179, 0.6433], [0.179, 0.6723], [0.169, 0.7034], [0.154, 0.7144], [0.124, 0.7244], [0.062, 0.736], [0.032, 0.737], [0.017, 0.74], [-0.062, 0.74], [-0.092, 0.737], [-0.119, 0.7315], [-0.139, 0.7204], [-0.139, 0.6723], [-0.157, 0.6678], [-0.192, 0.6678], [-0.219, 0.6743], [-0.204, 0.7244], [-0.236, 0.735], [-0.276, 0.734], [-0.318, 0.7224], [-0.303, 0.7144], [-0.318, 0.7114], [-0.343, 0.6483], [-0.358, 0.6353], [-0.353, 0.6002], [-0.323, 0.5862], [-0.323, 0.5772], [-0.348, 0.5671]]}
      ],
    },
    milagro: {
      name: "Milagro Silver", asp: 4.93, yFull: 0.812, pourable: true,
      // La de Milagro (tanda 11), de la foto del Silver de Axel; el Reposado y
      // el Añejo van en botellas de otro color con la misma forma. yFull, el
      // 95 % del volumen.
      p: [[0,0.705], [0.003,0.7357], [0.0091,0.8543], [0.0152,0.9414], [0.0193,0.9743], [0.0284,1], [0.6832,1], [0.6944,0.9829], [0.7066,0.9343], [0.7421,0.7014], [0.7614,0.5971], [0.7909,0.4871], [0.8162,0.4271], [0.8437,0.4], [0.9178,0.41], [0.9239,0.4243], [0.931,0.5171], [0.934,0.5371], [0.9858,0.54], [0.9909,0.5114], [0.997,0.4286], [1,0.405]],
      // Las marcas (tanda 11, 2026-12-03), medidas en la misma foto.
      marcas: [
        // Todo va impreso en el vidrio. milagro, a mano: el cuerpo de las letras,
        // la cola de la g (grande) y Leyenda del / Tequila.
        {tipo: 'texto', y: [0.595, 0.615], ancho: 0.44, x: 0.32, renglones: [{g: 0.02, largo: 1, palabras: [7, 3]}]},
        {tipo: 'texto', y: [0.515, 0.585], ancho: 0.745, renglones: [{g: 0.07, largo: 1, palabras: [7]}]},
        {tipo: 'dibujo', puntos: [[0.27, 0.5], [0.37, 0.5], [0.37, 0.4], [0.27, 0.4]]},
        {tipo: 'texto', y: [0.482, 0.502], ancho: 0.33, x: -0.27, renglones: [{g: 0.02, largo: 1, palabras: [7]}]},
        // El agave con su sol y los renglones de abajo.
        {tipo: 'dibujo', puntos: [[-0.24, 0.197], [0.2, 0.197], [0.2, 0.143], [-0.24, 0.143]]},
        {tipo: 'texto', y: [0.122, 0.132], ancho: 0.55, x: -0.02, renglones: [{g: 0.01, largo: 1, palabras: [4, 2, 5]}]},
        {tipo: 'texto', y: [0.112, 0.115], ancho: 0.62, renglones: [{g: 0.003, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.088, 0.105], ancho: 0.33, x: -0.03, renglones: [{g: 0.017, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.068, 0.078], ancho: 0.51, x: -0.03, renglones: [{g: 0.01, largo: 1, palabras: [3, 7, 5]}]},
        {tipo: 'texto', y: [0.04, 0.058], ancho: 0.54, x: -0.02, renglones: [{g: 0.018, largo: 1, palabras: [7, 2, 6]}]},
        // La tira negra del cuello (SILVER va en vertical: no va) y la tapa.
        {tipo: 'dibujo', puntos: [[-0.14, 0.925], [0.18, 0.925], [0.18, 0.842], [-0.14, 0.842]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.925], [-1.15, 0.925]]}
      ],
    },
    romana: {
      name: "Romana Sambuca", asp: 3.226, yFull: 0.74, pourable: true,
      // La de Romana Sambuca (tanda 11), de la foto de 1 L de Axel. Vidrio
      // transparente: yFull, el 95 % del volumen.
      p: [[0,0.471], [0.004,0.5115], [0.013,0.6673], [0.02,0.7447], [0.034,0.8618], [0.042,0.8802], [0.4484,0.9613], [0.5726,1], [0.6166,0.9465], [0.6486,0.8387], [0.6697,0.7235], [0.7057,0.4452], [0.7257,0.3705], [0.7848,0.4129], [0.8919,0.2839], [0.8969,0.2848], [0.9069,0.3226], [0.979,0.3226], [0.987,0.3014], [1,0.2194]],
      // Las marcas (tanda 11, 2026-12-03), medidas en la misma foto.
      marcas: [
        // La cinta azul de ROMANA del hombro, CALCADA.
        {tipo: 'dibujo', puntos: [[0.029, 0.6391], [-0.229, 0.6401], [-0.494, 0.6491], [-0.632, 0.6567], [-0.487, 0.6802], [-0.468, 0.6812], [-0.197, 0.6742], [-0.01, 0.6722], [0.242, 0.6762], [0.423, 0.6842], [0.461, 0.6842], [0.49, 0.6817], [0.529, 0.6747], [0.51, 0.6717], [0.561, 0.6647], [0.581, 0.6577], [0.552, 0.6542], [0.474, 0.6502], [0.274, 0.6421]]},
        {tipo: 'texto', y: [0.648, 0.672], ancho: 0.5, renglones: [{g: 0.024, largo: 1, palabras: [6]}]},
        // El Coliseo grabado: grande, es referencia. CALCADO.
        {tipo: 'dibujo', puntos: [[0.835, 0.3509], [-0.874, 0.3509], [-0.8, 0.3984], [-0.832, 0.4094], [-0.787, 0.4234], [-0.8, 0.4655], [-0.697, 0.4935], [-0.519, 0.521], [-0.274, 0.538], [-0.074, 0.541], [0.029, 0.533], [0.087, 0.539], [0.455, 0.54], [0.513, 0.532], [0.577, 0.54], [0.668, 0.533], [0.745, 0.538], [0.703, 0.5285], [0.716, 0.5185], [0.639, 0.5125], [0.652, 0.5025], [0.581, 0.4955], [0.561, 0.4845], [0.616, 0.457], [0.752, 0.4479], [0.819, 0.4535], [0.697, 0.4054], [0.732, 0.3969], [0.845, 0.3984], [0.806, 0.3864]]},
        // El panel azul (su borde de abajo sube por los lados) y sus renglones.
        {tipo: 'dibujo', puntos: [[-0.87, 0.352], [0.85, 0.352], [0.85, 0.114], [0.78, 0.107], [0.5, 0.098], [0.203, 0.0936], [-0.1, 0.0936], [-0.461, 0.0976], [-0.771, 0.1066], [-0.87, 0.114]]},
        {tipo: 'texto', y: [0.276, 0.337], ancho: 0.82, renglones: [{g: 0.061, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.215, 0.271], ancho: 0.745, renglones: [{g: 0.056, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.204, 0.207], ancho: 0.82, renglones: [{g: 0.003, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.186, 0.199], ancho: 0.78, x: -0.04, renglones: [{g: 0.013, largo: 1, palabras: [7, 8]}]},
        {tipo: 'texto', y: [0.177, 0.18], ancho: 0.82, renglones: [{g: 0.003, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.15, 0.175], ancho: 0.37, x: -0.02, renglones: [{g: 0.025, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.123, 0.14], ancho: 0.21, x: -0.04, renglones: [{g: 0.017, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.112, 0.12], ancho: 0.38, x: -0.04, renglones: [{g: 0.008, largo: 1, palabras: [7, 2, 5]}]},
        {tipo: 'texto', y: [0.113, 0.135], ancho: 0.08, x: -0.77, renglones: [{g: 0.0066, largo: 1, palabras: [1]}, {g: 0.0066, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.11, 0.135], ancho: 0.17, x: 0.62, renglones: [{g: 0.0075, largo: 1, palabras: [3, 4]}, {g: 0.0075, largo: 1, palabras: [2, 4]}]},
        // La tapa gris (ROMANA SAMBUCA en su borde es chico: no va).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.9], [-1.15, 0.9]]}
      ],
    },
    seagrams7: {
      name: "Seagram's 7 Crown", asp: 4.012, yFull: 0.787, pourable: true,
      // La de Seagram's 7 Crown (tanda 11), de la foto de Axel. Vidrio
      // oscuro: yFull, el 95 % del volumen.
      p: [[0,0.6787], [0.003,0.7154], [0.011,0.8703], [0.016,0.9128], [0.0341,0.9656], [0.0641,1], [0.0912,1], [0.1042,0.9759], [0.5822,0.9759], [0.5952,1], [0.6102,1], [0.6333,0.9702], [0.6543,0.9197], [0.6643,0.8784], [0.6784,0.7912], [0.7124,0.5135], [0.7275,0.4596], [0.7415,0.4378], [0.7776,0.4538], [0.8567,0.4137], [0.8737,0.4033], [0.8898,0.3735], [0.9058,0.3735], [0.9148,0.4137], [0.983,0.4056], [0.989,0.393], [1,0.3133]],
      // Las marcas (tanda 11, 2026-12-03), medidas en la misma foto.
      marcas: [
        // La etiqueta crema (0.155 a 0.527, de -0.90 a 0.87).
        {tipo: 'dibujo', puntos: [[-0.9, 0.527], [0.87, 0.527], [0.87, 0.155], [-0.9, 0.155]]},
        {tipo: 'texto', y: [0.478, 0.52], ancho: 0.64, x: -0.03, renglones: [{g: 0.042, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.452, 0.465], ancho: 0.17, x: -0.65, renglones: [{g: 0.013, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.452, 0.465], ancho: 0.18, x: 0.57, renglones: [{g: 0.013, largo: 1, palabras: [5, 4]}]},
        // La corona y el 7 rojo, CALCADO: grande, es referencia.
        {tipo: 'dibujo', puntos: [[-0.31, 0.478], [0.26, 0.478], [0.26, 0.437], [-0.31, 0.437]]},
        {tipo: 'dibujo', puntos: [[0.378, 0.1738], [-0.402, 0.1738], [-0.462, 0.1764], [-0.47, 0.2214], [-0.373, 0.2585], [-0.165, 0.3006], [0.036, 0.3327], [0.1, 0.3377], [0.1, 0.3427], [0.189, 0.3507], [0.181, 0.3547], [0.309, 0.3747], [0.281, 0.3773], [0.12, 0.3722], [-0.57, 0.3732], [-0.643, 0.3692], [-0.739, 0.3542], [-0.578, 0.4384], [-0.558, 0.4369], [-0.582, 0.4299], [-0.562, 0.4274], [-0.265, 0.4334], [0.514, 0.4304], [0.655, 0.4379], [0.285, 0.3357], [0.189, 0.2996], [0.141, 0.2936], [0.173, 0.2906], [0.133, 0.2525], [0.108, 0.2495], [0.108, 0.2295], [0.157, 0.1914], [0.233, 0.1789], [0.43, 0.1764]]},
        {tipo: 'texto', y: [0.333, 0.352], ancho: 0.64, x: -0.03, renglones: [{g: 0.019, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.305, 0.325], ancho: 0.77, x: -0.03, renglones: [{g: 0.02, largo: 1, palabras: [7, 7]}]},
        {tipo: 'texto', y: [0.285, 0.296], ancho: 0.62, x: -0.02, renglones: [{g: 0.011, largo: 1, palabras: [1, 1, 1, 1, 1, 1, 1]}]},
        {tipo: 'texto', y: [0.262, 0.277], ancho: 0.64, x: 0.08, renglones: [{g: 0.015, largo: 1, palabras: [1, 6, 2, 11, 9]}]},
        {tipo: 'texto', y: [0.235, 0.252], ancho: 0.47, x: 0.08, renglones: [{g: 0.017, largo: 1, palabras: [6, 5, 4, 8]}]},
        {tipo: 'texto', y: [0.217, 0.233], ancho: 0.47, x: 0.08, renglones: [{g: 0.016, largo: 1, palabras: [7, 1, 5, 2, 10]}]},
        {tipo: 'texto', y: [0.198, 0.205], ancho: 0.34, renglones: [{g: 0.007, largo: 1, palabras: [2, 5, 3, 7]}]},
        {tipo: 'texto', y: [0.16, 0.17], ancho: 0.84, x: -0.03, renglones: [{g: 0.01, largo: 1, palabras: [7, 7, 1, 7, 2, 7]}]},
        // La etiqueta del cuello, que da la vuelta, con Seagram's, la corona y
        // su 7 CALCADO; la tapa dorada.
        {tipo: 'dibujo', puntos: [[-1.15, 0.881], [1.15, 0.881], [1.15, 0.755], [-1.15, 0.755]]},
        {tipo: 'texto', y: [0.857, 0.87], ancho: 0.62, x: -0.02, renglones: [{g: 0.013, largo: 1, palabras: [9]}]},
        {tipo: 'dibujo', puntos: [[0.088, 0.767], [-0.116, 0.7675], [-0.1, 0.7866], [-0.036, 0.8006], [0.092, 0.8206], [0.072, 0.8231], [-0.145, 0.8231], [-0.201, 0.8181], [-0.153, 0.8382], [-0.096, 0.8402], [0.096, 0.8402], [0.145, 0.8382], [0.213, 0.8397], [0.068, 0.7996], [0.06, 0.7735]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.905], [-1.15, 0.905]]}
      ],
    },
    tamdhu: {
      name: "Tamdhu 12", asp: 3.588, yFull: 0.767, base: [0.051, 0.056], pourable: true,
      // La de Tamdhu 12 (tanda 11), de la foto de Axel. yFull, el 95 % del
      // volumen.
      p: [[0,0.6715], [0.0031,0.7278], [0.0071,0.8332], [0.0112,0.8863], [0.0204,0.9562], [0.0316,0.9781], [0.0703,0.9781], [0.0855,0.9593], [0.0957,0.9145], [0.1059,0.83], [0.1171,0.8102], [0.1802,0.7883], [0.2383,0.7883], [0.3931,0.8321], [0.4399,0.8832], [0.667,1], [0.6945,0.9625], [0.7251,0.8592], [0.7454,0.7383], [0.7709,0.5047], [0.7882,0.4202], [0.8035,0.3733], [0.831,0.3358], [0.9012,0.3285], [0.9114,0.3306], [0.9196,0.3618], [0.9277,0.3723], [0.9766,0.3723], [0.9868,0.3535], [1,0.2628]],
      // Las marcas (tanda 11, 2026-12-03), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca en forma de escudo, CALCADA.
        {tipo: 'dibujo', puntos: [[0.029, 0.4618], [-0.633, 0.4995], [-0.658, 0.5102], [-0.731, 0.5193], [-0.789, 0.5336], [-0.825, 0.5601], [-0.804, 0.5957], [-0.716, 0.6171], [-0.709, 0.6293], [-0.684, 0.6329], [-0.342, 0.6543], [-0.029, 0.6675], [0.342, 0.6553], [0.684, 0.6359], [0.702, 0.6232], [0.782, 0.6079], [0.811, 0.5835], [0.782, 0.5672], [0.804, 0.5591], [0.789, 0.5428], [0.753, 0.5255], [0.665, 0.5132], [0.651, 0.5031]]},
        // FOUNDED 1897 en arco, colocado por sus puntas.
        {tipo: 'texto', y: [0.615, 0.633], ancho: 0.56, arco: 0.16, renglones: [{g: 0.018, largo: 1, palabras: [7, 4]}]},
        {tipo: 'texto', y: [0.605, 0.618], ancho: 0.4, x: -0.02, renglones: [{g: 0.013, largo: 1, palabras: [6, 3, 5]}]},
        {tipo: 'texto', y: [0.562, 0.588], ancho: 0.73, renglones: [{g: 0.026, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.545, 0.556], ancho: 0.645, renglones: [{g: 0.011, largo: 1, palabras: [8, 6, 4]}]},
        {tipo: 'texto', y: [0.533, 0.543], ancho: 0.47, renglones: [{g: 0.01, largo: 1, palabras: [6, 6]}]},
        {tipo: 'texto', y: [0.51, 0.522], ancho: 0.075, x: -0.62, renglones: [{g: 0.012, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.512, 0.519], ancho: 0.05, x: -0.24, renglones: [{g: 0.007, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.505, 0.526], ancho: 0.13, x: -0.01, renglones: [{g: 0.021, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.512, 0.519], ancho: 0.06, x: 0.26, renglones: [{g: 0.007, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.508, 0.52], ancho: 0.125, x: 0.52, renglones: [{g: 0.012, largo: 1, palabras: [3, 3]}]},
        {tipo: 'texto', y: [0.487, 0.493], ancho: 0.36, renglones: [{g: 0.006, largo: 1, palabras: [9, 2, 6, 10]}]},
        {tipo: 'texto', y: [0.478, 0.484], ancho: 0.225, renglones: [{g: 0.006, largo: 1, palabras: [8, 8]}]},
        // La cápsula negra y plateada del cuello.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.866], [-1.15, 0.866]]}
      ],
    },
    stateside: {
      name: "Stateside Urbancraft Vodka", asp: 3.106, yFull: 0.726, pourable: true,
      // La de Stateside (tanda 11), de la foto de Axel, con su tapón de
      // porcelana: el alambre del cierre queda fuera de la silueta. yFull, el
      // 95 % del volumen.
      p: [[0,0.4255], [0.004,0.4614], [0.015,0.6202], [0.036,0.7613], [0.0671,0.8838], [0.0891,0.9379], [0.1081,0.9636], [0.1401,0.9814], [0.2002,0.9627], [0.2693,0.9876], [0.5726,1], [0.6076,0.9441], [0.6496,0.8181], [0.6687,0.7249], [0.7117,0.4011], [0.7307,0.3443], [0.7618,0.323], [0.7928,0.323], [0.8028,0.354], [0.8098,0.323], [0.8208,0.323], [0.8308,0.3531], [0.8569,0.3611], [0.8649,0.4348], [0.8739,0.3611], [0.9349,0.3567], [0.954,0.2476], [0.957,0.2422], [0.958,0.244], [0.965,0.4099], [0.966,0.4099], [0.967,0.4082], [0.974,0.2733], [0.989,0.2857], [1,0.2609]],
      // Las marcas (tanda 11, 2026-12-03), medidas en la misma foto.
      marcas: [
        // STATESIDE del vidrio, en relieve pero GRANDE.
        {tipo: 'texto', y: [0.592, 0.645], ancho: 0.92, arco: 0.05, renglones: [{g: 0.053, largo: 1, palabras: [9]}]},
        // La etiqueta, de canto a canto, con sus dos cenefas.
        {tipo: 'dibujo', puntos: [[-1.15, 0.53], [1.15, 0.53], [1.15, 0.268], [-1.15, 0.268]]},
        {tipo: 'texto', y: [0.512, 0.528], ancho: 1, renglones: [{g: 0.016, largo: 1, palabras: [40]}]},
        {tipo: 'texto', y: [0.495, 0.503], ancho: 0.11, x: -0.87, renglones: [{g: 0.008, largo: 1, palabras: [4, 5]}]},
        {tipo: 'texto', y: [0.495, 0.503], ancho: 0.13, x: 0.81, renglones: [{g: 0.008, largo: 1, palabras: [6, 4]}]},
        {tipo: 'texto', y: [0.423, 0.452], ancho: 0.71, renglones: [{g: 0.029, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.418, 0.423], ancho: 0.8, renglones: [{g: 0.005, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.396, 0.41], ancho: 0.52, x: 0.02, renglones: [{g: 0.014, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.365, 0.38], ancho: 0.51, x: -0.01, renglones: [{g: 0.015, largo: 1, palabras: [3, 5, 3]}]},
        {tipo: 'texto', y: [0.325, 0.337], ancho: 0.735, renglones: [{g: 0.012, largo: 1, palabras: [7, 10, 12, 3]}]},
        {tipo: 'texto', y: [0.292, 0.315], ancho: 0.2, x: -0.77, renglones: [{g: 0.0069, largo: 1, palabras: [3, 6]}, {g: 0.0069, largo: 1, palabras: [3, 4, 2, 4]}]},
        {tipo: 'texto', y: [0.292, 0.315], ancho: 0.16, x: 0.79, renglones: [{g: 0.0069, largo: 1, palabras: [5]}, {g: 0.0069, largo: 1, palabras: [2, 9]}]},
        {tipo: 'texto', y: [0.27, 0.285], ancho: 1, renglones: [{g: 0.015, largo: 1, palabras: [40]}]},
        // FEDERAL DISTILLING del vidrio, en relieve pero GRANDE.
        {tipo: 'texto', y: [0.16, 0.19], ancho: 0.9, renglones: [{g: 0.03, largo: 1, palabras: [7, 10]}]},
        // La tira negra del cuello (STATESIDE va en vertical: no va; VODKA sí)
        // y el tapón de porcelana con su goma roja.
        {tipo: 'dibujo', puntos: [[-0.2, 0.95], [0.14, 0.95], [0.14, 0.845], [-0.2, 0.845]]},
        {tipo: 'texto', y: [0.852, 0.858], ancho: 0.13, x: -0.03, renglones: [{g: 0.006, largo: 1, palabras: [5]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.94], [-1.15, 0.94]]}
      ],
    },
    smirnoff_21: {
      name: "Smirnoff No. 21", asp: 3.93, yFull: 0.75, pourable: true,
      // La de Smirnoff No. 21 (tanda 11): la MISMA forma que `smirnoff` (de la
      // foto de Vanilla; contra la foto de 1 L del No. 21 de Axel se aleja
      // 0.018), propia para llevar sus marcas, que en los sabores mentirían.
      p: [[0,0.6028], [0.0156,0.8467], [0.0469,0.99], [0.0781,0.9967], [0.1094,0.9196], [0.1406,0.9024], [0.1719,0.9078], [0.2031,0.9128], [0.2344,0.9216], [0.2656,0.9212], [0.2969,0.9303], [0.3281,0.9381], [0.3594,0.9433], [0.3906,0.9458], [0.4219,0.9537], [0.4531,0.9574], [0.4844,0.9654], [0.5156,0.9716], [0.5469,0.9716], [0.5781,0.9716], [0.6094,0.975], [0.6406,0.9921], [0.6719,0.9929], [0.7031,0.995], [0.7344,0.806], [0.7656,0.5457], [0.7969,0.3938], [0.8281,0.3901], [0.8594,0.3901], [0.8906,0.3885], [0.9219,0.3922], [0.9531,0.3963], [0.9844,0.3821], [1,0.3475]],
      // Las marcas (tanda 11, 2026-12-03), medidas en la misma foto.
      marcas: [
        // La cinta roja de SMIRNOFF, en arco, CALCADA.
        {tipo: 'dibujo', puntos: [[0.89, 0.5602], [0.654, 0.5712], [0.441, 0.5762], [0.221, 0.5782], [-0.441, 0.5762], [-0.753, 0.5682], [-0.897, 0.5602], [-0.894, 0.5687], [-0.916, 0.5807], [-0.909, 0.6189], [-0.924, 0.6359], [-0.814, 0.6464], [-0.578, 0.6555], [-0.456, 0.6585], [-0.084, 0.6615], [0.046, 0.6655], [0.106, 0.6605], [0.403, 0.6585], [0.715, 0.6505], [0.844, 0.6434], [0.909, 0.6359]]},
        {tipo: 'texto', y: [0.575, 0.635], ancho: 0.86, x: -0.02, arco: 0.04, renglones: [{g: 0.06, largo: 1, palabras: [8]}]},
        // La corona y el escudo con sus alas, CALCADO.
        {tipo: 'dibujo', puntos: [[0, 0.505], [0.29, 0.505], [0.29, 0.535], [0.15, 0.553], [0, 0.557], [-0.15, 0.553], [-0.29, 0.535], [-0.29, 0.505]]},
        {tipo: 'dibujo', puntos: [[0, 0.3215], [-0.183, 0.3355], [-0.38, 0.3445], [-0.475, 0.3601], [-0.498, 0.3721], [-0.513, 0.4564], [-0.62, 0.4845], [-0.555, 0.515], [0.54, 0.515], [0.551, 0.5125], [0.612, 0.4845], [0.498, 0.4544], [0.49, 0.3771], [0.468, 0.3611], [0.373, 0.3445], [0.198, 0.3365]]},
        {tipo: 'texto', y: [0.438, 0.445], ancho: 0.14, renglones: [{g: 0.007, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.405, 0.432], ancho: 0.28, renglones: [{g: 0.027, largo: 1, palabras: [2, 2]}]},
        {tipo: 'texto', y: [0.381, 0.398], ancho: 0.33, renglones: [{g: 0.017, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.345, 0.375], ancho: 0.17, renglones: [{g: 0.006, largo: 1, palabras: [3, 6]}, {g: 0.006, largo: 1, palabras: [8]}, {g: 0.006, largo: 1, palabras: [3]}]},
        // La firma Smirnoff no va.
        // La etiqueta de abajo, en arco ∪, y sus renglones.
        {tipo: 'dibujo', puntos: [[-0.8, 0.232], [-0.4, 0.226], [0, 0.222], [0.4, 0.226], [0.78, 0.232], [0.78, 0.166], [0.4, 0.16], [0, 0.157], [-0.4, 0.16], [-0.8, 0.166]]},
        {tipo: 'texto', y: [0.208, 0.215], ancho: 0.17, x: -0.6, renglones: [{g: 0.007, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.168, 0.207], ancho: 0.16, x: -0.6, renglones: [{g: 0.039, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.203, 0.214], ancho: 0.5, x: 0.16, renglones: [{g: 0.011, largo: 1, palabras: [3, 5, 8]}]},
        {tipo: 'texto', y: [0.187, 0.196], ancho: 0.37, x: 0.11, renglones: [{g: 0.009, largo: 1, palabras: [3, 10]}]},
        {tipo: 'texto', y: [0.178, 0.186], ancho: 0.28, x: 0.11, renglones: [{g: 0.008, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.165, 0.175], ancho: 0.43, x: 0.09, renglones: [{g: 0.01, largo: 1, palabras: [4, 2, 7]}]},
        {tipo: 'texto', y: [0.18, 0.196], ancho: 0.1, x: 0.66, renglones: [{g: 0.016, largo: 1, palabras: [7]}]},
        // La cápsula roja con NUMBER ONE VODKA entre sus dos filetes dorados.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.805], [-1.15, 0.805]]},
        {tipo: 'texto', y: [0.849, 0.852], ancho: 1, renglones: [{g: 0.003, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.826, 0.838], ancho: 1, renglones: [{g: 0.012, largo: 1, palabras: [6, 3, 5]}]},
        {tipo: 'texto', y: [0.812, 0.815], ancho: 1, renglones: [{g: 0.003, largo: 1, palabras: [1]}]}
      ],
    },
    tanqueray: {
      name: "Tanqueray", asp: 2.793, yFull: 0.772, pourable: true,
      // La de Tanqueray (tanda 11), de la foto del London Dry de Axel. Vidrio
      // verde: yFull, el 95 % del volumen.
      p: [[0,0.5949], [0.003,0.6163], [0.0122,0.7637], [0.0162,0.8049], [0.0244,0.8422], [0.0396,0.8584], [0.5442,0.932], [0.5503,0.9425], [0.5635,0.9976], [0.6112,1], [0.6335,0.9231], [0.7076,0.8907], [0.7391,0.8389], [0.7523,0.7944], [0.7665,0.7208], [0.7766,0.6423], [0.7939,0.4391], [0.802,0.3938], [0.8102,0.3703], [0.9848,0.3355], [0.9868,0.3217], [0.9939,0.1445], [1,0.1275]],
      // Las marcas (tanda 11, 2026-12-03), medidas en la misma foto.
      marcas: [
        // El sello rojo del hombro: grande, es referencia.
        {tipo: 'dibujo', puntos: [[0.335, 0.7], [0.3095, 0.7172], [0.2369, 0.7318], [0.1282, 0.7416], [0, 0.745], [-0.1282, 0.7416], [-0.2369, 0.7318], [-0.3095, 0.7172], [-0.335, 0.7], [-0.3095, 0.6828], [-0.2369, 0.6682], [-0.1282, 0.6584], [-0, 0.655], [0.1282, 0.6584], [0.2369, 0.6682], [0.3095, 0.6828]]},
        // La etiqueta blanca (0.209 a 0.528) y sus renglones.
        {tipo: 'dibujo', puntos: [[-0.81, 0.528], [0.8, 0.528], [0.8, 0.209], [-0.81, 0.209]]},
        {tipo: 'texto', y: [0.495, 0.515], ancho: 0.74, renglones: [{g: 0.02, largo: 1, palabras: [12, 12]}]},
        {tipo: 'texto', y: [0.448, 0.47], ancho: 0.14, x: -0.32, renglones: [{g: 0.0044, largo: 1, palabras: [2, 11]}, {g: 0.0044, largo: 1, palabras: [5, 9]}, {g: 0.0044, largo: 1, palabras: [3, 9]}]},
        {tipo: 'dibujo', puntos: [[0.14, 0.46], [0.1297, 0.4677], [0.1005, 0.4741], [0.0567, 0.4785], [0.005, 0.48], [-0.0467, 0.4785], [-0.0905, 0.4741], [-0.1197, 0.4677], [-0.13, 0.46], [-0.1197, 0.4523], [-0.0905, 0.4459], [-0.0467, 0.4415], [0.005, 0.44], [0.0567, 0.4415], [0.1005, 0.4459], [0.1297, 0.4523]]},
        {tipo: 'texto', y: [0.448, 0.47], ancho: 0.18, x: 0.34, renglones: [{g: 0.0044, largo: 1, palabras: [9]}, {g: 0.0044, largo: 1, palabras: [6, 1, 7]}, {g: 0.0044, largo: 1, palabras: [6, 7]}]},
        {tipo: 'texto', y: [0.375, 0.42], ancho: 0.62, renglones: [{g: 0.045, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.34, 0.352], ancho: 0.465, renglones: [{g: 0.012, largo: 1, palabras: [6, 3, 3]}]},
        {tipo: 'texto', y: [0.302, 0.311], ancho: 0.165, renglones: [{g: 0.009, largo: 1, palabras: [3, 4]}]},
        {tipo: 'texto', y: [0.279, 0.287], ancho: 0.445, renglones: [{g: 0.008, largo: 1, palabras: [4, 9, 10]}]},
        {tipo: 'texto', y: [0.267, 0.274], ancho: 0.335, renglones: [{g: 0.007, largo: 1, palabras: [9, 8]}]},
        {tipo: 'texto', y: [0.215, 0.235], ancho: 0.74, renglones: [{g: 0.02, largo: 1, palabras: [12, 12]}]},
        // La etiqueta plateada de abajo; la firma no va.
        {tipo: 'dibujo', puntos: [[-0.73, 0.193], [0.74, 0.193], [0.74, 0.093], [-0.73, 0.093]]},
        {tipo: 'texto', y: [0.18, 0.186], ancho: 0.6, renglones: [{g: 0.006, largo: 1, palabras: [8, 1, 7, 2, 5, 7, 3]}]},
        {tipo: 'texto', y: [0.104, 0.11], ancho: 0.39, renglones: [{g: 0.006, largo: 1, palabras: [7, 9, 1, 3]}]},
        {tipo: 'texto', y: [0.094, 0.1], ancho: 0.285, renglones: [{g: 0.006, largo: 1, palabras: [6, 7]}]},
        // La tapa plateada con LONDON DRY GIN.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.836], [-1.15, 0.836]]},
        {tipo: 'texto', y: [0.858, 0.873], ancho: 1, renglones: [{g: 0.015, largo: 1, palabras: [6, 3, 3]}]}
      ],
    },
    // <tanda12>
    kentucky_tavern: {
      name: "Kentucky Tavern", asp: 4.016, yFull: 0.794, pourable: true,
      // La de Kentucky Tavern (tanda 12), de la foto de Axel. yFull, el 95 % del
      // volumen.
      p: [[0,0.2582], [0.0296,0.8279], [0.0603,0.9631], [0.0766,0.9754], [0.1461,0.9631], [0.5557,1], [0.5863,0.9754], [0.6639,0.5615], [0.7109,0.4344], [0.856,0.3811], [0.9019,0.3811], [0.9224,0.4262], [0.9837,0.4098], [1,0.252]],
      // Las marcas (tanda 12, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La etiqueta de fuera, crema con sus dos franjas negras, de canto a canto.
        {tipo: 'dibujo', puntos: [[-1.15, 0.478], [1.15, 0.478], [1.15, 0.101], [-1.15, 0.101]]},
        // La de dentro, gris con su marco (en la foto va 0.03 a la derecha).
        {tipo: 'dibujo', puntos: [[-0.81, 0.453], [0.875, 0.453], [0.875, 0.128], [-0.81, 0.128]]},
        // La posada, dibujo GRANDE, CALCADA.
        {tipo: 'dibujo', puntos: [[0.451, 0.3556], [-0.451, 0.3556], [-0.447, 0.3816], [-0.496, 0.3898], [-0.439, 0.4265], [-0.385, 0.4291], [-0.254, 0.4219], [-0.139, 0.425], [-0.025, 0.4179], [0.057, 0.423], [0.377, 0.4128], [0.389, 0.4051], [0.504, 0.3969], [0.496, 0.3633]]},
        // KENTUCKY y TAVERN suben a la derecha, medidos letra por letra contra la
        // rejilla: el pie y la cabeza de E…Y suben 9°, los de A…N 7° (la primera
        // versión, a 3° y en arco, no seguía la etiqueta). La K y la T, grandes,
        // cada una aparte con su alto y su ancho medido (`justo`).
        {tipo: 'texto', y: [0.292, 0.347], ancho: 0.09, x: -0.51, renglones: [{g: 0.055, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.317, 0.344], ancho: 0.53, x: 0.12, rot: 9, renglones: [{g: 0.027, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.272, 0.32], ancho: 0.085, x: -0.265, rot: 7, renglones: [{g: 0.048, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.289, 0.319], ancho: 0.365, x: 0.185, rot: 7, renglones: [{g: 0.03, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.217, 0.239], ancho: 0.7, x: 0.06, renglones: [{g: 0.022, largo: 1, palabras: [8, 8]}]},
        {tipo: 'texto', y: [0.192, 0.215], ancho: 0.7, x: 0.05, renglones: [{g: 0.023, largo: 1, palabras: [7, 7]}]},
        {tipo: 'texto', y: [0.168, 0.177], ancho: 0.46, x: 0.04, renglones: [{g: 0.009, largo: 1, palabras: [7, 2, 8]}]},
        {tipo: 'texto', y: [0.156, 0.164], ancho: 0.54, x: 0.03, renglones: [{g: 0.008, largo: 1, palabras: [11, 11, 2]}]},
        {tipo: 'texto', y: [0.144, 0.153], ancho: 0.6, x: 0.02, renglones: [{g: 0.009, largo: 1, palabras: [3, 7, 6, 6]}]},
        // La etiqueta del cuello con sus franjas, que da la vuelta; el escudo
        // negro con KT, CALCADO; la tapa negra.
        {tipo: 'dibujo', puntos: [[-1.15, 0.892], [1.15, 0.892], [1.15, 0.725], [-1.15, 0.725]]},
        {tipo: 'dibujo', puntos: [[0.016, 0.7699], [-0.098, 0.776], [-0.115, 0.775], [-0.152, 0.7786], [-0.143, 0.7816], [-0.193, 0.7908], [-0.201, 0.798], [-0.193, 0.8357], [-0.209, 0.8398], [-0.127, 0.8469], [-0.131, 0.8526], [-0.082, 0.8515], [-0.049, 0.8556], [0.033, 0.8556], [0.057, 0.8536], [0.082, 0.8556], [0.127, 0.85], [0.148, 0.8434], [0.234, 0.8398], [0.209, 0.8194], [0.217, 0.7918], [0.193, 0.7857], [0.098, 0.775]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.905], [-1.15, 0.905]]}
      ],
    },
    jose_cuervo: {
      name: "Jose Cuervo Especial", asp: 3.77, yFull: 0.749, pourable: true,
      // La de Jose Cuervo Especial (tanda 12), de la foto de 1 L de Axel; en el
      // inventario, la de 750 (la misma botella, más chica). yFull, el 95 % del volumen.
      p: [[0,0.8509], [0.012,0.9396], [0.0691,1], [0.0962,0.9962], [0.1172,0.9208], [0.6754,0.9962], [0.7465,0.4981], [0.7705,0.4642], [0.7856,0.3623], [0.9559,0.366], [0.994,0.3547], [1,0.3302]],
      // Las marcas (tanda 12, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La etiqueta roja de abajo, de canto a canto.
        {tipo: 'dibujo', puntos: [[-1.15, 0.291], [1.15, 0.291], [1.15, 0.128], [-1.15, 0.128]]},
        {tipo: 'texto', y: [0.25, 0.265], ancho: 0.43, arco: 0.15, renglones: [{g: 0.015, largo: 1, palabras: [7, 6]}]},
        {tipo: 'texto', y: [0.241, 0.247], ancho: 0.28, renglones: [{g: 0.006, largo: 1, palabras: [4, 4]}]},
        {tipo: 'texto', y: [0.222, 0.235], ancho: 0.57, renglones: [{g: 0.013, largo: 1, palabras: [4, 5]}]},
        {tipo: 'texto', y: [0.207, 0.215], ancho: 0.42, renglones: [{g: 0.008, largo: 1, palabras: [4, 7]}]},
        // "A Family Owned Company / For 10 Generations", a mano y subiendo.
        {tipo: 'texto', y: [0.18, 0.193], ancho: 0.42, x: 0.02, rot: 5, renglones: [{g: 0.013, largo: 1, palabras: [1, 6, 5, 7]}]},
        {tipo: 'texto', y: [0.167, 0.18], ancho: 0.3, x: 0.08, rot: 5, renglones: [{g: 0.013, largo: 1, palabras: [3, 2, 11]}]},
        {tipo: 'texto', y: [0.147, 0.155], ancho: 0.5, renglones: [{g: 0.008, largo: 1, palabras: [1, 5, 3, 3, 2, 3, 6]}]},
        // La etiqueta dorada en arco, con la corona de medallones encima, medida
        // columna por columna por su amarillo.
        {tipo: 'dibujo', puntos: [[-0.79, 0.343], [-0.82, 0.48], [-0.84, 0.556], [-0.76, 0.576], [-0.64, 0.593], [-0.52, 0.613], [-0.4, 0.621], [-0.2, 0.628], [0, 0.631], [0.2, 0.626], [0.4, 0.621], [0.52, 0.606], [0.64, 0.59], [0.76, 0.569], [0.8, 0.558], [0.78, 0.48], [0.78, 0.343]]},
        {tipo: 'texto', y: [0.533, 0.566], ancho: 0.24, x: -0.02, renglones: [{g: 0.033, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.462, 0.533], ancho: 0.59, x: -0.04, renglones: [{g: 0.071, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.431, 0.444], ancho: 0.51, renglones: [{g: 0.013, largo: 1, palabras: [8]}]},
        // El sello rojo de Fábrica La Rojeña: a la IZQUIERDA del eje (medido).
        {tipo: 'etiqueta', y: [0.326, 0.405], ancho: 0.29, x: -0.3, forma: 'ovalo', renglones: []},
        // La lámina dorada del cuello, con su franja roja, el escudo y sus tres
        // renglones; la tapa.
        {tipo: 'dibujo', puntos: [[-1.15, 0.94], [1.15, 0.94], [1.15, 0.8], [-1.15, 0.8]]},
        {tipo: 'etiqueta', y: [0.859, 0.9], ancho: 0.2, renglones: []},
        {tipo: 'texto', y: [0.843, 0.848], ancho: 0.2, renglones: [{g: 0.005, largo: 1, palabras: [1, 6]}]},
        {tipo: 'texto', y: [0.836, 0.841], ancho: 0.32, renglones: [{g: 0.005, largo: 1, palabras: [7, 3]}]},
        {tipo: 'texto', y: [0.829, 0.834], ancho: 0.32, renglones: [{g: 0.005, largo: 1, palabras: [2, 11]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.94], [-1.15, 0.94]]}
      ],
    },
    pimms: {
      name: "Pimm's No. 1", asp: 4.09, yFull: 0.764, pourable: true,
      // La de Pimm's No. 1 (tanda 12), de la foto de Axel. yFull, el 95 % del
      // volumen.
      p: [[0,0.6311], [0.013,0.9098], [0.0271,0.9672], [0.0491,0.9918], [0.5366,0.9795], [0.5577,1], [0.5938,1], [0.6309,0.8934], [0.6981,0.5164], [0.7573,0.5328], [0.8716,0.3566], [0.8826,0.3566], [0.8857,0.3934], [0.9168,0.3975], [0.9218,0.3033], [0.9358,0.3074], [0.9428,0.3484], [0.9619,0.2418], [0.9729,0.2623], [0.9779,0.2459], [0.984,0.2541], [1,0.2008]],
      // Las marcas (tanda 12, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca: su borde de arriba es el de la franja dorada, recto a
        // 0.5055 de un canto al otro (medido en cuatro columnas), y en medio la
        // cúpula de la corona, medida columna por columna por su blanco y hecha
        // simétrica. El calco de antes se iba por encima del dorado a la izquierda
        // y por debajo, torcido, a la derecha.
        {tipo: 'dibujo', puntos: [[-0.889, 0.197], [-0.889, 0.5055], [-0.33, 0.5055], [-0.3, 0.5115], [-0.25, 0.5175], [-0.2, 0.5225], [-0.15, 0.5255], [-0.1, 0.527], [-0.05, 0.529], [0, 0.529], [0.05, 0.529], [0.1, 0.527], [0.15, 0.5255], [0.2, 0.5225], [0.25, 0.5175], [0.3, 0.5115], [0.33, 0.5055], [0.889, 0.5055], [0.889, 0.197]]},
        // La corona dorada, CALCADA; ESTD y 1840 a sus lados.
        {tipo: 'dibujo', puntos: [[0.131, 0.4594], [-0.156, 0.4604], [-0.176, 0.4699], [-0.242, 0.482], [-0.242, 0.491], [-0.193, 0.501], [-0.066, 0.5105], [-0.016, 0.5195], [0.016, 0.5195], [0.057, 0.5115], [0.164, 0.5045], [0.25, 0.489], [0.242, 0.481], [0.176, 0.4729], [0.176, 0.4639]]},
        {tipo: 'texto', y: [0.457, 0.464], ancho: 0.08, x: -0.45, renglones: [{g: 0.007, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.457, 0.464], ancho: 0.08, x: 0.38, renglones: [{g: 0.007, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.376, 0.443], ancho: 0.74, x: -0.05, renglones: [{g: 0.067, largo: 1, palabras: [6]}]},
        // THE Nº1 CUP: el Nº1 grande y las dos palabras a sus lados.
        {tipo: 'texto', y: [0.319, 0.331], ancho: 0.1, x: -0.48, renglones: [{g: 0.012, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.301, 0.348], ancho: 0.16, x: -0.06, renglones: [{g: 0.047, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.319, 0.331], ancho: 0.11, x: 0.47, renglones: [{g: 0.012, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.229, 0.237], ancho: 0.45, x: 0.02, renglones: [{g: 0.008, largo: 1, palabras: [7, 7, 6]}]},
        {tipo: 'texto', y: [0.205, 0.218], ancho: 0.09, x: -0.78, renglones: [{g: 0.013, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.203, 0.211], ancho: 0.27, renglones: [{g: 0.008, largo: 1, palabras: [6, 7]}]},
        {tipo: 'texto', y: [0.205, 0.219], ancho: 0.19, x: 0.72, renglones: [{g: 0.014, largo: 1, palabras: [3, 7]}]},
        // La etiqueta de abajo, con sus tres renglones a la derecha del escudo
        // real (que es chico: no va).
        {tipo: 'dibujo', puntos: [[-0.885, 0.104], [0.885, 0.104], [0.885, 0.186], [-0.885, 0.186]]},
        {tipo: 'texto', y: [0.146, 0.155], ancho: 0.56, x: 0.16, renglones: [{g: 0.009, largo: 1, palabras: [2, 11, 2, 2, 3, 5]}]},
        {tipo: 'texto', y: [0.135, 0.144], ancho: 0.5, x: 0.12, renglones: [{g: 0.009, largo: 1, palabras: [10, 3, 11]}]},
        {tipo: 'texto', y: [0.124, 0.133], ancho: 0.5, x: 0.12, renglones: [{g: 0.009, largo: 1, palabras: [3, 7, 7, 6]}]},
        // La tapa blanca con su Nº1 y las rayas rojas.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.881], [-1.15, 0.881]]},
        {tipo: 'texto', y: [0.924, 0.961], ancho: 0.56, x: -0.06, renglones: [{g: 0.037, largo: 1, palabras: [3]}]}
      ],
    },
    rumchata: {
      name: "RumChata", asp: 2.34, yFull: 0.745, pourable: true,
      // La de RumChata (tanda 12), de la foto de 1 L de Axel; en el inventario,
      // la de 750. Botella blanca: el borde se sacó por lo que se aleja del
      // fondo. yFull, el 95 % del volumen.
      p: [[0,0.2559], [0.0182,0.5448], [0.0394,0.6509], [0.1564,0.7759], [0.3068,0.9033], [0.4945,1], [0.553,0.9953], [0.5923,0.9623], [0.669,0.8373], [0.7407,0.6226], [0.8153,0.2736], [0.8365,0.2618], [0.8416,0.2901], [0.8739,0.2972], [1,0.2689]],
      // Las marcas (tanda 12, 2026-12-10), medidas en la misma foto.
      marcas: [
        // RumChata en dorado, impreso en la botella blanca (no hay etiqueta).
        {tipo: 'texto', y: [0.462, 0.592], ancho: 0.39, x: -0.46, renglones: [{g: 0.12, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.48, 0.592], ancho: 0.42, x: 0.41, renglones: [{g: 0.11, largo: 1, palabras: [5]}]},
        // La raya con su adorno y HORCHATA CON RON.
        {tipo: 'texto', y: [0.434, 0.441], ancho: 0.74, renglones: [{g: 0.007, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.413, 0.425], ancho: 0.6, x: 0.02, renglones: [{g: 0.012, largo: 1, palabras: [8, 3, 3]}]},
        // Lo de abajo, en gris: tres renglones, el grado y LITER.
        {tipo: 'texto', y: [0.153, 0.164], ancho: 0.39, renglones: [{g: 0.011, largo: 1, palabras: [9, 3, 4]}]},
        {tipo: 'texto', y: [0.136, 0.147], ancho: 0.34, renglones: [{g: 0.011, largo: 1, palabras: [4, 5, 6]}]},
        {tipo: 'texto', y: [0.12, 0.132], ancho: 0.5, renglones: [{g: 0.012, largo: 1, palabras: [7, 1, 10, 8]}]},
        {tipo: 'texto', y: [0.084, 0.095], ancho: 0.31, renglones: [{g: 0.011, largo: 1, palabras: [6, 3, 1, 3]}]},
        {tipo: 'texto', y: [0.067, 0.078], ancho: 0.09, renglones: [{g: 0.011, largo: 1, palabras: [5]}]},
        // La tapa dorada.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.885], [-1.15, 0.885]]}
      ],
    },
    revivalist: {
      name: "Revivalist Gin", asp: 4.03, yFull: 0.737, pourable: true,
      // La de Revivalist Jalapeño (tanda 12), de una foto chica de Axel (475 px)
      // de vidrio transparente: el contorno salía a saltos y se escribió recto,
      // un cilindro con su anillo a la mitad. yFull, el 95 % del volumen.
      p: [[0,0.86], [0.015,0.925], [0.05,0.95], [0.505,0.95], [0.515,1], [0.54,1], [0.55,0.95], [0.705,0.95], [0.716,0.86], [0.727,0.62], [0.737,0.39], [0.75,0.359], [0.88,0.359], [0.9,0.345], [0.92,0.345], [0.935,0.375], [1,0.37]],
      // Las marcas (tanda 12, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La etiqueta naranja con los rayos, de canto a canto.
        {tipo: 'dibujo', puntos: [[-1.15, 0.485], [1.15, 0.485], [1.15, 0.238], [-1.15, 0.238]]},
        // El panel blanco en arco de dentro, medido por su blanco (va un poco
        // a la derecha).
        {tipo: 'dibujo', puntos: [[-0.709, 0.272], [-0.709, 0.384], [-0.54, 0.4068], [-0.38, 0.4195], [-0.22, 0.4258], [-0.06, 0.4364], [0.02, 0.4407], [0.1, 0.4386], [0.26, 0.428], [0.42, 0.4216], [0.58, 0.411], [0.744, 0.396], [0.744, 0.272]]},
        // REVIVALIST en arco, colocado por sus puntas.
        {tipo: 'texto', y: [0.352, 0.38], ancho: 0.65, x: 0.03, arco: 0.28, renglones: [{g: 0.026, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.358, 0.367], ancho: 0.23, renglones: [{g: 0.009, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.343, 0.354], ancho: 0.36, x: 0.03, renglones: [{g: 0.011, largo: 1, palabras: [8, 3]}]},
        // El recuadro de DRAGON DANCE.
        {tipo: 'dibujo', puntos: [[-0.556, 0.3], [0.6, 0.3], [0.6, 0.336], [-0.556, 0.336]]},
        {tipo: 'texto', y: [0.31, 0.326], ancho: 0.36, x: 0.02, renglones: [{g: 0.016, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.301, 0.308], ancho: 0.18, renglones: [{g: 0.007, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.286, 0.292], ancho: 0.4, renglones: [{g: 0.006, largo: 1, palabras: [5, 5, 12]}]},
        // La franja marrón de abajo, que da la vuelta, con sus tres renglones.
        {tipo: 'dibujo', puntos: [[-1.15, 0.211], [1.15, 0.211], [1.15, 0.151], [-1.15, 0.151]]},
        {tipo: 'texto', y: [0.188, 0.195], ancho: 0.42, renglones: [{g: 0.007, largo: 1, palabras: [10, 8, 10]}]},
        {tipo: 'texto', y: [0.173, 0.183], ancho: 0.9, renglones: [{g: 0.01, largo: 1, palabras: [7, 4, 7, 10, 7]}]},
        {tipo: 'texto', y: [0.16, 0.165], ancho: 0.85, renglones: [{g: 0.005, largo: 1, palabras: [8, 2, 1, 6, 6, 2, 5, 4, 7, 7]}]},
        // La tapa de madera del corcho.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.965], [-1.15, 0.965]]}
      ],
    },
    paddys: {
      name: "Paddy's Irish Whiskey", asp: 3.257, yFull: 0.745, pourable: true,
      // La de Paddy's (tanda 12), de la foto de Axel. yFull, el 95 % del
      // volumen.
      p: [[0,0.4267], [0.022,0.8339], [0.042,0.8958], [0.5395,1], [0.5716,0.9642], [0.5976,0.8664], [0.6667,0.4104], [0.6847,0.4007], [0.7237,0.4267], [0.7698,0.4169], [0.8759,0.2964], [0.9059,0.2932], [0.9139,0.3192], [0.971,0.3192], [0.991,0.3127], [1,0.2736]],
      // Las marcas (tanda 12, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La etiqueta crema, que se estrecha con la botella hacia abajo.
        {tipo: 'dibujo', puntos: [[-0.684, 0.197], [-0.762, 0.495], [0.853, 0.495], [0.788, 0.197]]},
        {tipo: 'texto', y: [0.398, 0.46], ancho: 0.65, x: 0.05, renglones: [{g: 0.062, largo: 1, palabras: [7]}]},
        // OLD IRISH WHISKEY, la mezcla, CORK DISTILLERIES CO. y CORK, IRELAND
        // siguen su círculo, medido en la foto (centro y radio), cada palabra
        // entre sus ángulos.
        {tipo: 'texto', y: [0.315, 0.366], ancho: 0.07, x: -0.36, circulo: {x: 0.072, y: 0.3037, r: 0.511, de: 167, a: 135}, renglones: [{g: 0.013, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.357, 0.389], ancho: 0.18, x: -0.07, circulo: {x: 0.072, y: 0.3037, r: 0.511, de: 130, a: 86}, renglones: [{g: 0.013, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.320, 0.387], ancho: 0.19, x: 0.37, circulo: {x: 0.072, y: 0.3037, r: 0.511, de: 77, a: 17}, renglones: [{g: 0.013, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.332, 0.365], ancho: 0.37, x: 0.08, circulo: {x: 0.09, y: 0.2835, r: 0.506, de: 138, a: 44}, renglones: [{g: 0.007, largo: 1, palabras: [5, 2, 6, 4, 3, 3, 5]}]},
        {tipo: 'texto', y: [0.242, 0.290], ancho: 0.07, x: -0.36, circulo: {x: 0.072, y: 0.3037, r: 0.511, de: -165, a: -135}, renglones: [{g: 0.013, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.219, 0.260], ancho: 0.35, x: 0.11, circulo: {x: 0.072, y: 0.3037, r: 0.511, de: -127, a: -40}, renglones: [{g: 0.013, largo: 1, palabras: [12]}]},
        {tipo: 'texto', y: [0.254, 0.294], ancho: 0.04, x: 0.54, circulo: {x: 0.072, y: 0.3037, r: 0.511, de: -33, a: -12}, renglones: [{g: 0.013, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.239, 0.257], ancho: 0.22, x: 0.08, circulo: {x: 0.072, y: 0.3037, r: 0.401, de: -121, a: -55}, renglones: [{g: 0.007, largo: 1, palabras: [5, 7]}]},
        {tipo: 'texto', y: [0.302, 0.313], ancho: 0.07, x: -0.47, renglones: [{g: 0.011, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.302, 0.314], ancho: 0.07, x: 0.56, renglones: [{g: 0.012, largo: 1, palabras: [4]}]},
        // El mapa de Irlanda, CALCADO por su dorado.
        {tipo: 'dibujo', puntos: [[0.046, 0.2705], [-0.039, 0.2705], [-0.075, 0.282], [-0.042, 0.286], [-0.01, 0.295], [-0.016, 0.299], [-0.042, 0.302], [-0.049, 0.317], [0.033, 0.3175], [0.055, 0.322], [0.049, 0.326], [0.104, 0.3355], [0.176, 0.3355], [0.238, 0.321], [0.192, 0.313], [0.199, 0.288], [0.176, 0.2835], [0.078, 0.2775]]},
        // La etiqueta de abajo y su cinta roja, que la cruza de canto a canto
        // subiendo (~12°) y curvándose: sus dos bordes medidos columna por columna
        // por su rojo, y sus puntas cortadas por los lados de la etiqueta (girada
        // como rectángulo, las puntas se salían).
        {tipo: 'dibujo', puntos: [[-0.671, 0.107], [0.769, 0.107], [0.769, 0.176], [-0.671, 0.176]]},
        {tipo: 'dibujo', puntos: [[-0.671, 0.142], [-0.45, 0.145], [-0.25, 0.148], [-0.05, 0.153], [0.15, 0.16], [0.35, 0.166], [0.55, 0.1745], [0.62, 0.176], [0.769, 0.176], [0.769, 0.161], [0.65, 0.153], [0.55, 0.147], [0.45, 0.142], [0.35, 0.138], [0.25, 0.134], [0.15, 0.13], [0.05, 0.127], [-0.05, 0.124], [-0.15, 0.121], [-0.25, 0.119], [-0.35, 0.117], [-0.45, 0.115], [-0.671, 0.114]]},
        // La cápsula negra del cuello (la firma dorada en diagonal no va).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.83], [-1.15, 0.83]]}
      ],
    },
    toki: {
      name: "Suntory Toki", asp: 2.643, yFull: 0.724, base: [0.043, 0.014], pourable: true,
      // La de Suntory Toki (tanda 12), de la foto de Axel. yFull, el 95 % del
      // volumen.
      p: [[0,0.9075], [0.0244,0.9786], [0.0782,1], [0.666,1], [0.6995,0.9866], [0.7178,0.9651], [0.7269,0.9062], [0.7604,0.3137], [0.8234,0.3164], [0.9117,0.2922], [0.9208,0.3271], [0.9868,0.319], [1,0.2466]],
      // Las marcas (tanda 12, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca: empieza a la izquierda y da la vuelta por la derecha.
        {tipo: 'dibujo', puntos: [[-0.8, 0.388], [1.15, 0.388], [1.15, 0.625], [-0.8, 0.625]]},
        {tipo: 'texto', y: [0.543, 0.571], ancho: 0.39, x: -0.29, renglones: [{g: 0.025, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.507, 0.525], ancho: 0.35, x: -0.3, renglones: [{g: 0.018, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.482, 0.499], ancho: 0.3, x: -0.355, renglones: [{g: 0.017, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.455, 0.463], ancho: 0.43, x: -0.2, renglones: [{g: 0.008, largo: 1, palabras: [4, 3, 8, 5, 2]}]},
        {tipo: 'texto', y: [0.443, 0.451], ancho: 0.36, x: -0.27, renglones: [{g: 0.008, largo: 1, palabras: [8, 7, 4, 4]}]},
        {tipo: 'texto', y: [0.417, 0.426], ancho: 0.37, x: -0.27, renglones: [{g: 0.009, largo: 1, palabras: [8, 6]}]},
        {tipo: 'texto', y: [0.4, 0.41], ancho: 0.4, x: -0.24, renglones: [{g: 0.01, largo: 1, palabras: [3, 7, 3, 6, 3, 2]}]},
        // El kanji de pincel, GRANDE: CALCADO.
        {tipo: 'dibujo', puntos: [[0.598, 0.4133], [0.507, 0.4204], [0.472, 0.432], [0.496, 0.4346], [0.566, 0.4285], [0.635, 0.4305], [0.67, 0.4371], [0.702, 0.4523], [0.692, 0.4655], [0.651, 0.4701], [0.512, 0.461], [0.434, 0.4493], [0.434, 0.4412], [0.41, 0.4386], [0.391, 0.4432], [0.386, 0.4564], [0.606, 0.4757], [0.606, 0.4848], [0.587, 0.4904], [0.534, 0.4894], [0.493, 0.4959], [0.501, 0.5015], [0.617, 0.5132], [0.622, 0.5172], [0.595, 0.5274], [0.55, 0.5299], [0.34, 0.4883], [0.308, 0.4904], [0.279, 0.5], [0.413, 0.5314], [0.394, 0.537], [0.322, 0.5446], [0.332, 0.5517], [0.437, 0.5603], [0.456, 0.5639], [0.456, 0.57], [0.617, 0.5984], [0.638, 0.6095], [0.673, 0.61], [0.74, 0.5943], [0.74, 0.5872], [0.702, 0.5811], [0.702, 0.574], [0.799, 0.5548], [0.718, 0.5467], [0.708, 0.5203], [0.737, 0.5167], [0.777, 0.5203], [0.783, 0.5243], [0.761, 0.5314], [0.786, 0.536], [0.898, 0.5228], [0.906, 0.5152], [0.828, 0.5157], [0.799, 0.5122], [0.794, 0.498], [0.729, 0.4848], [0.748, 0.4792], [0.812, 0.4762], [0.815, 0.4716], [0.775, 0.4721], [0.745, 0.4686], [0.756, 0.4493], [0.724, 0.429], [0.668, 0.4173]]},
        // La tapa negra.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8], [-1.15, 0.8]]}
      ],
    },
    southern_comfort: {
      name: "Southern Comfort", asp: 3.472, yFull: 0.76, pourable: true,
      // La de Southern Comfort (tanda 12), de la foto del 100 Proof de Axel; la
      // del inventario es la New Orleans Whiskey, la misma botella. yFull, el
      // 95 % del volumen.
      p: [[0,0.6736], [0.012,0.9271], [0.036,1], [0.0701,1], [0.0921,0.9444], [0.1141,0.9444], [0.1522,0.9132], [0.4374,0.9375], [0.5305,0.9965], [0.5616,0.9549], [0.5936,0.8542], [0.6597,0.434], [0.6727,0.4271], [0.7107,0.4722], [0.7518,0.4792], [0.7878,0.441], [0.8498,0.3125], [0.8699,0.3125], [0.8719,0.3368], [0.8819,0.3056], [0.9009,0.3299], [0.975,0.3125], [0.992,0.3229], [1,0.2726]],
      // Las marcas (tanda 12, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La etiqueta grande, oscura con su marco.
        {tipo: 'dibujo', puntos: [[-0.819, 0.291], [0.84, 0.291], [0.84, 0.487], [-0.819, 0.487]]},
        {tipo: 'texto', y: [0.46, 0.47], ancho: 0.61, renglones: [{g: 0.01, largo: 1, palabras: [3, 6, 2, 3, 7]}]},
        {tipo: 'texto', y: [0.403, 0.456], ancho: 0.82, x: 0.03, arco: 0.05, renglones: [{g: 0.053, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.339, 0.389], ancho: 0.72, x: 0.03, renglones: [{g: 0.05, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.322, 0.333], ancho: 0.26, x: 0.03, renglones: [{g: 0.011, largo: 1, palabras: [4, 4]}]},
        // La etiqueta de abajo con su franja dorada, el medallón de la flor de
        // lis y sus cuatro letreros.
        {tipo: 'dibujo', puntos: [[-0.856, 0.116], [0.86, 0.116], [0.86, 0.19], [-0.856, 0.19]]},
        {tipo: 'etiqueta', y: [0.135, 0.2], ancho: 0.21, x: 0.02, forma: 'ovalo', renglones: []},
        {tipo: 'texto', y: [0.162, 0.176], ancho: 0.27, x: -0.6, renglones: [{g: 0.014, largo: 1, palabras: [4, 5]}]},
        {tipo: 'texto', y: [0.16, 0.178], ancho: 0.245, x: 0.56, renglones: [{g: 0.018, largo: 1, palabras: [3, 7]}]},
        {tipo: 'texto', y: [0.144, 0.153], ancho: 0.21, x: -0.57, renglones: [{g: 0.009, largo: 1, palabras: [3, 7]}]},
        {tipo: 'texto', y: [0.142, 0.151], ancho: 0.2, x: 0.57, renglones: [{g: 0.009, largo: 1, palabras: [3, 5]}]},
        // La tapa dorada.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.893], [-1.15, 0.893]]}
      ],
    },
    // </tanda12>
    // <tanda13>
    glenlivet: {
      name: "The Glenlivet 12", asp: 3.669, yFull: 0.76, pourable: true,
      // La de The Glenlivet 12 (tanda 13), de la foto de Axel (la Double Oak, la
      // botella de hoy). yFull, el 95 % del volumen.
      p: [[0,0.4798], [0.016,0.886], [0.0231,0.9485], [0.0331,0.989], [0.0572,0.9926], [0.0983,0.9375], [0.1625,0.9265], [0.5537,1], [0.5797,0.9669], [0.6058,0.8676], [0.6219,0.75], [0.6419,0.5441], [0.6479,0.5], [0.659,0.4706], [0.677,0.4669], [0.7202,0.5], [0.7513,0.4926], [0.8054,0.4265], [0.8626,0.3088], [0.8806,0.3235], [0.989,0.3235], [0.997,0.2904], [1,0.2555]],
      // Las marcas (tanda 13, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca, de canto a canto (llega al borde: la envuelve); su
        // borde de arriba recto y el de abajo arqueado sobre el medallón, los dos
        // medidos columna por columna.
        {tipo: 'dibujo', puntos: [[-1.15, 0.495], [-0.85, 0.506], [0.85, 0.506], [1.15, 0.495], [1.15, 0.288], [0.45, 0.2866], [0.35, 0.2931], [0.25, 0.3046], [0.15, 0.3116], [0.05, 0.314], [-0.05, 0.314], [-0.15, 0.3116], [-0.25, 0.3046], [-0.35, 0.2931], [-0.45, 0.2866], [-1.15, 0.288]]},
        {tipo: 'texto', y: [0.455, 0.48], ancho: 0.228, x: -0.005, renglones: [{g: 0.025, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.415, 0.45], ancho: 0.738, renglones: [{g: 0.035, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.364, 0.403], ancho: 0.206, renglones: [{g: 0.039, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.352, 0.359], ancho: 0.213, x: 0.005, renglones: [{g: 0.007, largo: 1, palabras: [5, 2, 3]}]},
        // Los dos bloques de letra chica a los lados del 12, renglón por renglón.
        {tipo: 'texto', y: [0.3861, 0.3909], ancho: 0.223, x: -0.547, renglones: [{g: 0.0048, largo: 1, palabras: [2, 4, 6, 5]}]},
        {tipo: 'texto', y: [0.3779, 0.3827], ancho: 0.253, x: -0.578, renglones: [{g: 0.0048, largo: 1, palabras: [7, 3, 10]}]},
        {tipo: 'texto', y: [0.3644, 0.37], ancho: 0.242, x: -0.566, renglones: [{g: 0.0056, largo: 1, palabras: [2, 3, 6, 3, 4]}]},
        {tipo: 'texto', y: [0.3524, 0.3572], ancho: 0.213, x: -0.546, renglones: [{g: 0.0048, largo: 1, palabras: [6, 2, 9]}]},
        {tipo: 'texto', y: [0.386, 0.3904], ancho: 0.237, x: 0.556, renglones: [{g: 0.0044, largo: 1, palabras: [4, 6, 3, 6]}]},
        {tipo: 'texto', y: [0.3772, 0.3813], ancho: 0.256, x: 0.575, renglones: [{g: 0.0041, largo: 1, palabras: [7, 6, 5]}]},
        {tipo: 'texto', y: [0.3644, 0.3692], ancho: 0.256, x: 0.577, renglones: [{g: 0.0048, largo: 1, palabras: [8, 4, 2, 8]}]},
        {tipo: 'texto', y: [0.3524, 0.3572], ancho: 0.26, x: 0.582, renglones: [{g: 0.0048, largo: 1, palabras: [6, 4, 6, 6]}]},
        {tipo: 'texto', y: [0.332, 0.341], ancho: 0.386, x: 0.017, renglones: [{g: 0.009, largo: 1, palabras: [6, 4]}]},
        {tipo: 'texto', y: [0.319, 0.328], ancho: 0.483, x: 0.016, renglones: [{g: 0.009, largo: 1, palabras: [6, 6]}]},
        // La etiqueta verde de abajo, con el arco de arriba sobre el medallón y el
        // de abajo un poco hundido (el cilindro visto desde arriba).
        {tipo: 'dibujo', puntos: [[-0.795, 0.27], [-0.45, 0.27], [-0.4, 0.272], [-0.35, 0.2756], [-0.3, 0.28], [-0.25, 0.2846], [-0.2, 0.2896], [-0.15, 0.294], [-0.1, 0.2966], [-0.05, 0.2986], [0.05, 0.2986], [0.1, 0.2966], [0.15, 0.294], [0.2, 0.2896], [0.25, 0.2846], [0.3, 0.28], [0.35, 0.2756], [0.4, 0.272], [0.45, 0.27], [0.8, 0.27], [0.8, 0.1695], [0.55, 0.1663], [0.35, 0.1648], [0, 0.1635], [-0.35, 0.1648], [-0.55, 0.1663], [-0.795, 0.1695]]},
        // El medallón de cobre: un círculo (0.244 del radio, medido a lo ancho y a
        // lo alto).
        {tipo: 'dibujo', puntos: [[0.248, 0.259], [0.243, 0.2657], [0.229, 0.272], [0.207, 0.2779], [0.177, 0.2831], [0.14, 0.2874], [0.097, 0.2905], [0.052, 0.2924], [0.004, 0.2931], [-0.044, 0.2924], [-0.089, 0.2905], [-0.132, 0.2874], [-0.169, 0.2831], [-0.199, 0.2779], [-0.221, 0.272], [-0.235, 0.2657], [-0.24, 0.259], [-0.235, 0.2523], [-0.221, 0.246], [-0.199, 0.2401], [-0.169, 0.2349], [-0.132, 0.2306], [-0.089, 0.2275], [-0.044, 0.2256], [0.004, 0.2249], [0.052, 0.2256], [0.097, 0.2275], [0.14, 0.2306], [0.177, 0.2349], [0.207, 0.2401], [0.229, 0.246], [0.243, 0.2523]]},
        {tipo: 'texto', y: [0.254, 0.261], ancho: 0.101, x: -0.432, renglones: [{g: 0.007, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.254, 0.261], ancho: 0.101, x: 0.464, renglones: [{g: 0.007, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.206, 0.216], ancho: 0.471, x: 0.024, renglones: [{g: 0.01, largo: 1, palabras: [6, 3]}]},
        {tipo: 'texto', y: [0.189, 0.1955], ancho: 0.45, x: 0.013, renglones: [{g: 0.0065, largo: 1, palabras: [7, 2, 8, 3]}]},
        {tipo: 'texto', y: [0.1776, 0.1845], ancho: 0.383, x: 0.032, renglones: [{g: 0.0069, largo: 1, palabras: [1, 8, 3, 5]}]},
        // GEORGE & J.G. SMITH LTD, en relieve GRANDE de lado a lado.
        {tipo: 'texto', y: [0.142, 0.1535], ancho: 0.955, x: 0.016, renglones: [{g: 0.0115, largo: 1, palabras: [6, 1, 4, 5, 3]}]},
        // El medallón 1824 del hombro, en relieve GRANDE: su óvalo.
        {tipo: 'dibujo', puntos: [[0.325, 0.6045], [0.318, 0.6103], [0.3, 0.6158], [0.27, 0.6209], [0.23, 0.6254], [0.181, 0.629], [0.125, 0.6318], [0.065, 0.6334], [0.002, 0.634], [-0.061, 0.6334], [-0.121, 0.6318], [-0.177, 0.629], [-0.226, 0.6254], [-0.266, 0.6209], [-0.296, 0.6158], [-0.314, 0.6103], [-0.32, 0.6045], [-0.314, 0.5987], [-0.296, 0.5932], [-0.266, 0.5881], [-0.226, 0.5836], [-0.177, 0.58], [-0.121, 0.5772], [-0.061, 0.5756], [0.002, 0.575], [0.065, 0.5756], [0.125, 0.5772], [0.181, 0.58], [0.23, 0.5836], [0.27, 0.5881], [0.3, 0.5932], [0.318, 0.5987]]},
        // La cápsula verde (la envuelve) con THE / GLENLIVET; la firma no va.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.817], [0.15, 0.8195], [-0.15, 0.8195], [-1.15, 0.817]]},
        {tipo: 'texto', y: [0.9163, 0.9297], ancho: 0.291, renglones: [{g: 0.0134, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.8894, 0.9123], ancho: 0.881, x: 0.015, renglones: [{g: 0.0229, largo: 1, palabras: [9]}]}
      ],
    },
    nolets: {
      name: "Nolet's Silver Gin", asp: 3.018, yFull: 0.743, pourable: true,
      // La de Nolet's Silver (tanda 13), de la foto de Axel. yFull, el 95 % del
      // volumen.
      p: [[0,0.8816], [0.0142,0.9395], [0.0259,0.9496], [0.6165,0.9975], [0.6341,0.9698], [0.6558,0.8967], [0.6901,0.67], [0.7068,0.4912], [0.7235,0.4131], [0.7393,0.3703], [0.8354,0.3476], [0.8404,0.3753], [0.924,0.3728], [0.9774,0.403], [1,0.2632]],
      // Las marcas (tanda 13, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La cápsula plateada con su anillo oscuro (la envuelve).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8395], [-1.15, 0.8395]]},
        // La etiqueta del cuello, que da la vuelta, con su escudo (GRANDE en el
        // cuello, CALCADO) entre ESTD y 1691.
        {tipo: 'dibujo', puntos: [[-1.15, 0.8387], [1.15, 0.8387], [1.15, 0.7683], [-1.15, 0.7683]]},
        {tipo: 'dibujo', puntos: [[0.068, 0.7784], [-0.118, 0.7784], [-0.146, 0.7863], [-0.126, 0.7947], [-0.141, 0.8055], [-0.126, 0.8114], [-0.033, 0.8251], [0.008, 0.8184], [0.048, 0.8168], [0.096, 0.8055], [0.106, 0.7863], [0.076, 0.7821]]},
        {tipo: 'texto', y: [0.797, 0.8037], ancho: 0.161, x: -0.648, renglones: [{g: 0.0067, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.797, 0.8045], ancho: 0.136, x: 0.515, renglones: [{g: 0.0075, largo: 1, palabras: [4]}]},
        // Lo impreso en blanco sobre el vidrio: SCHIEDAM·HOLLAND en arco (puesto por
        // la altura de sus puntas), el escudo CALCADO entre ESTD y 1691, NOLET'S y
        // DRY GIN. Los adornos finos y el ® no van.
        {tipo: 'texto', y: [0.6062, 0.6118], ancho: 0.272, x: -0.016, arco: 0.135, renglones: [{g: 0.0056, largo: 1, palabras: [8, 7]}]},
        {tipo: 'dibujo', puntos: [[0.103, 0.5722], [0.083, 0.5739], [0.028, 0.5722], [-0.013, 0.5789], [-0.048, 0.573], [-0.134, 0.573], [-0.111, 0.5793], [-0.116, 0.5868], [-0.086, 0.5968], [-0.091, 0.601], [-0.043, 0.6031], [-0.018, 0.6098], [-0.005, 0.6093], [0.018, 0.6031], [0.058, 0.6023], [0.076, 0.5893], [0.091, 0.5868], [0.086, 0.5793], [0.111, 0.5735]]},
        {tipo: 'texto', y: [0.585, 0.593], ancho: 0.067, x: -0.228, renglones: [{g: 0.008, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.585, 0.593], ancho: 0.066, x: 0.207, renglones: [{g: 0.008, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.519, 0.565], ancho: 0.67, renglones: [{g: 0.046, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.4925, 0.5095], ancho: 0.312, x: -0.008, renglones: [{g: 0.017, largo: 1, palabras: [3, 3]}]},
        // La etiqueta blanca de esquinas redondas con sus cuatro renglones;
        // IMPORTED va con sus letras espaciadas.
        {tipo: 'dibujo', puntos: [[0.524, 0.457], [0.521, 0.4592], [0.514, 0.4611], [0.502, 0.4624], [0.489, 0.4628], [-0.5, 0.4628], [-0.513, 0.4624], [-0.525, 0.4611], [-0.532, 0.4592], [-0.535, 0.457], [-0.535, 0.3848], [-0.532, 0.3826], [-0.525, 0.3807], [-0.513, 0.3794], [-0.5, 0.379], [0.489, 0.379], [0.502, 0.3794], [0.514, 0.3807], [0.521, 0.3826], [0.524, 0.3848]]},
        {tipo: 'texto', y: [0.4446, 0.45], ancho: 0.26, x: -0.016, renglones: [{g: 0.0054, largo: 1, palabras: [5, 10]}]},
        {tipo: 'texto', y: [0.4227, 0.4405], ancho: 0.293, x: -0.013, renglones: [{g: 0.0178, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.406, 0.4135], ancho: 0.381, renglones: [{g: 0.0075, largo: 1, palabras: [1, 1, 1, 1, 1, 1, 1, 1]}]},
        {tipo: 'texto', y: [0.3917, 0.398], ancho: 0.311, x: -0.016, renglones: [{g: 0.0063, largo: 1, palabras: [8, 7]}]},
        // Abajo, impreso: C.H.J. NOLET 10th GENERATION, NOLET DISTILLERY y la
        // graduación. La firma no va.
        {tipo: 'texto', y: [0.1144, 0.12], ancho: 0.411, renglones: [{g: 0.0056, largo: 1, palabras: [6, 5, 4, 10]}]},
        {tipo: 'texto', y: [0.0979, 0.1093], ancho: 0.564, renglones: [{g: 0.0114, largo: 1, palabras: [5, 10]}]},
        {tipo: 'texto', y: [0.0795, 0.0879], ancho: 0.426, x: 0.01, renglones: [{g: 0.0084, largo: 1, palabras: [5, 8, 5, 6, 5]}]}
      ],
    },
    courvoisier: {
      name: "Courvoisier VS", asp: 2.715, yFull: 0.663, pourable: true,
      // La de Courvoisier VS (tanda 13), de la foto de 1 L de Axel (si en el
      // inventario es la de 750, sus marcas pueden no caer exactas hasta ver esa).
      // yFull, el 95 % del volumen.
      p: [[0,0.4823], [0.016,0.7772], [0.0271,0.8478], [0.0461,0.8995], [0.3667,0.9946], [0.4329,0.9973], [0.4649,0.9592], [0.488,0.894], [0.515,0.7609], [0.5411,0.5435], [0.5591,0.4375], [0.5832,0.3478], [0.6072,0.2989], [0.6283,0.2772], [0.6623,0.2745], [0.6924,0.288], [0.8858,0.2609], [0.9479,0.2745], [0.991,0.2636], [1,0.2255]],
      // Las marcas (tanda 13, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La cápsula negra (la firma no va) y, sobre ella, su anillo dorado; los dos dan la vuelta.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.6925], [-1.15, 0.6925]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7128], [1.15, 0.7128], [1.15, 0.7012], [-1.15, 0.7012]]},
        // El medallón negro del hombro (el óvalo; el aro de vidrio de alrededor es relieve).
        {tipo: 'dibujo', puntos: [[0.203, 0.5106], [0.199, 0.516], [0.187, 0.5212], [0.167, 0.5259], [0.141, 0.5301], [0.109, 0.5335], [0.072, 0.5361], [0.032, 0.5377], [-0.009, 0.5382], [-0.05, 0.5377], [-0.09, 0.5361], [-0.127, 0.5335], [-0.159, 0.5301], [-0.185, 0.5259], [-0.205, 0.5212], [-0.217, 0.516], [-0.221, 0.5106], [-0.217, 0.5052], [-0.205, 0.5], [-0.185, 0.4953], [-0.159, 0.4911], [-0.127, 0.4877], [-0.09, 0.4851], [-0.05, 0.4835], [-0.009, 0.483], [0.032, 0.4835], [0.072, 0.4851], [0.109, 0.4877], [0.141, 0.4911], [0.167, 0.4953], [0.187, 0.5], [0.199, 0.5052]]},
        // La etiqueta blanca, de canto a canto: sus dos bordes, medidos columna por
        // columna por el filo dorado, van en sonrisa y suben un poco más por la izquierda.
        {tipo: 'dibujo', puntos: [[-1.15, 0.378], [-0.93, 0.3772], [-0.81, 0.3769], [-0.69, 0.3749], [-0.57, 0.3739], [-0.45, 0.3719], [-0.27, 0.3709], [-0.15, 0.37], [0.45, 0.37], [0.63, 0.3709], [0.75, 0.3719], [0.87, 0.3729], [1.15, 0.374], [1.15, 0.115], [0.9, 0.113], [0.75, 0.1116], [0.63, 0.1086], [0.45, 0.1066], [0.39, 0.1056], [-0.15, 0.1056], [-0.45, 0.1066], [-0.51, 0.1076], [-0.57, 0.1086], [-0.69, 0.1116], [-0.81, 0.1156], [-0.87, 0.1186], [-1.15, 0.127]]},
        // El escudo de Napoleón, CALCADO (es lo grande de la etiqueta), con la mano
        // del grifo de la derecha.
        {tipo: 'dibujo', puntos: [[0.12, 0.2728], [-0.092, 0.2728], [-0.144, 0.2913], [-0.144, 0.3003], [-0.182, 0.3053], [-0.182, 0.3093], [-0.155, 0.3173], [-0.155, 0.3263], [-0.065, 0.3278], [-0.041, 0.3323], [-0.035, 0.3383], [0.019, 0.3463], [0.022, 0.3498], [0.03, 0.3463], [0.079, 0.3393], [0.09, 0.3323], [0.114, 0.3278], [0.147, 0.3268], [0.193, 0.3213], [0.2, 0.3017], [0.264, 0.3], [0.262, 0.292], [0.2, 0.2935], [0.177, 0.2903]]},
        // Las dos parejas de monedas impresas en gris (grandes); la de detrás, sólo lo
        // que se ve de ella.
        {tipo: 'dibujo', puntos: [[0.759, 0.2995], [0.756, 0.3051], [0.749, 0.3105], [0.736, 0.3154], [0.72, 0.3198], [0.699, 0.3234], [0.676, 0.326], [0.651, 0.3276], [0.625, 0.3282], [0.598, 0.3276], [0.573, 0.326], [0.55, 0.3234], [0.529, 0.3198], [0.513, 0.3154], [0.5, 0.3105], [0.493, 0.3051], [0.49, 0.2995], [0.493, 0.2939], [0.5, 0.2885], [0.513, 0.2836], [0.529, 0.2792], [0.55, 0.2756], [0.573, 0.273], [0.598, 0.2714], [0.625, 0.2708], [0.651, 0.2714], [0.676, 0.273], [0.699, 0.2756], [0.72, 0.2792], [0.736, 0.2836], [0.749, 0.2885], [0.756, 0.2939]]},
        {tipo: 'dibujo', puntos: [[0.564, 0.326], [0.556, 0.3267], [0.547, 0.3272], [0.539, 0.3276], [0.53, 0.328], [0.521, 0.3281], [0.513, 0.3282], [0.504, 0.3281], [0.495, 0.328], [0.486, 0.3276], [0.478, 0.3272], [0.469, 0.3267], [0.461, 0.326], [0.453, 0.3252], [0.445, 0.3244], [0.438, 0.3234], [0.431, 0.3223], [0.424, 0.3211], [0.417, 0.3198], [0.411, 0.3184], [0.406, 0.317], [0.401, 0.3154], [0.396, 0.3138], [0.392, 0.3122], [0.388, 0.3105], [0.385, 0.3087], [0.383, 0.3069], [0.381, 0.3051], [0.379, 0.3032], [0.378, 0.3014], [0.378, 0.2995], [0.378, 0.2976], [0.379, 0.2958], [0.381, 0.2939], [0.383, 0.2921], [0.385, 0.2903], [0.388, 0.2885], [0.392, 0.2868], [0.396, 0.2851], [0.401, 0.2836], [0.406, 0.282], [0.411, 0.2806], [0.417, 0.2792], [0.424, 0.2779], [0.431, 0.2767], [0.438, 0.2756], [0.445, 0.2746], [0.453, 0.2738], [0.461, 0.273], [0.469, 0.2723], [0.478, 0.2718], [0.486, 0.2714], [0.495, 0.271], [0.504, 0.2709], [0.513, 0.2708], [0.521, 0.2709], [0.53, 0.271], [0.539, 0.2714], [0.547, 0.2718], [0.556, 0.2723], [0.564, 0.273], [0.565, 0.2738], [0.557, 0.2746], [0.55, 0.2756], [0.543, 0.2767], [0.536, 0.2779], [0.529, 0.2792], [0.523, 0.2806], [0.518, 0.282], [0.513, 0.2836], [0.508, 0.2851], [0.504, 0.2868], [0.5, 0.2885], [0.497, 0.2903], [0.495, 0.2921], [0.493, 0.2939], [0.491, 0.2958], [0.49, 0.2976], [0.49, 0.2995], [0.49, 0.3014], [0.491, 0.3032], [0.493, 0.3051], [0.495, 0.3069], [0.497, 0.3087], [0.5, 0.3105], [0.504, 0.3122], [0.508, 0.3138], [0.513, 0.3154], [0.518, 0.317], [0.523, 0.3184], [0.529, 0.3198], [0.536, 0.3211], [0.543, 0.3223], [0.55, 0.3234], [0.557, 0.3244], [0.565, 0.3252]]},
        {tipo: 'dibujo', puntos: [[-0.341, 0.298], [-0.344, 0.3035], [-0.351, 0.3089], [-0.364, 0.3138], [-0.38, 0.3181], [-0.401, 0.3216], [-0.424, 0.3242], [-0.449, 0.3259], [-0.475, 0.3264], [-0.502, 0.3259], [-0.527, 0.3242], [-0.55, 0.3216], [-0.571, 0.3181], [-0.587, 0.3138], [-0.6, 0.3089], [-0.607, 0.3035], [-0.61, 0.298], [-0.607, 0.2925], [-0.6, 0.2871], [-0.587, 0.2822], [-0.571, 0.2779], [-0.55, 0.2744], [-0.527, 0.2718], [-0.502, 0.2701], [-0.475, 0.2696], [-0.449, 0.2701], [-0.424, 0.2718], [-0.401, 0.2744], [-0.38, 0.2779], [-0.364, 0.2822], [-0.351, 0.2871], [-0.344, 0.2925]]},
        {tipo: 'dibujo', puntos: [[-0.525, 0.3249], [-0.534, 0.3254], [-0.542, 0.3259], [-0.551, 0.3262], [-0.56, 0.3263], [-0.568, 0.3264], [-0.577, 0.3263], [-0.586, 0.3262], [-0.595, 0.3259], [-0.603, 0.3254], [-0.612, 0.3249], [-0.62, 0.3242], [-0.628, 0.3235], [-0.636, 0.3226], [-0.643, 0.3216], [-0.65, 0.3205], [-0.657, 0.3194], [-0.664, 0.3181], [-0.67, 0.3167], [-0.675, 0.3153], [-0.68, 0.3138], [-0.685, 0.3122], [-0.689, 0.3106], [-0.693, 0.3089], [-0.696, 0.3071], [-0.698, 0.3054], [-0.7, 0.3035], [-0.702, 0.3017], [-0.703, 0.2999], [-0.703, 0.298], [-0.703, 0.2961], [-0.702, 0.2943], [-0.7, 0.2925], [-0.698, 0.2906], [-0.696, 0.2889], [-0.693, 0.2871], [-0.689, 0.2854], [-0.685, 0.2838], [-0.68, 0.2822], [-0.675, 0.2807], [-0.67, 0.2793], [-0.664, 0.2779], [-0.657, 0.2766], [-0.65, 0.2755], [-0.643, 0.2744], [-0.636, 0.2734], [-0.628, 0.2725], [-0.62, 0.2718], [-0.612, 0.2711], [-0.603, 0.2706], [-0.595, 0.2701], [-0.586, 0.2698], [-0.577, 0.2697], [-0.568, 0.2696], [-0.56, 0.2697], [-0.551, 0.2698], [-0.542, 0.2701], [-0.534, 0.2706], [-0.525, 0.2711], [-0.527, 0.2718], [-0.535, 0.2725], [-0.543, 0.2734], [-0.55, 0.2744], [-0.557, 0.2755], [-0.564, 0.2766], [-0.571, 0.2779], [-0.577, 0.2793], [-0.582, 0.2807], [-0.587, 0.2822], [-0.592, 0.2838], [-0.596, 0.2854], [-0.6, 0.2871], [-0.603, 0.2889], [-0.605, 0.2906], [-0.607, 0.2925], [-0.609, 0.2943], [-0.61, 0.2961], [-0.61, 0.298], [-0.61, 0.2999], [-0.609, 0.3017], [-0.607, 0.3035], [-0.605, 0.3054], [-0.603, 0.3071], [-0.6, 0.3089], [-0.596, 0.3106], [-0.592, 0.3122], [-0.587, 0.3138], [-0.582, 0.3153], [-0.577, 0.3167], [-0.571, 0.3181], [-0.564, 0.3194], [-0.557, 0.3205], [-0.55, 0.3216], [-0.543, 0.3226], [-0.535, 0.3235], [-0.527, 0.3242]]},
        // MAISON FONDÉE À JARNAC EN 1828, COURVOISIER, la línea manuscrita, VS, COGNAC,
        // y la letra chica de abajo: 1L a la izquierda y la graduación a la derecha,
        // que sube con la etiqueta.
        {tipo: 'texto', y: [0.2573, 0.2643], ancho: 0.386, x: 0.017, renglones: [{g: 0.007, largo: 1, palabras: [6, 6, 1, 6, 2, 4]}]},
        {tipo: 'texto', y: [0.2212, 0.2573], ancho: 0.731, x: 0.011, renglones: [{g: 0.0361, largo: 1, palabras: [11]}]},
        {tipo: 'texto', y: [0.2035, 0.2165], ancho: 0.488, x: 0.008, renglones: [{g: 0.013, largo: 1, palabras: [2, 6, 2, 8]}]},
        {tipo: 'texto', y: [0.1552, 0.1822], ancho: 0.13, x: 0.017, renglones: [{g: 0.027, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.1302, 0.1429], ancho: 0.257, x: 0.01, renglones: [{g: 0.0127, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.1266, 0.1377], ancho: 0.019, x: -0.916, renglones: [{g: 0.0111, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.1225, 0.13], ancho: 0.108, x: 0.806, rot: 5, renglones: [{g: 0.0075, largo: 1, palabras: [3, 4, 3]}]}
      ],
    },
    montenegro: {
      name: "Amaro Montenegro", asp: 3.012, yFull: 0.753, pourable: true,
      // La de Amaro Montenegro (tanda 13), de la foto de Axel. yFull, el 95 % del
      // volumen.
      p: [[0,0.3419], [0.015,0.6175], [0.026,0.6928], [0.0721,0.738], [0.1041,0.7922], [0.1401,0.8855], [0.1682,0.997], [0.2012,1], [0.2202,0.9307], [0.2372,0.9066], [0.3784,0.8645], [0.5746,0.7741], [0.5876,0.7259], [0.6146,0.4217], [0.6326,0.3584], [0.6957,0.4006], [0.8619,0.2741], [0.8739,0.2831], [0.8839,0.3163], [0.955,0.3133], [0.968,0.2922], [0.991,0.3072], [1,0.241]],
      // Las marcas (tanda 13, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La tapa, que da la vuelta: su banda crema con AMARO y MONTENEGRO (la M y la
        // O grandes de las puntas, cada una sola; las de en medio en arco ∪ y
        // bajando un poco a la derecha, como en la foto).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.875], [-1.15, 0.875]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9565], [1.15, 0.9565], [1.15, 0.893], [-1.15, 0.893]]},
        {tipo: 'texto', y: [0.9235, 0.928], ancho: 0.238, x: 0.079, renglones: [{g: 0.0045, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.9172, 0.9294], ancho: 0.117, x: -0.57, renglones: [{g: 0.0122, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.9137, 0.9227], ancho: 0.528, x: 0.074, rot: -3, arco: -0.038, renglones: [{g: 0.009, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.9139, 0.9244], ancho: 0.095, x: 0.706, renglones: [{g: 0.0105, largo: 1, justo: true, palabras: [1]}]},
        // La funda verde del cuello (da la vuelta) con su banda crema, el sello
        // redondo con su M y 1885, y lo que asoma de las palabras de la banda a cada lado.
        {tipo: 'dibujo', puntos: [[-1.15, 0.875], [1.15, 0.875], [1.15, 0.7515], [-1.15, 0.7515]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.835], [1.15, 0.835], [1.15, 0.7945], [-1.15, 0.7945]]},
        {tipo: 'dibujo', puntos: [[0.16, 0.8137], [0.157, 0.8188], [0.149, 0.8237], [0.136, 0.8283], [0.118, 0.8322], [0.096, 0.8355], [0.07, 0.8379], [0.043, 0.8394], [0.015, 0.8399], [-0.013, 0.8394], [-0.04, 0.8379], [-0.066, 0.8355], [-0.088, 0.8322], [-0.106, 0.8283], [-0.119, 0.8237], [-0.127, 0.8188], [-0.13, 0.8137], [-0.127, 0.8086], [-0.119, 0.8037], [-0.106, 0.7991], [-0.088, 0.7952], [-0.066, 0.7919], [-0.04, 0.7895], [-0.013, 0.788], [0.015, 0.7875], [0.043, 0.788], [0.07, 0.7895], [0.096, 0.7919], [0.118, 0.7952], [0.136, 0.7991], [0.149, 0.8037], [0.157, 0.8086]]},
        {tipo: 'texto', y: [0.8044, 0.8256], ancho: 0.2, x: 0.057, renglones: [{g: 0.0212, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.799, 0.803], ancho: 0.145, x: 0.032, renglones: [{g: 0.004, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.8088, 0.8163], ancho: 0.165, x: -0.811, renglones: [{g: 0.0075, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.8088, 0.8163], ancho: 0.14, x: 0.836, renglones: [{g: 0.0075, largo: 1, palabras: [3]}]},
        // La etiqueta grande, de canto a canto: sus bordes medidos columna por columna.
        {tipo: 'dibujo', puntos: [[-1.15, 0.524], [-0.75, 0.5175], [-0.6, 0.5155], [-0.45, 0.5145], [-0.25, 0.5125], [0, 0.5125], [0.25, 0.5145], [0.45, 0.5155], [0.6, 0.5165], [0.75, 0.5185], [1.15, 0.525], [1.15, 0.26], [0.9, 0.2515], [0.8, 0.2455], [0.7, 0.2425], [0.6, 0.2395], [0.45, 0.2375], [0.3, 0.2365], [0.1, 0.2355], [0, 0.2345], [-0.15, 0.2345], [-0.3, 0.2355], [-0.4, 0.2365], [-0.5, 0.2385], [-0.6, 0.2395], [-0.7, 0.2425], [-0.8, 0.2455], [-0.9, 0.2475], [-1.15, 0.258]]},
        // El adorno de arriba, CALCADO (grande): el escudo con su corona y la medalla
        // que cuelga, y a cada lado las medallas con sus cintas.
        {tipo: 'dibujo', puntos: [[0.054, 0.3725], [-0.021, 0.386], [0.015, 0.404], [-0.157, 0.4145], [-0.202, 0.408], [-0.19, 0.395], [-0.337, 0.3825], [-0.398, 0.3885], [-0.434, 0.3875], [-0.488, 0.4025], [-0.56, 0.4065], [-0.59, 0.4135], [-0.627, 0.4135], [-0.669, 0.4065], [-0.717, 0.4065], [-0.756, 0.416], [-0.762, 0.43], [-0.744, 0.441], [-0.678, 0.452], [-0.732, 0.458], [-0.732, 0.467], [-0.639, 0.4655], [-0.611, 0.479], [-0.506, 0.4935], [-0.416, 0.4865], [-0.295, 0.4875], [-0.211, 0.4785], [-0.139, 0.4825], [-0.12, 0.4745], [-0.06, 0.4725], [-0.021, 0.476], [-0.039, 0.489], [-0.012, 0.4905], [0.127, 0.4895], [0.105, 0.479], [0.145, 0.4725], [0.217, 0.4735], [0.229, 0.4835], [0.277, 0.4765], [0.349, 0.4855], [0.398, 0.4785], [0.434, 0.4825], [0.47, 0.4795], [0.675, 0.4835], [0.702, 0.468], [0.75, 0.463], [0.762, 0.443], [0.792, 0.44], [0.792, 0.413], [0.747, 0.4105], [0.711, 0.4175], [0.675, 0.4175], [0.645, 0.4065], [0.614, 0.4095], [0.569, 0.405], [0.53, 0.3875], [0.44, 0.3845], [0.298, 0.396], [0.316, 0.407], [0.298, 0.415], [0.265, 0.4175], [0.087, 0.404], [0.087, 0.397], [0.123, 0.389], [0.075, 0.386], [0.087, 0.378]]},
        // AMARO; MONTENEGRO con la M y la O de las puntas solas (más altas) y las de
        // en medio en arco ∪; PREMIATA bajando y SPECIALITA subiendo, a los lados de
        // 1885; MADE FROM 40 BOTANICALS… en arco ∪ y BOLOGNA - ITALIA. La firma y los
        // dibujos chicos de los cantos no van.
        {tipo: 'texto', y: [0.349, 0.372], ancho: 0.053, x: -0.191, renglones: [{g: 0.023, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.35, 0.3665], ancho: 0.232, x: 0.108, renglones: [{g: 0.0165, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.324, 0.38], ancho: 0.122, x: -0.71, renglones: [{g: 0.056, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.321, 0.3545], ancho: 0.652, x: 0.062, rot: 1, arco: -0.065, renglones: [{g: 0.0335, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.326, 0.367], ancho: 0.08, x: 0.8, renglones: [{g: 0.041, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.2952, 0.3067], ancho: 0.244, x: -0.436, rot: -14, renglones: [{g: 0.0115, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.281, 0.3015], ancho: 0.185, x: 0.055, renglones: [{g: 0.0205, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.2959, 0.3074], ancho: 0.251, x: 0.533, rot: 15, renglones: [{g: 0.0115, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.268, 0.2755], ancho: 0.722, x: 0.075, arco: -0.022, renglones: [{g: 0.0075, largo: 1, palabras: [4, 4, 2, 11, 9, 1, 6, 6]}]},
        {tipo: 'texto', y: [0.2395, 0.252], ancho: 0.494, x: 0.063, renglones: [{g: 0.0125, largo: 1, palabras: [7, 1, 6]}]}
      ],
    },
    beefeater: {
      name: "Beefeater", asp: 3.909, yFull: 0.785, pourable: true,
      // La de Beefeater (tanda 13), de la foto de 1 L de Axel (la de Crown; en
      // Will's & Bill's, la de 750). yFull, el 95 % del volumen.
      p: [[0,0.9114], [0.0131,0.9764], [0.0292,0.9961], [0.0454,0.9961], [0.0565,0.9606], [0.0635,0.9606], [0.0716,1], [0.751,1], [0.7621,0.9291], [0.7923,0.5315], [0.8095,0.4252], [0.9899,0.4252], [0.997,0.3937], [1,0.3504]],
      // Las marcas (tanda 13, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La tapa roja, que da la vuelta, con su filo dorado arriba, la banda dorada de
        // abajo y BEEFEATER impreso. La firma dorada no va.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8328], [-1.15, 0.8328]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.986], [-1.15, 0.986]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8479], [1.15, 0.8479], [1.15, 0.8399], [-1.15, 0.8399]]},
        {tipo: 'texto', y: [0.9405, 0.9543], ancho: 0.958, x: 0.018, renglones: [{g: 0.0138, largo: 1, palabras: [9]}]},
        // La etiqueta blanca, de frente (la botella es cuadrada: no da la vuelta), con
        // sus esquinas de arriba en escalón, medidas por su filo dorado.
        {tipo: 'dibujo', puntos: [[-0.754, 0.6725], [-0.672, 0.6725], [-0.672, 0.6795], [0.66, 0.6795], [0.66, 0.6725], [0.75, 0.6725], [0.754, 0.3055], [-0.754, 0.3055]]},
        // BEEFEATER (el ® no va) y LONDON.
        {tipo: 'texto', y: [0.6153, 0.6667], ancho: 0.726, x: -0.01, renglones: [{g: 0.0514, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.6052, 0.6143], ancho: 0.347, x: -0.011, renglones: [{g: 0.0091, largo: 1, palabras: [6]}]},
        // El aro grande del grabado, el alabardero CALCADO (grande, rojo y dorado,
        // con su alabarda) y el texto que da la vuelta al aro: LONDON ANNUAL INTERN…
        // EXHIBITION OF ALL FINE ARTS INDUSTRIE… INVENTIONS, sólo lo que se ve (el
        // alabardero tapa el resto); abajo va de cabeza, como en la etiqueta. Los
        // edificios y los aros finos del fondo no van.
        {tipo: 'dibujo', puntos: [[0.678, 0.4885], [0.672, 0.5], [0.654, 0.5114], [0.625, 0.5223], [0.585, 0.5327], [0.535, 0.5423], [0.475, 0.5509], [0.407, 0.5586], [0.332, 0.565], [0.251, 0.5701], [0.166, 0.5738], [0.077, 0.576], [-0.013, 0.5768], [-0.103, 0.576], [-0.192, 0.5738], [-0.277, 0.5701], [-0.358, 0.565], [-0.433, 0.5586], [-0.501, 0.5509], [-0.561, 0.5423], [-0.611, 0.5327], [-0.651, 0.5223], [-0.68, 0.5114], [-0.698, 0.5], [-0.704, 0.4885], [-0.698, 0.477], [-0.68, 0.4656], [-0.651, 0.4547], [-0.611, 0.4444], [-0.561, 0.4347], [-0.501, 0.4261], [-0.433, 0.4184], [-0.358, 0.412], [-0.277, 0.4069], [-0.192, 0.4032], [-0.103, 0.401], [-0.013, 0.4002], [0.077, 0.401], [0.166, 0.4032], [0.251, 0.4069], [0.332, 0.412], [0.407, 0.4184], [0.475, 0.4261], [0.535, 0.4347], [0.585, 0.4444], [0.625, 0.4547], [0.654, 0.4656], [0.672, 0.477]]},
        {tipo: 'dibujo', puntos: [[0.067, 0.3953], [0.02, 0.3953], [-0.024, 0.4008], [-0.087, 0.4149], [-0.079, 0.424], [-0.134, 0.4381], [-0.118, 0.4451], [-0.146, 0.4507], [-0.201, 0.4517], [-0.213, 0.4552], [-0.189, 0.4814], [-0.142, 0.4965], [-0.142, 0.5035], [-0.169, 0.507], [-0.256, 0.503], [-0.346, 0.5055], [-0.331, 0.5186], [-0.264, 0.5242], [-0.173, 0.5378], [-0.213, 0.5458], [-0.24, 0.5755], [-0.146, 0.5544], [-0.102, 0.5579], [-0.102, 0.5639], [-0.075, 0.5665], [0.004, 0.5685], [0.063, 0.565], [0.094, 0.5529], [0.055, 0.5509], [0.047, 0.5458], [0.087, 0.5358], [0.157, 0.5297], [0.268, 0.4945], [0.244, 0.4884], [0.299, 0.4743], [0.283, 0.4663], [0.232, 0.4627], [0.169, 0.4658], [0.157, 0.4522], [0.11, 0.4491], [0.079, 0.4401], [0.126, 0.4149], [0.102, 0.4169], [0.067, 0.4345], [0.035, 0.4345], [0, 0.427], [0.024, 0.4159], [0.063, 0.4109], [0.047, 0.4058], [0.079, 0.3978]]},
        {tipo: 'texto', y: [0.4565, 0.4982], ancho: 0.021, x: -0.605, circulo: {x: -0.013, y: 0.4885, r: 0.613, de: 201.4, a: 175.4}, renglones: [{g: 0.0068, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.4978, 0.5341], ancho: 0.044, x: -0.574, circulo: {x: -0.013, y: 0.4885, r: 0.613, de: 170.7, a: 147.4}, renglones: [{g: 0.0068, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.5325, 0.564], ancho: 0.124, x: -0.377, circulo: {x: -0.013, y: 0.4885, r: 0.613, de: 142.8, a: 113.1}, renglones: [{g: 0.0068, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.5332, 0.5688], ancho: 0.182, x: 0.29, circulo: {x: -0.013, y: 0.4885, r: 0.613, de: 78.6, a: 37.8}, renglones: [{g: 0.0068, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.45, 0.5326], ancho: 0.045, x: 0.555, circulo: {x: -0.013, y: 0.4885, r: 0.613, de: 31.3, a: -26.6}, renglones: [{g: 0.0068, largo: 1, palabras: [2, 3, 4, 4]}]},
        {tipo: 'texto', y: [0.4099, 0.4465], ancho: 0.163, x: 0.323, circulo: {x: -0.013, y: 0.4885, r: 0.613, de: -35.4, a: -73.6}, renglones: [{g: 0.0068, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.4092, 0.4442], ancho: 0.166, x: -0.333, circulo: {x: -0.013, y: 0.4885, r: 0.613, de: -104.5, a: -142.5}, renglones: [{g: 0.0068, largo: 1, palabras: [10]}]},
        // DISTILLED IN, THE HEART OF LONDON, ESTD y 1820 y el cuadro negro. La firma
        // y las rayas finas no van.
        {tipo: 'texto', y: [0.3696, 0.3746], ancho: 0.299, renglones: [{g: 0.005, largo: 1, palabras: [9, 2]}]},
        {tipo: 'texto', y: [0.3545, 0.3625], ancho: 0.665, x: -0.008, renglones: [{g: 0.008, largo: 1, palabras: [3, 5, 2, 6]}]},
        {tipo: 'texto', y: [0.3318, 0.3396], ancho: 0.115, x: -0.505, renglones: [{g: 0.0078, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.3205, 0.3283], ancho: 0.112, x: -0.508, renglones: [{g: 0.0078, largo: 1, palabras: [4]}]},
        {tipo: 'dibujo', puntos: [[0.492, 0.3384], [0.634, 0.3384], [0.634, 0.3202], [0.492, 0.3202]]},
        // La etiqueta roja de abajo (esquinas redondas) con THE WORLD'S MOST AWARDED
        // GIN, 1 LITRE, LONDON / DRY GIN, 40% ALC./VOL. y el código chico.
        {tipo: 'dibujo', puntos: [[0.72, 0.2765], [0.718, 0.2778], [0.711, 0.279], [0.701, 0.2797], [0.69, 0.28], [-0.706, 0.28], [-0.717, 0.2797], [-0.727, 0.279], [-0.734, 0.2778], [-0.736, 0.2765], [-0.736, 0.221], [-0.734, 0.2197], [-0.727, 0.2185], [-0.717, 0.2178], [-0.706, 0.2175], [0.69, 0.2175], [0.701, 0.2178], [0.711, 0.2185], [0.718, 0.2197], [0.72, 0.221]]},
        {tipo: 'texto', y: [0.2638, 0.2699], ancho: 0.638, x: -0.012, renglones: [{g: 0.0061, largo: 1, palabras: [3, 7, 4, 7, 3]}]},
        {tipo: 'texto', y: [0.2346, 0.2518], ancho: 0.146, x: -0.504, renglones: [{g: 0.0172, largo: 1, palabras: [1, 5]}]},
        {tipo: 'texto', y: [0.2447, 0.2568], ancho: 0.323, renglones: [{g: 0.0121, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.2286, 0.2407], ancho: 0.323, renglones: [{g: 0.0121, largo: 1, palabras: [3, 3]}]},
        {tipo: 'texto', y: [0.2346, 0.2518], ancho: 0.138, x: 0.482, renglones: [{g: 0.0172, largo: 1, palabras: [3, 8]}]},
        {tipo: 'texto', y: [0.2236, 0.2276], ancho: 0.083, x: 0.567, renglones: [{g: 0.004, largo: 1, palabras: [4, 3]}]}
      ],
    },
    meiomi: {
      name: "Meiomi Pinot Noir", asp: 3.505, yFull: 0.736, pourable: true,
      // La de Meiomi Pinot Noir (tanda 13), de la foto de Axel: un borgoña con su
      // propia forma. yFull, el 95 % del volumen.
      p: [[0,0.5404], [0.014,0.8667], [0.0261,0.9579], [0.0421,0.9965], [0.4178,0.9965], [0.493,0.8947], [0.6433,0.5474], [0.7505,0.3649], [0.7916,0.3368], [0.9629,0.3368], [0.9689,0.3158], [0.992,0.3228], [1,0.2912]],
      // Las marcas (tanda 13, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La cápsula granate (da la vuelta) con su banda dorada y PINOT NOIR.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8005], [-1.15, 0.8005]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8614], [1.15, 0.8614], [1.15, 0.8303], [-1.15, 0.8303]]},
        {tipo: 'texto', y: [0.8425, 0.852], ancho: 0.876, x: 0.015, renglones: [{g: 0.0095, largo: 1, palabras: [5, 4]}]},
        // La etiqueta crema con sus esquinas cortadas, medida fila por fila por su
        // borde (de frente se ven sus cuatro esquinas: no da la vuelta); arriba y abajo
        // en sonrisa.
        {tipo: 'dibujo', puntos: [[0, 0.3549], [-0.4, 0.3549], [-0.6, 0.3569], [-0.8, 0.3589], [-0.839, 0.358], [-0.867, 0.35], [-0.895, 0.34], [-0.93, 0.33], [-0.951, 0.32], [-0.958, 0.3], [-0.937, 0.25], [-0.937, 0.2], [-0.944, 0.15], [-0.895, 0.13], [-0.86, 0.115], [-0.83, 0.105], [-0.8, 0.1036], [-0.6, 0.0986], [-0.4, 0.0966], [-0.2, 0.0956], [0, 0.0946], [0.2, 0.0946], [0.4, 0.0966], [0.6, 0.0996], [0.8, 0.1036], [0.832, 0.105], [0.867, 0.115], [0.902, 0.13], [0.951, 0.15], [0.958, 0.2], [0.958, 0.25], [0.958, 0.3], [0.951, 0.32], [0.93, 0.33], [0.902, 0.34], [0.867, 0.35], [0.853, 0.355], [0.8, 0.3589], [0.6, 0.3569], [0.4, 0.3549]]},
        // MEIOMI, PINOT NOIR y CALIFORNIA; el oso con su suelo, CALCADO (es el dibujo
        // de la etiqueta); los dos párrafos en cursiva, renglón por renglón (sus
        // letras van unidas y las palabras no se separan en la foto: cada renglón es
        // una barra), y la graduación con los mililitros. La estrella y los filetes
        // dorados no van.
        {tipo: 'texto', y: [0.2733, 0.3103], ancho: 0.665, renglones: [{g: 0.037, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.2372, 0.2492], ancho: 0.465, renglones: [{g: 0.012, largo: 1, palabras: [5, 4]}]},
        {tipo: 'texto', y: [0.2075, 0.2155], ancho: 0.251, x: 0.01, renglones: [{g: 0.008, largo: 1, palabras: [10]}]},
        {tipo: 'dibujo', puntos: [[0.067, 0.1476], [-0.186, 0.1476], [-0.263, 0.1486], [-0.281, 0.1512], [-0.172, 0.1537], [-0.105, 0.1582], [-0.105, 0.1622], [-0.13, 0.1647], [-0.225, 0.1652], [-0.225, 0.1692], [-0.189, 0.1762], [-0.196, 0.1782], [-0.151, 0.1837], [-0.13, 0.1827], [-0.053, 0.1887], [0.039, 0.1867], [0.172, 0.1877], [0.232, 0.1802], [0.232, 0.1622], [0.253, 0.1542], [0.298, 0.1527], [0.309, 0.1502], [0.095, 0.1496]]},
        {tipo: 'texto', y: [0.2092, 0.2172], ancho: 0.187, x: -0.648, renglones: [{g: 0.008, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.1952, 0.2032], ancho: 0.211, x: -0.638, renglones: [{g: 0.008, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.1802, 0.1892], ancho: 0.24, x: -0.637, renglones: [{g: 0.009, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.1682, 0.1752], ancho: 0.19, x: -0.68, renglones: [{g: 0.007, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.1532, 0.1612], ancho: 0.166, x: -0.683, renglones: [{g: 0.008, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.2092, 0.2172], ancho: 0.232, x: 0.638, renglones: [{g: 0.008, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.1952, 0.2032], ancho: 0.225, x: 0.652, renglones: [{g: 0.008, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.1802, 0.1892], ancho: 0.225, x: 0.659, renglones: [{g: 0.009, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.1682, 0.1752], ancho: 0.222, x: 0.655, renglones: [{g: 0.007, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.1532, 0.1612], ancho: 0.187, x: 0.669, renglones: [{g: 0.008, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.1271, 0.1331], ancho: 0.492, x: 0.01, renglones: [{g: 0.006, largo: 1, palabras: [5, 7, 2, 6, 3, 11]}]}
      ],
    },
    lunazul: {
      name: "Lunazul Blanco", asp: 2.722, yFull: 0.786, pourable: true,
      // La de Lunazul Blanco (tanda 13), de la foto de Axel. yFull, el 95 % del
      // volumen.
      p: [[0,0.8924], [0.015,0.9646], [0.0321,1], [0.2224,0.9728], [0.5842,0.9864], [0.5992,0.97], [0.6132,0.9183], [0.6553,0.5368], [0.6754,0.4414], [0.6934,0.3951], [0.8567,0.327], [0.8717,0.3896], [0.8888,0.3896], [0.8928,0.4223], [0.978,0.4414], [0.997,0.3706], [1,0.3174]],
      // Las marcas (tanda 13, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La tapa negra (da la vuelta) y, encima, la tira azul que baja por el cuello
        // desde lo alto de la tapa, cortada en diagonal abajo (sube a la derecha), con
        // 100% DE AGAVE, que se lee de abajo arriba: una barra girada 90°. El agave
        // chico de su pie y sus dos filetes blancos no van.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8915], [-1.15, 0.8915]]},
        {tipo: 'dibujo', puntos: [[-0.174, 1], [0.229, 1], [0.234, 0.93], [0.223, 0.88], [0.218, 0.85], [0.223, 0.79], [0.218, 0.7525], [0.14, 0.7492], [0.06, 0.7432], [-0.02, 0.7362], [-0.1, 0.7302], [-0.174, 0.7235], [-0.169, 0.85]]},
        {tipo: 'texto', y: [0.8669, 0.8789], ancho: 1.149, x: 0.071, rot: 90, renglones: [{g: 0.0119, largo: 1, palabras: [4, 2, 5]}]},
        // El medallón impreso del lobo, CALCADO de sus trazos negros: los dos aros
        // (el grueso de dentro y el fino de fuera, partidos como en la foto) y la
        // cabeza aullando.
        {tipo: 'dibujo', puntos: [[-0.229, 0.506], [-0.232, 0.5075], [-0.204, 0.5135], [-0.142, 0.522], [-0.076, 0.527], [-0.022, 0.529], [0.044, 0.529], [0.109, 0.526], [0.163, 0.521], [0.204, 0.5145], [0.202, 0.513], [0.153, 0.52], [0.076, 0.526], [-0.022, 0.527], [-0.027, 0.526], [-0.06, 0.526], [-0.131, 0.521], [-0.18, 0.515]]},
        {tipo: 'dibujo', puntos: [[0.087, 0.4279], [0.074, 0.4294], [0.131, 0.4349], [0.204, 0.4464], [0.204, 0.4484], [0.221, 0.4515], [0.248, 0.4635], [0.248, 0.4825], [0.232, 0.4925], [0.199, 0.5035], [0.128, 0.5165], [0.136, 0.518], [0.174, 0.514], [0.232, 0.5025], [0.248, 0.4975], [0.27, 0.4855], [0.275, 0.4685], [0.253, 0.4545], [0.221, 0.4454], [0.163, 0.4349], [0.12, 0.4299]]},
        {tipo: 'dibujo', puntos: [[-0.147, 0.4379], [-0.177, 0.4384], [-0.226, 0.4494], [-0.248, 0.4565], [-0.264, 0.4675], [-0.264, 0.4815], [-0.259, 0.4825], [-0.259, 0.4875], [-0.248, 0.4895], [-0.248, 0.4925], [-0.226, 0.5005], [-0.196, 0.508], [-0.142, 0.515], [-0.139, 0.5135], [-0.166, 0.5095], [-0.21, 0.4985], [-0.215, 0.4945], [-0.226, 0.4925], [-0.232, 0.4835], [-0.243, 0.4785], [-0.237, 0.4775], [-0.232, 0.4625], [-0.221, 0.4565], [-0.193, 0.4474], [-0.174, 0.4439], [-0.158, 0.4429], [-0.15, 0.4444], [-0.15, 0.4505], [-0.123, 0.4585], [-0.087, 0.463], [-0.074, 0.4625], [-0.112, 0.4565], [-0.117, 0.4525], [-0.134, 0.4484], [-0.134, 0.4404]]},
        {tipo: 'dibujo', puntos: [[-0.125, 0.47], [-0.147, 0.47], [-0.15, 0.4725], [-0.136, 0.473], [-0.071, 0.484], [-0.016, 0.497], [0.011, 0.498], [0.041, 0.5065], [0.065, 0.511], [0.082, 0.511], [0.112, 0.5035], [0.112, 0.5005], [0.095, 0.4935], [0.084, 0.4945], [0.095, 0.5035], [0.087, 0.505], [0.065, 0.505], [0.025, 0.4955], [-0.005, 0.492], [-0.016, 0.492], [-0.041, 0.4875], [-0.057, 0.4805], [-0.109, 0.471]]},
        {tipo: 'dibujo', puntos: [[0.087, 0.4349], [0.079, 0.4354], [0.079, 0.4434], [0.09, 0.4474], [0.084, 0.4625], [0.093, 0.464], [0.101, 0.4454]]},
        {tipo: 'dibujo', puntos: [[-0.229, 0.4419], [-0.281, 0.4565], [-0.286, 0.4665], [-0.292, 0.4675], [-0.292, 0.4755], [-0.283, 0.482], [-0.281, 0.4685], [-0.264, 0.4545], [-0.232, 0.4454]]},
        {tipo: 'dibujo', puntos: [[0.104, 0.465], [0.095, 0.4655], [0.09, 0.4745], [0.106, 0.4825], [0.12, 0.485], [0.123, 0.4835], [0.112, 0.4815], [0.101, 0.4755]]},
        {tipo: 'dibujo', puntos: [[0.289, 0.462], [0.292, 0.4805], [0.286, 0.4815], [0.286, 0.4865], [0.264, 0.4985], [0.232, 0.5065], [0.234, 0.509], [0.248, 0.5065], [0.248, 0.5045], [0.286, 0.4935], [0.292, 0.4865], [0.302, 0.4825], [0.302, 0.4685], [0.297, 0.4635]]},
        // La etiqueta negra (da la vuelta), medida columna por columna: arriba baja
        // un poco a la derecha. El galón blanco del centro de su borde no va.
        {tipo: 'dibujo', puntos: [[-1.15, 0.4085], [-0.9, 0.4079], [-0.6, 0.4069], [-0.3, 0.4059], [0.3, 0.4059], [0.6, 0.4049], [0.9, 0.4059], [1.15, 0.4065], [1.15, 0.2347], [0.9, 0.2337], [-0.6, 0.2342], [-0.8, 0.2347], [-0.9, 0.2367], [-1.15, 0.238]]},
        // LUNAZUL (sin el acento ni la ®), Tequila en cursiva (el cuerpo de sus letras
        // y el trazo de arriba de la T), 100% / DE AGAVE, MASTER TEQUILERO (la firma
        // no va), JALISCO, MEXICO | ESTATE GROWN, los dos filetes verticales y el de
        // debajo de MASTER TEQUILERO.
        {tipo: 'texto', y: [0.3554, 0.3864], ancho: 0.764, x: -0.011, renglones: [{g: 0.031, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.3363, 0.3423], ancho: 0.103, x: -0.176, renglones: [{g: 0.006, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3113, 0.3273], ancho: 0.358, x: 0.011, renglones: [{g: 0.016, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.2703, 0.2843], ancho: 0.129, x: -0.694, renglones: [{g: 0.014, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.2563, 0.2633], ancho: 0.135, x: -0.7, renglones: [{g: 0.007, largo: 1, palabras: [2, 5]}]},
        {tipo: 'texto', y: [0.2773, 0.2863], ancho: 0.369, x: -0.045, renglones: [{g: 0.009, largo: 1, palabras: [6, 9]}]},
        {tipo: 'texto', y: [0.2523, 0.2623], ancho: 0.322, x: -0.103, renglones: [{g: 0.01, largo: 1, palabras: [7, 6]}]},
        {tipo: 'texto', y: [0.2523, 0.2623], ancho: 0.269, x: 0.56, renglones: [{g: 0.01, largo: 1, palabras: [6, 5]}]},
        {tipo: 'dibujo', puntos: [[-0.472, 0.2903], [-0.462, 0.2903], [-0.462, 0.2523], [-0.472, 0.2523]]},
        {tipo: 'dibujo', puntos: [[0.237, 0.2633], [0.247, 0.2633], [0.247, 0.2503], [0.237, 0.2503]]},
        {tipo: 'dibujo', puntos: [[-0.44, 0.2706], [0.807, 0.2706], [0.807, 0.2694], [-0.44, 0.2694]]},
        // El sello gris de la derecha (se va por el canto): su aro de fuera y el de
        // dentro, y el agave CALCADO. Las letras de su aro no se leen en la foto: no van.
        {tipo: 'dibujo', puntos: [[1.04, 0.3015], [1.038, 0.3089], [1.031, 0.316], [1.019, 0.3228], [1.004, 0.3291], [0.984, 0.3347], [0.962, 0.3395], [0.936, 0.3434], [0.909, 0.3462], [0.88, 0.3479], [0.85, 0.3485], [0.82, 0.3479], [0.791, 0.3462], [0.764, 0.3434], [0.738, 0.3395], [0.716, 0.3347], [0.696, 0.3291], [0.681, 0.3228], [0.669, 0.316], [0.662, 0.3089], [0.66, 0.3015], [0.662, 0.2941], [0.669, 0.287], [0.681, 0.2802], [0.696, 0.2739], [0.716, 0.2683], [0.738, 0.2635], [0.764, 0.2596], [0.791, 0.2568], [0.82, 0.2551], [0.85, 0.2545], [0.88, 0.2551], [0.909, 0.2568], [0.936, 0.2596], [0.962, 0.2635], [0.984, 0.2683], [1.004, 0.2739], [1.019, 0.2802], [1.031, 0.287], [1.038, 0.2941]]},
        {tipo: 'dibujo', puntos: [[0.995, 0.3015], [0.993, 0.3068], [0.988, 0.312], [0.979, 0.3169], [0.967, 0.3215], [0.953, 0.3255], [0.935, 0.329], [0.916, 0.3318], [0.895, 0.3338], [0.873, 0.3351], [0.85, 0.3355], [0.827, 0.3351], [0.805, 0.3338], [0.784, 0.3318], [0.765, 0.329], [0.747, 0.3255], [0.733, 0.3215], [0.721, 0.3169], [0.712, 0.312], [0.707, 0.3068], [0.705, 0.3015], [0.707, 0.2962], [0.712, 0.291], [0.721, 0.2861], [0.733, 0.2815], [0.747, 0.2775], [0.765, 0.274], [0.784, 0.2712], [0.805, 0.2692], [0.827, 0.2679], [0.85, 0.2675], [0.873, 0.2679], [0.895, 0.2692], [0.916, 0.2712], [0.935, 0.274], [0.953, 0.2775], [0.967, 0.2815], [0.979, 0.2861], [0.988, 0.291], [0.993, 0.2962]]},
        {tipo: 'dibujo', puntos: [[0.899, 0.2818], [0.894, 0.2828], [0.888, 0.2818], [0.877, 0.2828], [0.866, 0.2818], [0.861, 0.2828], [0.845, 0.2828], [0.817, 0.2848], [0.804, 0.2873], [0.809, 0.2893], [0.798, 0.2923], [0.798, 0.2953], [0.787, 0.2983], [0.782, 0.3033], [0.771, 0.3053], [0.774, 0.3068], [0.817, 0.2978], [0.831, 0.3003], [0.831, 0.3093], [0.842, 0.3093], [0.842, 0.3053], [0.856, 0.3028], [0.875, 0.3063], [0.88, 0.3133], [0.891, 0.3143], [0.891, 0.3033], [0.905, 0.3008], [0.91, 0.3018], [0.918, 0.3003], [0.907, 0.2983], [0.907, 0.2943], [0.896, 0.2923], [0.91, 0.2898], [0.924, 0.2913], [0.924, 0.2893], [0.907, 0.2863]]},
        // La banda azul (da la vuelta; el blanco entre ella y la negra es el hueco)
        // con sus dos cenefas, TEQUILA BLANCO y 40% ALC./VOL.
        {tipo: 'dibujo', puntos: [[-1.15, 0.2245], [-0.9, 0.2227], [-0.7, 0.2212], [0, 0.22], [0.7, 0.2207], [0.9, 0.2217], [1.15, 0.2235], [1.15, 0.149], [0.9, 0.1466], [0.8, 0.1456], [0, 0.1453], [-0.8, 0.1461], [-0.9, 0.1476], [-1.15, 0.152]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.2182], [-0.9, 0.2175], [0, 0.2167], [0.9, 0.2175], [1.15, 0.2182], [1.15, 0.2077], [0.9, 0.207], [0, 0.2062], [-0.9, 0.207], [-1.15, 0.2077]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.1622], [-0.9, 0.1615], [0, 0.1607], [0.9, 0.1615], [1.15, 0.1622], [1.15, 0.1517], [0.9, 0.151], [0, 0.1502], [-0.9, 0.151], [-1.15, 0.1517]]},
        {tipo: 'texto', y: [0.1802, 0.1942], ancho: 0.752, x: 0.031, renglones: [{g: 0.014, largo: 1, palabras: [7, 6]}]},
        {tipo: 'texto', y: [0.1652, 0.1732], ancho: 0.259, x: 0.009, renglones: [{g: 0.008, largo: 1, palabras: [3, 3, 3]}]}
        // El 1823 y HECHO EN MEXICO de abajo son relieve del vidrio: no van.
      ],
    },
    hendricks: {
      name: "Hendrick's Gin", asp: 2.184, yFull: 0.767, pourable: true,
      // La de Hendrick's (tanda 13), de la foto de 1 L de Axel (en el
      // inventario, la de 750: la misma botella, más chica). yFull, el 95 % del
      // volumen.
      p: [[0,0.4694], [0.0221,0.8884], [0.0351,0.954], [0.0552,1], [0.7442,0.9956], [0.7503,0.9781], [0.8134,0.407], [0.8275,0.3239], [0.8847,0.3129], [0.8967,0.3435], [0.9829,0.3392], [1,0.2757]],
      // Las marcas (tanda 13, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La cápsula negra del cuello (da la vuelta) con HENDRICK'S en dorado, en
        // diagonal: el de delante entero (sube 59.5°) y lo que asoma a la derecha (65°),
        // medidos por sus píxeles dorados. Lo que asoma por el canto izquierdo no se
        // mide. HENDRICK'S en relieve en el hombro no va.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8495], [-1.15, 0.8495]]},
        {tipo: 'texto', y: [0.9263, 0.9403], ancho: 0.745, x: -0.192, rot: 59.5, renglones: [{g: 0.014, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.914, 0.928], ancho: 0.51, x: 0.687, rot: 65, renglones: [{g: 0.014, largo: 1, palabras: [6]}]},
        // El rombo crema, medido columna por columna por su borde (sus puntas de los
        // lados se van por detrás: da la vuelta), y el filete oscuro de dentro.
        {tipo: 'dibujo', puntos: [[-1.08, 0.395], [-0.92, 0.4474], [-0.84, 0.4694], [-0.72, 0.4965], [-0.6, 0.5205], [-0.48, 0.5406], [-0.36, 0.5606], [-0.24, 0.5797], [-0.12, 0.5977], [0, 0.6147], [0.045, 0.6195], [0.12, 0.6087], [0.24, 0.5897], [0.36, 0.5716], [0.48, 0.5516], [0.6, 0.5306], [0.72, 0.5065], [0.84, 0.4785], [0.92, 0.4534], [1.075, 0.397], [0.92, 0.3402], [0.84, 0.3121], [0.72, 0.2791], [0.6, 0.252], [0.48, 0.229], [0.36, 0.2069], [0.24, 0.1879], [0.12, 0.1678], [0.04, 0.1555], [0, 0.1608], [-0.12, 0.1789], [-0.24, 0.1979], [-0.36, 0.2179], [-0.48, 0.239], [-0.6, 0.261], [-0.72, 0.2881], [-0.84, 0.3181], [-0.92, 0.3432]]},
        {tipo: 'dibujo', puntos: [[-1.005, 0.3985], [-0.92, 0.4249], [-0.84, 0.4469], [-0.72, 0.474], [-0.6, 0.498], [-0.48, 0.5181], [-0.36, 0.5381], [-0.24, 0.5572], [-0.12, 0.5752], [0, 0.5922], [0.045, 0.597], [0.12, 0.5862], [0.24, 0.5672], [0.36, 0.5491], [0.48, 0.5291], [0.6, 0.5081], [0.72, 0.484], [0.84, 0.456], [0.92, 0.4309], [1.011, 0.398], [0.92, 0.3627], [0.84, 0.3346], [0.72, 0.3016], [0.6, 0.2745], [0.48, 0.2515], [0.36, 0.2294], [0.24, 0.2104], [0.12, 0.1903], [0.04, 0.178], [0, 0.1833], [-0.12, 0.2014], [-0.24, 0.2204], [-0.36, 0.2404], [-0.48, 0.2615], [-0.6, 0.2835], [-0.72, 0.3106], [-0.84, 0.3406], [-0.92, 0.3657]]},
        // Las dos cintas de arriba, SMALL BATCH y HANDCRAFTED, cada texto siguiendo su
        // cinta (inclinado y en arco), y el ramo de enebro CALCADO. La filigrana gris
        // de alrededor no va.
        {tipo: 'dibujo', puntos: [[-0.49, 0.4955], [-0.475, 0.5045], [-0.45, 0.511], [-0.4, 0.519], [-0.35, 0.524], [-0.3, 0.528], [-0.25, 0.531], [-0.2, 0.533], [-0.15, 0.5345], [-0.1, 0.536], [-0.05, 0.538], [-0.005, 0.539], [-0.005, 0.5115], [-0.05, 0.507], [-0.1, 0.504], [-0.15, 0.5005], [-0.2, 0.497], [-0.25, 0.494], [-0.3, 0.4905], [-0.35, 0.487], [-0.4, 0.4845], [-0.45, 0.484], [-0.48, 0.487]]},
        {tipo: 'dibujo', puntos: [[0.005, 0.539], [0.05, 0.537], [0.1, 0.536], [0.15, 0.534], [0.2, 0.531], [0.25, 0.528], [0.3, 0.5265], [0.35, 0.5245], [0.4, 0.5215], [0.45, 0.5175], [0.5, 0.5095], [0.535, 0.4975], [0.55, 0.488], [0.553, 0.4745], [0.5, 0.4815], [0.45, 0.4855], [0.4, 0.4885], [0.35, 0.4925], [0.3, 0.4955], [0.25, 0.4985], [0.2, 0.5005], [0.15, 0.5025], [0.1, 0.5045], [0.05, 0.5065], [0.005, 0.5105]]},
        {tipo: 'texto', y: [0.504, 0.516], ancho: 0.194, x: -0.235, rot: 17, arco: 0.076, renglones: [{g: 0.012, largo: 1, palabras: [5, 5]}]},
        {tipo: 'texto', y: [0.5018, 0.5138], ancho: 0.218, x: 0.313, rot: -17.8, arco: 0.035, renglones: [{g: 0.012, largo: 1, palabras: [11]}]},
        {tipo: 'dibujo', puntos: [[-0.088, 0.4213], [-0.107, 0.4319], [-0.123, 0.4344], [-0.14, 0.4314], [-0.184, 0.4354], [-0.219, 0.4324], [-0.225, 0.4339], [-0.204, 0.4369], [-0.186, 0.4439], [-0.195, 0.4469], [-0.182, 0.4519], [-0.195, 0.4579], [-0.151, 0.4679], [-0.151, 0.4749], [-0.182, 0.481], [-0.182, 0.484], [-0.142, 0.493], [-0.14, 0.4975], [-0.125, 0.496], [-0.133, 0.483], [-0.12, 0.477], [-0.147, 0.4689], [-0.118, 0.4634], [-0.098, 0.4679], [-0.079, 0.4845], [-0.057, 0.4875], [-0.039, 0.4845], [-0.026, 0.4865], [-0.009, 0.4845], [0.007, 0.487], [0.009, 0.4925], [0.035, 0.4925], [0.053, 0.4985], [0.068, 0.496], [0.059, 0.492], [0.077, 0.48], [0.061, 0.4765], [0.039, 0.4775], [0.015, 0.4699], [0.028, 0.4629], [0.05, 0.4599], [0.042, 0.4529], [0.061, 0.4484], [0.085, 0.4529], [0.068, 0.4609], [0.072, 0.4669], [0.101, 0.4674], [0.118, 0.4765], [0.149, 0.4755], [0.164, 0.48], [0.16, 0.484], [0.19, 0.487], [0.206, 0.4945], [0.232, 0.4965], [0.26, 0.494], [0.243, 0.489], [0.247, 0.487], [0.263, 0.4845], [0.276, 0.4855], [0.3, 0.479], [0.289, 0.4724], [0.239, 0.4679], [0.239, 0.4639], [0.258, 0.4604], [0.28, 0.4654], [0.302, 0.4614], [0.352, 0.4589], [0.337, 0.4554], [0.311, 0.4544], [0.274, 0.4449], [0.284, 0.4404], [0.311, 0.4404], [0.33, 0.4369], [0.339, 0.4289], [0.328, 0.4264], [0.306, 0.4254], [0.28, 0.4334], [0.258, 0.4344], [0.228, 0.4294], [0.193, 0.4354], [0.153, 0.4374], [0.114, 0.4344], [0.083, 0.4274], [0.048, 0.4294], [0.018, 0.4374], [-0.031, 0.4374]]},
        // HENDRICK'S (sin el apóstrofo), DISTILLED and BOTTLED IN SCOTLAND en
        // sonrisa (cada palabra en su altura), GIN con sus dos rúbricas CALCADAS, y abajo 1 L | 44% ALC. BY VOL.,
        // EST. | 1886 y 88 PROOF con sus cuatro filetes y el vertical. El código chico
        // en diagonal de abajo no va.
        {tipo: 'texto', y: [0.3672, 0.4243], ancho: 0.9, x: -0.007, renglones: [{g: 0.0571, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.3444, 0.353], ancho: 0.245, x: -0.635, rot: -2.7, renglones: [{g: 0.0086, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.3409, 0.3495], ancho: 0.064, x: -0.265, renglones: [{g: 0.0086, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.3404, 0.349], ancho: 0.221, x: 0.077, renglones: [{g: 0.0086, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.3414, 0.35], ancho: 0.039, x: 0.407, renglones: [{g: 0.0086, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.3453, 0.3539], ancho: 0.187, x: 0.699, rot: 4.2, renglones: [{g: 0.0086, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.2936, 0.3287], ancho: 0.294, x: 0.053, renglones: [{g: 0.0351, largo: 1, palabras: [3]}]},
        {tipo: 'dibujo', puntos: [[-0.337, 0.2971], [-0.35, 0.2971], [-0.374, 0.3026], [-0.374, 0.3106], [-0.359, 0.3141], [-0.341, 0.3141], [-0.328, 0.3101], [-0.317, 0.3126], [-0.319, 0.3141], [-0.354, 0.3211], [-0.389, 0.3211], [-0.394, 0.3201], [-0.416, 0.3201], [-0.433, 0.3181], [-0.604, 0.3181], [-0.608, 0.3191], [-0.648, 0.3191], [-0.654, 0.3206], [-0.569, 0.3211], [-0.565, 0.3201], [-0.442, 0.3201], [-0.438, 0.3211], [-0.416, 0.3211], [-0.407, 0.3231], [-0.394, 0.3231], [-0.385, 0.3252], [-0.363, 0.3272], [-0.341, 0.3272], [-0.33, 0.3257], [-0.335, 0.3216], [-0.317, 0.3176], [-0.304, 0.3096], [-0.313, 0.3026]]},
        {tipo: 'dibujo', puntos: [[0.438, 0.2991], [0.418, 0.3006], [0.405, 0.3046], [0.405, 0.3076], [0.4, 0.3086], [0.405, 0.3156], [0.431, 0.3226], [0.427, 0.3267], [0.438, 0.3282], [0.468, 0.3272], [0.495, 0.3231], [0.525, 0.3211], [0.643, 0.3211], [0.648, 0.3221], [0.687, 0.3221], [0.691, 0.3231], [0.72, 0.3226], [0.718, 0.3211], [0.691, 0.3211], [0.687, 0.3201], [0.547, 0.3201], [0.543, 0.3191], [0.538, 0.3201], [0.508, 0.3201], [0.503, 0.3211], [0.486, 0.3211], [0.468, 0.3231], [0.455, 0.3231], [0.442, 0.3211], [0.433, 0.3211], [0.414, 0.3156], [0.425, 0.3121], [0.438, 0.3151], [0.451, 0.3151], [0.466, 0.3116], [0.466, 0.3046], [0.462, 0.3026], [0.451, 0.3001]]},
        {tipo: 'texto', y: [0.2615, 0.2705], ancho: 0.039, x: -0.057, renglones: [{g: 0.009, largo: 1, palabras: [1, 1]}]},
        {tipo: 'texto', y: [0.2605, 0.2745], ancho: 0.232, x: 0.276, renglones: [{g: 0.014, largo: 1, palabras: [3, 3, 2, 3]}]},
        {tipo: 'texto', y: [0.2375, 0.2465], ancho: 0.072, x: -0.072, renglones: [{g: 0.009, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.2375, 0.2465], ancho: 0.073, x: 0.121, renglones: [{g: 0.009, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.2134, 0.2224], ancho: 0.125, x: 0.037, renglones: [{g: 0.009, largo: 1, palabras: [2, 5]}]},
        {tipo: 'dibujo', puntos: [[-0.42, 0.2804], [0.49, 0.2814], [0.49, 0.2798], [-0.42, 0.2788]]},
        {tipo: 'dibujo', puntos: [[-0.28, 0.2556], [0.35, 0.2556], [0.35, 0.254], [-0.28, 0.254]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.2305], [0.225, 0.2305], [0.225, 0.2289], [-0.17, 0.2289]]},
        {tipo: 'dibujo', puntos: [[-0.095, 0.2092], [0.15, 0.2092], [0.15, 0.2076], [-0.095, 0.2076]]},
        {tipo: 'dibujo', puntos: [[0.012, 0.2856], [0.024, 0.2856], [0.024, 0.2297], [0.012, 0.2297]]}
      ],
    },
    // </tanda13>
    // <tanda14>
    smith_hook: {
      name: "Smith & Hook Reserve", asp: 3.774, yFull: 0.761, pourable: true,
      // La de Smith & Hook Reserve Cabernet (tanda 14), de la foto de Axel. yFull,
      // el 95 % del volumen.
      p: [[0,0.5063], [0.0134,0.7987], [0.0184,0.8491], [0.0301,0.8931], [0.5943,1], [0.6244,0.9686], [0.6561,0.8679], [0.6811,0.7296], [0.7145,0.4528], [0.7312,0.3899], [0.8314,0.3648], [0.9232,0.3648], [0.9265,0.3522], [0.9399,0.3522], [0.9499,0.3836], [0.9716,0.3836], [0.9816,0.3522], [1,0.3459]],
      // Las marcas (tanda 14, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La cápsula dorada (da la vuelta) con su remate de arriba, y RESERVE en su
        // recuadro.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8895], [-1.15, 0.8895]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.98], [1.15, 0.98], [1.15, 0.948], [-1.15, 0.948]]},
        {tipo: 'dibujo', puntos: [[-0.33, 0.917], [0.33, 0.917], [0.33, 0.9015], [-0.33, 0.9015]]},
        {tipo: 'texto', y: [0.905, 0.9135], ancho: 0.699, x: 0.014, renglones: [{g: 0.0085, largo: 1, palabras: [7]}]},
        // Sin etiqueta: todo va impreso en el vidrio negro. SMITH en arco hacia
        // arriba y HOOK. hacia abajo (colocados por la altura de sus puntas, con la
        // flecha medida por sus píxeles), ESTD. & 1980 entre los dos; abajo 2023,
        // RESERVE en su recuadro, CABERNET, SAUVIGNON y PASO ROBLES.
        {tipo: 'texto', y: [0.5392, 0.5622], ancho: 0.466, x: -0.007, arco: 0.088, renglones: [{g: 0.023, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.5085, 0.52], ancho: 0.164, x: -0.397, renglones: [{g: 0.0115, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.4985, 0.5315], ancho: 0.101, x: 0.007, renglones: [{g: 0.033, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.51, 0.52], ancho: 0.151, x: 0.421, renglones: [{g: 0.01, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.4688, 0.4908], ancho: 0.46, x: 0.025, arco: -0.082, renglones: [{g: 0.022, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.23, 0.2385], ancho: 0.149, renglones: [{g: 0.0085, largo: 1, palabras: [4]}]},
        {tipo: 'dibujo', puntos: [[-0.38, 0.2205], [0.44, 0.2205], [0.44, 0.2035], [-0.38, 0.2035]]},
        {tipo: 'texto', y: [0.2067, 0.215], ancho: 0.287, x: 0.02, renglones: [{g: 0.0083, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.18, 0.1935], ancho: 0.473, x: 0.006, renglones: [{g: 0.0135, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.16, 0.1735], ancho: 0.529, x: 0.006, renglones: [{g: 0.0135, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.1375, 0.1465], ancho: 0.453, x: 0.007, renglones: [{g: 0.009, largo: 1, palabras: [4, 6]}]}
      ],
    },
    whitehaven: {
      name: "Whitehaven Sauvignon Blanc", asp: 3.581, yFull: 0.756, pourable: true,
      // La de Whitehaven Sauvignon Blanc (tanda 14), de la foto de Axel. yFull,
      // el 95 % del volumen.
      p: [[0,0.5412], [0.014,0.8961], [0.021,0.9606], [0.0321,0.9964], [0.3808,0.9964], [0.4329,0.9642], [0.4679,0.9211], [0.5491,0.7599], [0.6543,0.509], [0.7144,0.4194], [0.7916,0.3513], [0.986,0.3513], [0.995,0.3405], [1,0.2921]],
      // Las marcas (tanda 14, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La tapa de rosca blanca (da la vuelta) y su anillo; WHITEHAVEN da la
        // vuelta a la tapa (sólo se lee el frente).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.7985], [-1.15, 0.7985]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9355], [1.15, 0.9355], [1.15, 0.9185], [-1.15, 0.9185]]},
        {tipo: 'texto', y: [0.8175, 0.8285], ancho: 0.939, renglones: [{g: 0.011, largo: 1, palabras: [10]}]},
        // La etiqueta blanca da la vuelta: sus bordes, medidos columna por columna,
        // bajan en el centro (arriba y abajo en sonrisa).
        {tipo: 'dibujo', puntos: [[-1.15, 0.342], [-0.95, 0.3383], [-0.85, 0.3363], [-0.75, 0.3353], [-0.65, 0.3348], [-0.45, 0.3333], [-0.25, 0.3323], [0, 0.3313], [0.25, 0.3323], [0.45, 0.3333], [0.65, 0.3348], [0.75, 0.3353], [0.85, 0.3363], [0.95, 0.3383], [1.15, 0.342], [1.15, 0.08], [0.95, 0.0711], [0.85, 0.0671], [0.75, 0.0651], [0.65, 0.0631], [0.55, 0.0621], [0.45, 0.0603], [0.25, 0.0598], [0, 0.0591], [-0.25, 0.0598], [-0.45, 0.0603], [-0.55, 0.0621], [-0.65, 0.0631], [-0.75, 0.0651], [-0.85, 0.0671], [-0.95, 0.0711], [-1.15, 0.08]]},
        // El ancla con la W, calcada; WHITEHAVEN, SAUVIGNON BLANC, Marlborough (en
        // cursiva: una barra) y NEW ZEALAND con su punto.
        {tipo: 'dibujo', puntos: [[-0.014, 0.2437], [-0.025, 0.2442], [-0.043, 0.2487], [-0.057, 0.2497], [-0.065, 0.2487], [-0.079, 0.2518], [-0.108, 0.2528], [-0.147, 0.2603], [-0.14, 0.2613], [-0.158, 0.2668], [-0.118, 0.2643], [-0.125, 0.2623], [-0.1, 0.2568], [-0.086, 0.2558], [-0.061, 0.2593], [-0.068, 0.2633], [-0.082, 0.2643], [-0.075, 0.2673], [-0.09, 0.2713], [-0.104, 0.2723], [-0.097, 0.2733], [-0.104, 0.2753], [-0.151, 0.2818], [-0.179, 0.2828], [-0.222, 0.2798], [-0.226, 0.2813], [-0.215, 0.2828], [-0.165, 0.2848], [-0.072, 0.2788], [-0.047, 0.2823], [-0.039, 0.2853], [-0.047, 0.2873], [-0.032, 0.2923], [-0.014, 0.2948], [0.014, 0.2948], [0.025, 0.2903], [0.018, 0.2893], [0.025, 0.2883], [0.018, 0.2873], [0.025, 0.2803], [0.043, 0.2788], [0.111, 0.2783], [0.111, 0.2763], [0.086, 0.2748], [0.075, 0.2723], [0.082, 0.2693], [0.054, 0.2633], [0.061, 0.2613], [0.079, 0.2598], [0.093, 0.2608], [0.136, 0.2678], [0.154, 0.2653], [0.133, 0.2613], [0.14, 0.2603], [0.136, 0.2568], [0.079, 0.2518], [0.057, 0.2467], [0.036, 0.2487], [-0.007, 0.2457]]},
        {tipo: 'texto', y: [0.207, 0.2335], ancho: 0.831, renglones: [{g: 0.0265, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.1725, 0.1835], ancho: 0.612, renglones: [{g: 0.011, largo: 1, palabras: [9, 5]}]},
        {tipo: 'texto', y: [0.122, 0.135], ancho: 0.432, x: -0.007, renglones: [{g: 0.011, largo: 1, palabras: [11]}]},
        {tipo: 'texto', y: [0.1015, 0.1095], ancho: 0.432, x: -0.166, renglones: [{g: 0.008, largo: 1, palabras: [3, 8]}]}
      ],
    },
    daou: {
      name: "DAOU Cabernet", asp: 3.996, yFull: 0.762, pourable: true,
      // La de DAOU Cabernet Sauvignon (tanda 14), de la foto de Axel. yFull, el
      // 95 % del volumen.
      p: [[0,0.55], [0.013,0.892], [0.019,0.956], [0.0271,0.992], [0.6232,1], [0.6533,0.968], [0.6693,0.928], [0.6834,0.872], [0.7034,0.76], [0.7345,0.536], [0.7455,0.48], [0.7675,0.416], [0.7916,0.396], [0.9259,0.38], [0.9409,0.38], [0.9449,0.408], [0.98,0.408], [0.983,0.384], [0.988,0.384], [0.997,0.352], [1,0.32]],
      // Las marcas (tanda 14, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La cápsula roja (da la vuelta) con su remate de arriba, y DAOU ✠ DAOU
        // alrededor (sólo se lee el frente; la cruz, una palabra de una letra).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.799], [-1.15, 0.799]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.99], [1.15, 0.99], [1.15, 0.9485], [-1.15, 0.9485]]},
        {tipo: 'texto', y: [0.8115, 0.823], ancho: 1.046, x: -0.013, renglones: [{g: 0.0115, largo: 1, palabras: [4, 1, 4]}]},
        // La etiqueta da la vuelta: arriba en arco (sube hacia el centro), abajo en
        // sonrisa. Medida columna por columna (el lado izquierdo, por el derecho: el
        // brillo del vidrio lo tapaba).
        {tipo: 'dibujo', puntos: [[-1.15, 0.59], [-0.9, 0.5956], [-0.8, 0.5996], [-0.7, 0.6046], [-0.6, 0.6096], [-0.5, 0.615], [-0.4, 0.62], [-0.3, 0.6236], [-0.2, 0.6266], [-0.1, 0.6276], [0, 0.6276], [0.1, 0.6276], [0.2, 0.6266], [0.3, 0.6236], [0.4, 0.62], [0.5, 0.615], [0.6, 0.6096], [0.7, 0.6046], [0.8, 0.5996], [0.9, 0.5956], [1.15, 0.59], [1.15, 0.15], [0.9, 0.144], [0.8, 0.141], [0.7, 0.14], [0.5, 0.138], [0.3, 0.1361], [0, 0.1361], [-0.3, 0.1361], [-0.5, 0.138], [-0.7, 0.14], [-0.8, 0.141], [-0.9, 0.144], [-1.15, 0.15]]},
        // El sello redondo, DAOU, la villa con sus árboles CALCADA (las colinas de
        // debajo son un grabado sin bordes: no van), el recuadro de abajo con
        // CABERNET SAUVIGNON en sonrisa y PASO ROBLES.
        {tipo: 'dibujo', puntos: [[0.18, 0.546], [0.177, 0.5504], [0.167, 0.5546], [0.152, 0.5585], [0.131, 0.5619], [0.105, 0.5647], [0.076, 0.5668], [0.045, 0.5681], [0.012, 0.5685], [-0.021, 0.5681], [-0.052, 0.5668], [-0.081, 0.5647], [-0.107, 0.5619], [-0.128, 0.5585], [-0.143, 0.5546], [-0.153, 0.5504], [-0.156, 0.546], [-0.153, 0.5416], [-0.143, 0.5374], [-0.128, 0.5335], [-0.107, 0.5301], [-0.081, 0.5273], [-0.052, 0.5252], [-0.021, 0.5239], [0.012, 0.5235], [0.045, 0.5239], [0.076, 0.5252], [0.105, 0.5273], [0.131, 0.5301], [0.152, 0.5335], [0.167, 0.5374], [0.177, 0.5416]]},
        {tipo: 'texto', y: [0.4585, 0.4985], ancho: 0.62, x: -0.016, renglones: [{g: 0.04, largo: 1, palabras: [4]}]},
        {tipo: 'dibujo', puntos: [[0.588, 0.3909], [0.156, 0.3909], [0.132, 0.3949], [0.084, 0.3949], [0.052, 0.3989], [-0.012, 0.3949], [-0.036, 0.3909], [-0.212, 0.3909], [-0.168, 0.3964], [-0.176, 0.4024], [-0.204, 0.4049], [-0.232, 0.4024], [-0.252, 0.3979], [-0.292, 0.3989], [-0.324, 0.3949], [-0.356, 0.3949], [-0.38, 0.3909], [-0.5, 0.3909], [-0.504, 0.3964], [-0.424, 0.4064], [-0.432, 0.4094], [-0.456, 0.4114], [-0.44, 0.4144], [-0.404, 0.4139], [-0.38, 0.4159], [-0.356, 0.4149], [-0.3, 0.4179], [-0.272, 0.4224], [-0.304, 0.4274], [-0.244, 0.4309], [-0.212, 0.4279], [-0.156, 0.4279], [-0.116, 0.4239], [-0.1, 0.4249], [-0.068, 0.4209], [-0.036, 0.4229], [0.004, 0.4209], [0.052, 0.4209], [0.072, 0.4194], [0.088, 0.4144], [0.124, 0.4119], [0.176, 0.4154], [0.18, 0.4199], [0.212, 0.4199], [0.216, 0.4164], [0.26, 0.4119], [0.316, 0.4119], [0.34, 0.4099], [0.364, 0.4119], [0.396, 0.4119], [0.42, 0.4099], [0.46, 0.4119], [0.484, 0.4099], [0.492, 0.4109], [0.568, 0.4014], [0.544, 0.3974], [0.564, 0.3939], [0.592, 0.3924]]},
        {tipo: 'dibujo', puntos: [[0.93, 0.1845], [0.924, 0.1883], [0.907, 0.1916], [0.881, 0.1937], [0.85, 0.1945], [-0.85, 0.1945], [-0.881, 0.1937], [-0.907, 0.1916], [-0.924, 0.1883], [-0.93, 0.1845], [-0.93, 0.1575], [-0.924, 0.1537], [-0.907, 0.1504], [-0.881, 0.1483], [-0.85, 0.1475], [0.85, 0.1475], [0.881, 0.1483], [0.907, 0.1504], [0.924, 0.1537], [0.93, 0.1575]]},
        {tipo: 'texto', y: [0.1712, 0.1832], ancho: 0.743, arco: -0.014, renglones: [{g: 0.012, largo: 1, palabras: [8, 9]}]},
        {tipo: 'texto', y: [0.1562, 0.1645], ancho: 0.337, renglones: [{g: 0.0083, largo: 1, palabras: [4, 6]}]}
      ],
    },
    browne: {
      name: "Browne Cabernet", asp: 3.723, yFull: 0.756, pourable: true,
      // La de Browne Family Cabernet Sauvignon (tanda 14), de la foto de Axel.
      // yFull, el 95 % del volumen.
      p: [[0,0.4346], [0.001,0.5038], [0.0072,0.5577], [0.0093,0.6462], [0.0176,0.7808], [0.0269,0.8538], [0.0414,0.8923], [0.2037,0.9346], [0.3154,0.9423], [0.3475,0.9654], [0.5119,0.9769], [0.5936,1], [0.6132,0.9692], [0.6267,0.9654], [0.6308,0.9423], [0.6484,0.9038], [0.6649,0.8346], [0.6877,0.6885], [0.7115,0.4692], [0.727,0.4], [0.7487,0.3769], [0.787,0.3692], [0.969,0.3692], [0.9866,0.3423], [0.9928,0.2962], [0.9969,0.2885], [1,0.2385]],
      // Las marcas (tanda 14, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La cápsula café, de arriba hasta 0.8045 (da la vuelta), y la raya de su
        // borde de arriba.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8045], [-1.15, 0.8045]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.958], [1.15, 0.958], [1.15, 0.9535], [-1.15, 0.9535]]},
        // La etiqueta café es un panel al frente, con sus costados a la vista (±0.83 arriba y ±0.805 abajo,
        // medidos donde la etiqueta es más clara: abajo la sombra del vidrio la come):
        // arriba casi recta (0.5382 en el centro, 0.5403 a ±0.75) y abajo apenas en
        // sonrisa (0.2107 en el centro, 0.2143 a ±0.55).
        {tipo: 'dibujo', puntos: [[-0.83, 0.5405], [-0.55, 0.5393], [0, 0.5382], [0.55, 0.5393], [0.83, 0.5405], [0.805, 0.2165], [0.55, 0.2143], [0.25, 0.2118], [0, 0.2107], [-0.25, 0.2118], [-0.55, 0.2143], [-0.805, 0.2165]]},
        // BROWNE; FAMILY VINEYARDS, CABERNET SAUVIGNON y COLUMBIA VALLEY, borrosos en
        // la foto: medidos con el contraste subido, a media altura del borrón.
        {tipo: 'texto', y: [0.405, 0.4432], ancho: 0.716, renglones: [{g: 0.0382, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.388, 0.397], ancho: 0.721, x: 0.01, renglones: [{g: 0.009, largo: 1, palabras: [6, 9]}]},
        {tipo: 'texto', y: [0.3005, 0.3085], ancho: 0.601, renglones: [{g: 0.008, largo: 1, palabras: [8, 9]}]},
        {tipo: 'texto', y: [0.2795, 0.2875], ancho: 0.469, renglones: [{g: 0.008, largo: 1, palabras: [8, 6]}]}
      ],
    },
    jasci: {
      name: "Jasci Montepulciano", asp: 3.893, yFull: 0.75, pourable: true,
      // La de Jasci Montepulciano d'Abruzzo (tanda 14), de la foto de Axel (447
      // px, con la tapa blanca sobre fondo blanco: el cuello, recto, de sus
      // bordes medidos). yFull, el 95 % del volumen.
      p: [[0,0.7946], [0.0115,0.8839], [0.0276,0.9643], [0.0529,1], [0.4391,1], [0.4828,0.9643], [0.5241,0.8929], [0.5563,0.8214], [0.6115,0.6429], [0.6368,0.5893], [0.6782,0.4821], [0.7448,0.3929], [0.8023,0.3661], [0.815,0.355], [0.985,0.35], [1,0.22]],
      // Las marcas (tanda 14, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La cápsula blanca (da la vuelta) con su reborde, y las letras de JASCI
        // sueltas y giradas sobre ella: cada trazo, una barra con su ángulo medido
        // por sus píxeles; la S, derecha.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8025], [-1.15, 0.8025]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.94], [1.15, 0.94], [1.15, 0.934], [-1.15, 0.934]]},
        {tipo: 'texto', y: [0.9587, 0.9672], ancho: 0.27, x: -0.594, rot: 56, renglones: [{g: 0.0085, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.9533, 0.9591], ancho: 0.231, x: 0.892, rot: 32, renglones: [{g: 0.0058, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.886, 0.926], ancho: 0.233, x: -0.332, renglones: [{g: 0.04, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.859, 0.866], ancho: 0.476, x: 0.477, rot: 57, renglones: [{g: 0.007, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.8442, 0.8518], ancho: 0.268, x: -0.682, rot: -28, renglones: [{g: 0.0076, largo: 1, palabras: [1]}]},
        // La etiqueta crema da la vuelta (bordes en sonrisa, medidos columna por
        // columna), con la ventana oscura de cabeza redonda por la que se ve el vino.
        {tipo: 'dibujo', puntos: [[-1.15, 0.391], [-0.95, 0.3899], [-0.75, 0.3876], [-0.45, 0.3853], [0, 0.3853], [0.45, 0.3853], [0.75, 0.3876], [0.95, 0.3899], [1.15, 0.391], [1.15, 0.09], [0.95, 0.0849], [0.85, 0.0803], [0.75, 0.0757], [0.55, 0.0734], [0.35, 0.0711], [0, 0.0711], [-0.35, 0.0711], [-0.55, 0.0734], [-0.75, 0.0757], [-0.85, 0.0803], [-0.95, 0.0849], [-1.15, 0.09]]},
        {tipo: 'dibujo', puntos: [[0.155, 0.0711], [0.155, 0.264], [0.149, 0.2697], [0.131, 0.275], [0.102, 0.2796], [0.064, 0.2831], [0.02, 0.2853], [-0.027, 0.286], [-0.075, 0.2853], [-0.119, 0.2831], [-0.157, 0.2796], [-0.186, 0.275], [-0.204, 0.2697], [-0.21, 0.264], [-0.21, 0.0711]]},
        // La mano con la rama, CALCADA; JASCI (la J la corta el borde), y a la
        // derecha MONTEPULCIANO / D'ABRUZZO / VINO BIOLOGICO, que el borde también
        // corta, subiendo 3° hacia el borde. La foto es de 447 px: la letra chica, a ±1 px. El sol amarillo,
        // muy pálido, no va.
        {tipo: 'dibujo', puntos: [[-0.223, 0.1479], [-0.25, 0.156], [-0.25, 0.2202], [-0.17, 0.2282], [-0.116, 0.2282], [0.009, 0.2374], [0.339, 0.2729], [0.393, 0.2844], [0.393, 0.289], [0.429, 0.2936], [0.375, 0.3005], [0.393, 0.3028], [0.357, 0.3096], [0.393, 0.3142], [0.429, 0.3257], [0.571, 0.344], [0.571, 0.3463], [0.616, 0.3498], [0.643, 0.3463], [0.643, 0.3349], [0.661, 0.3303], [0.705, 0.3245], [0.759, 0.3268], [0.786, 0.3234], [0.786, 0.3188], [0.732, 0.3119], [0.777, 0.3062], [0.839, 0.305], [0.839, 0.2844], [0.705, 0.2649], [0.67, 0.2649], [0.598, 0.2603], [0.384, 0.2603], [0.339, 0.2546], [0.375, 0.2431], [0.438, 0.2351], [0.545, 0.2328], [0.643, 0.2225], [0.643, 0.2202], [0.58, 0.2122], [0.545, 0.2144], [0.5, 0.2087], [0.571, 0.1995], [0.509, 0.1938], [0.438, 0.1915], [0.393, 0.1858], [0.393, 0.1812], [0.366, 0.1755], [0.312, 0.1755], [0.259, 0.1846], [0.205, 0.1755], [0.17, 0.1778], [0.116, 0.1732], [0.08, 0.1778], [0.036, 0.172], [0.018, 0.1628], [-0.045, 0.1548], [-0.08, 0.1548], [-0.134, 0.1502], [-0.205, 0.1502]]},
        {tipo: 'texto', y: [0.0955, 0.116], ancho: 0.275, x: -0.705, renglones: [{g: 0.0205, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.1205, 0.1305], ancho: 0.308, x: 0.663, rot: 3, renglones: [{g: 0.01, largo: 1, palabras: [13]}]},
        {tipo: 'texto', y: [0.1065, 0.1165], ancho: 0.263, x: 0.617, rot: 3, renglones: [{g: 0.01, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.093, 0.099], ancho: 0.18, x: 0.55, renglones: [{g: 0.006, largo: 1, palabras: [4, 9]}]}
      ],
    },
    william_hill: {
      name: "William Hill Chardonnay", asp: 3.717, yFull: 0.785, pourable: true,
      // La de William Hill Chardonnay (tanda 14), de la foto de Axel. yFull, el
      // 95 % del volumen.
      p: [[0,0.474], [0.011,0.7993], [0.017,0.8848], [0.03,0.9442], [0.0541,0.9851], [0.1491,1], [0.4545,0.9963], [0.4985,0.9628], [0.5475,0.8959], [0.6066,0.7658], [0.7097,0.5019], [0.7437,0.4349], [0.7838,0.4015], [0.8348,0.3829], [0.9349,0.3829], [0.9459,0.3866], [0.952,0.4089], [0.97,0.4126], [0.976,0.4089], [0.979,0.3866], [0.993,0.3866], [1,0.3662]],
      // Las marcas (tanda 14, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La cápsula blanca (da la vuelta) con su anillo de arriba.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.748], [-1.15, 0.748]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.976], [1.15, 0.976], [1.15, 0.9485], [-1.15, 0.9485]]},
        // La etiqueta blanca da la vuelta: arriba sube hacia el centro, como un
        // tejado, con la muesca rectangular en medio; abajo, en sonrisa. Medida
        // columna por columna.
        {tipo: 'dibujo', puntos: [[-1.15, 0.414], [-0.9, 0.426], [-0.8, 0.429], [-0.6, 0.435], [-0.4, 0.44], [-0.17, 0.4465], [-0.17, 0.4235], [0.19, 0.4235], [0.19, 0.4465], [0.4, 0.44], [0.6, 0.4345], [0.8, 0.427], [0.9, 0.422], [1.15, 0.414], [1.15, 0.124], [0.9, 0.117], [0.8, 0.1145], [0.7, 0.112], [0.6, 0.1105], [0.5, 0.109], [0.3, 0.1075], [0, 0.107], [-0.3, 0.1075], [-0.5, 0.109], [-0.6, 0.1105], [-0.7, 0.112], [-0.8, 0.1145], [-0.9, 0.117], [-1.15, 0.124]]},
        // WILLIAM y HILL (cada palabra con su largo: las I y las L son estrechas), ESTATE WINERY (dorado), CHARDONNAY y CALIFORNIA; la franja
        // de piedra gris de abajo, CALCADA (los filetes dorados no van).
        {tipo: 'texto', y: [0.339, 0.3625], ancho: 0.494, x: -0.295, renglones: [{g: 0.0235, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.339, 0.3625], ancho: 0.259, x: 0.538, renglones: [{g: 0.0235, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.3185, 0.328], ancho: 0.485, x: -0.015, renglones: [{g: 0.0095, largo: 1, palabras: [6, 6]}]},
        {tipo: 'texto', y: [0.279, 0.291], ancho: 0.576, x: 0.011, renglones: [{g: 0.012, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.264, 0.272], ancho: 0.335, x: 0.008, renglones: [{g: 0.008, largo: 1, palabras: [10]}]},
        {tipo: 'dibujo', puntos: [[0.989, 0.1705], [0.844, 0.179], [0.851, 0.181], [0.836, 0.183], [0.888, 0.188], [0.87, 0.1905], [0.84, 0.1885], [0.814, 0.191], [0.836, 0.194], [0.84, 0.2005], [0.952, 0.1955], [0.981, 0.1975], [0.993, 0.196]]},
        {tipo: 'dibujo', puntos: [[0.989, 0.1205], [0.558, 0.1205], [0.535, 0.1245], [0.498, 0.1215], [0.476, 0.1245], [0.387, 0.1245], [0.364, 0.1285], [0.268, 0.1285], [0.253, 0.1305], [0.193, 0.1295], [0.178, 0.1315], [0.164, 0.1305], [0.104, 0.1345], [0.015, 0.1345], [0, 0.1365], [-0.015, 0.1355], [-0.126, 0.1405], [-0.164, 0.1405], [-0.201, 0.1445], [-0.208, 0.1435], [-0.305, 0.1455], [-0.327, 0.1485], [-0.387, 0.1485], [-0.409, 0.1465], [-0.513, 0.1445], [-0.528, 0.1455], [-0.543, 0.1435], [-0.639, 0.1425], [-0.662, 0.1405], [-0.706, 0.1405], [-0.773, 0.1375], [-0.796, 0.1395], [-0.818, 0.1365], [-0.855, 0.1365], [-0.87, 0.1345], [-0.959, 0.1345], [-0.996, 0.1295], [-1, 0.131], [-0.97, 0.137], [-0.97, 0.172], [-1.007, 0.176], [-1.007, 0.196], [-0.996, 0.1975], [-0.974, 0.1965], [-0.848, 0.1845], [-0.851, 0.183], [-0.833, 0.1805], [-0.758, 0.1795], [-0.736, 0.1765], [-0.639, 0.1725], [-0.558, 0.1665], [-0.528, 0.1675], [-0.506, 0.1645], [-0.468, 0.1645], [-0.446, 0.1625], [-0.372, 0.1605], [-0.357, 0.1585], [-0.253, 0.1565], [-0.238, 0.1545], [-0.208, 0.1545], [-0.186, 0.1515], [-0.167, 0.154], [-0.182, 0.16], [-0.156, 0.1645], [0, 0.1685], [0.134, 0.1665], [0.156, 0.1625], [0.29, 0.1635], [0.312, 0.1605], [0.335, 0.1615], [0.357, 0.1585], [0.491, 0.1565], [0.52, 0.1535], [0.543, 0.1535], [0.602, 0.1585], [0.632, 0.1575], [0.654, 0.1605], [0.706, 0.1625], [0.743, 0.1675], [0.803, 0.1655], [0.84, 0.1675], [0.959, 0.1625], [0.981, 0.1635], [0.993, 0.162]]}
      ],
    },
    jlohr: {
      name: "J. Lohr Riesling", asp: 4.343, yFull: 0.768, pourable: true,
      // La de J. Lohr Bay Mist Riesling (tanda 14), de la foto de Axel. yFull, el
      // 95 % del volumen.
      p: [[0,0.5043], [0.012,0.8783], [0.019,0.9391], [0.0421,0.9913], [0.1353,1], [0.4038,0.9783], [0.4529,0.9565], [0.521,0.8783], [0.5631,0.8], [0.6263,0.6435], [0.6924,0.513], [0.7806,0.3913], [0.8166,0.3609], [0.9279,0.3609], [0.9319,0.3739], [0.9489,0.3739], [0.9589,0.3609], [0.9619,0.3435], [0.988,0.3565], [1,0.2717]],
      // Las marcas (tanda 14, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La tapa de rosca azul (da la vuelta) con su tramo de roscas arriba.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8225], [-1.15, 0.8225]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.921], [-1.15, 0.921]]},
        // La ilustración va impresa en el vidrio, sin etiqueta: las nubes blancas con
        // el ciprés (un solo contorno), las olas azules y las rocas naranjas,
        // CALCADAS por su color. Los pájaros y lo fino de cada nube no van.
        {tipo: 'dibujo', puntos: [[0.961, 0.2628], [0.622, 0.2628], [0.617, 0.2693], [0.509, 0.2768], [0.43, 0.2728], [0.378, 0.2728], [0.352, 0.2628], [0.33, 0.2683], [0.283, 0.2718], [0.248, 0.2728], [0.196, 0.2688], [0.152, 0.2738], [0.1, 0.2708], [0.03, 0.2718], [-0.013, 0.2628], [-0.091, 0.2628], [-0.126, 0.2688], [-0.17, 0.2688], [-0.213, 0.2738], [-0.283, 0.2718], [-0.335, 0.2628], [-0.604, 0.2628], [-0.617, 0.2643], [-0.6, 0.2683], [-0.522, 0.2733], [-0.496, 0.2803], [-0.504, 0.2833], [-0.543, 0.2858], [-0.596, 0.2818], [-0.639, 0.2838], [-0.683, 0.2808], [-0.717, 0.2828], [-0.757, 0.2803], [-0.77, 0.2748], [-0.787, 0.2788], [-0.835, 0.2793], [-0.809, 0.2863], [-0.83, 0.2908], [-0.983, 0.2963], [-0.93, 0.3023], [-0.939, 0.3073], [-0.974, 0.3093], [-0.939, 0.3113], [-0.939, 0.3173], [-0.913, 0.3223], [-0.93, 0.3273], [-0.887, 0.3303], [-0.861, 0.3463], [-0.787, 0.3388], [-0.717, 0.3398], [-0.687, 0.3493], [-0.613, 0.3609], [-0.561, 0.3599], [-0.526, 0.3529], [-0.474, 0.3529], [-0.378, 0.3639], [-0.274, 0.3639], [-0.196, 0.3739], [-0.126, 0.3739], [-0.083, 0.3699], [-0.03, 0.3709], [-0.009, 0.3784], [0.126, 0.3919], [0.196, 0.3949], [0.3, 0.3919], [0.396, 0.4009], [0.509, 0.3969], [0.578, 0.4019], [0.622, 0.4019], [0.683, 0.3939], [0.735, 0.3919], [0.804, 0.3839], [0.865, 0.3909], [0.926, 0.3909], [0.952, 0.3989], [0.965, 0.3634], [0.791, 0.3504], [0.713, 0.3203], [0.739, 0.3153], [0.67, 0.3093], [0.652, 0.3023], [0.626, 0.3003], [0.583, 0.2783], [0.604, 0.2738], [0.665, 0.2738], [0.7, 0.2678], [0.787, 0.2688], [0.817, 0.2733], [0.826, 0.2813], [0.904, 0.2873], [0.913, 0.2953], [0.943, 0.2998], [0.965, 0.2983]]},
        {tipo: 'dibujo', puntos: [[0.752, 0.0566], [0.717, 0.0576], [0.704, 0.0621], [0.643, 0.0681], [0.643, 0.0771], [0.722, 0.0901], [0.722, 0.0961], [0.665, 0.1006], [0.622, 0.0976], [0.57, 0.1066], [0.5, 0.1066], [0.465, 0.1116], [0.422, 0.1116], [0.435, 0.1231], [0.396, 0.1296], [0.37, 0.1306], [0.33, 0.1281], [0.287, 0.1171], [0.296, 0.1121], [0.239, 0.1116], [0.209, 0.1241], [0.17, 0.1286], [0.135, 0.1296], [0.039, 0.1236], [-0.039, 0.1316], [-0.091, 0.1316], [-0.13, 0.1251], [-0.083, 0.1156], [0.022, 0.1076], [0.074, 0.1116], [0.122, 0.1081], [0.048, 0.1066], [-0.074, 0.0956], [-0.135, 0.0956], [-0.222, 0.1006], [-0.317, 0.0986], [-0.413, 0.1076], [-0.535, 0.1076], [-0.548, 0.1161], [-0.626, 0.1231], [-0.596, 0.1286], [-0.53, 0.1331], [-0.513, 0.1431], [-0.522, 0.1481], [-0.613, 0.1547], [-0.67, 0.1502], [-0.73, 0.1371], [-0.739, 0.1301], [-0.696, 0.1221], [-0.73, 0.1161], [-0.67, 0.1081], [-0.652, 0.0981], [-0.696, 0.0901], [-0.713, 0.0811], [-0.665, 0.0726], [-0.596, 0.0696], [-0.526, 0.0766], [-0.496, 0.0611], [-0.57, 0.0566], [-0.613, 0.0636], [-0.691, 0.0646], [-0.73, 0.0721], [-0.757, 0.0881], [-0.787, 0.0916], [-0.839, 0.0916], [-0.883, 0.0836], [-0.952, 0.0876], [-0.957, 0.0941], [-0.922, 0.1071], [-0.961, 0.1136], [-1, 0.1151], [-1.017, 0.1201], [-0.987, 0.1266], [-0.935, 0.1226], [-0.878, 0.1271], [-0.87, 0.1311], [-0.909, 0.1376], [-0.935, 0.1386], [-0.978, 0.1356], [-0.991, 0.1381], [-0.974, 0.1512], [-0.93, 0.1592], [-0.957, 0.1662], [-0.883, 0.1657], [-0.852, 0.1692], [-0.843, 0.1752], [-0.891, 0.1837], [-0.952, 0.1837], [-0.965, 0.1862], [-0.983, 0.2102], [-0.926, 0.2157], [-0.87, 0.2042], [-0.796, 0.1977], [-0.674, 0.2057], [-0.661, 0.2012], [-0.6, 0.1962], [-0.626, 0.1882], [-0.617, 0.1852], [-0.561, 0.1807], [-0.452, 0.1792], [-0.417, 0.1732], [-0.417, 0.1682], [-0.504, 0.1522], [-0.465, 0.1456], [-0.365, 0.1381], [-0.357, 0.1321], [-0.326, 0.1286], [-0.274, 0.1286], [-0.204, 0.1416], [-0.135, 0.1426], [-0.065, 0.1507], [0.004, 0.1476], [0.065, 0.1517], [0.17, 0.1517], [0.352, 0.1376], [0.387, 0.1366], [0.43, 0.1396], [0.474, 0.1336], [0.578, 0.1336], [0.648, 0.1256], [0.691, 0.1256], [0.73, 0.1181], [0.809, 0.0891], [0.874, 0.0836], [0.922, 0.0851], [0.896, 0.0771], [0.904, 0.0631], [0.839, 0.0626]]},
        {tipo: 'dibujo', puntos: [[-0.152, 0.2818], [-0.209, 0.2853], [-0.209, 0.3073], [-0.109, 0.3108], [-0.087, 0.3153], [-0.122, 0.3253], [-0.204, 0.3308], [0.152, 0.3308], [0.174, 0.3213], [0.213, 0.3188], [0.43, 0.3258], [0.457, 0.3308], [0.548, 0.3303], [0.557, 0.3223], [0.5, 0.3168], [0.448, 0.3188], [0.378, 0.3168], [0.326, 0.3078], [0.291, 0.3088], [0.161, 0.3028], [0.083, 0.2888], [0.004, 0.2908], [-0.039, 0.2878], [-0.1, 0.2878]]},
        {tipo: 'dibujo', puntos: [[0.735, 0.2708], [0.73, 0.2793], [0.691, 0.2818], [0.665, 0.2808], [0.635, 0.2853], [0.696, 0.3123], [0.757, 0.3203], [0.748, 0.3283], [0.761, 0.3308], [0.952, 0.3308], [0.965, 0.3203], [0.887, 0.3023], [0.904, 0.2953], [0.874, 0.2888], [0.809, 0.2853]]},
        {tipo: 'dibujo', puntos: [[0.804, 0.1406], [0.657, 0.1406], [0.622, 0.1517], [0.552, 0.1517], [0.509, 0.1486], [0.478, 0.1562], [0.504, 0.1702], [0.6, 0.1792], [0.6, 0.1872], [0.661, 0.2002], [0.661, 0.2092], [0.713, 0.2172], [0.717, 0.2287], [0.813, 0.2277], [0.922, 0.2232], [0.87, 0.2172], [0.852, 0.2112], [0.861, 0.2062], [0.904, 0.2032], [0.896, 0.1942], [0.861, 0.1922], [0.843, 0.1832], [0.87, 0.1752], [0.878, 0.1562]]},
        // J. y LOHR (cada uno con su largo), BAY MIST WHITE RIESLING, ARROYO SECO,
        // MONTEREY y FAMILY OWNED SINCE 1974. La letra chica de en medio (casi
        // transparente) no va.
        {tipo: 'texto', y: [0.229, 0.2533], ancho: 0.11, x: -0.511, renglones: [{g: 0.0243, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.229, 0.2533], ancho: 0.518, x: 0.148, renglones: [{g: 0.0243, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.2115, 0.2205], ancho: 0.687, x: 0.013, renglones: [{g: 0.009, largo: 1, palabras: [3, 4, 5, 8]}]},
        {tipo: 'texto', y: [0.1885, 0.195], ancho: 0.487, x: 0.022, renglones: [{g: 0.0065, largo: 1, palabras: [6, 5, 8]}]},
        {tipo: 'texto', y: [0.0795, 0.0855], ancho: 0.606, x: 0.055, renglones: [{g: 0.006, largo: 1, palabras: [6, 5, 5, 4]}]}
      ],
    },
    belle_glos: {
      name: "Belle Glos Pinot Noir", asp: 3.446, yFull: 0.773, pourable: true,
      // La de Belle Glos Pinot Noir (tanda 14), de la foto de Axel (Las Alturas;
      // la cera roja y la etiqueta son las mismas en sus viñedos). yFull, el 95 %
      // del volumen.
      p: [[0,0.6088], [0.0082,0.7754], [0.0204,0.8912], [0.051,0.9439], [0.2294,0.9719], [0.2365,0.986], [0.4047,0.9965], [0.4424,0.9649], [0.5219,0.8351], [0.5352,0.7895], [0.5474,0.7684], [0.6086,0.5684], [0.6412,0.4877], [0.6728,0.4316], [0.7401,0.3684], [0.9001,0.3614], [0.9531,0.3825], [0.9786,0.3298], [0.9888,0.2667], [0.9929,0.207], [1,0.1579]],
      // Las marcas (tanda 14, 2026-12-10), medidas en la misma foto.
      marcas: [
        // La cera roja cubre la boca y el cuello y baja hasta el hombro: su borde,
        // medido columna por columna, más bajo un poco a la izquierda del centro
        // (así cae en la foto).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.53], [0.92, 0.495], [0.85, 0.4725], [0.8, 0.4542], [0.75, 0.4399], [0.7, 0.4308], [0.6, 0.4165], [0.5, 0.4063], [0.4, 0.3982], [0.3, 0.3921], [0.2, 0.388], [0.1, 0.3839], [0, 0.3819], [-0.05, 0.3809], [-0.25, 0.3809], [-0.3, 0.3819], [-0.35, 0.3829], [-0.4, 0.3849], [-0.45, 0.388], [-0.5, 0.39], [-0.55, 0.3921], [-0.6, 0.3951], [-0.65, 0.4002], [-0.7, 0.4043], [-0.75, 0.4114], [-0.8, 0.4165], [-0.85, 0.4267], [-0.9, 0.443], [-0.95, 0.458], [-1.15, 0.49]]},
        // La etiqueta crema, de esquinas cortadas (de frente se ven las cuatro: no
        // da la vuelta), medida por su borde.
        {tipo: 'dibujo', puntos: [[-0.78, 0.3493], [-0.7, 0.349], [-0.4, 0.3452], [0, 0.3422], [0.4, 0.3452], [0.7, 0.349], [0.78, 0.3493], [0.93, 0.312], [0.93, 0.165], [0.76, 0.116], [0.7, 0.1151], [0.5, 0.112], [0, 0.114], [-0.5, 0.112], [-0.7, 0.1151], [-0.76, 0.116], [-0.93, 0.165], [-0.93, 0.312]]},
        // Belle Glos y Pinot Noir en cursiva (una barra por renglón, del alto de su
        // letra; las rúbricas grandes y el filete de dentro no van), LAS ALTURAS,
        // SANTA LUCIA HIGHLANDS y MONTEREY COUNTY. El renglón del viñedo cambia con
        // cada vino (Clark & Telephone en el inventario).
        {tipo: 'texto', y: [0.235, 0.265], ancho: 0.524, x: -0.014, renglones: [{g: 0.03, largo: 1, palabras: [5, 4]}]},
        {tipo: 'texto', y: [0.198, 0.214], ancho: 0.382, x: -0.008, renglones: [{g: 0.016, largo: 1, palabras: [5, 4]}]},
        {tipo: 'texto', y: [0.1665, 0.1735], ancho: 0.356, renglones: [{g: 0.007, largo: 1, palabras: [3, 8]}]},
        {tipo: 'texto', y: [0.1543, 0.1615], ancho: 0.384, renglones: [{g: 0.0072, largo: 1, palabras: [5, 5, 9]}]},
        {tipo: 'texto', y: [0.141, 0.1477], ancho: 0.299, renglones: [{g: 0.0067, largo: 1, palabras: [8, 6]}]}
      ],
    },
    // </tanda14>
    // <tanda15>
    triage: {
      name: "Triage Vodka", asp: 3.529, yFull: 0.7755, pourable: true,
      // La de Triage Vodka (tanda 15), de la foto de la destilería: la de 1 L, que
      // es la que hay (mismo código de barras). yFull vista en el cuello.
      p: [[0,0.3215], [0.0081,0.6438], [0.0156,0.7995], [0.0277,0.9044], [0.0487,0.9661], [0.09,0.978], [0.25,0.974], [0.49,0.985], [0.545,0.9885], [0.5781,1], [0.6092,0.959], [0.6369,0.8649], [0.6613,0.7212], [0.6863,0.493], [0.6978,0.4451], [0.7106,0.4187], [0.8986,0.3294], [0.9121,0.3298], [0.9182,0.3482], [0.9277,0.3371], [0.9351,0.3602], [0.9892,0.3503], [1,0.2625]],
      // Las marcas (tanda 15, 2026-12-30), medidas en la misma foto.
      marcas: [
        // El marco impreso de la etiqueta, en sonrisa (el papel, casi del color del
        // vidrio, sale apenas por fuera).
        {tipo: 'dibujo', puntos: [[-0.915, 0.5195], [-0.6, 0.5135], [-0.3, 0.51], [0, 0.509], [0.3, 0.5095], [0.6, 0.5125], [0.93, 0.519], [0.92, 0.141], [0.6, 0.1325], [0.3, 0.1285], [0, 0.127], [-0.3, 0.1285], [-0.6, 0.133], [-0.9, 0.1405]]},
        {tipo: 'texto', y: [0.4872, 0.4932], ancho: 0.505, x: -0.363, rot: -3.5, arco: -0.014, renglones: [{g: 0.006, largo: 1, palabras: [9, 6, 3, 3, 9]}]},
        {tipo: 'texto', y: [0.4878, 0.4938], ancho: 0.198, x: 0.706, rot: 6.7, renglones: [{g: 0.006, largo: 1, palabras: [5, 11]}]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.479], [-0.5, 0.4725], [0, 0.469], [0.5, 0.4715], [0.92, 0.4785], [0.92, 0.4773], [0.5, 0.4703], [0, 0.4678], [-0.5, 0.4713], [-0.92, 0.4778]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.319], [-0.5, 0.311], [0, 0.308], [0.5, 0.3095], [0.92, 0.318], [0.92, 0.3168], [0.5, 0.3083], [0, 0.3068], [-0.5, 0.3098], [-0.92, 0.3178]]},
        // La X naranja, dibujo GRANDE, por sus puntas; PREMIUM SELECT y VODKA encima.
        {tipo: 'dibujo', puntos: [[-0.29, 0.476], [0.03, 0.4365], [0.345, 0.476], [0.6, 0.436], [0.33, 0.388], [0.605, 0.346], [0.34, 0.3], [0.02, 0.3445], [-0.3, 0.3], [-0.575, 0.346], [-0.29, 0.39], [-0.565, 0.437]]},
        {tipo: 'texto', y: [0.427, 0.437], ancho: 0.441, x: 0.023, renglones: [{g: 0.01, largo: 1, palabras: [7, 6]}]},
        {tipo: 'texto', y: [0.349, 0.416], ancho: 0.519, x: 0.023, renglones: [{g: 0.067, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.2933, 0.2993], ancho: 0.887, x: -0.005, arco: -0.031, renglones: [{g: 0.006, largo: 1, palabras: [8, 3, 7, 2, 6, 10, 10, 5, 6]}]},
        {tipo: 'texto', y: [0.2815, 0.2875], ancho: 0.257, x: -0.636, rot: -4.8, renglones: [{g: 0.006, largo: 1, palabras: [9, 4, 6]}]},
        // La franja de color con TRIAGE, su X chica y SPIRITS, que suben hacia los lados.
        {tipo: 'dibujo', puntos: [[-0.92, 0.271], [-0.6, 0.2645], [-0.3, 0.2605], [0, 0.259], [0.3, 0.2605], [0.6, 0.264], [0.92, 0.2705], [0.92, 0.228], [0.6, 0.22], [0.3, 0.2165], [0, 0.2155], [-0.3, 0.217], [-0.6, 0.2215], [-0.92, 0.2295]]},
        {tipo: 'texto', y: [0.233, 0.2475], ancho: 0.269, x: -0.403, rot: -3.5, renglones: [{g: 0.0145, largo: 1, palabras: [6]}]},
        {tipo: 'dibujo', puntos: [[-0.03, 0.246], [0.012, 0.2425], [0.055, 0.246], [0.08, 0.2425], [0.052, 0.2378], [0.08, 0.233], [0.055, 0.229], [0.012, 0.2328], [-0.03, 0.229], [-0.055, 0.233], [-0.027, 0.2378], [-0.055, 0.2425]]},
        {tipo: 'texto', y: [0.2337, 0.2482], ancho: 0.272, x: 0.426, rot: 3.8, renglones: [{g: 0.0145, largo: 1, palabras: [7]}]},
        // El grado y 1 LITER, los tres iconos, el aviso en cuatro renglones y el código.
        {tipo: 'texto', y: [0.2, 0.209], ancho: 0.208, x: -0.695, rot: -6, renglones: [{g: 0.009, largo: 1, palabras: [3, 3, 2, 6]}]},
        {tipo: 'texto', y: [0.1948, 0.2058], ancho: 0.113, x: -0.246, rot: -0.9, renglones: [{g: 0.011, largo: 1, palabras: [1, 5]}]},
        {tipo: 'texto', y: [0.1985, 0.2115], ancho: 0.164, x: 0.708, rot: 3.8, renglones: [{g: 0.013, largo: 1, palabras: [1, 1, 1]}]},
        {tipo: 'texto', y: [0.1802, 0.1872], ancho: 0.641, x: -0.261, rot: -3.1, arco: -0.014, renglones: [{g: 0.007, largo: 1, palabras: [10, 7, 3, 9, 2, 3, 7, 8, 5, 6]}]},
        {tipo: 'texto', y: [0.17, 0.177], ancho: 0.64, x: -0.261, rot: -2.9, arco: -0.014, renglones: [{g: 0.007, largo: 1, palabras: [3, 5, 9, 9, 6, 9, 7, 2, 3, 4, 2]}]},
        {tipo: 'texto', y: [0.1598, 0.1668], ancho: 0.64, x: -0.261, rot: -2.7, arco: -0.014, renglones: [{g: 0.007, largo: 1, palabras: [5, 8, 3, 11, 2, 9, 9, 7, 4, 7]}]},
        {tipo: 'texto', y: [0.149, 0.156], ancho: 0.589, x: -0.312, rot: -3.2, arco: -0.015, renglones: [{g: 0.007, largo: 1, palabras: [2, 5, 1, 3, 2, 7, 10, 3, 3, 5, 6, 8]}]},
        {tipo: 'dibujo', puntos: [[0.465, 0.186], [0.67, 0.1875], [0.88, 0.192], [0.87, 0.155], [0.67, 0.1505], [0.465, 0.146]]},
        // La tapa negra (da la vuelta).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.9277], [-1.15, 0.9277]]}
      ],
    },
    triage_blood_orange: {
      name: "Triage Blood Orange Vodka", asp: 3.529, yFull: 0.7755, pourable: true,
      // La de Triage Blood Orange (tanda 15), 1 L, de la foto de la destilería: el
      // MISMO vidrio que `triage`, copiado literal, con su propia etiqueta.
      p: [[0,0.3215], [0.0081,0.6438], [0.0156,0.7995], [0.0277,0.9044], [0.0487,0.9661], [0.09,0.978], [0.25,0.974], [0.49,0.985], [0.545,0.9885], [0.5781,1], [0.6092,0.959], [0.6369,0.8649], [0.6613,0.7212], [0.6863,0.493], [0.6978,0.4451], [0.7106,0.4187], [0.8986,0.3294], [0.9121,0.3298], [0.9182,0.3482], [0.9277,0.3371], [0.9351,0.3602], [0.9892,0.3503], [1,0.2625]],
      // Las marcas (tanda 15, 2026-12-30), medidas en la misma foto.
      marcas: [
        // El marco impreso de la etiqueta, en sonrisa (el papel, casi del color del
        // vidrio, sale apenas por fuera).
        {tipo: 'dibujo', puntos: [[-0.915, 0.51], [-0.6, 0.504], [-0.3, 0.5005], [0, 0.4995], [0.3, 0.5], [0.6, 0.503], [0.93, 0.5095], [0.92, 0.1315], [0.6, 0.123], [0.3, 0.119], [0, 0.1175], [-0.3, 0.119], [-0.6, 0.1235], [-0.9, 0.131]]},
        {tipo: 'texto', y: [0.4778, 0.4838], ancho: 0.505, x: -0.363, rot: -3.5, arco: -0.014, renglones: [{g: 0.006, largo: 1, palabras: [9, 6, 3, 3, 9]}]},
        {tipo: 'texto', y: [0.4782, 0.4842], ancho: 0.198, x: 0.706, rot: 6.7, renglones: [{g: 0.006, largo: 1, palabras: [5, 11]}]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.4705], [-0.5, 0.464], [0, 0.4615], [0.5, 0.4635], [0.92, 0.471], [0.92, 0.4698], [0.5, 0.4623], [0, 0.4603], [-0.5, 0.4628], [-0.92, 0.4693]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.301], [-0.5, 0.2935], [0, 0.2905], [0.5, 0.292], [0.92, 0.3], [0.92, 0.2988], [0.5, 0.2908], [0, 0.2893], [-0.5, 0.2923], [-0.92, 0.2998]]},
        // La X de gajos, muy tenue en el papel, por sus puntas: el mismo dibujo que en
        // las otras (Axel: "Es muy tenue, pero está ahí"). Encima, Blood Orange en su
        // renglón, del alto de sus mayúsculas (sin la cola de la g), FLAVORED y VODKA.
        {tipo: 'dibujo', puntos: [[-0.33, 0.468], [0, 0.4275], [0.33, 0.468], [0.595, 0.425], [0.3, 0.378], [0.595, 0.332], [0.33, 0.289], [0, 0.3325], [-0.33, 0.289], [-0.6, 0.3325], [-0.3, 0.378], [-0.6, 0.425]]},
        {tipo: 'texto', y: [0.3975, 0.4415], ancho: 0.739, x: -0.005, renglones: [{g: 0.044, largo: 1, palabras: [5, 6]}]},
        {tipo: 'texto', y: [0.3683, 0.3827], ancho: 0.399, renglones: [{g: 0.0145, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.3108, 0.3563], ancho: 0.497, renglones: [{g: 0.0455, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.2802, 0.2863], ancho: 0.888, x: -0.005, arco: -0.031, renglones: [{g: 0.006, largo: 1, palabras: [8, 3, 7, 2, 6, 10, 10, 5, 6]}]},
        {tipo: 'texto', y: [0.2685, 0.2745], ancho: 0.257, x: -0.636, rot: -4.8, renglones: [{g: 0.006, largo: 1, palabras: [9, 4, 6]}]},
        // La franja de color con TRIAGE, su X chica y SPIRITS, que suben hacia los lados.
        {tipo: 'dibujo', puntos: [[-0.92, 0.2615], [-0.6, 0.255], [-0.3, 0.251], [0, 0.2495], [0.3, 0.251], [0.6, 0.2545], [0.92, 0.261], [0.92, 0.2185], [0.6, 0.2105], [0.3, 0.207], [0, 0.206], [-0.3, 0.2075], [-0.6, 0.212], [-0.92, 0.22]]},
        {tipo: 'texto', y: [0.2235, 0.238], ancho: 0.269, x: -0.403, rot: -3.5, renglones: [{g: 0.0145, largo: 1, palabras: [6]}]},
        {tipo: 'dibujo', puntos: [[-0.03, 0.2365], [0.012, 0.233], [0.055, 0.2365], [0.08, 0.233], [0.052, 0.2283], [0.08, 0.2235], [0.055, 0.2195], [0.012, 0.2233], [-0.03, 0.2195], [-0.055, 0.2235], [-0.027, 0.2283], [-0.055, 0.233]]},
        {tipo: 'texto', y: [0.2242, 0.2387], ancho: 0.272, x: 0.426, rot: 3.8, renglones: [{g: 0.0145, largo: 1, palabras: [7]}]},
        // El grado y 1 LITER, los tres iconos, el aviso en cuatro renglones y el código.
        {tipo: 'texto', y: [0.1905, 0.1995], ancho: 0.208, x: -0.695, rot: -6, renglones: [{g: 0.009, largo: 1, palabras: [3, 3, 2, 6]}]},
        {tipo: 'texto', y: [0.1852, 0.1963], ancho: 0.113, x: -0.246, rot: -0.9, renglones: [{g: 0.011, largo: 1, palabras: [1, 5]}]},
        {tipo: 'texto', y: [0.189, 0.202], ancho: 0.164, x: 0.708, rot: 3.8, renglones: [{g: 0.013, largo: 1, palabras: [1, 1, 1]}]},
        {tipo: 'texto', y: [0.1707, 0.1777], ancho: 0.64, x: -0.261, rot: -3.1, arco: -0.014, renglones: [{g: 0.007, largo: 1, palabras: [10, 7, 3, 9, 2, 3, 7, 8, 5, 6]}]},
        {tipo: 'texto', y: [0.1605, 0.1675], ancho: 0.64, x: -0.261, rot: -2.9, arco: -0.014, renglones: [{g: 0.007, largo: 1, palabras: [3, 5, 9, 9, 6, 9, 7, 2, 3, 4, 2]}]},
        {tipo: 'texto', y: [0.1502, 0.1573], ancho: 0.64, x: -0.261, rot: -2.7, arco: -0.014, renglones: [{g: 0.007, largo: 1, palabras: [5, 8, 3, 11, 2, 9, 9, 7, 4, 7]}]},
        {tipo: 'texto', y: [0.1395, 0.1465], ancho: 0.589, x: -0.312, rot: -3.2, arco: -0.015, renglones: [{g: 0.007, largo: 1, palabras: [2, 5, 1, 3, 2, 7, 10, 3, 3, 5, 6, 8]}]},
        {tipo: 'dibujo', puntos: [[0.465, 0.1765], [0.67, 0.178], [0.88, 0.1825], [0.87, 0.1455], [0.67, 0.141], [0.465, 0.1365]]},
        // La tapa negra (da la vuelta).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.9277], [-1.15, 0.9277]]}
      ],
    },
    triage_vanilla: {
      name: "Triage Vanilla Vodka", asp: 3.529, yFull: 0.7755, pourable: true,
      // La de Triage Vanilla (tanda 15), 1 L, de la foto de la destilería: el MISMO
      // vidrio que `triage`, copiado literal. La etiqueta plana de su web, más
      // nueva, lleva FLAVORED entre Vanilla y VODKA; la de la botella, no.
      p: [[0,0.3215], [0.0081,0.6438], [0.0156,0.7995], [0.0277,0.9044], [0.0487,0.9661], [0.09,0.978], [0.25,0.974], [0.49,0.985], [0.545,0.9885], [0.5781,1], [0.6092,0.959], [0.6369,0.8649], [0.6613,0.7212], [0.6863,0.493], [0.6978,0.4451], [0.7106,0.4187], [0.8986,0.3294], [0.9121,0.3298], [0.9182,0.3482], [0.9277,0.3371], [0.9351,0.3602], [0.9892,0.3503], [1,0.2625]],
      // Las marcas (tanda 15, 2026-12-30), medidas en la misma foto.
      marcas: [
        // El marco impreso de la etiqueta (en la foto va 0.02 a la izquierda: la botella
        // está un poco girada) y sus dos rayas finas.
        {tipo: 'dibujo', puntos: [[-0.945, 0.511], [-0.6, 0.503], [-0.3, 0.4985], [0, 0.4975], [0.3, 0.4985], [0.6, 0.501], [0.91, 0.5065], [0.9, 0.129], [0.6, 0.1215], [0.3, 0.1175], [0, 0.1165], [-0.3, 0.118], [-0.6, 0.1225], [-0.945, 0.1325]]},
        {tipo: 'texto', y: [0.479, 0.485], ancho: 0.493, x: -0.421, rot: -4.6, arco: -0.015, renglones: [{g: 0.006, largo: 1, palabras: [9, 6, 3, 3, 9]}]},
        {tipo: 'texto', y: [0.4782, 0.4842], ancho: 0.218, x: 0.66, rot: 6.1, renglones: [{g: 0.006, largo: 1, palabras: [5, 11]}]},
        {tipo: 'dibujo', puntos: [[-0.94, 0.471], [-0.5, 0.461], [0, 0.458], [0.5, 0.4605], [0.91, 0.467], [0.91, 0.4658], [0.5, 0.4593], [0, 0.4568], [-0.5, 0.4598], [-0.94, 0.4698]]},
        {tipo: 'dibujo', puntos: [[-0.94, 0.307], [-0.5, 0.2975], [0, 0.2945], [0.5, 0.2965], [0.9, 0.3035], [0.9, 0.3023], [0.5, 0.2953], [0, 0.2933], [-0.5, 0.2963], [-0.94, 0.3058]]},
        // La X, dibujo GRANDE, por sus puntas; Vanilla en su renglón, del alto de sus
        // mayúsculas, con las dos flores CALCADAS a los lados, y VODKA.
        {tipo: 'dibujo', puntos: [[-0.385, 0.471], [-0.045, 0.4225], [0.3, 0.47], [0.575, 0.426], [0.265, 0.3795], [0.565, 0.331], [0.28, 0.2845], [-0.05, 0.328], [-0.39, 0.286], [-0.66, 0.334], [-0.36, 0.382], [-0.65, 0.43]]},
        {tipo: 'texto', y: [0.3875, 0.4345], ancho: 0.462, x: -0.018, renglones: [{g: 0.047, largo: 1, palabras: [7]}]},
        {tipo: 'dibujo', puntos: [[-0.785, 0.4015], [-0.735, 0.4], [-0.705, 0.4045], [-0.685, 0.4125], [-0.655, 0.416], [-0.62, 0.4145], [-0.595, 0.4065], [-0.56, 0.408], [-0.515, 0.406], [-0.475, 0.405], [-0.51, 0.4015], [-0.555, 0.4], [-0.595, 0.396], [-0.625, 0.3935], [-0.655, 0.3855], [-0.69, 0.3885], [-0.715, 0.394], [-0.76, 0.396]]},
        {tipo: 'dibujo', puntos: [[0.41, 0.411], [0.455, 0.4085], [0.5, 0.406], [0.53, 0.409], [0.555, 0.415], [0.59, 0.41], [0.645, 0.4105], [0.665, 0.407], [0.64, 0.401], [0.735, 0.3985], [0.68, 0.394], [0.7, 0.386], [0.655, 0.3895], [0.61, 0.393], [0.58, 0.3865], [0.545, 0.3925], [0.51, 0.3855], [0.47, 0.386], [0.49, 0.393], [0.435, 0.4005], [0.455, 0.404]]},
        {tipo: 'texto', y: [0.3297, 0.3742], ancho: 0.491, x: -0.046, renglones: [{g: 0.0445, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.2827, 0.2887], ancho: 0.895, x: -0.028, rot: -1.3, arco: -0.034, renglones: [{g: 0.006, largo: 1, palabras: [8, 3, 7, 2, 6, 10, 10, 5, 6]}]},
        {tipo: 'texto', y: [0.2715, 0.2775], ancho: 0.488, x: -0.436, rot: -5.5, arco: -0.015, renglones: [{g: 0.006, largo: 1, palabras: [5, 4, 10, 7, 7]}]},
        // La franja con TRIAGE, su X chica y SPIRITS; el grado, los tres iconos, el aviso y el código.
        {tipo: 'dibujo', puntos: [[-0.945, 0.263], [-0.6, 0.2545], [-0.3, 0.25], [0, 0.249], [0.3, 0.2505], [0.6, 0.2545], [0.905, 0.2595], [0.905, 0.216], [0.6, 0.2095], [0.3, 0.2065], [0, 0.206], [-0.3, 0.2075], [-0.6, 0.2125], [-0.945, 0.221]]},
        {tipo: 'texto', y: [0.2235, 0.238], ancho: 0.257, x: -0.477, rot: -4.4, renglones: [{g: 0.0145, largo: 1, palabras: [6]}]},
        {tipo: 'dibujo', puntos: [[-0.1125, 0.2357], [-0.07, 0.2322], [-0.0275, 0.2357], [-0.0025, 0.2322], [-0.0305, 0.2275], [-0.0025, 0.2227], [-0.0275, 0.2187], [-0.07, 0.2225], [-0.1125, 0.2187], [-0.1375, 0.2227], [-0.1095, 0.2275], [-0.1375, 0.2322]]},
        {tipo: 'texto', y: [0.2228, 0.2373], ancho: 0.282, x: 0.354, rot: 3.7, renglones: [{g: 0.0145, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.1918, 0.2008], ancho: 0.185, x: -0.738, rot: -7.3, renglones: [{g: 0.009, largo: 1, palabras: [3, 3, 2, 6]}]},
        {tipo: 'texto', y: [0.1847, 0.1958], ancho: 0.113, x: -0.318, rot: -0.9, renglones: [{g: 0.011, largo: 1, palabras: [1, 5]}]},
        {tipo: 'texto', y: [0.189, 0.202], ancho: 0.174, x: 0.646, rot: 3.6, renglones: [{g: 0.013, largo: 1, palabras: [1, 1, 1]}]},
        {tipo: 'texto', y: [0.1705, 0.1775], ancho: 0.615, x: -0.318, rot: -4, arco: -0.012, renglones: [{g: 0.007, largo: 1, palabras: [10, 7, 3, 9, 2, 3, 7, 8, 5, 6]}]},
        {tipo: 'texto', y: [0.1608, 0.1678], ancho: 0.615, x: -0.318, rot: -4.2, arco: -0.012, renglones: [{g: 0.007, largo: 1, palabras: [3, 5, 9, 9, 6, 9, 7, 2, 3, 4, 2]}]},
        {tipo: 'texto', y: [0.1502, 0.1573], ancho: 0.614, x: -0.317, rot: -4.2, arco: -0.012, renglones: [{g: 0.007, largo: 1, palabras: [5, 8, 3, 11, 2, 9, 9, 7, 4, 7]}]},
        {tipo: 'texto', y: [0.1397, 0.1467], ancho: 0.558, x: -0.374, rot: -4.6, arco: -0.013, renglones: [{g: 0.007, largo: 1, palabras: [2, 5, 1, 3, 2, 7, 10, 3, 3, 5, 6, 8]}]},
        {tipo: 'dibujo', puntos: [[0.385, 0.1755], [0.6, 0.1785], [0.835, 0.182], [0.83, 0.141], [0.6, 0.138], [0.385, 0.134]]},
        // La tapa negra (da la vuelta).
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.9277], [-1.15, 0.9277]]}
      ],
    },
    nino_ardevi: {
      name: "Nino Ardevi Prosecco", asp: 3.399, yFull: 0.643, pourable: true,
      // La de Nino Ardevi Prosecco Extra Dry (tanda 15), de la foto del
      // importador, 750 ml. yFull vista: la línea del vino, bajo la cinta negra.
      p: [[0,0.4441], [0.0091,0.8107], [0.0147,0.882], [0.023,0.9051], [0.0517,0.9328], [0.1075,0.9518], [0.1913,0.9732], [0.2472,0.9898], [0.3031,1], [0.331,1], [0.3589,0.985], [0.3869,0.9613], [0.4148,0.9233], [0.4427,0.8735], [0.4707,0.8141], [0.4986,0.7406], [0.5265,0.6694], [0.5545,0.5981], [0.5824,0.5293], [0.6103,0.4581], [0.6383,0.4035], [0.6662,0.3608], [0.6941,0.3252], [0.7158,0.2993], [0.8101,0.3039], [0.8541,0.3264], [0.8715,0.41], [0.9239,0.4005], [0.9539,0.3764], [0.977,0.3271], [0.9902,0.2732], [1,0.1279]],
      // Las marcas (tanda 15, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta azul da la vuelta, con sus bordes rasgados CALCADOS.
        {tipo: 'dibujo', puntos: [[-1.15, 0.3038], [-1.002, 0.3038], [-0.935, 0.3024], [-0.907, 0.3052], [-0.826, 0.3052], [-0.783, 0.3038], [-0.707, 0.3073], [-0.646, 0.3066], [-0.627, 0.3115], [-0.546, 0.3115], [-0.489, 0.3094], [-0.46, 0.3122], [-0.394, 0.3135], [-0.332, 0.3122], [-0.071, 0.3128], [-0.052, 0.3115], [0.005, 0.3135], [0.038, 0.3108], [0.09, 0.3128], [0.152, 0.3128], [0.199, 0.3108], [0.237, 0.3135], [0.271, 0.3122], [0.337, 0.3135], [0.394, 0.3101], [0.484, 0.3115], [0.631, 0.3108], [0.655, 0.3087], [0.717, 0.3087], [0.741, 0.3059], [1.006, 0.3059], [1.15, 0.3059], [1.15, 0.0817], [0.949, 0.0817], [0.812, 0.0817], [0.779, 0.0831], [0.76, 0.0817], [0.703, 0.0824], [0.674, 0.0796], [0.627, 0.0803], [0.603, 0.0782], [0.541, 0.0796], [0.527, 0.0782], [0.408, 0.0782], [0.375, 0.0796], [0.328, 0.0768], [0.266, 0.0782], [0.223, 0.0768], [0.19, 0.0796], [0.147, 0.0775], [0.081, 0.0775], [0.038, 0.0796], [0.005, 0.0768], [-0.052, 0.0789], [-0.133, 0.0768], [-0.157, 0.0782], [-0.337, 0.0782], [-0.37, 0.0768], [-0.451, 0.0782], [-0.475, 0.081], [-0.508, 0.081], [-0.527, 0.0789], [-0.603, 0.0789], [-0.631, 0.0824], [-0.684, 0.081], [-0.703, 0.0824], [-0.736, 0.0817], [-0.75, 0.0838], [-0.802, 0.0824], [-0.935, 0.0831], [-1.15, 0.0831]]},
        // PROSECCO; la placa negra con su filete y NINO ARDEVI: la N y la A, grandes,
        // cada una aparte con su ancho medido.
        {tipo: 'texto', y: [0.2497, 0.2742], ancho: 0.569, x: 0.01, arco: 0.012, renglones: [{g: 0.0245, largo: 1, palabras: [8]}]},
        {tipo: 'dibujo', puntos: [[-0.83, 0.2135], [-0.4, 0.2158], [0, 0.2168], [0.45, 0.2158], [0.895, 0.2135], [0.885, 0.1725], [-0.825, 0.1725]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.21], [-0.4, 0.2122], [0, 0.213], [0.45, 0.2122], [0.865, 0.21], [0.86, 0.1765], [-0.795, 0.1765]]},
        {tipo: 'texto', y: [0.182, 0.205], ancho: 0.074, x: -0.706, renglones: [{g: 0.023, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.1823, 0.2013], ancho: 0.205, x: -0.396, renglones: [{g: 0.019, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.1822, 0.2068], ancho: 0.085, x: -0.018, renglones: [{g: 0.0245, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.1823, 0.2013], ancho: 0.37, x: 0.473, renglones: [{g: 0.019, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.129, 0.1375], ancho: 0.589, x: 0.01, renglones: [{g: 0.0085, largo: 1, palabras: [13, 2, 7, 11]}]},
        {tipo: 'texto', y: [0.0958, 0.1013], ancho: 0.284, x: 0.011, renglones: [{g: 0.0055, largo: 1, palabras: [8, 2, 6]}]},
        // La cinta negra del cuello, redonda arriba y abajo, con su cuadro y la A.
        {tipo: 'dibujo', puntos: [[-1.15, 0.789], [-0.19, 0.789], [-0.1, 0.7985], [0, 0.802], [0.1, 0.799], [0.23, 0.7895], [1.15, 0.7895], [1.15, 0.725], [0.23, 0.725], [0.12, 0.7145], [0.01, 0.7115], [-0.1, 0.7145], [-0.2, 0.725], [-1.15, 0.725]]},
        {tipo: 'dibujo', puntos: [[-0.165, 0.778], [0.205, 0.778], [0.205, 0.735], [-0.165, 0.735]]},
        {tipo: 'texto', y: [0.7442, 0.7687], ancho: 0.441, x: 0.075, renglones: [{g: 0.0245, largo: 1, justo: true, palabras: [1]}]},
        // La cápsula dorada, hasta la cinta, y la línea de puntos por donde se rasga.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.7895], [-1.15, 0.7895]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8675], [1.15, 0.8675], [1.15, 0.8635], [-1.15, 0.8635]]}
      ],
    },
    phillips: {
      name: "Phillips Triple Sec", asp: 3.555, yFull: 0.754, pourable: true,
      // La de Phillips Triple Sec de 1 L (tanda 15), la de tapa negra y etiqueta
      // naranja (Axel: "Tapa negra"; con el mismo codigo hay otra botella, de
      // tapa dorada y cinta verde), de la foto de una tienda. El nivel lo tapa la etiqueta del
      // cuello: yFull, el 95 % del volumen.
      p: [[0,0.3017], [0.0059,0.615], [0.0138,0.802], [0.0191,0.868], [0.0257,0.9118], [0.0415,0.9563], [0.06,0.965], [0.105,0.958], [0.2,0.967], [0.35,0.984], [0.47,0.999], [0.5738,1], [0.6014,0.9624], [0.6265,0.8851], [0.6535,0.7339], [0.6812,0.5123], [0.6983,0.4424], [0.7154,0.4218], [0.8867,0.3491], [0.9117,0.3468], [0.9387,0.3723], [0.9895,0.3532], [0.9934,0.3369], [1,0.2586]],
      // Las marcas (tanda 15, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta naranja da la vuelta: su borde de fuera, de hombros y cúpula, y el
        // filete crema de dentro, los dos medidos columna por columna.
        {tipo: 'dibujo', puntos: [[-1.15, 0.5], [-0.98, 0.501], [-0.91, 0.5115], [-0.71, 0.5115], [-0.6, 0.5165], [-0.4, 0.5285], [-0.2, 0.537], [0, 0.54], [0.2, 0.537], [0.4, 0.5285], [0.6, 0.5165], [0.7, 0.512], [0.93, 0.512], [1, 0.503], [1.15, 0.502], [1.15, 0.225], [0.98, 0.226], [0.8, 0.2095], [0.6, 0.1975], [0.4, 0.1885], [0.2, 0.1835], [0, 0.182], [-0.2, 0.184], [-0.4, 0.1895], [-0.6, 0.1985], [-0.8, 0.2115], [-0.96, 0.2265], [-1.15, 0.2275]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.489], [-0.98, 0.49], [-0.9, 0.501], [-0.7, 0.501], [-0.6, 0.506], [-0.4, 0.519], [-0.2, 0.5275], [0, 0.531], [0.2, 0.5275], [0.4, 0.5185], [0.6, 0.506], [0.7, 0.502], [0.92, 0.502], [1, 0.492], [1.15, 0.491], [1.15, 0.2375], [0.98, 0.2385], [0.8, 0.2205], [0.6, 0.208], [0.4, 0.1985], [0.2, 0.193], [0, 0.191], [-0.2, 0.193], [-0.4, 0.199], [-0.6, 0.2085], [-0.8, 0.2215], [-0.96, 0.2385], [-1.15, 0.2395]]},
        {tipo: 'texto', y: [0.459, 0.495], ancho: 0.475, x: 0.025, rot: -3, renglones: [{g: 0.036, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.4448, 0.4532], ancho: 0.18, x: 0.015, renglones: [{g: 0.0085, largo: 1, palabras: [3, 4]}]},
        {tipo: 'texto', y: [0.4138, 0.4348], ancho: 0.382, x: 0.01, rot: 6.1, renglones: [{g: 0.021, largo: 1, palabras: [8]}]},
        // La franja roja, que sube a la derecha, con TRIPLE SEC: la T y la S, grandes,
        // aparte; debajo Liqueur y los tres renglones verdes.
        {tipo: 'dibujo', puntos: [[-1.15, 0.382], [1.15, 0.42], [1.15, 0.3185], [-1.15, 0.28]]},
        {tipo: 'texto', y: [0.3093, 0.3743], ancho: 0.081, x: -0.732, renglones: [{g: 0.065, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3262, 0.3753], ancho: 0.406, x: -0.203, rot: 5.8, renglones: [{g: 0.049, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.332, 0.398], ancho: 0.074, x: 0.393, renglones: [{g: 0.066, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3442, 0.3922], ancho: 0.162, x: 0.689, rot: 5.7, renglones: [{g: 0.048, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.3083, 0.3207], ancho: 0.27, x: 0.005, rot: 6.1, renglones: [{g: 0.0125, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.271, 0.282], ancho: 0.382, x: -0.402, rot: 6.5, renglones: [{g: 0.011, largo: 1, palabras: [8, 7]}]},
        {tipo: 'texto', y: [0.2527, 0.2637], ancho: 0.259, x: -0.347, rot: 6.8, renglones: [{g: 0.011, largo: 1, palabras: [3, 7]}]},
        {tipo: 'texto', y: [0.2397, 0.2507], ancho: 0.18, x: -0.345, rot: 7.5, renglones: [{g: 0.011, largo: 1, palabras: [7]}]},
        // Las naranjas con sus hojas, dibujo GRANDE, por su contorno.
        {tipo: 'dibujo', puntos: [[-0.015, 0.2705], [0.1, 0.273], [0.13, 0.29], [0.2, 0.305], [0.3, 0.3115], [0.36, 0.311], [0.43, 0.319], [0.54, 0.3225], [0.66, 0.318], [0.75, 0.307], [0.785, 0.292], [0.765, 0.2795], [0.79, 0.284], [0.87, 0.278], [0.885, 0.2725], [0.8, 0.262], [0.71, 0.2625], [0.7, 0.25], [0.66, 0.2425], [0.55, 0.2365], [0.4, 0.2385], [0.28, 0.2445], [0.2, 0.2435], [0.13, 0.2475], [0.1, 0.2425], [-0.01, 0.2405], [0.02, 0.2535], [0, 0.262]]},
        // Lo tenue también va: las dos filigranas de los lados, la de abajo y las rayas
        // de puntos de la franja roja.
        {tipo: 'dibujo', puntos: [[-0.83, 0.483], [-0.77, 0.4895], [-0.72, 0.483], [-0.67, 0.492], [-0.6, 0.4955], [-0.555, 0.488], [-0.6, 0.48], [-0.68, 0.476], [-0.64, 0.465], [-0.62, 0.452], [-0.66, 0.446], [-0.6, 0.437], [-0.565, 0.425], [-0.6, 0.416], [-0.56, 0.4], [-0.6, 0.392], [-0.75, 0.396], [-0.86, 0.405], [-0.875, 0.42], [-0.82, 0.43], [-0.87, 0.44], [-0.82, 0.448], [-0.72, 0.447], [-0.8, 0.46], [-0.86, 0.47]]},
        {tipo: 'dibujo', puntos: [[0.62, 0.488], [0.66, 0.4945], [0.73, 0.491], [0.8, 0.486], [0.87, 0.489], [0.925, 0.48], [0.88, 0.468], [0.9, 0.462], [0.84, 0.452], [0.92, 0.441], [0.88, 0.425], [0.78, 0.425], [0.69, 0.42], [0.64, 0.43], [0.7, 0.44], [0.73, 0.449], [0.665, 0.46], [0.71, 0.474], [0.68, 0.481]]},
        {tipo: 'dibujo', puntos: [[-0.7, 0.229], [-0.69, 0.239], [-0.62, 0.238], [-0.55, 0.23], [-0.25, 0.226], [-0.1, 0.239], [0, 0.236], [0.1, 0.239], [0.27, 0.226], [0.55, 0.226], [0.65, 0.235], [0.73, 0.24], [0.78, 0.233], [0.72, 0.222], [0.6, 0.215], [0.33, 0.213], [0.25, 0.2035], [0.1, 0.208], [0, 0.2045], [-0.2, 0.2035], [-0.3, 0.214], [-0.55, 0.217]]},
        {tipo: 'dibujo', puntos: [[-0.6, 0.3775], [-0.15, 0.3865], [0.3, 0.3955], [0.3, 0.3943], [-0.15, 0.3853], [-0.6, 0.3763]]},
        {tipo: 'dibujo', puntos: [[0.5, 0.4], [0.735, 0.4045], [0.97, 0.409], [0.97, 0.4078], [0.735, 0.4033], [0.5, 0.3988]]},
        {tipo: 'dibujo', puntos: [[-0.88, 0.2905], [-0.61, 0.2963], [-0.34, 0.302], [-0.34, 0.3008], [-0.61, 0.2951], [-0.88, 0.2893]]},
        {tipo: 'dibujo', puntos: [[0.68, 0.324], [0.825, 0.3267], [0.97, 0.3295], [0.97, 0.3283], [0.825, 0.3255], [0.68, 0.3228]]},
        // La banda de abajo, negra entre dos franjas naranjas: el grado, Five Generations
        // of Quality sobre ENJOY IN MODERATION y la graduación.
        {tipo: 'dibujo', puntos: [[-1.15, 0.1705], [1.15, 0.1705], [1.15, 0.1115], [-1.15, 0.1115]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.161], [1.15, 0.161], [1.15, 0.12], [-1.15, 0.12]]},
        {tipo: 'texto', y: [0.136, 0.154], ancho: 0.057, x: -0.88, renglones: [{g: 0.018, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.1268, 0.1323], ancho: 0.094, x: -0.876, renglones: [{g: 0.0055, largo: 1, palabras: [3, 3]}]},
        {tipo: 'texto', y: [0.1427, 0.1522], ancho: 0.593, x: 0.031, renglones: [{g: 0.0095, largo: 1, palabras: [4, 11, 2, 7]}]},
        {tipo: 'texto', y: [0.127, 0.133], ancho: 0.602, x: 0.018, renglones: [{g: 0.006, largo: 1, palabras: [5, 2, 10]}]},
        {tipo: 'texto', y: [0.1372, 0.1547], ancho: 0.073, x: 0.916, renglones: [{g: 0.0175, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.1273, 0.1328], ancho: 0.063, x: 0.918, renglones: [{g: 0.0055, largo: 1, palabras: [5]}]},
        // La etiqueta del cuello repite lo mismo en chico: la franja roja sube y corta la
        // T y la C con el canto; abajo, la franja con TRIPLE SEC.
        {tipo: 'dibujo', puntos: [[-1.15, 0.913], [1.15, 0.913], [1.15, 0.725], [-1.15, 0.725]]},
        {tipo: 'texto', y: [0.8675, 0.8895], ancho: 0.769, x: -0.014, rot: -3.8, renglones: [{g: 0.022, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.863, 0.868], ancho: 0.289, x: -0.035, renglones: [{g: 0.005, largo: 1, palabras: [3, 4]}]},
        {tipo: 'texto', y: [0.844, 0.856], ancho: 0.718, x: -0.049, rot: 7.1, renglones: [{g: 0.012, largo: 1, palabras: [8]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8147], [1.15, 0.8553], [1.15, 0.7987], [-1.15, 0.7589]]},
        {tipo: 'texto', y: [0.7855, 0.8195], ancho: 0.101, x: -0.972, renglones: [{g: 0.034, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.795, 0.818], ancho: 0.545, x: -0.303, rot: 7, renglones: [{g: 0.023, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.7955, 0.83], ancho: 0.129, x: 0.508, renglones: [{g: 0.0345, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.804, 0.8275], ancho: 0.197, x: 0.862, rot: 7, renglones: [{g: 0.0235, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.7847, 0.7907], ancho: 0.363, x: -0.046, rot: 8.1, renglones: [{g: 0.006, largo: 1, palabras: [7]}]},
        {tipo: 'dibujo', puntos: [[-0.19, 0.7625], [-0.13, 0.771], [-0.02, 0.766], [0.08, 0.7725], [0.16, 0.7705], [0.175, 0.763], [0.08, 0.768], [0, 0.76], [-0.1, 0.7555], [-0.17, 0.757]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.747], [1.15, 0.747], [1.15, 0.725], [-1.15, 0.725]]},
        {tipo: 'texto', y: [0.7333, 0.7398], ancho: 0.985, renglones: [{g: 0.0065, largo: 1, palabras: [2, 6, 3, 2, 2]}]},
        // La tapa negra.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.929], [-1.15, 0.929]]}
      ],
    },
    // </tanda15>
    // <tanda16>
    canyon_oaks_cabernet: {
      name: "Canyon Oaks Cabernet 1.5 L", asp: 3.237, yFull: 0.785, pourable: true,
      // La de Canyon Oaks Cabernet Sauvignon de 1.5 L (tanda 16), de la foto de
      // Total Wine. yFull vista en la del Chardonnay, que es de vidrio claro.
      p: [[0,0.1365], [0.0033,0.5842], [0.0099,0.8358], [0.0224,0.9211], [0.0422,0.9722], [0.0685,1], [0.5,1], [0.5679,0.9929], [0.5995,0.9561], [0.6265,0.8997], [0.6719,0.7301], [0.697,0.591], [0.7207,0.4231], [0.7437,0.335], [0.8083,0.2859], [0.9124,0.2899], [0.9216,0.2774], [0.9321,0.2935], [0.9855,0.2806], [0.9947,0.2433], [1,0.1145]],
      // Las marcas (tanda 16, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca, que no llega a los cantos.
        {tipo: 'dibujo', puntos: [[-0.945, 0.547], [-0.5, 0.549], [0, 0.5505], [0.5, 0.55], [0.945, 0.549], [0.95, 0.293], [0.6, 0.289], [0.2, 0.287], [0, 0.2865], [-0.3, 0.287], [-0.7, 0.289], [-0.94, 0.2905]]},
        // El grabado con su marco: las dos arboledas, el cerro y los surcos.
        {tipo: 'dibujo', puntos: [[-0.365, 0.5085], [0.375, 0.5105], [0.375, 0.4285], [-0.365, 0.4275]]},
        {tipo: 'dibujo', puntos: [[-0.325, 0.5045], [0.335, 0.505], [0.34, 0.435], [-0.32, 0.434]]},
        {tipo: 'dibujo', puntos: [[0.17, 0.481], [0.2, 0.491], [0.25, 0.494], [0.29, 0.489], [0.33, 0.48], [0.335, 0.463], [0.3, 0.461], [0.22, 0.4615], [0.16, 0.467]]},
        {tipo: 'dibujo', puntos: [[-0.32, 0.47], [-0.24, 0.4715], [-0.2, 0.472], [-0.13, 0.478], [-0.05, 0.478], [0, 0.472], [0.01, 0.465], [-0.1, 0.461], [-0.2, 0.457], [-0.31, 0.457]]},
        {tipo: 'dibujo', puntos: [[-0.32, 0.484], [-0.15, 0.493], [0.02, 0.4925], [0.17, 0.488], [0.17, 0.4868], [0.02, 0.4913], [-0.15, 0.4918], [-0.32, 0.4828]]},
        {tipo: 'dibujo', puntos: [[0.13, 0.4585], [-0.31, 0.4445], [-0.31, 0.4433], [0.13, 0.4573]]},
        {tipo: 'dibujo', puntos: [[0.17, 0.458], [-0.12, 0.4365], [-0.12, 0.4353], [0.17, 0.4568]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.4575], [0.1, 0.4365], [0.1, 0.4353], [0.2, 0.4563]]},
        {tipo: 'dibujo', puntos: [[0.24, 0.458], [0.265, 0.4365], [0.265, 0.4353], [0.24, 0.4568]]},
        {tipo: 'dibujo', puntos: [[0.28, 0.459], [0.335, 0.4395], [0.335, 0.4383], [0.28, 0.4578]]},
        // CANYON OAKS: la C y la O, grandes, aparte; la raya, la uva y CALIFORNIA.
        {tipo: 'texto', y: [0.395, 0.4164], ancho: 0.055, x: -0.53, renglones: [{g: 0.0215, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3953, 0.4118], ancho: 0.287, x: -0.168, renglones: [{g: 0.0165, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.395, 0.4164], ancho: 0.073, x: 0.268, renglones: [{g: 0.0215, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3955, 0.4119], ancho: 0.125, x: 0.48, renglones: [{g: 0.0165, largo: 1, palabras: [3]}]},
        {tipo: 'dibujo', puntos: [[-0.165, 0.3785], [0, 0.3782], [0.185, 0.379], [0.185, 0.3778], [0, 0.377], [-0.165, 0.3773]]},
        {tipo: 'texto', y: [0.3518, 0.3596], ancho: 0.495, x: 0.01, rot: 0.5, renglones: [{g: 0.0078, largo: 1, palabras: [8, 9]}]},
        {tipo: 'texto', y: [0.3382, 0.3443], ancho: 0.22, x: 0.015, renglones: [{g: 0.006, largo: 1, palabras: [10]}]},
        // El grado, de lado, en el canto izquierdo.
        {tipo: 'texto', y: [0.3433, 0.3457], ancho: 0.21, x: -0.912, rot: 90, renglones: [{g: 0.0024, largo: 1, palabras: [3, 5, 2, 3]}]},
        // La cápsula con su raya y el anillo de rayitas.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8145], [-1.15, 0.8145]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8315], [0, 0.835], [1.15, 0.8315], [1.15, 0.8303], [0, 0.8338], [-1.15, 0.8303]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9625], [1.15, 0.9625], [1.15, 0.946], [-1.15, 0.946]]}
      ],
    },
    canyon_oaks_chardonnay: {
      name: "Canyon Oaks Chardonnay 1.5 L", asp: 3.237, yFull: 0.785, pourable: true,
      // La del Chardonnay de 1.5 L (tanda 16): el MISMO vidrio que
      // `canyon_oaks_cabernet`, copiado literal, con su etiqueta de su foto.
      p: [[0,0.1365], [0.0033,0.5842], [0.0099,0.8358], [0.0224,0.9211], [0.0422,0.9722], [0.0685,1], [0.5,1], [0.5679,0.9929], [0.5995,0.9561], [0.6265,0.8997], [0.6719,0.7301], [0.697,0.591], [0.7207,0.4231], [0.7437,0.335], [0.8083,0.2859], [0.9124,0.2899], [0.9216,0.2774], [0.9321,0.2935], [0.9855,0.2806], [0.9947,0.2433], [1,0.1145]],
      // Las marcas (tanda 16, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca, que no llega a los cantos.
        {tipo: 'dibujo', puntos: [[-0.955, 0.5425], [-0.4, 0.544], [0, 0.5455], [0.5, 0.5455], [0.935, 0.544], [0.935, 0.287], [0.5, 0.284], [0, 0.2825], [-0.4, 0.2835], [-0.955, 0.2865]]},
        // El grabado con su marco: las dos arboledas, el cerro y los surcos.
        {tipo: 'dibujo', puntos: [[-0.4, 0.504], [0.34, 0.506], [0.34, 0.424], [-0.4, 0.423]]},
        {tipo: 'dibujo', puntos: [[-0.36, 0.5], [0.3, 0.5005], [0.305, 0.4305], [-0.355, 0.4295]]},
        {tipo: 'dibujo', puntos: [[0.135, 0.4765], [0.165, 0.4865], [0.215, 0.4895], [0.255, 0.4845], [0.295, 0.4755], [0.3, 0.4585], [0.265, 0.4565], [0.185, 0.457], [0.125, 0.4625]]},
        {tipo: 'dibujo', puntos: [[-0.355, 0.4655], [-0.275, 0.467], [-0.235, 0.4675], [-0.165, 0.4735], [-0.085, 0.4735], [-0.035, 0.4675], [-0.025, 0.4605], [-0.135, 0.4565], [-0.235, 0.4525], [-0.345, 0.4525]]},
        {tipo: 'dibujo', puntos: [[-0.355, 0.4795], [-0.185, 0.4885], [-0.015, 0.488], [0.135, 0.4835], [0.135, 0.4823], [-0.015, 0.4868], [-0.185, 0.4873], [-0.355, 0.4783]]},
        {tipo: 'dibujo', puntos: [[0.095, 0.454], [-0.345, 0.44], [-0.345, 0.4388], [0.095, 0.4528]]},
        {tipo: 'dibujo', puntos: [[0.135, 0.4535], [-0.155, 0.432], [-0.155, 0.4308], [0.135, 0.4523]]},
        {tipo: 'dibujo', puntos: [[0.165, 0.453], [0.065, 0.432], [0.065, 0.4308], [0.165, 0.4518]]},
        {tipo: 'dibujo', puntos: [[0.205, 0.4535], [0.23, 0.432], [0.23, 0.4308], [0.205, 0.4523]]},
        {tipo: 'dibujo', puntos: [[0.245, 0.4545], [0.3, 0.435], [0.3, 0.4338], [0.245, 0.4533]]},
        // CANYON OAKS: la C y la O, grandes, aparte; la raya, la uva y CALIFORNIA.
        {tipo: 'texto', y: [0.3904, 0.4118], ancho: 0.055, x: -0.57, renglones: [{g: 0.0215, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3911, 0.4075], ancho: 0.287, x: -0.207, renglones: [{g: 0.0165, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.3904, 0.4118], ancho: 0.075, x: 0.23, renglones: [{g: 0.0215, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3911, 0.4075], ancho: 0.132, x: 0.443, renglones: [{g: 0.0165, largo: 1, palabras: [3]}]},
        {tipo: 'dibujo', puntos: [[-0.215, 0.3735], [-0.03, 0.3738], [0.145, 0.374], [0.145, 0.3728], [-0.03, 0.3726], [-0.215, 0.3723]]},
        {tipo: 'texto', y: [0.3472, 0.355], ancho: 0.307, x: -0.033, renglones: [{g: 0.0078, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.3336, 0.3396], ancho: 0.22, x: -0.03, renglones: [{g: 0.006, largo: 1, palabras: [10]}]},
        // El grado, de lado, en el canto izquierdo.
        {tipo: 'texto', y: [0.3388, 0.3412], ancho: 0.21, x: -0.932, rot: 90, renglones: [{g: 0.0024, largo: 1, palabras: [3, 5, 2, 3]}]},
        // La cápsula con su raya y el anillo de rayitas.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8145], [-1.15, 0.8145]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8315], [0, 0.835], [1.15, 0.8315], [1.15, 0.8303], [0, 0.8338], [-1.15, 0.8303]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9625], [1.15, 0.9625], [1.15, 0.946], [-1.15, 0.946]]}
      ],
    },
    cinzano_rosso: {
      name: "Cinzano Rosso Vermouth", asp: 3.895, yFull: 0.788, pourable: true,
      // La de Cinzano Rosso de 1 L (tanda 16), la etiqueta de "Vermouth" (hay una
      // anterior, sin esa palabra), de una tienda que la vende con el mismo código
      // de barras. yFull vista en el cuello.
      p: [[0,0.1022], [0.0026,0.4983], [0.0059,0.7156], [0.0105,0.8536], [0.0171,0.9353], [0.0236,0.9762], [0.0381,1], [0.0663,0.9869], [0.1017,0.8963], [0.1201,0.8715], [0.5617,0.9787], [0.6188,0.989], [0.6404,0.9729], [0.6601,0.9297], [0.6778,0.8605], [0.7323,0.4792], [0.7434,0.4286], [0.7625,0.3762], [0.7907,0.3478], [0.8202,0.3858], [0.8307,0.3707], [0.853,0.3803], [0.8648,0.3579], [0.9042,0.3679], [0.9127,0.3528], [0.9226,0.3726], [0.9475,0.373], [0.9606,0.3477], [0.9836,0.3645], [0.9928,0.3123], [1,0.1362]],
      // Las marcas (tanda 16, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta azul y roja da la vuelta; la diagonal que las parte sube a la
        // derecha. Encima, la arista del vidrio.
        {tipo: 'dibujo', puntos: [[-0.68, 0.606], [-0.4, 0.612], [0, 0.6145], [0.4, 0.613], [0.67, 0.606], [0.67, 0.6048], [0.4, 0.6118], [0, 0.6133], [-0.4, 0.6108], [-0.68, 0.6048]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.582], [-0.93, 0.585], [-0.8, 0.5895], [-0.5, 0.596], [0, 0.5995], [0.5, 0.597], [0.8, 0.591], [0.95, 0.584], [1.15, 0.58], [1.15, 0.3945], [0.93, 0.3915], [0.7, 0.3845], [0.4, 0.381], [0, 0.379], [-0.4, 0.381], [-0.7, 0.3865], [-0.9, 0.3915], [-1.15, 0.395]]},
        {tipo: 'dibujo', puntos: [[-0.9, 0.4015], [-0.85, 0.41], [-0.75, 0.4235], [-0.6, 0.4385], [-0.4, 0.4575], [-0.2, 0.473], [0, 0.485], [0.2, 0.5], [0.4, 0.516], [0.64, 0.5365], [0.8, 0.5495], [0.9, 0.561], [0.97, 0.574], [0.97, 0.5728], [0.9, 0.5598], [0.8, 0.5483], [0.64, 0.5353], [0.4, 0.5148], [0.2, 0.4988], [0, 0.4838], [-0.2, 0.4718], [-0.4, 0.4563], [-0.6, 0.4373], [-0.75, 0.4223], [-0.85, 0.4088], [-0.9, 0.4003]]},
        // CINZANO: la Z, grande, aparte. Vermouth con su V grande, el tipo en su renglón
        // y el lema entre dos rayas.
        {tipo: 'texto', y: [0.4946, 0.5396], ancho: 0.328, x: -0.498, rot: 2.2, renglones: [{g: 0.045, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.49, 0.548], ancho: 0.165, x: 0.005, renglones: [{g: 0.058, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.494, 0.539], ancho: 0.354, x: 0.53, rot: -3.3, renglones: [{g: 0.045, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.456, 0.486], ancho: 0.11, x: -0.445, renglones: [{g: 0.03, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.457, 0.476], ancho: 0.461, x: 0.147, renglones: [{g: 0.019, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.4363, 0.4487], ancho: 0.238, x: 0.037, renglones: [{g: 0.0125, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.4123, 0.4177], ancho: 0.411, x: 0.032, renglones: [{g: 0.0055, largo: 1, palabras: [9, 10]}]},
        {tipo: 'texto', y: [0.4033, 0.4088], ancho: 0.201, x: 0.029, renglones: [{g: 0.0055, largo: 1, palabras: [8]}]},
        {tipo: 'dibujo', puntos: [[-0.44, 0.406], [-0.185, 0.406], [-0.185, 0.4048], [-0.44, 0.4048]]},
        {tipo: 'dibujo', puntos: [[0.25, 0.406], [0.49, 0.406], [0.49, 0.4048], [0.25, 0.4048]]},
        // La faja de abajo con su pestaña: el escudo, las medallas (tenues), 1757 y la
        // letra chica.
        {tipo: 'dibujo', puntos: [[-1.15, 0.244], [-0.88, 0.242], [-0.5, 0.24], [-0.16, 0.24], [-0.12, 0.25], [-0.05, 0.2535], [0.05, 0.2535], [0.12, 0.249], [0.18, 0.24], [0.5, 0.2405], [0.9, 0.2425], [1.15, 0.2445], [1.15, 0.1715], [0.88, 0.168], [0.5, 0.1655], [0, 0.164], [-0.5, 0.166], [-0.86, 0.169], [-1.15, 0.172]]},
        {tipo: 'dibujo', puntos: [[-0.05, 0.2475], [0.06, 0.2475], [0.05, 0.2405], [0.1, 0.239], [0.125, 0.227], [0.09, 0.216], [0.04, 0.2165], [0, 0.219], [-0.05, 0.2165], [-0.09, 0.217], [-0.095, 0.229], [-0.06, 0.2395], [-0.04, 0.2405]]},
        {tipo: 'sello', y: 0.213, x: -0.909, r: 0.0135, renglones: []},
        {tipo: 'sello', y: 0.205, x: -0.751, r: 0.0135, renglones: []},
        {tipo: 'sello', y: 0.205, x: 0.796, r: 0.0135, renglones: []},
        {tipo: 'sello', y: 0.216, x: 0.931, r: 0.0135, renglones: []},
        {tipo: 'texto', y: [0.2045, 0.2105], ancho: 0.577, x: 0.014, renglones: [{g: 0.006, largo: 1, palabras: [4, 7, 1, 6, 3]}]},
        {tipo: 'texto', y: [0.1883, 0.2008], ancho: 0.177, x: 0.023, renglones: [{g: 0.0125, largo: 1, palabras: [4]}]},
        {tipo: 'dibujo', puntos: [[-0.47, 0.1955], [-0.2, 0.1942], [-0.2, 0.193], [-0.47, 0.1943]]},
        {tipo: 'dibujo', puntos: [[0.22, 0.1942], [0.5, 0.1957], [0.5, 0.1945], [0.22, 0.193]]},
        {tipo: 'texto', y: [0.1804, 0.1844], ancho: 0.888, x: 0.009, renglones: [{g: 0.004, largo: 1, palabras: [8, 5, 8, 7, 2, 10, 9]}]},
        {tipo: 'texto', y: [0.1736, 0.1776], ancho: 0.889, x: 0.009, renglones: [{g: 0.004, largo: 1, palabras: [5, 2, 9, 1, 6, 2, 6, 10, 10]}]},
        // CINZANO DAL 1757 en relieve en el vidrio.
        {tipo: 'texto', y: [0.119, 0.148], ancho: 0.992, x: -0.006, arco: -0.018, renglones: [{g: 0.029, largo: 1, palabras: [7, 3, 4]}]},
        // La tapa: la faja blanca con la firma, el escudito y el anillo de rayitas.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8035], [-1.15, 0.8035]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8605], [-0.36, 0.8605], [-0.2, 0.8675], [0, 0.869], [0.2, 0.8675], [0.38, 0.8605], [1.15, 0.8605], [1.15, 0.812], [0.38, 0.812], [0.2, 0.8175], [0, 0.819], [-0.2, 0.8175], [-0.36, 0.812], [-1.15, 0.812]]},
        {tipo: 'texto', y: [0.8405, 0.8485], ancho: 0.769, x: -0.106, rot: 12.9, renglones: [{g: 0.008, largo: 1, palabras: [9, 7]}]},
        {tipo: 'texto', y: [0.8272, 0.8307], ancho: 0.471, x: 0.202, rot: -1.3, renglones: [{g: 0.0035, largo: 1, palabras: [6, 6]}]},
        {tipo: 'dibujo', puntos: [[0.315, 0.852], [0.36, 0.852], [0.36, 0.824], [0.315, 0.824]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9605], [1.15, 0.9605], [1.15, 0.945], [-1.15, 0.945]]}
      ],
    },
    cinzano_extra_dry: {
      name: "Cinzano Extra Dry Vermouth", asp: 3.895, yFull: 0.788, pourable: true,
      // La de Cinzano Extra Dry de 1 L (tanda 16): el MISMO vidrio que
      // `cinzano_rosso`, copiado literal. Foto de la misma tienda, mismo código.
      p: [[0,0.1022], [0.0026,0.4983], [0.0059,0.7156], [0.0105,0.8536], [0.0171,0.9353], [0.0236,0.9762], [0.0381,1], [0.0663,0.9869], [0.1017,0.8963], [0.1201,0.8715], [0.5617,0.9787], [0.6188,0.989], [0.6404,0.9729], [0.6601,0.9297], [0.6778,0.8605], [0.7323,0.4792], [0.7434,0.4286], [0.7625,0.3762], [0.7907,0.3478], [0.8202,0.3858], [0.8307,0.3707], [0.853,0.3803], [0.8648,0.3579], [0.9042,0.3679], [0.9127,0.3528], [0.9226,0.3726], [0.9475,0.373], [0.9606,0.3477], [0.9836,0.3645], [0.9928,0.3123], [1,0.1362]],
      // Las marcas (tanda 16, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta azul y roja da la vuelta; la diagonal que las parte sube a la
        // derecha. Encima, la arista del vidrio.
        {tipo: 'dibujo', puntos: [[-0.68, 0.606], [-0.4, 0.612], [0, 0.6145], [0.4, 0.613], [0.67, 0.606], [0.67, 0.6048], [0.4, 0.6118], [0, 0.6133], [-0.4, 0.6108], [-0.68, 0.6048]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.585], [-0.97, 0.589], [-0.8, 0.5965], [-0.5, 0.604], [0, 0.6065], [0.5, 0.602], [0.8, 0.595], [0.98, 0.585], [1.15, 0.58], [1.15, 0.402], [0.93, 0.398], [0.7, 0.3895], [0.3, 0.385], [0, 0.3845], [-0.4, 0.387], [-0.7, 0.3915], [-0.92, 0.3985], [-1.15, 0.403]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.4045], [-0.85, 0.416], [-0.7, 0.434], [-0.5, 0.4515], [-0.25, 0.4735], [-0.05, 0.4895], [0.15, 0.503], [0.35, 0.518], [0.62, 0.5395], [0.8, 0.556], [0.97, 0.578], [0.97, 0.5768], [0.8, 0.5548], [0.62, 0.5383], [0.35, 0.5168], [0.15, 0.5018], [-0.05, 0.4883], [-0.25, 0.4723], [-0.5, 0.4503], [-0.7, 0.4328], [-0.85, 0.4148], [-0.92, 0.4033]]},
        // CINZANO: la Z, grande, aparte. Vermouth con su V grande, el tipo en su renglón
        // y el lema entre dos rayas.
        {tipo: 'texto', y: [0.499, 0.544], ancho: 0.322, x: -0.534, rot: 2.9, renglones: [{g: 0.045, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.4945, 0.5525], ancho: 0.173, x: -0.044, renglones: [{g: 0.058, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.4983, 0.5433], ancho: 0.369, x: 0.493, rot: -3.4, renglones: [{g: 0.045, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.4605, 0.4905], ancho: 0.115, x: -0.492, renglones: [{g: 0.03, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.4615, 0.4805], ancho: 0.461, x: 0.105, renglones: [{g: 0.019, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.4403, 0.4527], ancho: 0.377, x: -0.008, renglones: [{g: 0.0125, largo: 1, palabras: [5, 3]}]},
        {tipo: 'texto', y: [0.4163, 0.4217], ancho: 0.41, x: -0.016, renglones: [{g: 0.0055, largo: 1, palabras: [9, 10]}]},
        {tipo: 'texto', y: [0.4068, 0.4122], ancho: 0.198, x: -0.021, renglones: [{g: 0.0055, largo: 1, palabras: [8]}]},
        {tipo: 'dibujo', puntos: [[-0.48, 0.4097], [-0.24, 0.4097], [-0.24, 0.4085], [-0.48, 0.4085]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.4097], [0.44, 0.4097], [0.44, 0.4085], [0.2, 0.4085]]},
        // La faja de abajo con su pestaña: el escudo, las medallas (tenues), 1757 y la
        // letra chica.
        {tipo: 'dibujo', puntos: [[-1.15, 0.2415], [-0.89, 0.24], [-0.6, 0.2365], [-0.16, 0.2345], [-0.12, 0.243], [-0.05, 0.2475], [0.06, 0.2475], [0.12, 0.243], [0.17, 0.2345], [0.5, 0.235], [0.88, 0.2375], [1.15, 0.2395], [1.15, 0.1665], [0.86, 0.164], [0.5, 0.161], [0.1, 0.158], [-0.4, 0.1605], [-0.87, 0.166], [-1.15, 0.169]]},
        {tipo: 'dibujo', puntos: [[-0.07, 0.242], [0.04, 0.242], [0.03, 0.235], [0.08, 0.2335], [0.105, 0.2215], [0.07, 0.2105], [0.02, 0.211], [-0.02, 0.2135], [-0.07, 0.211], [-0.11, 0.2115], [-0.115, 0.2235], [-0.08, 0.234], [-0.06, 0.235]]},
        {tipo: 'sello', y: 0.21, x: -0.921, r: 0.0135, renglones: []},
        {tipo: 'sello', y: 0.202, x: -0.785, r: 0.0135, renglones: []},
        {tipo: 'sello', y: 0.2, x: 0.786, r: 0.0135, renglones: []},
        {tipo: 'sello', y: 0.212, x: 0.92, r: 0.0135, renglones: []},
        {tipo: 'texto', y: [0.199, 0.205], ancho: 0.578, x: -0.009, renglones: [{g: 0.006, largo: 1, palabras: [4, 7, 1, 6, 3]}]},
        {tipo: 'texto', y: [0.1822, 0.1948], ancho: 0.18, renglones: [{g: 0.0125, largo: 1, palabras: [4]}]},
        {tipo: 'dibujo', puntos: [[-0.5, 0.1897], [-0.21, 0.188], [-0.21, 0.1868], [-0.5, 0.1885]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.188], [0.485, 0.1897], [0.485, 0.1885], [0.2, 0.1868]]},
        {tipo: 'texto', y: [0.1736, 0.1776], ancho: 0.903, renglones: [{g: 0.004, largo: 1, palabras: [8, 5, 3, 8, 7, 2, 10, 9]}]},
        {tipo: 'texto', y: [0.1666, 0.1706], ancho: 0.904, renglones: [{g: 0.004, largo: 1, palabras: [5, 2, 9, 1, 6, 2, 6, 10, 10]}]},
        // CINZANO DAL 1757 en relieve en el vidrio.
        {tipo: 'texto', y: [0.1193, 0.1483], ancho: 0.992, x: -0.006, rot: 1.4, arco: -0.018, renglones: [{g: 0.029, largo: 1, palabras: [7, 3, 4]}]},
        // La tapa: la faja blanca con la firma, el escudito y el anillo de rayitas.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8035], [-1.15, 0.8035]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8605], [-0.36, 0.8605], [-0.2, 0.8675], [0, 0.869], [0.2, 0.8675], [0.38, 0.8605], [1.15, 0.8605], [1.15, 0.812], [0.38, 0.812], [0.2, 0.8175], [0, 0.819], [-0.2, 0.8175], [-0.36, 0.812], [-1.15, 0.812]]},
        {tipo: 'texto', y: [0.8405, 0.8485], ancho: 0.769, x: -0.106, rot: 12.9, renglones: [{g: 0.008, largo: 1, palabras: [9, 7]}]},
        {tipo: 'texto', y: [0.8272, 0.8307], ancho: 0.471, x: 0.202, rot: -1.3, renglones: [{g: 0.0035, largo: 1, palabras: [6, 6]}]},
        {tipo: 'dibujo', puntos: [[0.315, 0.852], [0.36, 0.852], [0.36, 0.824], [0.315, 0.824]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9605], [1.15, 0.9605], [1.15, 0.945], [-1.15, 0.945]]}
      ],
    },
    kamora: {
      name: "Kamora Coffee Liqueur", asp: 3.455, yFull: 0.724, pourable: true,
      // La de Kamora de 1 L (tanda 16), de la foto de Iowa ABD, mismo código de
      // barras. Vidrio oscuro: yFull, el 95 % del volumen.
      p: [[0,0.1131], [0.0046,0.5996], [0.0079,0.7693], [0.0131,0.8552], [0.0334,0.9552], [0.0747,1], [0.5409,0.9752], [0.6077,0.9877], [0.6339,0.9068], [0.6843,0.5137], [0.7001,0.4265], [0.7079,0.4084], [0.7236,0.3895], [0.905,0.3146], [0.9155,0.3413], [0.924,0.3278], [0.9299,0.3573], [0.9843,0.3542], [0.9902,0.3339], [1,0.1918]],
      // Las marcas (tanda 16, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta escalonada: el canto dorado, el rojo y el filete crema.
        {tipo: 'dibujo', puntos: [[-1.15, 0.412], [-0.97, 0.415], [-0.86, 0.427], [-0.855, 0.44], [-0.8, 0.457], [-0.74, 0.474], [-0.62, 0.474], [-0.57, 0.497], [0.575, 0.497], [0.62, 0.474], [0.74, 0.474], [0.79, 0.459], [0.84, 0.44], [0.83, 0.425], [0.96, 0.414], [1.15, 0.41], [1.15, 0.1335], [0.9, 0.13], [0.5, 0.1235], [0, 0.1205], [-0.5, 0.123], [-0.9, 0.129], [-1.15, 0.133]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.401], [-0.95, 0.405], [-0.8, 0.4165], [-0.68, 0.4645], [-0.57, 0.465], [-0.51, 0.4875], [0.53, 0.4875], [0.58, 0.465], [0.7, 0.4645], [0.8, 0.416], [0.95, 0.405], [1.15, 0.401], [1.15, 0.1455], [0.9, 0.1415], [0.4, 0.135], [0, 0.133], [-0.4, 0.1345], [-0.9, 0.14], [-1.15, 0.144]]},
        {tipo: 'dibujo', puntos: [[-0.945, 0.404], [-0.765, 0.409], [-0.66, 0.4545], [-0.52, 0.4545], [-0.46, 0.4765], [0.49, 0.4765], [0.54, 0.4545], [0.685, 0.4545], [0.76, 0.41], [0.93, 0.404], [0.915, 0.151], [0.5, 0.147], [0, 0.1445], [-0.5, 0.147], [-0.91, 0.151]]},
        // El sol: el aro, el disco y la cara; a los lados, Hecho con y Café de México.
        {tipo: 'sello', y: 0.388, x: 0.01, r: 0.0575, renglones: []},
        {tipo: 'sello', y: 0.3868, x: 0.01, r: 0.0485, renglones: []},
        {tipo: 'dibujo', puntos: [[-0.09, 0.424], [0, 0.43], [0.1, 0.424], [0.135, 0.4], [0.12, 0.366], [0.06, 0.348], [-0.03, 0.348], [-0.1, 0.365], [-0.12, 0.4]]},
        {tipo: 'texto', y: [0.349, 0.354], ancho: 0.152, x: -0.579, renglones: [{g: 0.005, largo: 1, palabras: [5, 3]}]},
        {tipo: 'texto', y: [0.349, 0.354], ancho: 0.173, x: 0.61, renglones: [{g: 0.005, largo: 1, palabras: [4, 2, 6]}]},
        // El cuadro café con KAMORA: la K, que baja y corre por debajo, aparte; las dos
        // barras doradas, COFFEE LIQUEUR y AUTHENTIC MAYAN RECIPE.
        {tipo: 'dibujo', puntos: [[-0.87, 0.3335], [0.875, 0.333], [0.875, 0.2235], [-0.87, 0.2235]]},
        {tipo: 'dibujo', puntos: [[-0.78, 0.323], [-0.13, 0.323], [-0.13, 0.317], [-0.78, 0.317]]},
        {tipo: 'dibujo', puntos: [[0.15, 0.323], [0.72, 0.324], [0.72, 0.319], [0.15, 0.317]]},
        {tipo: 'texto', y: [0.2475, 0.3075], ancho: 0.126, x: -0.712, renglones: [{g: 0.06, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.257, 0.308], ancho: 0.702, x: 0.136, renglones: [{g: 0.051, largo: 1, palabras: [5]}]},
        {tipo: 'dibujo', puntos: [[-0.58, 0.2545], [0.86, 0.2555], [0.86, 0.2495], [-0.54, 0.2465]]},
        {tipo: 'texto', y: [0.2267, 0.2357], ancho: 0.352, x: -0.493, renglones: [{g: 0.009, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.2267, 0.2357], ancho: 0.388, x: 0.468, renglones: [{g: 0.009, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.1608, 0.1703], ancho: 0.642, x: 0.01, renglones: [{g: 0.0095, largo: 1, palabras: [9, 5, 6]}]},
        // El cuello repite el sol, las barras y KAMORA, con el grado debajo.
        {tipo: 'dibujo', puntos: [[-1.15, 0.904], [1.15, 0.904], [1.15, 0.726], [-1.15, 0.726]]},
        {tipo: 'sello', y: 0.8545, x: -0.031, r: 0.0385, renglones: []},
        {tipo: 'sello', y: 0.8545, x: -0.031, r: 0.027, renglones: []},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8025], [1.15, 0.8025], [1.15, 0.7555], [-1.15, 0.7555]]},
        {tipo: 'dibujo', puntos: [[-0.29, 0.8015], [-0.06, 0.8015], [-0.06, 0.7965], [-0.29, 0.7965]]},
        {tipo: 'dibujo', puntos: [[0.045, 0.8015], [0.25, 0.8015], [0.25, 0.7965], [0.045, 0.7965]]},
        {tipo: 'texto', y: [0.7665, 0.7915], ancho: 0.107, x: -0.904, renglones: [{g: 0.025, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.7725, 0.7925], ancho: 0.873, x: 0.115, renglones: [{g: 0.02, largo: 1, palabras: [5]}]},
        {tipo: 'dibujo', puntos: [[-0.27, 0.7685], [0.35, 0.7685], [0.35, 0.7645], [-0.26, 0.7645]]},
        {tipo: 'texto', y: [0.757, 0.762], ancho: 0.922, x: -0.014, renglones: [{g: 0.005, largo: 1, palabras: [6, 7]}]},
        {tipo: 'texto', y: [0.7383, 0.7448], ancho: 0.759, x: -0.04, renglones: [{g: 0.0065, largo: 1, palabras: [3, 7]}]},
        // La tapa roja con su anillo.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.93], [-1.15, 0.93]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9555], [1.15, 0.9555], [1.15, 0.93], [-1.15, 0.93]]}
      ],
    },
    canal_grando: {
      name: "Canal Grando Pinot Grigio", asp: 3.945, yFull: 0.72, pourable: true,
      // La de Canal Grando Pinot Grigio de 750 (tanda 16), de la foto de una
      // tienda. yFull vista: la línea del vino, bajo la cápsula.
      p: [[0,0.1316], [0.006,0.6053], [0.0153,0.8237], [0.0207,0.8579], [0.0467,0.9679], [0.1548,0.9973], [0.3989,1], [0.6244,0.9728], [0.6511,0.9281], [0.6758,0.84], [0.6978,0.7152], [0.7265,0.4721], [0.7412,0.4115], [0.7919,0.3817], [0.9086,0.3841], [0.9179,0.3608], [0.926,0.3861], [0.9406,0.3894], [0.956,0.3856], [0.9653,0.3635], [0.9873,0.3733], [0.9967,0.3385], [1,0.2434]],
      // Las marcas (tanda 16, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta plateada da la vuelta.
        {tipo: 'dibujo', puntos: [[-1.15, 0.561], [-0.9, 0.5575], [-0.5, 0.554], [0, 0.5525], [0.5, 0.554], [0.9, 0.5575], [1.15, 0.561], [1.15, 0.1225], [0.95, 0.119], [0.7, 0.1135], [0.3, 0.1095], [0, 0.1085], [-0.3, 0.11], [-0.7, 0.1145], [-0.9, 0.118], [-1.15, 0.1215]]},
        // La góndola con su reflejo, dibujo GRANDE, CALCADO; el remo y las gotas.
        {tipo: 'dibujo', puntos: [[0.066, 0.3901], [0.003, 0.3903], [-0.024, 0.3929], [-0.008, 0.3951], [0.089, 0.4003], [0.104, 0.4063], [0.061, 0.4079], [0.008, 0.4079], [-0.024, 0.4042], [-0.062, 0.4043], [-0.062, 0.4056], [-0.034, 0.4083], [-0.057, 0.4096], [-0.061, 0.4116], [-0.003, 0.4129], [-0.029, 0.4158], [-0.051, 0.4163], [-0.038, 0.4189], [-0.061, 0.4209], [-0.066, 0.4231], [-0.145, 0.4226], [-0.366, 0.4246], [-0.392, 0.4278], [-0.471, 0.4288], [-0.489, 0.4323], [-0.476, 0.4351], [-0.376, 0.4368], [-0.334, 0.4393], [-0.161, 0.4401], [-0.159, 0.4416], [-0.175, 0.4423], [-0.166, 0.4433], [-0.118, 0.4433], [-0.11, 0.4403], [-0.097, 0.4407], [-0.087, 0.443], [-0.106, 0.453], [-0.174, 0.4656], [-0.155, 0.4713], [-0.117, 0.475], [-0.103, 0.4861], [-0.066, 0.4783], [-0.021, 0.481], [-0.041, 0.4843], [-0.055, 0.491], [-0.016, 0.4963], [-0.03, 0.4997], [-0.003, 0.5033], [0.018, 0.5031], [0.03, 0.501], [0.024, 0.4968], [0.104, 0.4883], [0.099, 0.4863], [0.054, 0.4837], [0.08, 0.469], [0.129, 0.4685], [0.141, 0.4663], [0.134, 0.4634], [0.176, 0.4608], [0.215, 0.4656], [0.217, 0.471], [0.259, 0.4877], [0.287, 0.4905], [0.314, 0.4903], [0.321, 0.4863], [0.309, 0.479], [0.292, 0.4777], [0.276, 0.4785], [0.264, 0.477], [0.254, 0.467], [0.245, 0.4656], [0.251, 0.4636], [0.238, 0.4623], [0.266, 0.454], [0.313, 0.4496], [0.27, 0.447], [0.274, 0.4416], [0.492, 0.4413], [0.539, 0.4393], [0.624, 0.4393], [0.655, 0.4378], [0.668, 0.4356], [0.667, 0.4336], [0.645, 0.4308], [0.603, 0.4288], [0.529, 0.4278], [0.513, 0.4254], [0.271, 0.4231], [0.224, 0.4169], [0.241, 0.4089], [0.18, 0.4009], [0.171, 0.396], [0.124, 0.3921]]},
        {tipo: 'dibujo', puntos: [[0.108, 0.3275], [0.029, 0.33], [-0.009, 0.3336], [-0.009, 0.3389], [0.005, 0.3409], [0.113, 0.3489], [0.087, 0.3518], [-0.024, 0.3566], [-0.057, 0.3642], [-0.045, 0.3678], [0.176, 0.357], [0.199, 0.3536], [0.161, 0.3452], [0.033, 0.3356], [0.045, 0.3334], [0.1, 0.3296]]},
        {tipo: 'dibujo', puntos: [[0.082, 0.3654], [0.045, 0.3654], [-0.003, 0.3682], [0.003, 0.3704], [0.076, 0.3734], [0.093, 0.3756], [-0.036, 0.3823], [-0.062, 0.3856], [-0.062, 0.3883], [-0.05, 0.3898], [-0.003, 0.3896], [0.066, 0.3866], [0.177, 0.3856], [0.178, 0.3709], [0.145, 0.3681]]},
        {tipo: 'dibujo', puntos: [[-0.5, 0.4475], [-0.17, 0.4685], [0.1, 0.4845], [0.1, 0.4833], [-0.17, 0.4673], [-0.5, 0.4463]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.443], [-0.07, 0.4427], [-0.07, 0.4415], [-0.17, 0.4418]]},
        {tipo: 'dibujo', puntos: [[-0.16, 0.4107], [-0.08, 0.4107], [-0.08, 0.4095], [-0.16, 0.4095]]},
        {tipo: 'dibujo', puntos: [[-0.15, 0.417], [-0.08, 0.4175], [-0.08, 0.4163], [-0.15, 0.4158]]},
        {tipo: 'dibujo', puntos: [[0.25, 0.412], [0.345, 0.4135], [0.32, 0.4095], [0.27, 0.4095]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.3993], [0.27, 0.3993], [0.27, 0.3981], [0.2, 0.3981]]},
        // CANAL GRANDO, VENEZIA DOC, PINOT GRIGIO, y en los cantos el tamaño y el grado.
        {tipo: 'texto', y: [0.2221, 0.2397], ancho: 0.723, x: 0.048, arco: -0.019, renglones: [{g: 0.0175, largo: 1, palabras: [5, 6]}]},
        {tipo: 'texto', y: [0.1958, 0.2069], ancho: 0.476, x: 0.06, arco: -0.008, renglones: [{g: 0.011, largo: 1, palabras: [7, 3]}]},
        {tipo: 'texto', y: [0.1548, 0.1681], ancho: 0.519, x: 0.058, arco: -0.008, renglones: [{g: 0.0133, largo: 1, palabras: [5, 6]}]},
        {tipo: 'texto', y: [0.132, 0.144], ancho: 0.058, x: -0.91, rot: -3.9, renglones: [{g: 0.012, largo: 1, palabras: [2, 1]}]},
        {tipo: 'texto', y: [0.1335, 0.1465], ancho: 0.03, x: 0.958, rot: 7.5, renglones: [{g: 0.013, largo: 1, palabras: [2]}]},
        // La tapa cobriza, su canto de abajo y el anillo de rayitas.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.7965], [-1.15, 0.7965]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.957], [1.15, 0.957], [1.15, 0.9405], [-1.15, 0.9405]]}
      ],
    },
    pedro_morales: {
      name: "Pedro Morales White Tequila", asp: 3.767, yFull: 0.782, pourable: true,
      // La de Pedro Morales White de 1 L (tanda 16), de la foto de una tienda. El
      // nivel lo tapa la etiqueta del cuello: yFull, el 95 % del volumen.
      p: [[0,0.598], [0.0091,0.8113], [0.0182,0.8897], [0.0247,0.9314], [0.0507,0.9721], [0.5667,0.9999], [0.5992,0.9613], [0.6252,0.8765], [0.6454,0.767], [0.6727,0.5582], [0.6897,0.4893], [0.7046,0.4634], [0.905,0.3678], [0.9174,0.3988], [0.9245,0.3539], [0.9317,0.404], [0.9883,0.3969], [1,0.3191]],
      // Las marcas (tanda 16, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta amarilla con su marco: el canto crema, la cenefa y sus adornos.
        {tipo: 'dibujo', puntos: [[-0.955, 0.5435], [-0.5, 0.5395], [0, 0.5375], [0.5, 0.5395], [0.965, 0.5435], [0.945, 0.0985], [0.5, 0.086], [0, 0.0825], [-0.5, 0.086], [-0.935, 0.0965]]},
        {tipo: 'dibujo', puntos: [[-0.945, 0.5385], [-0.5, 0.5345], [0, 0.533], [0.5, 0.5345], [0.955, 0.5385], [0.93, 0.106], [0.5, 0.094], [0, 0.0905], [-0.5, 0.0935], [-0.925, 0.104]]},
        {tipo: 'dibujo', puntos: [[-0.885, 0.519], [-0.5, 0.5165], [0, 0.515], [0.5, 0.5165], [0.9, 0.5205], [0.87, 0.121], [0.5, 0.1095], [0, 0.107], [-0.5, 0.1105], [-0.865, 0.1195]]},
        {tipo: 'sello', y: 0.5275, x: -0.76, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.526, x: -0.57, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.525, x: -0.35, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.5245, x: -0.12, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.5245, x: 0.14, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.525, x: 0.36, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.526, x: 0.58, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.5275, x: 0.77, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.1065, x: -0.755, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.103, x: -0.582, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.1005, x: -0.357, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.099, x: -0.102, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.099, x: 0.153, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.1005, x: 0.388, r: 0.0045, renglones: []},
        {tipo: 'sello', y: 0.104, x: 0.612, r: 0.0045, renglones: []},
        // IMPORTED FROM MEXICO; Pedro con su sombrero y el agave, dibujo GRANDE.
        {tipo: 'texto', y: [0.496, 0.5095], ancho: 0.788, arco: -0.01, renglones: [{g: 0.0135, largo: 1, palabras: [8, 4, 6]}]},
        {tipo: 'dibujo', puntos: [[-0.82, 0.483], [-0.7, 0.483], [-0.7, 0.457], [-0.815, 0.457]]},
        {tipo: 'dibujo', puntos: [[-0.51, 0.4635], [-0.36, 0.472], [-0.15, 0.4795], [0.05, 0.479], [0.2, 0.474], [0.35, 0.461], [0.5, 0.4485], [0.485, 0.432], [0.4, 0.42], [0.25, 0.411], [0.15, 0.409], [0.13, 0.4275], [0.11, 0.4345], [-0.1, 0.4345], [-0.13, 0.425], [-0.1, 0.406], [-0.25, 0.4095], [-0.4, 0.422], [-0.47, 0.44], [-0.5, 0.455]]},
        {tipo: 'dibujo', puntos: [[-0.1, 0.4345], [0.11, 0.4345], [0.13, 0.42], [0.08, 0.406], [0, 0.403], [-0.08, 0.406], [-0.12, 0.42]]},
        {tipo: 'dibujo', puntos: [[-0.06, 0.412], [0, 0.414], [0.06, 0.412], [0.06, 0.4108], [0, 0.4128], [-0.06, 0.4108]]},
        {tipo: 'dibujo', puntos: [[-0.07, 0.4045], [0.09, 0.4045], [0.16, 0.39], [0.15, 0.379], [0, 0.345], [-0.1, 0.348], [-0.24, 0.354], [-0.2, 0.387], [-0.18, 0.396]]},
        {tipo: 'dibujo', puntos: [[0.15, 0.405], [0.3, 0.406], [0.5, 0.402], [0.8, 0.402], [0.5, 0.3905], [0.8, 0.383], [0.7, 0.379], [0.82, 0.371], [0.72, 0.3615], [0.6, 0.364], [0.4, 0.371], [0.18, 0.379]]},
        // Los renglones: Tijuana, Pedro Morales y TEQUILA con su rúbrica.
        {tipo: 'texto', y: [0.3292, 0.3362], ancho: 0.426, x: 0.005, renglones: [{g: 0.007, largo: 1, palabras: [7, 2, 6]}]},
        {tipo: 'texto', y: [0.3053, 0.3187], ancho: 0.306, x: 0.005, renglones: [{g: 0.0135, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.276, 0.297], ancho: 0.821, rot: 0.5, arco: -0.018, renglones: [{g: 0.021, largo: 1, palabras: [5, 7]}]},
        {tipo: 'texto', y: [0.2534, 0.2604], ancho: 0.473, x: 0.01, renglones: [{g: 0.007, largo: 1, palabras: [3, 7, 3, 6]}]},
        {tipo: 'texto', y: [0.2, 0.236], ancho: 0.752, x: 0.015, rot: 0.6, arco: -0.025, renglones: [{g: 0.036, largo: 1, palabras: [7]}]},
        {tipo: 'dibujo', puntos: [[-0.77, 0.228], [-0.755, 0.241], [-0.6, 0.236], [-0.45, 0.244], [-0.35, 0.246], [-0.27, 0.24], [-0.33, 0.2345], [-0.4, 0.238], [-0.5, 0.236], [-0.6, 0.231]]},
        // Las cinco medallas y los tres renglones de abajo.
        {tipo: 'sello', y: 0.1745, x: -0.314, r: 0.0112, renglones: []},
        {tipo: 'sello', y: 0.1705, x: -0.152, r: 0.0112, renglones: []},
        {tipo: 'sello', y: 0.1685, x: 0.02, r: 0.0112, renglones: []},
        {tipo: 'sello', y: 0.1705, x: 0.192, r: 0.0112, renglones: []},
        {tipo: 'sello', y: 0.1745, x: 0.354, r: 0.0112, renglones: []},
        {tipo: 'texto', y: [0.146, 0.153], ancho: 0.67, x: 0.01, rot: 0.7, arco: -0.017, renglones: [{g: 0.007, largo: 1, palabras: [9, 4, 3, 5, 5]}]},
        {tipo: 'texto', y: [0.133, 0.14], ancho: 0.544, x: 0.015, arco: -0.014, renglones: [{g: 0.007, largo: 1, palabras: [8, 3, 7, 2]}]},
        {tipo: 'texto', y: [0.1227, 0.1298], ancho: 0.707, x: 0.005, rot: 0.5, arco: -0.022, renglones: [{g: 0.007, largo: 1, palabras: [5, 2, 6, 3, 9, 2]}]},
        {tipo: 'texto', y: [0.1247, 0.1288], ancho: 0.046, x: 0.829, rot: 2.4, renglones: [{g: 0.004, largo: 1, palabras: [4]}]},
        // La del cuello repite a Pedro y los tres nombres, en chico.
        {tipo: 'dibujo', puntos: [[-1.15, 0.9], [1.15, 0.9], [1.15, 0.714], [-1.15, 0.714]]},
        {tipo: 'dibujo', puntos: [[-0.258, 0.8752], [-0.172, 0.8804], [-0.051, 0.8851], [0.064, 0.8848], [0.15, 0.8817], [0.236, 0.8736], [0.323, 0.8659], [0.314, 0.8556], [0.265, 0.8482], [0.179, 0.8426], [0.121, 0.8414], [0.11, 0.8528], [0.098, 0.8572], [-0.022, 0.8572], [-0.04, 0.8513], [-0.022, 0.8395], [-0.109, 0.8417], [-0.195, 0.8494], [-0.235, 0.8606], [-0.252, 0.8699]]},
        {tipo: 'dibujo', puntos: [[-0.022, 0.8572], [0.098, 0.8572], [0.11, 0.8482], [0.081, 0.8395], [0.035, 0.8377], [-0.011, 0.8395], [-0.034, 0.8482]]},
        {tipo: 'dibujo', puntos: [[-0.005, 0.8386], [0.087, 0.8386], [0.127, 0.8296], [0.121, 0.8228], [0.035, 0.8017], [-0.022, 0.8036], [-0.103, 0.8073], [-0.08, 0.8277], [-0.068, 0.8333]]},
        {tipo: 'dibujo', puntos: [[0.121, 0.8389], [0.207, 0.8395], [0.323, 0.837], [0.495, 0.837], [0.323, 0.8299], [0.495, 0.8253], [0.438, 0.8228], [0.506, 0.8178], [0.449, 0.8119], [0.38, 0.8135], [0.265, 0.8178], [0.139, 0.8228]]},
        {tipo: 'texto', y: [0.7802, 0.7887], ancho: 0.377, x: 0.126, renglones: [{g: 0.0085, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.7632, 0.7748], ancho: 0.933, x: 0.074, renglones: [{g: 0.0115, largo: 1, palabras: [5, 7]}]},
        {tipo: 'texto', y: [0.732, 0.751], ancho: 0.853, x: 0.105, renglones: [{g: 0.019, largo: 1, palabras: [7]}]},
        {tipo: 'dibujo', puntos: [[-0.33, 0.7505], [-0.2, 0.7545], [-0.13, 0.7575], [-0.08, 0.753], [-0.15, 0.7525], [-0.2, 0.7505]]},
        // La tapa dorada con su raya.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.93], [-1.15, 0.93]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.943], [1.15, 0.943], [1.15, 0.93], [-1.15, 0.93]]}
      ],
    },
    aviary: {
      name: "Aviary Cabernet Sauvignon", asp: 3.794, yFull: 0.742, pourable: true,
      // La de Aviary Cabernet de 750 (tanda 16), de la foto de wine.com (la de
      // 2022; la etiqueta es la misma). Vidrio oscuro: yFull, el 95 % del volumen.
      p: [[0,0.6699], [0.0058,0.801], [0.0154,0.8568], [0.048,0.9096], [0.4798,0.9926], [0.6148,0.9997], [0.6411,0.9512], [0.666,0.854], [0.6884,0.7061], [0.7121,0.4863], [0.7217,0.4369], [0.7332,0.4049], [0.7543,0.3837], [0.9283,0.3375], [0.9411,0.3427], [0.9495,0.3661], [0.9757,0.3684], [0.9936,0.3263], [1,0.2407]],
      // Las marcas (tanda 16, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca, que se angosta con la botella; AVIARY y VINEYARDS.
        {tipo: 'dibujo', puntos: [[-0.81, 0.5785], [-0.4, 0.5798], [0, 0.5803], [0.4, 0.5798], [0.825, 0.5785], [0.77, 0.158], [0.4, 0.1562], [0, 0.1555], [-0.4, 0.1562], [-0.785, 0.158]]},
        {tipo: 'texto', y: [0.5065, 0.5301], ancho: 0.66, x: 0.008, renglones: [{g: 0.0235, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.4878, 0.4972], ancho: 0.408, x: 0.005, renglones: [{g: 0.0095, largo: 1, palabras: [9]}]},
        // El nido con sus hojas, dibujo GRANDE, CALCADO: la boca y los cinco huevos.
        {tipo: 'dibujo', puntos: [[-0.007, 0.2634], [-0.064, 0.2668], [-0.03, 0.2713], [-0.036, 0.2779], [-0.077, 0.2796], [-0.143, 0.2894], [-0.216, 0.2884], [-0.299, 0.3096], [-0.337, 0.298], [-0.341, 0.3141], [-0.387, 0.3193], [-0.364, 0.3301], [-0.396, 0.3304], [-0.425, 0.3197], [-0.448, 0.3333], [-0.496, 0.3353], [-0.461, 0.3455], [-0.381, 0.3519], [-0.44, 0.3576], [-0.386, 0.3608], [-0.426, 0.3679], [-0.421, 0.3756], [-0.362, 0.3685], [-0.344, 0.3762], [-0.312, 0.3781], [-0.348, 0.38], [-0.337, 0.3845], [-0.358, 0.3871], [-0.268, 0.4018], [-0.315, 0.4095], [-0.112, 0.4114], [-0.092, 0.4146], [-0.129, 0.4165], [-0.111, 0.4235], [-0.001, 0.4363], [0.012, 0.45], [0.163, 0.4571], [0.13, 0.4453], [0.022, 0.4308], [0.016, 0.4261], [-0.065, 0.421], [-0.022, 0.417], [0.051, 0.4205], [0.124, 0.4119], [0.187, 0.4138], [0.221, 0.4178], [0.163, 0.425], [0.043, 0.4267], [0.066, 0.432], [0.133, 0.4354], [0.228, 0.428], [0.236, 0.4159], [0.274, 0.4106], [0.342, 0.4218], [0.459, 0.4193], [0.417, 0.4095], [0.313, 0.4031], [0.348, 0.3986], [0.337, 0.3932], [0.384, 0.3896], [0.402, 0.3807], [0.351, 0.3775], [0.371, 0.3724], [0.35, 0.3621], [0.386, 0.3583], [0.444, 0.3637], [0.505, 0.3602], [0.512, 0.3563], [0.459, 0.3565], [0.424, 0.3512], [0.464, 0.3453], [0.517, 0.3438], [0.547, 0.334], [0.473, 0.3336], [0.43, 0.3148], [0.376, 0.3212], [0.362, 0.3193], [0.346, 0.3071], [0.381, 0.3026], [0.396, 0.2919], [0.359, 0.3033], [0.308, 0.309], [0.289, 0.3065], [0.368, 0.279], [0.279, 0.2996], [0.245, 0.2958], [0.206, 0.2977], [0.172, 0.2917], [0.25, 0.2808], [0.172, 0.2879], [0.153, 0.2835], [0.109, 0.2943], [0.087, 0.2892], [0.116, 0.2834], [0.074, 0.2809], [0.081, 0.2706], [0.036, 0.2702]]},
        {tipo: 'dibujo', puntos: [[-0.25, 0.362], [-0.2, 0.374], [-0.1, 0.38], [0.05, 0.3805], [0.17, 0.376], [0.25, 0.368], [0.28, 0.355], [0.25, 0.343], [0.1, 0.334], [-0.05, 0.334], [-0.15, 0.339], [-0.24, 0.351]]},
        {tipo: 'dibujo', puntos: [[-0.04, 0.348], [-0.051, 0.351], [-0.08, 0.3532], [-0.12, 0.354], [-0.16, 0.3532], [-0.189, 0.351], [-0.2, 0.348], [-0.189, 0.345], [-0.16, 0.3428], [-0.12, 0.342], [-0.08, 0.3428], [-0.051, 0.345]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.3495], [0.067, 0.3537], [0.045, 0.3569], [0.015, 0.358], [-0.015, 0.3569], [-0.037, 0.3537], [-0.045, 0.3495], [-0.037, 0.3453], [-0.015, 0.3421], [0.015, 0.341], [0.045, 0.3421], [0.067, 0.3452]]},
        {tipo: 'dibujo', puntos: [[0.207, 0.3465], [0.199, 0.3497], [0.176, 0.3521], [0.145, 0.353], [0.114, 0.3521], [0.091, 0.3497], [0.083, 0.3465], [0.091, 0.3432], [0.114, 0.3409], [0.145, 0.34], [0.176, 0.3409], [0.199, 0.3432]]},
        {tipo: 'dibujo', puntos: [[-0.005, 0.338], [-0.012, 0.3407], [-0.032, 0.3428], [-0.06, 0.3435], [-0.087, 0.3428], [-0.108, 0.3407], [-0.115, 0.338], [-0.108, 0.3353], [-0.088, 0.3332], [-0.06, 0.3325], [-0.032, 0.3332], [-0.012, 0.3353]]},
        {tipo: 'dibujo', puntos: [[0.12, 0.3365], [0.113, 0.3387], [0.093, 0.3404], [0.065, 0.341], [0.038, 0.3404], [0.017, 0.3387], [0.01, 0.3365], [0.017, 0.3343], [0.037, 0.3326], [0.065, 0.332], [0.093, 0.3326], [0.113, 0.3343]]},
        // La uva, la raya y los dos renglones de abajo.
        {tipo: 'texto', y: [0.2185, 0.2265], ancho: 0.638, x: -0.005, renglones: [{g: 0.008, largo: 1, palabras: [8, 9]}]},
        {tipo: 'dibujo', puntos: [[-0.565, 0.2055], [0, 0.2045], [0.545, 0.2052], [0.545, 0.204], [0, 0.2033], [-0.565, 0.2043]]},
        {tipo: 'texto', y: [0.1884, 0.1946], ancho: 0.583, x: -0.008, renglones: [{g: 0.0063, largo: 1, palabras: [8, 3, 7, 2]}]},
        {tipo: 'texto', y: [0.1754, 0.1816], ancho: 0.598, x: -0.005, renglones: [{g: 0.0063, largo: 1, palabras: [6, 9, 4, 2]}]},
        // 750 ML en relieve, abajo, y la cápsula café con su anillo.
        {tipo: 'texto', y: [0.0297, 0.0422], ancho: 0.233, x: -0.655, renglones: [{g: 0.0125, largo: 1, palabras: [3, 2]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.7955], [-1.15, 0.7955]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.983], [1.15, 0.983], [1.15, 0.9495], [-1.15, 0.9495]]}
      ],
    },
    high_note: {
      name: "High Note Malbec", asp: 4.165, yFull: 0.767, pourable: true,
      // La de High Note Malbec de 750 (tanda 16), de la foto de wine.com, añada
      // 2021. Vidrio oscuro: yFull, el 95 % del volumen.
      p: [[0,0.4347], [0.0064,0.7147], [0.0134,0.84], [0.0262,0.9093], [0.0557,0.9589], [0.1524,0.952], [0.4731,0.9973], [0.6376,0.9999], [0.6581,0.966], [0.6793,0.8835], [0.7004,0.7457], [0.7247,0.5123], [0.7356,0.4498], [0.7465,0.4147], [0.7791,0.3921], [0.9123,0.3945], [0.9187,0.3764], [0.9251,0.3944], [0.9411,0.3972], [0.9641,0.3711], [0.9872,0.381], [0.9962,0.3415], [1,0.2706]],
      // Las marcas (tanda 16, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca da la vuelta.
        {tipo: 'dibujo', puntos: [[-1.15, 0.584], [-0.9, 0.581], [-0.5, 0.5785], [0, 0.5775], [0.5, 0.5785], [0.9, 0.581], [1.15, 0.584], [1.15, 0.177], [0.93, 0.172], [0.6, 0.1645], [0.3, 0.161], [0, 0.16], [-0.3, 0.161], [-0.6, 0.1655], [-0.93, 0.172], [-1.15, 0.177]]},
        // La mujer del bandoneón sobre las flores y el halcón, dibujo GRANDE, por su
        // contorno; dentro, el sombrero de flores, el bandoneón, el globo y la campana.
        {tipo: 'dibujo', puntos: [[-0.145, 0.5615], [-0.01, 0.545], [0.1, 0.552], [0.18, 0.557], [0.14, 0.546], [0.2, 0.544], [0.25, 0.537], [0.3, 0.536], [0.32, 0.528], [0.3, 0.52], [0.31, 0.508], [0.31, 0.5], [0.36, 0.498], [0.4, 0.488], [0.44, 0.474], [0.5, 0.463], [0.53, 0.457], [0.61, 0.457], [0.65, 0.448], [0.675, 0.436], [0.655, 0.43], [0.55, 0.425], [0.45, 0.4215], [0.35, 0.424], [0.27, 0.429], [0.295, 0.42], [0.29, 0.41], [0.34, 0.414], [0.4, 0.417], [0.44, 0.413], [0.45, 0.4], [0.51, 0.385], [0.55, 0.36], [0.57, 0.327], [0.5, 0.3495], [0.475, 0.334], [0.46, 0.35], [0.42, 0.362], [0.37, 0.37], [0.36, 0.356], [0.34, 0.3525], [0.39, 0.34], [0.42, 0.322], [0.4, 0.305], [0.33, 0.294], [0.34, 0.281], [0.28, 0.278], [0.15, 0.28], [0.16, 0.275], [0.09, 0.281], [0.06, 0.272], [-0.03, 0.265], [-0.08, 0.2715], [-0.17, 0.267], [-0.23, 0.277], [-0.22, 0.288], [-0.29, 0.299], [-0.22, 0.305], [-0.32, 0.309], [-0.36, 0.322], [-0.38, 0.335], [-0.45, 0.3265], [-0.42, 0.339], [-0.44, 0.35], [-0.43, 0.365], [-0.39, 0.377], [-0.32, 0.379], [-0.42, 0.387], [-0.39, 0.395], [-0.32, 0.398], [-0.36, 0.407], [-0.34, 0.421], [-0.26, 0.427], [-0.2, 0.438], [-0.15, 0.444], [-0.14, 0.4565], [-0.3, 0.458], [-0.39, 0.46], [-0.38, 0.469], [-0.32, 0.48], [-0.24, 0.49], [-0.12, 0.4965], [-0.13, 0.501], [0, 0.503], [-0.03, 0.5055], [-0.1, 0.509], [-0.12, 0.52], [-0.18, 0.526], [-0.16, 0.537], [-0.08, 0.542], [-0.04, 0.5435]]},
        {tipo: 'dibujo', puntos: [[0, 0.536], [0.05, 0.5445], [0.2, 0.5435], [0.25, 0.533], [0.26, 0.521], [0.28, 0.512], [0.25, 0.5], [0.17, 0.4955], [0.14, 0.505], [0.17, 0.512], [0.1, 0.518], [0.02, 0.5215]]},
        {tipo: 'dibujo', puntos: [[0.09, 0.4725], [0.2, 0.468], [0.3, 0.456], [0.42, 0.451], [0.53, 0.457], [0.61, 0.457], [0.65, 0.448], [0.675, 0.436], [0.655, 0.43], [0.55, 0.425], [0.45, 0.4215], [0.35, 0.424], [0.2, 0.432], [0.09, 0.4365], [-0.01, 0.4445], [0.03, 0.46]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.467], [0.09, 0.4375], [0.09, 0.4363], [0.2, 0.4658]]},
        {tipo: 'dibujo', puntos: [[-0.05, 0.3905], [0.02, 0.3925], [0.12, 0.39], [0.22, 0.379], [0.27, 0.365], [0.28, 0.35], [0.22, 0.34], [0.1, 0.332], [0, 0.3215], [-0.08, 0.325], [-0.15, 0.337], [-0.18, 0.352], [-0.16, 0.37], [-0.11, 0.383]]},
        {tipo: 'dibujo', puntos: [[0.1, 0.334], [0.3, 0.35], [0.38, 0.34], [0.42, 0.322], [0.4, 0.305], [0.3, 0.294], [0.2, 0.291], [0.12, 0.296], [0.08, 0.305], [0.1, 0.318]]},
        // Los cerros de la izquierda, tenues.
        {tipo: 'dibujo', puntos: [[-1.15, 0.499], [-0.9, 0.505], [-0.82, 0.497], [-0.75, 0.489], [-0.65, 0.476], [-0.55, 0.4735], [-0.42, 0.468], [-0.42, 0.462], [-0.47, 0.452], [-0.47, 0.443], [-0.6, 0.4415], [-0.7, 0.45], [-0.78, 0.46], [-0.85, 0.475], [-0.95, 0.485], [-1.15, 0.482]]},
        // High Note, MALBEC y el valle.
        {tipo: 'texto', y: [0.224, 0.2435], ancho: 0.584, x: 0.005, arco: -0.019, renglones: [{g: 0.0195, largo: 1, palabras: [4, 4]}]},
        {tipo: 'texto', y: [0.1973, 0.2068], ancho: 0.275, renglones: [{g: 0.0095, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.1847, 0.1908], ancho: 0.671, x: -0.01, arco: -0.02, renglones: [{g: 0.006, largo: 1, palabras: [3, 6, 7, 9]}]},
        // La tapa negra y su disco rojo.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.805], [-1.15, 0.805]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.9825], [-1.15, 0.9825]]}
      ],
    },
    // </tanda16>
    // <tanda17>
    eagle_rare: {
      name: "Eagle Rare 10", asp: 4.583, yFull: 0.759, base: [0.061, 0.082], pourable: true,
      // La de Eagle Rare 10 de 750 (tanda 17), de una tienda que la vende con el
      // mismo código de barras. yFull vista en el cuello.
      p: [[0,0.3482], [0.0078,0.747], [0.0143,0.8661], [0.0273,0.9762], [0.6175,0.9999], [0.6416,0.9486], [0.6591,0.8666], [0.6766,0.737], [0.7013,0.4523], [0.7162,0.3957], [0.8942,0.372], [0.9266,0.4076], [0.95,0.4041], [0.9578,0.3841], [0.989,0.3926], [0.9948,0.3625], [1,0.1865]],
      // Las marcas (tanda 17, 2026-12-30), medidas en la misma foto.
      marcas: [
        // El nombre, impreso en el vidrio y CALCADO, con sus estrellas.
        {tipo: 'dibujo', puntos: [[0.679, 0.4251], [0.512, 0.425], [0.399, 0.4303], [0.289, 0.4403], [0.173, 0.4568], [0.092, 0.4662], [0.024, 0.4716], [-0.042, 0.4732], [-0.065, 0.4748], [-0.196, 0.453], [-0.262, 0.4445], [-0.339, 0.4369], [-0.44, 0.429], [-0.482, 0.4271], [-0.53, 0.4271], [-0.602, 0.4312], [-0.634, 0.4377], [-0.619, 0.4425], [-0.577, 0.4463], [-0.518, 0.4471], [-0.469, 0.4442], [-0.476, 0.4419], [-0.536, 0.4443], [-0.579, 0.4396], [-0.585, 0.437], [-0.571, 0.4342], [-0.518, 0.431], [-0.458, 0.4316], [-0.366, 0.4403], [-0.213, 0.4623], [0.004, 0.5058], [0.036, 0.5093], [0.08, 0.511], [0.113, 0.5156], [0.101, 0.5165], [0.036, 0.5159], [-0.024, 0.514], [-0.173, 0.4855], [-0.289, 0.4721], [-0.405, 0.4641], [-0.512, 0.4601], [-0.655, 0.4594], [-0.714, 0.4609], [-0.782, 0.4649], [-0.799, 0.4669], [-0.792, 0.469], [-0.708, 0.4634], [-0.571, 0.4627], [-0.476, 0.466], [-0.411, 0.4699], [-0.279, 0.4825], [-0.159, 0.5006], [-0.112, 0.5104], [-0.131, 0.5112], [-0.226, 0.5073], [-0.307, 0.4974], [-0.39, 0.4896], [-0.452, 0.4849], [-0.554, 0.4797], [-0.613, 0.4789], [-0.696, 0.4797], [-0.746, 0.4825], [-0.787, 0.4877], [-0.812, 0.4948], [-0.818, 0.5052], [-0.787, 0.5195], [-0.758, 0.5253], [-0.708, 0.5315], [-0.649, 0.5371], [-0.548, 0.5439], [-0.537, 0.5519], [-0.508, 0.5584], [-0.44, 0.5659], [-0.369, 0.5716], [-0.208, 0.5789], [-0.143, 0.5795], [-0.107, 0.5776], [-0.024, 0.5775], [0, 0.5756], [0.006, 0.5734], [-0.01, 0.5682], [-0.048, 0.5646], [-0.058, 0.5649], [-0.039, 0.5695], [-0.048, 0.5742], [-0.113, 0.5743], [-0.179, 0.5721], [-0.244, 0.5735], [-0.369, 0.5658], [-0.435, 0.56], [-0.478, 0.5519], [-0.47, 0.5479], [-0.357, 0.5497], [-0.262, 0.549], [-0.259, 0.5481], [-0.28, 0.5464], [-0.399, 0.545], [-0.506, 0.5405], [-0.574, 0.5357], [-0.682, 0.5247], [-0.716, 0.5195], [-0.753, 0.5097], [-0.746, 0.4994], [-0.705, 0.4922], [-0.649, 0.4875], [-0.601, 0.4855], [-0.56, 0.4854], [-0.512, 0.4868], [-0.381, 0.4953], [-0.285, 0.5045], [-0.286, 0.5066], [-0.321, 0.5065], [-0.365, 0.5091], [-0.365, 0.5117], [-0.333, 0.5151], [-0.268, 0.5184], [-0.173, 0.5203], [-0.167, 0.5194], [-0.286, 0.5138], [-0.293, 0.5117], [-0.286, 0.5109], [-0.244, 0.5115], [-0.19, 0.5152], [-0.179, 0.5135], [-0.161, 0.5133], [-0.089, 0.5153], [-0.052, 0.5227], [-0.048, 0.5262], [-0.113, 0.525], [-0.155, 0.5274], [-0.214, 0.5247], [-0.238, 0.5284], [-0.298, 0.5252], [-0.321, 0.5252], [-0.347, 0.5273], [-0.353, 0.5305], [-0.329, 0.5357], [-0.256, 0.5424], [-0.22, 0.5438], [-0.125, 0.5431], [-0.123, 0.5409], [-0.177, 0.5318], [-0.167, 0.5302], [-0.137, 0.5317], [-0.104, 0.537], [-0.06, 0.5411], [0.006, 0.5426], [0.009, 0.5416], [-0.057, 0.5357], [-0.079, 0.5318], [-0.083, 0.5299], [-0.071, 0.5283], [-0.027, 0.5312], [0, 0.5348], [0.03, 0.5423], [0.107, 0.5476], [0.125, 0.5475], [0.016, 0.5253], [-0.007, 0.5175], [0.131, 0.5198], [0.268, 0.519], [0.321, 0.5159], [0.365, 0.5097], [0.378, 0.5052], [0.378, 0.5], [0.345, 0.4919], [0.27, 0.4851], [0.095, 0.4781], [0.051, 0.4747], [0.107, 0.4723], [0.185, 0.4664], [0.342, 0.4455], [0.42, 0.4377], [0.554, 0.4297], [0.601, 0.4283], [0.714, 0.429], [0.798, 0.4336], [0.891, 0.4422], [0.906, 0.4422], [0.893, 0.4393], [0.81, 0.4323]]},
        {tipo: 'dibujo', puntos: [[0.536, 0.47], [0.512, 0.4707], [0.498, 0.4727], [0.534, 0.4825], [0.53, 0.4837], [0.464, 0.4752], [0.399, 0.4706], [0.373, 0.4708], [0.363, 0.4738], [0.304, 0.4699], [0.268, 0.4699], [0.248, 0.4721], [0.247, 0.4753], [0.301, 0.4838], [0.369, 0.4885], [0.405, 0.4893], [0.466, 0.4877], [0.421, 0.4779], [0.429, 0.4757], [0.454, 0.4773], [0.518, 0.4873], [0.554, 0.4904], [0.577, 0.4899], [0.601, 0.4861], [0.649, 0.4891], [0.673, 0.4861], [0.72, 0.4904], [0.756, 0.4899], [0.762, 0.4883], [0.752, 0.4857], [0.726, 0.4829], [0.702, 0.4821], [0.688, 0.4792], [0.702, 0.4758], [0.746, 0.4779], [0.729, 0.4734], [0.69, 0.4713], [0.666, 0.4721], [0.652, 0.4753], [0.661, 0.4831], [0.631, 0.4844], [0.611, 0.4838], [0.576, 0.4799], [0.549, 0.4714]]},
        {tipo: 'dibujo', puntos: [[0.238, 0.5245], [0.201, 0.5266], [0.188, 0.5292], [0.192, 0.5318], [0.179, 0.5334], [0.089, 0.5251], [0.06, 0.524], [0.045, 0.5253], [0.097, 0.5331], [0.23, 0.5656], [0.292, 0.5749], [0.399, 0.5853], [0.554, 0.5956], [0.571, 0.5955], [0.565, 0.594], [0.518, 0.5918], [0.42, 0.5838], [0.36, 0.5773], [0.302, 0.5688], [0.236, 0.5558], [0.165, 0.5383], [0.166, 0.5364], [0.202, 0.5375], [0.268, 0.543], [0.315, 0.545], [0.339, 0.5443], [0.354, 0.5422], [0.336, 0.539], [0.304, 0.5362], [0.256, 0.5346], [0.241, 0.5318], [0.256, 0.5297], [0.28, 0.5296], [0.339, 0.5332], [0.335, 0.5305], [0.298, 0.5264]]},
        {tipo: 'dibujo', puntos: [[-0.173, 0.557], [-0.181, 0.5578], [-0.174, 0.563], [-0.143, 0.5684], [-0.107, 0.5704], [-0.077, 0.5696], [-0.07, 0.5656], [-0.115, 0.5656]]},
        {tipo: 'dibujo', puntos: [[-0.036, 0.5512], [-0.077, 0.5511], [-0.093, 0.5532], [-0.09, 0.5552], [-0.054, 0.5574], [-0.024, 0.556], [-0.022, 0.5539]]},
        {tipo: 'dibujo', puntos: [[0.089, 0.5842], [0.048, 0.5842], [0.034, 0.5864], [0.036, 0.5879], [0.071, 0.5909], [0.103, 0.5883]]},
        {tipo: 'dibujo', puntos: [[-0.036, 0.5888], [-0.083, 0.5889], [-0.09, 0.5922], [-0.048, 0.595], [-0.022, 0.5929]]},
        {tipo: 'dibujo', puntos: [[-0.208, 0.583], [-0.246, 0.5831], [-0.258, 0.587], [-0.232, 0.5891], [-0.2, 0.5883], [-0.191, 0.587]]},
        {tipo: 'dibujo', puntos: [[0.113, 0.5589], [0.071, 0.5589], [0.058, 0.5623], [0.089, 0.5651], [0.119, 0.5638], [0.127, 0.5623]]},
        {tipo: 'dibujo', puntos: [[0.149, 0.5726], [0.107, 0.5725], [0.094, 0.5766], [0.125, 0.5787], [0.161, 0.5767]]},
        // AGED 10 YEARS, el 10 grande y aparte.
        {tipo: 'texto', y: [0.3898, 0.3982], ancho: 0.175, x: -0.376, renglones: [{g: 0.0085, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.3795, 0.4095], ancho: 0.153, x: -0.008, renglones: [{g: 0.03, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.3908, 0.3992], ancho: 0.203, x: 0.398, rot: 1.3, renglones: [{g: 0.0085, largo: 1, palabras: [5]}]},
        // El águila, con la cabeza y los aros del agua.
        {tipo: 'dibujo', puntos: [[-1.03, 0.405], [-0.99, 0.411], [-0.96, 0.4], [-0.92, 0.424], [-0.88, 0.402], [-0.84, 0.4245], [-0.78, 0.398], [-0.755, 0.413], [-0.68, 0.401], [-0.6, 0.388], [-0.5, 0.366], [-0.35, 0.344], [-0.22, 0.325], [-0.13, 0.305], [-0.05, 0.28], [0.01, 0.267], [0.06, 0.271], [0.14, 0.284], [0.16, 0.3], [0.18, 0.334], [0.22, 0.323], [0.27, 0.3445], [0.31, 0.328], [0.36, 0.342], [0.45, 0.324], [0.55, 0.306], [0.61, 0.29], [0.56, 0.275], [0.44, 0.262], [0.35, 0.25], [0.42, 0.238], [0.45, 0.227], [0.43, 0.213], [0.39, 0.207], [0.35, 0.215], [0.24, 0.219], [0.16, 0.21], [0.2, 0.199], [0.3, 0.187], [0.43, 0.185], [0.44, 0.176], [0.29, 0.174], [0.26, 0.162], [0.18, 0.162], [0.1, 0.17], [-0.05, 0.172], [-0.17, 0.183], [-0.42, 0.187], [-0.55, 0.2], [-0.63, 0.21], [-0.65, 0.226], [-0.5, 0.219], [-0.35, 0.216], [-0.2, 0.229], [-0.25, 0.219], [-0.4, 0.221], [-0.48, 0.24], [-0.58, 0.26], [-0.7, 0.288], [-0.77, 0.312], [-0.8, 0.336], [-0.88, 0.348], [-0.93, 0.366], [-1.03, 0.38]]},
        {tipo: 'dibujo', puntos: [[0.35, 0.25], [0.2, 0.258], [0.19, 0.243], [0.13, 0.236], [0.2, 0.229], [0.24, 0.219], [0.24, 0.2178], [0.2, 0.2278], [0.13, 0.2348], [0.19, 0.2418], [0.2, 0.2568], [0.35, 0.2488]]},
        {tipo: 'dibujo', puntos: [[0.65, 0.1535], [0.618, 0.1563], [0.528, 0.1586], [0.397, 0.1598], [0.253, 0.1598], [0.122, 0.1586], [0.032, 0.1563], [0, 0.1535], [0.032, 0.1507], [0.122, 0.1484], [0.253, 0.1472], [0.397, 0.1472], [0.528, 0.1484], [0.618, 0.1507]]},
        {tipo: 'dibujo', puntos: [[0.5, 0.1535], [0.483, 0.1548], [0.436, 0.1558], [0.368, 0.1564], [0.292, 0.1564], [0.224, 0.1558], [0.177, 0.1548], [0.16, 0.1535], [0.177, 0.1522], [0.224, 0.1512], [0.292, 0.1506], [0.368, 0.1506], [0.436, 0.1512], [0.483, 0.1522]]},
        // Los tres renglones de abajo.
        {tipo: 'texto', y: [0.1295, 0.138], ancho: 0.643, x: 0.025, rot: 0.6, arco: -0.014, renglones: [{g: 0.0085, largo: 1, palabras: [8, 8]}]},
        {tipo: 'texto', y: [0.1142, 0.1227], ancho: 0.588, x: 0.02, rot: 0.5, arco: -0.016, renglones: [{g: 0.0085, largo: 1, palabras: [7, 7]}]},
        {tipo: 'texto', y: [0.0927, 0.0983], ancho: 0.214, x: -0.01, renglones: [{g: 0.0055, largo: 1, palabras: [3, 7]}]},
        // La cápsula gris, con sus dos anillos y la fila de estrellas.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8065], [-1.15, 0.8065]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8465], [1.15, 0.8465], [1.15, 0.8145], [-1.15, 0.8145]]},
        {tipo: 'sello', y: 0.8295, x: -0.777, r: 0.003, renglones: []},
        {tipo: 'sello', y: 0.8295, x: -0.429, r: 0.003, renglones: []},
        {tipo: 'sello', y: 0.8295, x: 0, r: 0.003, renglones: []},
        {tipo: 'sello', y: 0.8295, x: 0.402, r: 0.003, renglones: []},
        {tipo: 'sello', y: 0.8295, x: 0.75, r: 0.003, renglones: []},
        {tipo: 'dibujo', puntos: [[-1.15, 0.912], [1.15, 0.912], [1.15, 0.9108], [-1.15, 0.9108]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.957], [1.15, 0.957], [1.15, 0.9558], [-1.15, 0.9558]]}
      ],
    },
    eh_taylor: {
      name: "Colonel E.H. Taylor Small Batch", asp: 4.413, yFull: 0.74, base: [0.078, 0.092], pourable: true,
      // La de E.H. Taylor Small Batch de 750 (tanda 17): es la que trae la factura
      // de Crown. Foto de una tienda. yFull vista en el cuello.
      p: [[0,0.1042], [0.002,0.3443], [0.0151,0.7118], [0.0269,0.8304], [0.0407,0.8778], [0.5666,1], [0.5882,0.9779], [0.6072,0.909], [0.6256,0.771], [0.6446,0.5167], [0.6544,0.4668], [0.7567,0.4712], [0.8144,0.4235], [0.8793,0.3447], [0.8859,0.3464], [0.897,0.3876], [0.9869,0.3524], [0.9915,0.3357], [0.9948,0.2915], [1,0.0699]],
      // Las marcas (tanda 17, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta: el panel del frente y sus dos alas, que dan la vuelta.
        {tipo: 'dibujo', puntos: [[-0.67, 0.5315], [0.67, 0.531], [0.735, 0.521], [0.72, 0.39], [0.76, 0.3845], [1.15, 0.394], [1.15, 0.247], [0.78, 0.239], [0.705, 0.234], [0.685, 0.105], [0.62, 0.0885], [0.3, 0.083], [0, 0.0815], [-0.4, 0.083], [-0.62, 0.0885], [-0.685, 0.105], [-0.7, 0.234], [-0.76, 0.24], [-1.15, 0.25], [-1.15, 0.395], [-0.76, 0.385], [-0.72, 0.39], [-0.735, 0.521]]},
        {tipo: 'dibujo', puntos: [[-0.66, 0.524], [0, 0.5225], [0.66, 0.524], [0.65, 0.31], [0.635, 0.096], [0.3, 0.0875], [0, 0.0855], [-0.3, 0.0875], [-0.64, 0.096], [-0.655, 0.31]]},
        // COLONEL E.H. / TAYLOR / SMALL BATCH, cada uno a su tamaño.
        {tipo: 'texto', y: [0.4997, 0.5102], ancho: 0.658, renglones: [{g: 0.0105, largo: 1, palabras: [7, 3]}]},
        {tipo: 'texto', y: [0.4552, 0.4912], ancho: 0.658, renglones: [{g: 0.036, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.4358, 0.4448], ancho: 0.518, renglones: [{g: 0.009, largo: 1, palabras: [5, 5]}]},
        // El escudo de 1ST y AND ONLY.
        {tipo: 'dibujo', puntos: [[0.21, 0.4055], [0.19, 0.4105], [0.133, 0.4145], [0.051, 0.4167], [-0.041, 0.4167], [-0.123, 0.4145], [-0.18, 0.4105], [-0.2, 0.4055], [-0.18, 0.4005], [-0.123, 0.3965], [-0.041, 0.3943], [0.051, 0.3943], [0.133, 0.3965], [0.19, 0.4005]]},
        {tipo: 'texto', y: [0.4013, 0.4098], ancho: 0.105, x: 0.005, renglones: [{g: 0.0085, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.3915, 0.397], ancho: 0.231, x: 0.01, rot: 0.5, arco: -0.096, renglones: [{g: 0.0055, largo: 1, palabras: [3, 4]}]},
        // Los renglones de lado: STRAIGHT KENTUCKY BOURBON WHISKEY, el tenue OF TOPMOST
        // CLASS, E.H. TAYLOR JR. y la letra chica.
        {tipo: 'texto', y: [0.2629, 0.2691], ancho: 1.171, x: -0.579, rot: 90, renglones: [{g: 0.0062, largo: 1, palabras: [8, 8, 7, 7]}]},
        {tipo: 'texto', y: [0.2745, 0.2796], ancho: 0.604, x: -0.463, rot: 90, renglones: [{g: 0.0051, largo: 1, palabras: [2, 7, 5]}]},
        {tipo: 'texto', y: [0.2563, 0.2647], ancho: 0.859, x: 0.537, rot: 90, renglones: [{g: 0.0085, largo: 1, palabras: [3, 6, 3]}]},
        {tipo: 'texto', y: [0.2614, 0.2636], ancho: 1.045, x: 0.621, rot: 90, renglones: [{g: 0.0023, largo: 1, palabras: [4, 6, 4, 8, 6, 3, 9]}]},
        // La firma: los tres óvalos, sus trazos largos y Taylor; y la cinta con su letra.
        {tipo: 'dibujo', puntos: [[0.3, 0.198], [0.282, 0.2202], [0.23, 0.2398], [0.15, 0.2543], [0.052, 0.262], [-0.052, 0.262], [-0.15, 0.2543], [-0.23, 0.2398], [-0.282, 0.2202], [-0.3, 0.198], [-0.282, 0.1758], [-0.23, 0.1562], [-0.15, 0.1417], [-0.052, 0.134], [0.052, 0.134], [0.15, 0.1417], [0.23, 0.1562], [0.282, 0.1758]]},
        {tipo: 'dibujo', puntos: [[0.235, 0.1885], [0.22, 0.2041], [0.175, 0.2177], [0.108, 0.2279], [0.024, 0.2333], [-0.064, 0.2333], [-0.147, 0.2279], [-0.215, 0.2177], [-0.26, 0.2041], [-0.275, 0.1885], [-0.26, 0.1729], [-0.215, 0.1593], [-0.148, 0.1491], [-0.064, 0.1437], [0.024, 0.1437], [0.107, 0.1491], [0.175, 0.1593], [0.22, 0.1729]]},
        {tipo: 'dibujo', puntos: [[0.175, 0.191], [0.163, 0.204], [0.128, 0.2154], [0.074, 0.2239], [0.007, 0.2284], [-0.063, 0.2284], [-0.129, 0.2239], [-0.184, 0.2154], [-0.219, 0.204], [-0.231, 0.191], [-0.219, 0.178], [-0.184, 0.1666], [-0.13, 0.1581], [-0.063, 0.1536], [0.007, 0.1536], [0.073, 0.1581], [0.128, 0.1666], [0.163, 0.178]]},
        {tipo: 'dibujo', puntos: [[0.011, 0.1681], [-0.319, 0.2111], [-0.281, 0.2149], [0.049, 0.1719]]},
        {tipo: 'dibujo', puntos: [[-0.3, 0.213], [-0.6, 0.261], [-0.7, 0.279], [-0.8, 0.312], [-0.8, 0.3108], [-0.7, 0.2778], [-0.6, 0.2598], [-0.3, 0.2118]]},
        {tipo: 'dibujo', puntos: [[-0.78, 0.302], [-0.65, 0.267], [-0.45, 0.2545], [-0.3, 0.2515], [-0.15, 0.256], [-0.1, 0.262], [-0.2, 0.263], [-0.28, 0.246], [-0.3, 0.215], [-0.3, 0.2138], [-0.28, 0.2448], [-0.2, 0.2618], [-0.1, 0.2608], [-0.15, 0.2548], [-0.3, 0.2503], [-0.45, 0.2533], [-0.65, 0.2658], [-0.78, 0.3008]]},
        {tipo: 'dibujo', puntos: [[-0.55, 0.34], [-0.4, 0.318], [-0.2, 0.3], [0, 0.279], [0.19, 0.258], [0.19, 0.2568], [0, 0.2778], [-0.2, 0.2988], [-0.4, 0.3168], [-0.55, 0.3388]]},
        {tipo: 'dibujo', puntos: [[0.03, 0.28], [-0.1, 0.2785], [-0.2, 0.281], [-0.25, 0.287], [-0.23, 0.296], [-0.3, 0.296], [-0.42, 0.311], [-0.55, 0.34], [-0.55, 0.3388], [-0.42, 0.3098], [-0.3, 0.2948], [-0.23, 0.2948], [-0.25, 0.2858], [-0.2, 0.2798], [-0.1, 0.2773], [0.03, 0.2788]]},
        {tipo: 'dibujo', puntos: [[-0.23, 0.36], [0, 0.35], [0.19, 0.338], [0.35, 0.318], [0.48, 0.298], [0.48, 0.2968], [0.35, 0.3168], [0.19, 0.3368], [0, 0.3488], [-0.23, 0.3588]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.338], [0, 0.32], [0.2, 0.29], [0.38, 0.268], [0.46, 0.255], [0.46, 0.2538], [0.38, 0.2668], [0.2, 0.2888], [0, 0.3188], [-0.17, 0.3368]]},
        {tipo: 'dibujo', puntos: [[-0.36, 0.3775], [-0.28, 0.3765], [-0.1, 0.3625], [0.1, 0.346], [0.2, 0.336], [0.05, 0.343], [-0.2, 0.36], [-0.35, 0.374]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.371], [-0.1, 0.3665], [0, 0.3645], [0.1, 0.373], [0.2, 0.3765], [0.28, 0.374], [0.28, 0.3728], [0.2, 0.3753], [0.1, 0.3718], [0, 0.3633], [-0.1, 0.3653], [-0.14, 0.3698]]},
        {tipo: 'texto', y: [0.2904, 0.3017], ancho: 0.427, x: 0.168, rot: 80, renglones: [{g: 0.0113, largo: 1, palabras: [6, 2]}]},
        {tipo: 'dibujo', puntos: [[0.22, 0.3765], [0.3, 0.3735], [0.37, 0.36], [0.405, 0.34], [0.41, 0.3], [0.4, 0.25], [0.395, 0.2], [0.42, 0.18], [0.475, 0.1615], [0.4, 0.169], [0.35, 0.19], [0.33, 0.22], [0.33, 0.3], [0.32, 0.34], [0.29, 0.362]]},
        {tipo: 'texto', y: [0.2655, 0.2695], ancho: 0.72, x: 0.384, rot: 90, renglones: [{g: 0.004, largo: 1, palabras: [3, 9, 6, 10]}]},
        // BOTTLED IN BOND y el grado, en sonrisa.
        {tipo: 'texto', y: [0.1103, 0.1288], ancho: 0.66, arco: -0.047, renglones: [{g: 0.0185, largo: 1, palabras: [7, 2, 4]}]},
        {tipo: 'texto', y: [0.098, 0.104], ancho: 0.642, x: -0.014, rot: -0.9, arco: -0.041, renglones: [{g: 0.006, largo: 1, palabras: [3, 7, 4, 6, 5]}]},
        // Los retratos de las alas: él a la izquierda, la destilería a la derecha.
        {tipo: 'dibujo', puntos: [[-1.15, 0.378], [-0.75, 0.3695], [-0.735, 0.253], [-1.15, 0.265]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.37], [-0.88, 0.365], [-0.83, 0.35], [-0.9, 0.335], [-0.86, 0.315], [-0.79, 0.295], [-0.8, 0.28], [-0.9, 0.262], [-1.15, 0.266]]},
        {tipo: 'dibujo', puntos: [[0.75, 0.368], [1.15, 0.377], [1.15, 0.262], [0.74, 0.2515]]},
        {tipo: 'dibujo', puntos: [[0.8, 0.345], [0.87, 0.365], [1.15, 0.363], [1.15, 0.264], [0.77, 0.264], [0.76, 0.275], [0.78, 0.3]]},
        // La tira de papel del cuello, con su letra de lado y el sello de 100 PROOF; el
        // corcho, el labio y la pestaña dorada.
        {tipo: 'dibujo', puntos: [[-0.215, 0.9995], [0.24, 0.9995], [0.245, 0.737], [-0.215, 0.737]]},
        {tipo: 'texto', y: [0.8746, 0.8803], ancho: 2.032, x: -0.316, rot: 90, renglones: [{g: 0.0057, largo: 1, palabras: [7, 2, 4, 7, 5]}]},
        {tipo: 'texto', y: [0.8671, 0.8729], ancho: 1.858, x: 0.408, rot: 90, renglones: [{g: 0.0057, largo: 1, palabras: [2, 5, 10, 8]}]},
        {tipo: 'dibujo', puntos: [[0.19, 0.7605], [0.172, 0.7668], [0.122, 0.7718], [0.05, 0.7746], [-0.03, 0.7746], [-0.102, 0.7718], [-0.152, 0.7668], [-0.17, 0.7605], [-0.152, 0.7542], [-0.102, 0.7492], [-0.03, 0.7464], [0.05, 0.7464], [0.122, 0.7492], [0.172, 0.7542]]},
        {tipo: 'texto', y: [0.7552, 0.7637], ancho: 0.154, x: 0.027, renglones: [{g: 0.0085, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.7685, 0.7725], ancho: 0.193, x: 0.021, renglones: [{g: 0.004, largo: 1, palabras: [5]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.955], [1.15, 0.955], [1.15, 0.9538], [-1.15, 0.9538]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.891], [1.15, 0.891], [1.15, 0.8898], [-1.15, 0.8898]]},
        {tipo: 'dibujo', puntos: [[0.11, 0.972], [0.27, 0.968], [0.28, 0.955], [0.13, 0.959]]}
      ],
    },
    arborist: {
      name: "Vina Robles The Arborist", asp: 4.149, yFull: 0.768, pourable: true,
      // La de The Arborist de Vina Robles de 750 (tanda 17), de la foto de wine.com
      // (la de 2023). Vidrio oscuro: yFull, el 95 % del volumen.
      p: [[0,0.4695], [0.0051,0.7825], [0.0096,0.8859], [0.0179,0.9496], [0.0403,0.9993], [0.6157,0.9972], [0.6426,0.9684], [0.6752,0.8758], [0.7033,0.7402], [0.7347,0.5248], [0.7564,0.4475], [0.7922,0.4059], [0.9035,0.4031], [0.9143,0.3768], [0.9246,0.4031], [0.9501,0.4003], [0.9642,0.3788], [0.9853,0.3892], [0.9949,0.3427], [1,0.1919]],
      // Las marcas (tanda 17, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta negra da la vuelta, con sus dos rayas hundidas.
        {tipo: 'dibujo', puntos: [[-1.15, 0.557], [1.15, 0.557], [1.15, 0.1765], [-1.15, 0.1765]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.538], [1.15, 0.538], [1.15, 0.5368], [-1.15, 0.5368]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.198], [1.15, 0.198], [1.15, 0.1968], [-1.15, 0.1968]]},
        // El árbol dorado, que sale del canto izquierdo: la copa, el tronco y las ramas.
        {tipo: 'dibujo', puntos: [[-1.15, 0.5], [-0.92, 0.505], [-0.85, 0.515], [-0.72, 0.502], [-0.65, 0.494], [-0.55, 0.495], [-0.42, 0.486], [-0.33, 0.473], [-0.2, 0.473], [-0.13, 0.481], [0, 0.468], [0.1, 0.461], [0.2, 0.451], [0.24, 0.441], [0.17, 0.43], [0.2, 0.415], [0.32, 0.405], [0.27, 0.39], [0.22, 0.376], [0.31, 0.364], [0.24, 0.35], [0.35, 0.333], [0.38, 0.3175], [0.29, 0.311], [0.26, 0.3], [0.17, 0.298], [0.16, 0.275], [0.06, 0.277], [-0.05, 0.286], [-0.15, 0.29], [-0.3, 0.3], [-0.45, 0.301], [-0.6, 0.3], [-0.7, 0.304], [-0.78, 0.315], [-0.85, 0.3], [-1.15, 0.3]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.36], [-1, 0.33], [-0.93, 0.3], [-0.9, 0.27], [-0.86, 0.25], [-0.87, 0.22], [-0.95, 0.195], [-1.02, 0.18], [-0.5, 0.18], [-0.65, 0.192], [-0.74, 0.21], [-0.78, 0.235], [-0.78, 0.25], [-0.7, 0.258], [-0.6, 0.275], [-0.45, 0.274], [-0.3, 0.281], [-0.15, 0.2885], [-0.2, 0.293], [-0.4, 0.284], [-0.55, 0.286], [-0.7, 0.275], [-0.77, 0.265], [-0.74, 0.3], [-0.8, 0.32], [-0.85, 0.3], [-0.95, 0.335]]},
        {tipo: 'dibujo', puntos: [[-0.78, 0.31], [-0.72, 0.35], [-0.8, 0.4], [-0.78, 0.46], [-0.78, 0.4588], [-0.8, 0.3988], [-0.72, 0.3488], [-0.78, 0.3088]]},
        {tipo: 'dibujo', puntos: [[-0.55, 0.288], [-0.5, 0.32], [-0.35, 0.36], [-0.25, 0.41], [-0.25, 0.4088], [-0.35, 0.3588], [-0.5, 0.3188], [-0.55, 0.2868]]},
        {tipo: 'dibujo', puntos: [[-0.45, 0.3], [-0.25, 0.325], [-0.05, 0.345], [-0.05, 0.3438], [-0.25, 0.3238], [-0.45, 0.2988]]},
        // THE ARBORIST y VINA ROBLES, a su tamaño, y sus dos renglones chicos.
        {tipo: 'texto', y: [0.5042, 0.5178], ancho: 0.518, x: 0.368, renglones: [{g: 0.0135, largo: 1, palabras: [3, 8]}]},
        {tipo: 'texto', y: [0.488, 0.495], ancho: 0.183, x: 0.709, renglones: [{g: 0.007, largo: 1, palabras: [3, 5]}]},
        {tipo: 'texto', y: [0.242, 0.2575], ancho: 0.636, x: 0.255, rot: 0.6, renglones: [{g: 0.0155, largo: 1, palabras: [4, 6]}]},
        {tipo: 'texto', y: [0.223, 0.2295], ancho: 0.395, x: 0.495, renglones: [{g: 0.0065, largo: 1, palabras: [4, 1, 4, 6]}]},
        // La cápsula, su raya dorada y el anillo de rayitas.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.798], [-1.15, 0.798]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.809], [-0.42, 0.811], [-0.2, 0.8135], [0, 0.8145], [0.2, 0.8135], [0.42, 0.811], [1.15, 0.809], [1.15, 0.8078], [0.42, 0.8098], [0.2, 0.8123], [0, 0.8133], [-0.2, 0.8123], [-0.42, 0.8098], [-1.15, 0.8078]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.958], [1.15, 0.958], [1.15, 0.942], [-1.15, 0.942]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.916], [1.15, 0.916], [1.15, 0.9148], [-1.15, 0.9148]]}
      ],
    },
    combier_mure: {
      name: "Combier Liqueur de Mûre 700 ml", asp: 4.305, yFull: 0.798, pourable: true,
      // La de Combier Mûre de 700 ml (tanda 17), la botella nueva: su código de
      // barras es el de esta. Foto de NC ABC. yFull, el 95 % del volumen.
      p: [[0,0.4172], [0.0053,0.6953], [0.0112,0.8457], [0.0165,0.9167], [0.0231,0.9621], [0.0363,0.998], [0.1226,1], [0.1299,0.9848], [0.5695,0.9961], [0.5887,0.9892], [0.6144,0.948], [0.7403,0.5563], [0.7877,0.4358], [0.9183,0.4174], [0.9539,0.4341], [0.9677,0.4116], [0.9901,0.4234], [0.9954,0.3699], [1,0.1716]],
      // Las marcas (tanda 17, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca, con el borde de arriba en arco.
        {tipo: 'dibujo', puntos: [[-0.935, 0.521], [-0.8, 0.534], [-0.6, 0.5425], [-0.3, 0.549], [0, 0.5505], [0.3, 0.549], [0.6, 0.543], [0.8, 0.534], [0.91, 0.523], [0.915, 0.173], [0.82, 0.17], [-0.8, 0.1695], [-0.905, 0.171]]},
        // COMBIER: la C, grande, aparte.
        {tipo: 'texto', y: [0.4763, 0.5178], ancho: 0.105, x: -0.628, renglones: [{g: 0.0415, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.4845, 0.51], ancho: 0.593, x: 0.1, renglones: [{g: 0.0255, largo: 1, palabras: [6]}]},
        // La C grande del centro, con su raya blanca, las hojas, las moras y las flores.
        {tipo: 'dibujo', puntos: [[0.44, 0.404], [0.43, 0.418], [0.36, 0.432], [0.28, 0.441], [0.1, 0.4415], [0, 0.44], [-0.15, 0.432], [-0.27, 0.418], [-0.36, 0.4], [-0.4, 0.375], [-0.4, 0.35], [-0.36, 0.33], [-0.28, 0.31], [-0.15, 0.2975], [0, 0.292], [0.15, 0.2915], [0.3, 0.2965], [0.4, 0.3075], [0.45, 0.322], [0.44, 0.3325], [0.39, 0.33], [0.35, 0.317], [0.25, 0.305], [0.15, 0.301], [0, 0.302], [-0.08, 0.31], [-0.15, 0.325], [-0.19, 0.35], [-0.19, 0.375], [-0.15, 0.395], [-0.08, 0.408], [0, 0.413], [0.1, 0.415], [0.25, 0.413], [0.32, 0.407], [0.4, 0.403]]},
        {tipo: 'dibujo', puntos: [[0, 0.437], [-0.12, 0.425], [-0.2, 0.405], [-0.225, 0.38], [-0.225, 0.35], [-0.18, 0.32], [-0.1, 0.302], [0.05, 0.2955], [0.2, 0.2965], [0.2, 0.2953], [0.05, 0.2943], [-0.1, 0.3008], [-0.18, 0.3188], [-0.225, 0.3488], [-0.225, 0.3788], [-0.2, 0.4038], [-0.12, 0.4238], [0, 0.4358]]},
        {tipo: 'dibujo', puntos: [[-0.21, 0.446], [-0.1, 0.45], [0, 0.4465], [0.03, 0.441], [-0.1, 0.439]]},
        {tipo: 'dibujo', puntos: [[0.02, 0.453], [0.1, 0.446], [0.13, 0.441], [0.05, 0.4415]]},
        {tipo: 'dibujo', puntos: [[-0.62, 0.389], [-0.6, 0.41], [-0.5, 0.42], [-0.35, 0.42], [-0.45, 0.406], [-0.55, 0.392]]},
        {tipo: 'dibujo', puntos: [[-0.58, 0.421], [-0.48, 0.431], [-0.37, 0.432], [-0.34, 0.421], [-0.47, 0.419]]},
        {tipo: 'dibujo', puntos: [[-0.55, 0.346], [-0.42, 0.338], [-0.36, 0.322], [-0.28, 0.311], [-0.36, 0.311], [-0.46, 0.328]]},
        {tipo: 'dibujo', puntos: [[-0.415, 0.383], [-0.427, 0.3906], [-0.46, 0.3954], [-0.5, 0.3954], [-0.533, 0.3906], [-0.545, 0.383], [-0.533, 0.3754], [-0.5, 0.3706], [-0.46, 0.3706], [-0.427, 0.3754]]},
        {tipo: 'dibujo', puntos: [[-0.405, 0.357], [-0.417, 0.3646], [-0.45, 0.3694], [-0.49, 0.3694], [-0.523, 0.3646], [-0.535, 0.357], [-0.523, 0.3494], [-0.49, 0.3446], [-0.45, 0.3446], [-0.417, 0.3494]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.405], [0.181, 0.41], [0.131, 0.4131], [0.069, 0.4131], [0.019, 0.41], [0, 0.405], [0.019, 0.4], [0.069, 0.3969], [0.131, 0.3969], [0.181, 0.4]]},
        {tipo: 'dibujo', puntos: [[0.37, 0.32], [0.343, 0.3272], [0.27, 0.3326], [0.17, 0.3345], [0.07, 0.3326], [-0.003, 0.3272], [-0.03, 0.32], [-0.003, 0.3128], [0.07, 0.3074], [0.17, 0.3055], [0.27, 0.3074], [0.343, 0.3127]]},
        {tipo: 'dibujo', puntos: [[-0.18, 0.436], [-0.197, 0.4407], [-0.242, 0.4436], [-0.298, 0.4436], [-0.343, 0.4407], [-0.36, 0.436], [-0.343, 0.4313], [-0.298, 0.4284], [-0.242, 0.4284], [-0.197, 0.4313]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.358], [-0.12, 0.367], [-0.03, 0.37], [0.07, 0.365], [0.12, 0.355], [0.06, 0.347], [0, 0.34], [-0.08, 0.336], [-0.09, 0.348]]},
        // LIQUEUR en arco, DEPUIS, 1834, la firma y el sello tenues.
        {tipo: 'texto', y: [0.2525, 0.2645], ancho: 0.324, x: 0.01, arco: 0.094, renglones: [{g: 0.012, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.2415, 0.247], ancho: 0.269, x: 0.015, rot: 0.5, renglones: [{g: 0.0055, largo: 1, palabras: [1, 6, 1]}]},
        {tipo: 'texto', y: [0.2127, 0.2308], ancho: 0.228, x: 0.005, rot: 0.5, renglones: [{g: 0.018, largo: 1, palabras: [4]}]},
        {tipo: 'dibujo', puntos: [[0.43, 0.2805], [0.47, 0.276], [0.5, 0.292], [0.55, 0.297], [0.6, 0.29], [0.68, 0.301], [0.79, 0.306], [0.79, 0.3048], [0.68, 0.2998], [0.6, 0.2888], [0.55, 0.2958], [0.5, 0.2908], [0.47, 0.2748], [0.43, 0.2793]]},
        {tipo: 'sello', y: 0.2465, x: 0.649, r: 0.0195, renglones: []},
        // La faja morada en sonrisa, con sus dos banderas, MÛRE y DISTILLERIE ARTISANALE.
        {tipo: 'dibujo', puntos: [[-0.8, 0.2], [-0.4, 0.1935], [0, 0.191], [0.4, 0.1935], [0.82, 0.2025], [0.82, 0.1515], [0.4, 0.145], [0, 0.143], [-0.4, 0.1455], [-0.8, 0.152]]},
        {tipo: 'dibujo', puntos: [[-0.46, 0.1995], [-0.16, 0.199], [-0.16, 0.1915], [-0.46, 0.1935]]},
        {tipo: 'dibujo', puntos: [[0.175, 0.1995], [0.49, 0.2005], [0.49, 0.1945], [0.175, 0.1915]]},
        {tipo: 'texto', y: [0.1707, 0.1852], ancho: 0.335, x: 0.02, rot: 0.7, arco: -0.013, renglones: [{g: 0.0145, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.1593, 0.1668], ancho: 0.614, x: 0.015, arco: -0.021, renglones: [{g: 0.0075, largo: 1, palabras: [1, 11, 10, 1]}]},
        // En relieve en el vidrio: la firma del hombro, FRANCE, COMBIER, 1834 y los anillos.
        {tipo: 'dibujo', puntos: [[-0.86, 0.58], [-0.7, 0.615], [-0.55, 0.655], [-0.55, 0.6538], [-0.7, 0.6138], [-0.86, 0.5788]]},
        {tipo: 'dibujo', puntos: [[-0.62, 0.6], [-0.5, 0.63], [-0.4, 0.648], [-0.4, 0.6468], [-0.5, 0.6288], [-0.62, 0.5988]]},
        {tipo: 'dibujo', puntos: [[-0.42, 0.6], [-0.34, 0.604], [-0.33, 0.616], [-0.42, 0.624], [-0.34, 0.638], [-0.4, 0.646], [-0.5, 0.622]]},
        {tipo: 'dibujo', puntos: [[0.17, 0.66], [0.05, 0.655], [-0.03, 0.63], [-0.14, 0.62], [-0.17, 0.6], [-0.1, 0.58], [0.05, 0.58], [0.16, 0.596], [0.13, 0.613], [0.05, 0.605], [-0.05, 0.592]]},
        {tipo: 'texto', y: [0.6195, 0.6345], ancho: 0.355, x: 0.573, rot: 4.5, renglones: [{g: 0.015, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.1048, 0.1227], ancho: 0.33, x: 0.02, renglones: [{g: 0.018, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.0638, 0.0872], ancho: 0.485, x: 0.015, renglones: [{g: 0.0235, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.07, 0.09], ancho: 0.135, x: -0.835, rot: -3.6, renglones: [{g: 0.02, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.07, 0.09], ancho: 0.05, x: 0.73, rot: 9.8, renglones: [{g: 0.02, largo: 1, palabras: [1]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.119], [-0.8, 0.111], [-0.6, 0.106], [-0.43, 0.105], [-0.43, 0.1038], [-0.6, 0.1048], [-0.8, 0.1098], [-1.15, 0.1178]]},
        {tipo: 'dibujo', puntos: [[0.47, 0.105], [0.6, 0.106], [0.8, 0.11], [1.15, 0.118], [1.15, 0.1168], [0.8, 0.1088], [0.6, 0.1048], [0.47, 0.1038]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.063], [-0.6, 0.054], [0, 0.0505], [0.6, 0.054], [1.15, 0.063], [1.15, 0.0618], [0.6, 0.0528], [0, 0.0493], [-0.6, 0.0528], [-1.15, 0.0618]]},
        // La cápsula: las plantas, la faja con MÛRE · BLACK…, las banderas y el roscado.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.803], [-1.15, 0.803]]},
        {tipo: 'dibujo', puntos: [[-0.4, 0.846], [-0.39, 0.905], [-0.35, 0.87], [-0.28, 0.855], [-0.2, 0.878], [-0.16, 0.885], [-0.1, 0.91], [-0.05, 0.9], [0, 0.937], [0.06, 0.93], [0.1, 0.915], [0.05, 0.9], [0.15, 0.908], [0.25, 0.9], [0.17, 0.885], [0.23, 0.868], [0.22, 0.846]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8445], [1.15, 0.8445], [1.15, 0.8405], [-1.15, 0.8405]]},
        {tipo: 'texto', y: [0.8245, 0.8335], ancho: 0.963, x: -0.03, renglones: [{g: 0.009, largo: 1, palabras: [4, 1, 6]}]},
        {tipo: 'texto', y: [0.8173, 0.8217], ancho: 0.94, x: -0.047, renglones: [{g: 0.0045, largo: 1, palabras: [6, 4, 6]}]},
        {tipo: 'dibujo', puntos: [[-0.6, 0.812], [-0.31, 0.812], [-0.31, 0.805], [-0.6, 0.805]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.8125], [0.6, 0.8125], [0.6, 0.8055], [0.2, 0.8055]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9205], [1.15, 0.9205], [1.15, 0.9193], [-1.15, 0.9193]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.941], [1.15, 0.941], [1.15, 0.9398], [-1.15, 0.9398]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.973], [1.15, 0.973], [1.15, 0.9718], [-1.15, 0.9718]]}
      ],
    },
    crossbarn: {
      name: "CrossBarn Chardonnay", asp: 3.824, yFull: 0.766, pourable: true,
      // La de CrossBarn by Paul Hobbs Chardonnay de 750 (tanda 17), de la foto de
      // wine.com (la de 2024). La línea del vino no se ve: yFull, el 95 % del volumen.
      p: [[0,0.3839], [0.0058,0.687], [0.0121,0.8313], [0.0217,0.9218], [0.0448,0.9919], [0.4885,0.9999], [0.5109,0.9802], [0.5396,0.9285], [0.6835,0.5482], [0.7315,0.4452], [0.7909,0.3768], [0.9105,0.374], [0.9169,0.3597], [0.9246,0.3808], [0.9393,0.3838], [0.9655,0.362], [0.9853,0.3712], [0.9955,0.3298], [1,0.2079]],
      // Las marcas (tanda 17, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta da la vuelta en sonrisa; el campo negro empieza en la loma.
        {tipo: 'dibujo', puntos: [[-1.15, 0.366], [-0.98, 0.3605], [-0.8, 0.357], [-0.4, 0.3525], [0, 0.3505], [0.4, 0.352], [0.8, 0.3565], [0.98, 0.359], [1.15, 0.364], [1.15, 0.101], [0.96, 0.096], [0.7, 0.0885], [0.3, 0.0835], [0, 0.083], [-0.3, 0.0835], [-0.7, 0.089], [-0.96, 0.0975], [-1.15, 0.103]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.2525], [-0.98, 0.25], [-0.75, 0.2455], [-0.5, 0.235], [-0.2, 0.2325], [0.1, 0.2325], [0.4, 0.236], [0.6, 0.24], [0.8, 0.2395], [0.95, 0.234], [1.15, 0.24], [1.15, 0.2388], [0.95, 0.2328], [0.8, 0.2383], [0.6, 0.2388], [0.4, 0.2348], [0.1, 0.2313], [-0.2, 0.2313], [-0.5, 0.2338], [-0.75, 0.2443], [-0.98, 0.2488], [-1.15, 0.2513]]},
        // Los dos graneros y la loma de atrás.
        {tipo: 'dibujo', puntos: [[-0.79, 0.249], [-0.79, 0.262], [-0.71, 0.27], [-0.71, 0.285], [-0.7, 0.296], [-0.5, 0.3105], [-0.23, 0.2905], [-0.22, 0.262], [-0.05, 0.2575], [0.24, 0.247], [0.23, 0.234], [-0.2, 0.233], [-0.5, 0.235]]},
        {tipo: 'dibujo', puntos: [[0.49, 0.249], [0.49, 0.26], [0.55, 0.275], [0.6, 0.281], [0.67, 0.2865], [0.74, 0.281], [0.8, 0.27], [0.84, 0.2595], [0.84, 0.243], [0.65, 0.2375], [0.45, 0.2385]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.28], [-0.85, 0.287], [-0.7, 0.286], [-0.7, 0.2848], [-0.85, 0.2858], [-1.15, 0.2788]]},
        {tipo: 'dibujo', puntos: [[-0.2, 0.283], [0, 0.2835], [0.2, 0.2875], [0.4, 0.293], [0.65, 0.2965], [0.85, 0.292], [0.96, 0.28], [1.15, 0.27], [1.15, 0.2688], [0.96, 0.2788], [0.85, 0.2908], [0.65, 0.2953], [0.4, 0.2918], [0.2, 0.2863], [0, 0.2823], [-0.2, 0.2818]]},
        // Los trazos dorados.
        {tipo: 'dibujo', puntos: [[-0.96, 0.3], [-0.8, 0.2975], [-0.6, 0.2945], [-0.6, 0.2933], [-0.8, 0.2963], [-0.96, 0.2988]]},
        {tipo: 'dibujo', puntos: [[-0.98, 0.283], [-0.75, 0.28], [-0.52, 0.278], [-0.52, 0.2768], [-0.75, 0.2788], [-0.98, 0.2818]]},
        {tipo: 'dibujo', puntos: [[-0.96, 0.259], [-0.85, 0.255], [-0.85, 0.2538], [-0.96, 0.2578]]},
        {tipo: 'dibujo', puntos: [[-0.97, 0.246], [-0.75, 0.2405], [-0.75, 0.2393], [-0.97, 0.2448]]},
        {tipo: 'dibujo', puntos: [[-0.2, 0.3045], [0, 0.307], [0.12, 0.3115], [0.12, 0.3103], [0, 0.3058], [-0.2, 0.3033]]},
        {tipo: 'dibujo', puntos: [[0.09, 0.3155], [0.26, 0.318], [0.26, 0.3168], [0.09, 0.3143]]},
        {tipo: 'dibujo', puntos: [[0.28, 0.3135], [0.5, 0.3155], [0.72, 0.3185], [0.72, 0.3173], [0.5, 0.3143], [0.28, 0.3123]]},
        {tipo: 'dibujo', puntos: [[0.28, 0.2995], [0.5, 0.3015], [0.78, 0.3055], [0.78, 0.3043], [0.5, 0.3003], [0.28, 0.2983]]},
        {tipo: 'dibujo', puntos: [[0.55, 0.3245], [0.66, 0.3255], [0.66, 0.3243], [0.55, 0.3233]]},
        {tipo: 'dibujo', puntos: [[0.22, 0.2535], [0.6, 0.2575], [0.92, 0.2605], [0.92, 0.2593], [0.6, 0.2563], [0.22, 0.2523]]},
        {tipo: 'dibujo', puntos: [[0.62, 0.239], [0.8, 0.2425], [0.96, 0.2475], [0.96, 0.2463], [0.8, 0.2413], [0.62, 0.2378]]},
        // CROSSBARN, en sonrisa; CHARDONNAY y SONOMA COAST, que bajan a la derecha.
        {tipo: 'texto', y: [0.176, 0.2055], ancho: 0.85, x: 0.008, arco: -0.029, renglones: [{g: 0.0295, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.136, 0.1445], ancho: 0.356, x: -0.427, rot: -4, arco: -0.011, renglones: [{g: 0.0085, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.1182, 0.1268], ancho: 0.414, x: -0.364, rot: -4.2, arco: -0.009, renglones: [{g: 0.0085, largo: 1, palabras: [6, 5]}]},
        // La cápsula con su roscado.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.7995], [-1.15, 0.7995]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.912], [1.15, 0.912], [1.15, 0.9108], [-1.15, 0.9108]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.941], [1.15, 0.941], [1.15, 0.9398], [-1.15, 0.9398]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.965], [1.15, 0.965], [1.15, 0.9638], [-1.15, 0.9638]]}
      ],
    },
    heinz_eifel: {
      name: "Heinz Eifel Shine Riesling", asp: 4.431, yFull: 0.792, pourable: true,
      // La de Heinz Eifel Shine Riesling de 750 (tanda 17), de la foto de wine.com
      // (la de 2022). yFull, el 95 % del volumen.
      p: [[0,0.4589], [0.0032,0.6742], [0.0083,0.8357], [0.016,0.9292], [0.0301,0.9943], [0.4009,0.9943], [0.4584,0.9799], [0.5134,0.9183], [0.626,0.6349], [0.6675,0.5593], [0.743,0.4538], [0.8082,0.4024], [0.915,0.4049], [0.9233,0.3854], [0.9361,0.405], [0.9687,0.3768], [0.9866,0.3929], [0.9917,0.3516], [0.9955,0.1146], [1,0.0285]],
      // Las marcas (tanda 17, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca, que no llega a los cantos.
        {tipo: 'dibujo', puntos: [[-0.93, 0.3645], [-0.6, 0.3615], [0, 0.36], [0.5, 0.3615], [0.945, 0.3645], [0.945, 0.0755], [0.7, 0.0705], [0.3, 0.0655], [0, 0.0645], [-0.3, 0.0655], [-0.7, 0.07], [-0.93, 0.0745]]},
        // El aro de vino, CALCADO, con sus gotas.
        {tipo: 'dibujo', puntos: [[0.059, 0.2875], [-0.014, 0.2911], [-0.122, 0.2939], [-0.252, 0.3026], [-0.309, 0.3048], [-0.326, 0.3071], [-0.365, 0.3065], [-0.405, 0.3021], [-0.473, 0.306], [-0.467, 0.3082], [-0.431, 0.3082], [-0.409, 0.312], [-0.419, 0.3165], [-0.414, 0.328], [-0.428, 0.3309], [-0.467, 0.3329], [-0.48, 0.335], [-0.474, 0.3389], [-0.449, 0.3408], [-0.449, 0.3446], [-0.498, 0.3472], [-0.515, 0.3517], [-0.501, 0.3539], [-0.454, 0.3536], [-0.438, 0.3593], [-0.456, 0.3609], [-0.513, 0.3619], [-0.541, 0.3603], [-0.571, 0.3619], [-0.149, 0.3619], [-0.167, 0.361], [-0.235, 0.3617], [-0.254, 0.3593], [-0.278, 0.3517], [-0.271, 0.337], [-0.229, 0.3352], [-0.222, 0.3338], [-0.237, 0.3267], [-0.207, 0.3219], [-0.124, 0.3139], [-0.195, 0.3135], [-0.203, 0.312], [-0.173, 0.3093], [-0.11, 0.3084], [-0.082, 0.3066], [-0.06, 0.3075], [-0.095, 0.3101], [-0.088, 0.3123], [-0.042, 0.3099], [0.031, 0.3092], [0.178, 0.3108], [0.167, 0.3082], [0.133, 0.3084], [0.116, 0.3067], [0.059, 0.3056], [0.035, 0.3037], [0.042, 0.3023], [0.1, 0.3005], [0.119, 0.2922]]},
        {tipo: 'dibujo', puntos: [[0.269, 0.3049], [0.252, 0.3054], [0.246, 0.3078], [0.2, 0.3133], [0.235, 0.3155], [0.252, 0.3111], [0.271, 0.3127], [0.25, 0.3184], [0.327, 0.3331], [0.33, 0.337], [0.356, 0.3427], [0.358, 0.3587], [0.377, 0.3622], [0.395, 0.3593], [0.399, 0.3546], [0.412, 0.3549], [0.422, 0.3591], [0.435, 0.3581], [0.462, 0.3485], [0.437, 0.3434], [0.435, 0.3363], [0.395, 0.3254], [0.36, 0.3175], [0.29, 0.3107]]},
        {tipo: 'dibujo', puntos: [[0.258, 0.3489], [0.241, 0.349], [0.229, 0.3519], [0.206, 0.3536], [0.197, 0.3581], [0.181, 0.36], [0.184, 0.362], [0.212, 0.362], [0.224, 0.36], [0.276, 0.3606], [0.282, 0.3587], [0.255, 0.3549], [0.266, 0.351]]},
        {tipo: 'dibujo', puntos: [[0.037, 0.3291], [-0.031, 0.3305], [-0.032, 0.3331], [0.042, 0.3371], [0.071, 0.3365], [0.084, 0.3344]]},
        {tipo: 'dibujo', puntos: [[0.507, 0.3508], [0.484, 0.3508], [0.472, 0.3523], [0.477, 0.3561], [0.521, 0.3587], [0.547, 0.362], [0.575, 0.362], [0.577, 0.3587], [0.547, 0.3565]]},
        {tipo: 'dibujo', puntos: [[-0.076, 0.3304], [-0.184, 0.3303], [-0.198, 0.3325], [-0.187, 0.3357], [-0.161, 0.3366], [-0.122, 0.3342], [-0.076, 0.3339], [-0.068, 0.3325]]},
        {tipo: 'dibujo', puntos: [[0.263, 0.331], [0.227, 0.3318], [0.222, 0.3357], [0.258, 0.3403], [0.286, 0.341], [0.293, 0.3389], [0.273, 0.337], [0.275, 0.3325]]},
        {tipo: 'sello', y: 0.279, x: -0.06, r: 0.002, renglones: []},
        {tipo: 'sello', y: 0.2745, x: 0.091, r: 0.0018, renglones: []},
        {tipo: 'sello', y: 0.2655, x: -0.151, r: 0.0013, renglones: []},
        // shine, con la h alta y el punto dorado; HEINZ EIFEL y RIESLING.
        {tipo: 'texto', y: [0.1912, 0.2198], ancho: 0.518, x: 0.005, renglones: [{g: 0.0285, largo: 1, palabras: [5]}]},
        {tipo: 'dibujo', puntos: [[-0.36, 0.2345], [-0.285, 0.2345], [-0.285, 0.221], [-0.33, 0.221]]},
        {tipo: 'sello', y: 0.2265, x: -0.04, r: 0.0036, renglones: []},
        {tipo: 'texto', y: [0.1762, 0.1827], ancho: 0.317, x: 0.015, renglones: [{g: 0.0065, largo: 1, palabras: [5, 5]}]},
        {tipo: 'texto', y: [0.1085, 0.1205], ancho: 0.339, x: 0.008, renglones: [{g: 0.012, largo: 1, palabras: [8]}]},
        // Lo grabado en la base.
        {tipo: 'texto', y: [0.035, 0.047], ancho: 0.634, x: -0.03, renglones: [{g: 0.012, largo: 1, palabras: [5, 5]}]},
        // La cápsula blanca: HEINZ, con lo que asoma a los lados, las gotas y el roscado.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.818], [-1.15, 0.818]]},
        {tipo: 'texto', y: [0.8417, 0.8533], ancho: 0.112, x: -0.36, renglones: [{g: 0.0115, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.8405, 0.85], ancho: 0.434, x: 0.335, rot: -0.7, renglones: [{g: 0.0095, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.8415, 0.851], ancho: 0.124, x: -0.794, rot: 2.5, renglones: [{g: 0.0095, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.8385, 0.848], ancho: 0.062, x: 0.98, rot: -5.1, renglones: [{g: 0.0095, largo: 1, palabras: [1]}]},
        {tipo: 'dibujo', puntos: [[-0.26, 0.8365], [-0.272, 0.84], [-0.3, 0.8415], [-0.328, 0.84], [-0.34, 0.8365], [-0.328, 0.833], [-0.3, 0.8315], [-0.272, 0.833]]},
        {tipo: 'dibujo', puntos: [[-0.3, 0.8255], [-0.306, 0.8276], [-0.32, 0.8285], [-0.334, 0.8276], [-0.34, 0.8255], [-0.334, 0.8234], [-0.32, 0.8225], [-0.306, 0.8234]]},
        {tipo: 'sello', y: 0.8595, x: 0.582, r: 0.0028, renglones: []},
        {tipo: 'sello', y: 0.8895, x: 0.47, r: 0.0013, renglones: []},
        {tipo: 'sello', y: 0.9015, x: 0.519, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.8735, x: 0.866, r: 0.002, renglones: []},
        {tipo: 'sello', y: 0.871, x: 0.173, r: 0.001, renglones: []},
        {tipo: 'dibujo', puntos: [[-1.15, 0.94], [-0.42, 0.942], [-0.2, 0.948], [0, 0.9495], [0.2, 0.9475], [0.42, 0.941], [1.15, 0.94], [1.15, 0.9388], [0.42, 0.9398], [0.2, 0.9463], [0, 0.9483], [-0.2, 0.9468], [-0.42, 0.9408], [-1.15, 0.9388]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.917], [0, 0.9215], [1.15, 0.917], [1.15, 0.9158], [0, 0.9203], [-1.15, 0.9158]]}
      ],
    },
    laboure_roi: {
      name: "Labouré-Roi Chardonnay", asp: 3.788, yFull: 0.748, pourable: true,
      // La de Labouré-Roi Chardonnay de 750 (tanda 17), de la foto de una tienda (la
      // de 2024, "Parcelles d'Excellence"). yFull, el 95 % del volumen.
      p: [[0,0.1696], [0.0039,0.5187], [0.0118,0.7681], [0.0204,0.8928], [0.029,0.9476], [0.0382,0.973], [0.0764,1], [0.3976,0.9949], [0.4582,0.9769], [0.5148,0.9094], [0.551,0.8321], [0.6662,0.5239], [0.7064,0.4485], [0.7485,0.3926], [0.7907,0.3619], [0.9059,0.3417], [0.9322,0.3397], [0.9434,0.3638], [0.9677,0.3599], [0.9895,0.3125], [0.9954,0.2441], [1,0.1184]],
      // Las marcas (tanda 17, 2026-12-30), medidas en la misma foto.
      marcas: [
        // El escudo del hombro con su filete, la flor de lis CALCADA y FONDÉE EN 1832.
        {tipo: 'dibujo', puntos: [[-0.38, 0.5575], [-0.2, 0.5575], [0, 0.565], [0.2, 0.558], [0.375, 0.5575], [0.36, 0.535], [0.3, 0.512], [0.2, 0.49], [0.1, 0.477], [0, 0.4685], [-0.1, 0.477], [-0.2, 0.49], [-0.3, 0.512], [-0.36, 0.535]]},
        {tipo: 'dibujo', puntos: [[-0.34, 0.552], [-0.15, 0.5525], [0, 0.5595], [0.15, 0.5525], [0.335, 0.552], [0.31, 0.53], [0.25, 0.51], [0.15, 0.489], [0, 0.474], [-0.15, 0.489], [-0.25, 0.51], [-0.32, 0.53]]},
        {tipo: 'dibujo', puntos: [[-0.007, 0.485], [-0.034, 0.4891], [-0.042, 0.4944], [-0.082, 0.4921], [-0.109, 0.4937], [-0.124, 0.4964], [-0.124, 0.501], [-0.107, 0.5036], [-0.087, 0.4982], [-0.057, 0.4982], [-0.046, 0.4997], [-0.08, 0.5036], [-0.072, 0.5059], [-0.046, 0.5076], [-0.065, 0.5135], [-0.087, 0.5163], [-0.127, 0.5176], [-0.142, 0.5164], [-0.147, 0.5142], [-0.126, 0.5122], [-0.126, 0.5109], [-0.147, 0.5087], [-0.172, 0.5086], [-0.2, 0.5109], [-0.214, 0.5142], [-0.204, 0.5181], [-0.213, 0.5227], [-0.199, 0.526], [-0.167, 0.5288], [-0.127, 0.5296], [-0.097, 0.5288], [-0.072, 0.5263], [-0.052, 0.5218], [-0.043, 0.5221], [-0.069, 0.53], [-0.075, 0.5372], [-0.039, 0.5484], [-0.007, 0.5533], [0.039, 0.5444], [0.055, 0.5379], [0.054, 0.5313], [0.033, 0.524], [0.042, 0.5238], [0.082, 0.5288], [0.132, 0.5295], [0.187, 0.525], [0.199, 0.5181], [0.189, 0.5122], [0.157, 0.5087], [0.127, 0.5087], [0.111, 0.5102], [0.107, 0.5122], [0.124, 0.5128], [0.13, 0.5148], [0.107, 0.5176], [0.067, 0.5163], [0.047, 0.5138], [0.028, 0.5076], [0.049, 0.5063], [0.064, 0.5036], [0.031, 0.501], [0.03, 0.4997], [0.042, 0.4982], [0.067, 0.4982], [0.084, 0.5003], [0.087, 0.5034], [0.104, 0.5016], [0.109, 0.4984], [0.082, 0.4929], [0.052, 0.4921], [0.022, 0.4933], [0.014, 0.4885]]},
        {tipo: 'texto', y: [0.539, 0.544], ancho: 0.111, x: -0.228, renglones: [{g: 0.005, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.539, 0.544], ancho: 0.111, x: 0.211, renglones: [{g: 0.005, largo: 1, palabras: [2, 4]}]},
        // La etiqueta grande y su filete dorado, en sonrisa.
        {tipo: 'dibujo', puntos: [[-0.96, 0.3265], [-0.5, 0.3245], [0, 0.3225], [0.5, 0.3245], [0.96, 0.328], [0.985, 0.32], [0.98, 0.08], [0.93, 0.069], [0.6, 0.0605], [0.3, 0.0565], [0, 0.055], [-0.3, 0.0565], [-0.6, 0.0605], [-0.93, 0.0685], [-0.98, 0.08], [-0.98, 0.32]]},
        {tipo: 'dibujo', puntos: [[-0.95, 0.3165], [-0.5, 0.3135], [0, 0.311], [0.5, 0.3135], [0.94, 0.317], [0.965, 0.31], [0.965, 0.09], [0.93, 0.081], [0.6, 0.0725], [0.3, 0.068], [0, 0.0665], [-0.3, 0.068], [-0.6, 0.073], [-0.93, 0.0815], [-0.965, 0.09], [-0.965, 0.31]]},
        // LABOURÉ-ROI: la L y la R, grandes, aparte.
        {tipo: 'texto', y: [0.272, 0.296], ancho: 0.045, x: -0.836, renglones: [{g: 0.024, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.2683, 0.2888], ancho: 0.561, x: -0.21, rot: -0.8, arco: -0.014, renglones: [{g: 0.0205, largo: 1, palabras: [6]}]},
        {tipo: 'dibujo', puntos: [[0.27, 0.29], [0.32, 0.294], [0.32, 0.2928], [0.27, 0.2888]]},
        {tipo: 'texto', y: [0.277, 0.28], ancho: 0.025, x: 0.406, renglones: [{g: 0.003, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.2695, 0.2935], ancho: 0.085, x: 0.546, renglones: [{g: 0.024, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.271, 0.2915], ancho: 0.11, x: 0.771, rot: 4.9, renglones: [{g: 0.0205, largo: 1, palabras: [2]}]},
        // La flor de lis, FONDÉE EN 1832 y las medallas con sus dibujos.
        {tipo: 'dibujo', puntos: [[0.027, 0.2207], [-0.022, 0.2211], [-0.047, 0.2261], [-0.082, 0.2281], [-0.104, 0.2265], [-0.104, 0.2245], [-0.092, 0.2225], [-0.117, 0.221], [-0.145, 0.2238], [-0.16, 0.2271], [-0.159, 0.2304], [-0.132, 0.2347], [-0.082, 0.236], [-0.045, 0.233], [-0.022, 0.2258], [-0.013, 0.2258], [-0.016, 0.2298], [-0.039, 0.2357], [-0.045, 0.2416], [-0.029, 0.2475], [0.002, 0.2524], [0.029, 0.2482], [0.045, 0.2429], [0.044, 0.237], [0.016, 0.2291], [0.017, 0.2269], [0.027, 0.2269], [0.046, 0.2324], [0.062, 0.2347], [0.102, 0.2366], [0.147, 0.2338], [0.165, 0.2291], [0.147, 0.2236], [0.122, 0.2217], [0.097, 0.2225], [0.109, 0.2251], [0.105, 0.2271], [0.077, 0.2281], [0.04, 0.2245]]},
        {tipo: 'dibujo', puntos: [[0.007, 0.2046], [-0.007, 0.2046], [-0.014, 0.2067], [-0.012, 0.2122], [-0.022, 0.2122], [-0.037, 0.2098], [-0.057, 0.2098], [-0.079, 0.212], [-0.077, 0.2157], [-0.057, 0.2126], [-0.037, 0.2125], [-0.022, 0.2141], [-0.002, 0.2146], [0.005, 0.214], [0.02, 0.2093]]},
        {tipo: 'dibujo', puntos: [[-0.032, 0.2158], [-0.049, 0.2172], [-0.042, 0.2187], [0.027, 0.2192], [0.05, 0.2179], [0.037, 0.2163]]},
        {tipo: 'dibujo', puntos: [[0.067, 0.2098], [0.032, 0.2105], [0.022, 0.2144], [0.057, 0.213], [0.084, 0.2153], [0.089, 0.214]]},
        {tipo: 'texto', y: [0.243, 0.248], ancho: 0.115, x: -0.225, renglones: [{g: 0.005, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.243, 0.248], ancho: 0.11, x: 0.225, renglones: [{g: 0.005, largo: 1, palabras: [2, 4]}]},
        {tipo: 'dibujo', puntos: [[-0.49, 0.2262], [-0.511, 0.2368], [-0.569, 0.2454], [-0.653, 0.2501], [-0.747, 0.2501], [-0.831, 0.2454], [-0.889, 0.2368], [-0.91, 0.2262], [-0.889, 0.2156], [-0.831, 0.207], [-0.747, 0.2023], [-0.653, 0.2023], [-0.569, 0.207], [-0.511, 0.2156]]},
        {tipo: 'sello', y: 0.2255, x: -0.65, r: 0.0195, renglones: []},
        {tipo: 'sello', y: 0.2275, x: -0.755, r: 0.0195, renglones: []},
        {tipo: 'dibujo', puntos: [[0.92, 0.2262], [0.898, 0.2368], [0.837, 0.2454], [0.749, 0.2501], [0.651, 0.2501], [0.563, 0.2454], [0.502, 0.2368], [0.48, 0.2262], [0.502, 0.2156], [0.563, 0.207], [0.651, 0.2023], [0.749, 0.2023], [0.837, 0.207], [0.898, 0.2156]]},
        {tipo: 'sello', y: 0.225, x: 0.64, r: 0.0195, renglones: []},
        {tipo: 'sello', y: 0.2275, x: 0.77, r: 0.0195, renglones: []},
        {tipo: 'dibujo', puntos: [[-0.86, 0.238], [-0.8, 0.238], [-0.77, 0.225], [-0.8, 0.2115], [-0.82, 0.22]]},
        {tipo: 'dibujo', puntos: [[-0.69, 0.24], [-0.62, 0.236], [-0.61, 0.22], [-0.6, 0.2095], [-0.7, 0.2095], [-0.68, 0.222]]},
        {tipo: 'dibujo', puntos: [[0.69, 0.232], [0.68, 0.2352], [0.655, 0.2372], [0.625, 0.2372], [0.6, 0.2352], [0.59, 0.232], [0.6, 0.2288], [0.625, 0.2268], [0.655, 0.2268], [0.68, 0.2288]]},
        {tipo: 'dibujo', puntos: [[0.63, 0.2215], [0.622, 0.2247], [0.602, 0.2267], [0.578, 0.2267], [0.558, 0.2247], [0.55, 0.2215], [0.558, 0.2183], [0.578, 0.2163], [0.602, 0.2163], [0.622, 0.2183]]},
        {tipo: 'dibujo', puntos: [[0.735, 0.2195], [0.724, 0.2233], [0.697, 0.2257], [0.663, 0.2257], [0.636, 0.2233], [0.625, 0.2195], [0.636, 0.2157], [0.663, 0.2133], [0.697, 0.2133], [0.724, 0.2157]]},
        {tipo: 'dibujo', puntos: [[0.79, 0.235], [0.87, 0.236], [0.86, 0.2125], [0.78, 0.213], [0.82, 0.222]]},
        // Parcelles d'Excellence, con la P y la E grandes, y CHARDONNAY en sonrisa.
        {tipo: 'texto', y: [0.1765, 0.1955], ancho: 0.07, x: -0.48, renglones: [{g: 0.019, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.1742, 0.1832], ancho: 0.185, x: -0.285, rot: -1.8, renglones: [{g: 0.009, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.175, 0.187], ancho: 0.043, x: -0.028, renglones: [{g: 0.012, largo: 1, palabras: [1]}]},
        {tipo: 'texto', y: [0.175, 0.194], ancho: 0.065, x: 0.115, renglones: [{g: 0.019, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.1755, 0.1845], ancho: 0.198, x: 0.368, rot: 3.3, renglones: [{g: 0.009, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.148, 0.1675], ancho: 0.77, x: 0.01, arco: -0.027, renglones: [{g: 0.0195, largo: 1, palabras: [10]}]},
        // La franja de parcelas, con sus cinco de color, y PRODUIT DE FRANCE.
        {tipo: 'dibujo', puntos: [[-0.95, 0.106], [-0.8, 0.1215], [-0.64, 0.1205], [-0.22, 0.1145], [0.08, 0.111], [0.55, 0.1125], [0.75, 0.12], [0.86, 0.1245], [0.96, 0.118], [0.95, 0.09], [0.8, 0.08], [0.6, 0.073], [0.33, 0.0715], [-0.28, 0.075], [-0.6, 0.076], [-0.82, 0.08], [-0.95, 0.09]]},
        {tipo: 'dibujo', puntos: [[-0.95, 0.105], [-0.7, 0.1035], [-0.25, 0.0985], [0.08, 0.094], [0.55, 0.0935], [0.8, 0.1], [0.9, 0.107], [0.9, 0.1058], [0.8, 0.0988], [0.55, 0.0923], [0.08, 0.0928], [-0.25, 0.0973], [-0.7, 0.1023], [-0.95, 0.1038]]},
        {tipo: 'dibujo', puntos: [[-0.87, 0.1085], [-0.81, 0.1215], [-0.64, 0.1205], [-0.7, 0.107]]},
        {tipo: 'dibujo', puntos: [[-0.81, 0.0785], [-0.7, 0.1035], [-0.52, 0.1005], [-0.6, 0.0755]]},
        {tipo: 'dibujo', puntos: [[-0.25, 0.099], [-0.21, 0.115], [0.085, 0.1115], [0.08, 0.0945]]},
        {tipo: 'dibujo', puntos: [[0.32, 0.0885], [0.6, 0.0895], [0.61, 0.074], [0.34, 0.0725]]},
        {tipo: 'dibujo', puntos: [[0.75, 0.1195], [0.855, 0.1245], [0.9, 0.107], [0.81, 0.1005]]},
        {tipo: 'texto', y: [0.0742, 0.0798], ancho: 0.288, renglones: [{g: 0.0055, largo: 1, palabras: [7, 2, 6]}]},
        // La cápsula amarilla con su flor de lis CALCADA.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8055], [-1.15, 0.8055]]},
        {tipo: 'dibujo', puntos: [[0.012, 0.8358], [0.002, 0.8358], [-0.009, 0.8381], [-0.022, 0.8442], [-0.072, 0.8431], [-0.093, 0.8446], [-0.109, 0.8486], [-0.092, 0.8534], [-0.072, 0.8484], [-0.042, 0.8484], [-0.026, 0.8506], [-0.032, 0.8521], [-0.054, 0.8525], [-0.062, 0.8545], [-0.057, 0.856], [-0.026, 0.8578], [-0.045, 0.8637], [-0.082, 0.8679], [-0.117, 0.8679], [-0.132, 0.865], [-0.111, 0.8611], [-0.147, 0.8588], [-0.192, 0.8628], [-0.204, 0.8677], [-0.194, 0.8743], [-0.167, 0.8777], [-0.122, 0.8798], [-0.065, 0.8776], [-0.041, 0.8736], [-0.029, 0.869], [-0.017, 0.8688], [-0.054, 0.8822], [-0.055, 0.8887], [-0.039, 0.8947], [0.007, 0.9039], [0.054, 0.8947], [0.07, 0.8887], [0.069, 0.8822], [0.032, 0.8688], [0.044, 0.869], [0.077, 0.8772], [0.127, 0.8798], [0.184, 0.8776], [0.213, 0.8736], [0.219, 0.8703], [0.208, 0.8631], [0.167, 0.8589], [0.131, 0.8604], [0.125, 0.8624], [0.148, 0.865], [0.122, 0.8685], [0.087, 0.8672], [0.062, 0.864], [0.042, 0.8578], [0.073, 0.8558], [0.074, 0.8532], [0.018, 0.8512], [0.037, 0.8509], [0.057, 0.8484], [0.082, 0.8483], [0.099, 0.8499], [0.107, 0.8534], [0.119, 0.8519], [0.119, 0.8466], [0.087, 0.8431], [0.037, 0.8442], [0.034, 0.8407]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.941], [1.15, 0.941], [1.15, 0.9398], [-1.15, 0.9398]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.981], [1.15, 0.981], [1.15, 0.9798], [-1.15, 0.9798]]}
      ],
    },
    mirabeau: {
      name: "Mirabeau Forever Summer Rosé", asp: 3.769, yFull: 0.767, pourable: true,
      // La de Mirabeau Forever Summer de 750 (tanda 17), de la foto de wine.com (la
      // de 2025). yFull, el 95 % del volumen.
      p: [[0,0.3928], [0.0051,0.7133], [0.0121,0.8578], [0.0275,0.9494], [0.0435,0.9938], [0.39,0.9999], [0.4373,0.9552], [0.477,0.8793], [0.5799,0.5539], [0.6477,0.4136], [0.6969,0.3646], [0.7315,0.3543], [0.9904,0.351], [0.9955,0.3132], [1,0.1302]],
      // Las marcas (tanda 17, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta, que no llega a los cantos.
        {tipo: 'dibujo', puntos: [[-0.83, 0.3665], [-0.4, 0.365], [0, 0.3645], [0.4, 0.365], [0.84, 0.3665], [0.84, 0.087], [0.4, 0.084], [0, 0.083], [-0.4, 0.084], [-0.85, 0.0865]]},
        // FOREVER, letra por letra, CALCADO: es el dibujo de la etiqueta. FRANCE, de pie.
        {tipo: 'dibujo', puntos: [[-0.027, 0.26], [-0.113, 0.2599], [-0.157, 0.2613], [-0.19, 0.2639], [-0.25, 0.2717], [-0.275, 0.2801], [-0.284, 0.2986], [-0.274, 0.3095], [-0.259, 0.3146], [-0.21, 0.3249], [-0.147, 0.3301], [-0.099, 0.3322], [-0.002, 0.3314], [0.051, 0.3288], [0.081, 0.3261], [0.124, 0.3197], [0.148, 0.3114], [0.154, 0.3063], [0.154, 0.2877], [0.124, 0.2743], [0.065, 0.2652], [0.022, 0.262]]},
        {tipo: 'dibujo', puntos: [[0.239, 0.2596], [0.224, 0.2594], [0.217, 0.2609], [0.218, 0.3402], [0.427, 0.3417], [0.513, 0.3384], [0.548, 0.335], [0.568, 0.3306], [0.578, 0.3242], [0.573, 0.3159], [0.563, 0.3107], [0.538, 0.305], [0.464, 0.2986], [0.611, 0.2615], [0.6, 0.2606], [0.552, 0.2606], [0.537, 0.2619], [0.39, 0.298], [0.296, 0.2983], [0.284, 0.2967], [0.284, 0.2609], [0.277, 0.2599]]},
        {tipo: 'dibujo', puntos: [[0.393, 0.1834], [0.345, 0.1832], [0.337, 0.1841], [0.344, 0.2519], [0.484, 0.2535], [0.566, 0.2521], [0.605, 0.2495], [0.626, 0.2468], [0.64, 0.243], [0.646, 0.2359], [0.625, 0.2251], [0.597, 0.2206], [0.552, 0.2175], [0.55, 0.2161], [0.668, 0.1848], [0.624, 0.1841], [0.61, 0.1852], [0.51, 0.211], [0.49, 0.2155], [0.475, 0.2163], [0.407, 0.2158], [0.398, 0.2148], [0.4, 0.1867]]},
        {tipo: 'dibujo', puntos: [[-0.639, 0.2441], [-0.649, 0.2462], [-0.651, 0.2506], [-0.646, 0.3363], [-0.639, 0.3379], [-0.577, 0.337], [-0.583, 0.335], [-0.583, 0.2455], [-0.59, 0.2443]]},
        {tipo: 'dibujo', puntos: [[-0.547, 0.1513], [-0.607, 0.1535], [-0.599, 0.2353], [-0.59, 0.2356], [-0.547, 0.2356], [-0.54, 0.2347]]},
        {tipo: 'dibujo', puntos: [[-0.186, 0.1811], [-0.197, 0.1822], [-0.211, 0.1873], [-0.319, 0.2321], [-0.331, 0.2347], [-0.329, 0.2366], [-0.36, 0.2487], [-0.354, 0.2497], [-0.31, 0.2494], [-0.161, 0.1926], [-0.025, 0.2334], [0, 0.243], [-0.004, 0.2481], [0.008, 0.2481], [0.004, 0.2391]]},
        {tipo: 'dibujo', puntos: [[0.263, 0.191], [0.05, 0.1912], [0.055, 0.2431], [0.266, 0.2436], [0.258, 0.2427], [0.108, 0.2427], [0.097, 0.2404], [0.099, 0.221], [0.215, 0.2199], [0.21, 0.219], [0.108, 0.219], [0.097, 0.218], [0.098, 0.1925], [0.272, 0.1918]]},
        {tipo: 'dibujo', puntos: [[-0.575, 0.337], [-0.29, 0.337], [-0.29, 0.3358], [-0.575, 0.3358]]},
        {tipo: 'dibujo', puntos: [[-0.575, 0.292], [-0.31, 0.292], [-0.31, 0.2908], [-0.575, 0.2908]]},
        {tipo: 'dibujo', puntos: [[-0.535, 0.235], [-0.33, 0.235], [-0.33, 0.2338], [-0.535, 0.2338]]},
        {tipo: 'dibujo', puntos: [[-0.535, 0.1975], [-0.29, 0.1975], [-0.29, 0.1963], [-0.535, 0.1963]]},
        {tipo: 'dibujo', puntos: [[-0.535, 0.1513], [-0.255, 0.1513], [-0.255, 0.1501], [-0.535, 0.1501]]},
        {tipo: 'texto', y: [0.2939, 0.2976], ancho: 0.168, x: -0.055, rot: 90, renglones: [{g: 0.0037, largo: 1, palabras: [6]}]},
        // SUMMER, BY y MIRABEAU.
        {tipo: 'texto', y: [0.1512, 0.1743], ancho: 0.438, x: 0.238, rot: 0.7, renglones: [{g: 0.023, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.1278, 0.1333], ancho: 0.038, x: 0.008, renglones: [{g: 0.0055, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.1082, 0.1228], ancho: 0.379, x: 0.008, renglones: [{g: 0.0145, largo: 1, palabras: [8]}]},
        // En la base: el cono del fondo, MIRABEAU en relieve y su letra chica.
        {tipo: 'dibujo', puntos: [[-0.5, 0.085], [-0.65, 0.068], [-0.85, 0.045], [-0.92, 0.03], [-0.92, 0.0288], [-0.85, 0.0438], [-0.65, 0.0668], [-0.5, 0.0838]]},
        {tipo: 'dibujo', puntos: [[0.5, 0.085], [0.65, 0.068], [0.85, 0.045], [0.9, 0.033], [0.9, 0.0318], [0.85, 0.0438], [0.65, 0.0668], [0.5, 0.0838]]},
        {tipo: 'texto', y: [0.036, 0.054], ancho: 0.574, x: 0.05, arco: 0.007, renglones: [{g: 0.018, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.0255, 0.0335], ancho: 0.856, x: 0.063, arco: -0.032, renglones: [{g: 0.008, largo: 1, palabras: [3, 1, 4, 1, 4, 2]}]},
        // La cápsula y su faja coral con MIRABEAU.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8055], [-1.15, 0.8055]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8435], [1.15, 0.8435], [1.15, 0.8055], [-1.15, 0.8055]]},
        {tipo: 'texto', y: [0.817, 0.83], ancho: 0.982, x: 0.007, renglones: [{g: 0.013, largo: 1, palabras: [8]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9185], [1.15, 0.9185], [1.15, 0.9173], [-1.15, 0.9173]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.942], [1.15, 0.942], [1.15, 0.9408], [-1.15, 0.9408]]}
      ],
    },
    mr_boston_gin: {
      name: "Mr. Boston English Market Gin 1 L", asp: 3.557, yFull: 0.758, pourable: true,
      // La de Mr. Boston English Market Gin de 1 L (tanda 17): su código de barras es
      // el del litro. Foto de Iowa ABD, mismo código. yFull, el 95 % del volumen.
      p: [[0,0.1376], [0.0045,0.445], [0.0187,0.7569], [0.029,0.8463], [0.0406,0.9029], [0.0619,0.97], [0.078,0.9884], [0.0954,0.9855], [0.1193,0.9478], [0.1605,0.945], [0.5403,0.9795], [0.5835,0.9998], [0.6144,0.9541], [0.6344,0.8889], [0.6583,0.7609], [0.6892,0.5009], [0.7112,0.4352], [0.9091,0.3304], [0.9194,0.3573], [0.9291,0.3426], [0.9362,0.3689], [0.9774,0.3644], [0.9929,0.3504], [1,0.2537]],
      // Las marcas (tanda 17, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta en arco con su filete y los dos escalones de cada lado.
        {tipo: 'dibujo', puntos: [[-0.73, 0.1085], [-0.725, 0.41], [-0.68, 0.44], [-0.6, 0.468], [-0.45, 0.49], [-0.25, 0.505], [0, 0.5145], [0.1, 0.515], [0.3, 0.508], [0.5, 0.495], [0.65, 0.472], [0.74, 0.44], [0.785, 0.41], [0.785, 0.112], [0.5, 0.099], [0.3, 0.0955], [0.05, 0.0935], [-0.2, 0.0955], [-0.5, 0.101]]},
        {tipo: 'dibujo', puntos: [[-0.7, 0.1075], [-0.695, 0.42], [-0.6, 0.46], [-0.45, 0.483], [-0.2, 0.5035], [0, 0.508], [0.1, 0.5085], [0.3, 0.5015], [0.5, 0.488], [0.65, 0.465], [0.74, 0.43], [0.765, 0.4], [0.765, 0.111], [0.5, 0.0995], [0.05, 0.094], [-0.5, 0.1015]]},
        {tipo: 'dibujo', puntos: [[-0.74, 0.109], [-0.74, 0.402], [-0.8, 0.396], [-0.845, 0.378], [-0.85, 0.36], [-0.83, 0.114]]},
        {tipo: 'dibujo', puntos: [[-0.85, 0.118], [-0.86, 0.357], [-0.9, 0.34], [-0.9, 0.3], [-0.87, 0.121]]},
        {tipo: 'dibujo', puntos: [[0.8, 0.113], [0.8, 0.406], [0.86, 0.395], [0.885, 0.375], [0.875, 0.12]]},
        {tipo: 'dibujo', puntos: [[0.9, 0.36], [0.93, 0.34], [0.93, 0.125], [0.89, 0.121]]},
        // Mr. Boston: el sombrero, el pelo y el perfil; ESTD 1933.
        {tipo: 'dibujo', puntos: [[-0.12, 0.4825], [-0.08, 0.4905], [0.05, 0.4945], [0.22, 0.492], [0.225, 0.4725], [0.15, 0.4755], [0, 0.473], [-0.08, 0.469]]},
        {tipo: 'dibujo', puntos: [[-0.16, 0.4595], [-0.1, 0.4605], [0, 0.468], [0.1, 0.472], [0.22, 0.4725], [0.29, 0.466], [0.3, 0.458], [0.25, 0.4505], [0.22, 0.4415], [0.18, 0.4465], [0.17, 0.4545], [0.08, 0.4525], [0.05, 0.46], [-0.05, 0.457], [-0.11, 0.4545]]},
        {tipo: 'dibujo', puntos: [[-0.07, 0.454], [-0.06, 0.446], [-0.1, 0.44], [-0.06, 0.4365], [-0.07, 0.432], [-0.04, 0.4255], [0, 0.4235], [0.04, 0.426], [0.05, 0.421], [0.05, 0.4198], [0.04, 0.4248], [0, 0.4223], [-0.04, 0.4243], [-0.07, 0.4308], [-0.06, 0.4353], [-0.1, 0.4388], [-0.06, 0.4448], [-0.07, 0.4528]]},
        {tipo: 'texto', y: [0.4277, 0.4357], ancho: 0.094, x: -0.282, rot: -1.1, renglones: [{g: 0.008, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.4285, 0.4365], ancho: 0.089, x: 0.402, rot: 2.4, renglones: [{g: 0.008, largo: 1, palabras: [4]}]},
        // MR.BOSTON: la M grande, la R chica y BOSTON; sus dos renglones.
        {tipo: 'texto', y: [0.3803, 0.4173], ancho: 0.087, x: -0.564, rot: -1.2, renglones: [{g: 0.037, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3792, 0.4073], ancho: 0.087, x: -0.37, rot: -1.2, renglones: [{g: 0.028, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3807, 0.4178], ancho: 0.488, x: 0.246, rot: 2.4, arco: -0.023, renglones: [{g: 0.037, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.3645, 0.372], ancho: 0.434, x: 0.066, rot: 1.2, arco: -0.017, renglones: [{g: 0.0075, largo: 1, palabras: [6, 10]}]},
        {tipo: 'texto', y: [0.352, 0.3595], ancho: 0.253, x: 0.074, renglones: [{g: 0.0075, largo: 1, palabras: [6, 2]}]},
        // El medallón: los dos aros, las tres cajas, las alas y sus rayos.
        {tipo: 'dibujo', puntos: [[0.442, 0.2791], [0.367, 0.2907], [0.275, 0.2996], [0.171, 0.3051], [0.06, 0.307], [-0.051, 0.3051], [-0.155, 0.2996], [-0.247, 0.2907], [-0.322, 0.2791], [-0.322, 0.2779], [-0.247, 0.2895], [-0.155, 0.2984], [-0.051, 0.3039], [0.06, 0.3058], [0.171, 0.3039], [0.275, 0.2984], [0.367, 0.2895], [0.442, 0.2779]]},
        {tipo: 'dibujo', puntos: [[0.417, 0.1994], [0.344, 0.1895], [0.257, 0.1821], [0.161, 0.1776], [0.06, 0.176], [-0.041, 0.1776], [-0.137, 0.1821], [-0.224, 0.1895], [-0.297, 0.1994], [-0.297, 0.1982], [-0.224, 0.1883], [-0.137, 0.1809], [-0.041, 0.1764], [0.06, 0.1748], [0.161, 0.1764], [0.257, 0.1809], [0.344, 0.1883], [0.417, 0.1982]]},
        {tipo: 'dibujo', puntos: [[0.401, 0.2751], [0.334, 0.2855], [0.252, 0.2934], [0.159, 0.2983], [0.06, 0.3], [-0.039, 0.2983], [-0.132, 0.2934], [-0.214, 0.2855], [-0.281, 0.2751], [-0.281, 0.2739], [-0.214, 0.2843], [-0.132, 0.2922], [-0.039, 0.2971], [0.06, 0.2988], [0.159, 0.2971], [0.252, 0.2922], [0.334, 0.2843], [0.401, 0.2739]]},
        {tipo: 'dibujo', puntos: [[0.379, 0.2039], [0.313, 0.1951], [0.236, 0.1885], [0.15, 0.1844], [0.06, 0.183], [-0.03, 0.1844], [-0.116, 0.1885], [-0.193, 0.1951], [-0.259, 0.2039], [-0.259, 0.2027], [-0.193, 0.1939], [-0.116, 0.1873], [-0.03, 0.1832], [0.06, 0.1818], [0.15, 0.1832], [0.236, 0.1873], [0.313, 0.1939], [0.379, 0.2027]]},
        {tipo: 'dibujo', puntos: [[-0.43, 0.273], [-0.41, 0.281], [-0.35, 0.2845], [0.06, 0.281], [0.45, 0.2845], [0.52, 0.28], [0.54, 0.272]]},
        {tipo: 'dibujo', puntos: [[-0.59, 0.255], [-0.57, 0.264], [-0.5, 0.2695], [-0.2, 0.2655], [0.1, 0.264], [0.4, 0.267], [0.62, 0.2725], [0.68, 0.264], [0.69, 0.25], [0.67, 0.236], [0.6, 0.2265], [0.4, 0.2225], [0.1, 0.22], [-0.2, 0.221], [-0.48, 0.225], [-0.57, 0.236], [-0.6, 0.247]]},
        {tipo: 'dibujo', puntos: [[-0.43, 0.222], [-0.4, 0.212], [-0.34, 0.2055], [0, 0.2025], [0.3, 0.204], [0.48, 0.2085], [0.53, 0.216], [0.54, 0.2215]]},
        {tipo: 'dibujo', puntos: [[-0.6, 0.267], [-0.7, 0.2685], [-0.73, 0.261], [-0.78, 0.26], [-0.77, 0.25], [-0.72, 0.247], [-0.68, 0.234], [-0.6, 0.2315]]},
        {tipo: 'dibujo', puntos: [[0.7, 0.2715], [0.77, 0.2725], [0.79, 0.265], [0.83, 0.266], [0.83, 0.254], [0.79, 0.249], [0.74, 0.238], [0.67, 0.2345]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.309], [0.048, 0.328], [0.072, 0.328], [0.072, 0.309]]},
        {tipo: 'dibujo', puntos: [[0.072, 0.174], [0.072, 0.155], [0.048, 0.155], [0.048, 0.174]]},
        {tipo: 'dibujo', puntos: [[-0.022, 0.308], [-0.022, 0.3165], [0.002, 0.3165], [0.002, 0.308]]},
        {tipo: 'dibujo', puntos: [[0.002, 0.175], [0.002, 0.1665], [-0.022, 0.1665], [-0.022, 0.175]]},
        {tipo: 'dibujo', puntos: [[0.118, 0.308], [0.118, 0.3165], [0.142, 0.3165], [0.142, 0.308]]},
        {tipo: 'dibujo', puntos: [[0.142, 0.175], [0.142, 0.1665], [0.118, 0.1665], [0.118, 0.175]]},
        {tipo: 'dibujo', puntos: [[-0.299, 0.2909], [-0.379, 0.3039], [-0.361, 0.3061], [-0.281, 0.2931]]},
        {tipo: 'dibujo', puntos: [[-0.281, 0.1899], [-0.361, 0.1769], [-0.379, 0.1791], [-0.299, 0.1921]]},
        {tipo: 'dibujo', puntos: [[0.401, 0.2931], [0.481, 0.3061], [0.499, 0.3039], [0.419, 0.2909]]},
        {tipo: 'dibujo', puntos: [[0.419, 0.1921], [0.499, 0.1791], [0.481, 0.1769], [0.401, 0.1899]]},
        {tipo: 'dibujo', puntos: [[-0.228, 0.2957], [-0.278, 0.3017], [-0.262, 0.3043], [-0.212, 0.2983]]},
        {tipo: 'dibujo', puntos: [[-0.212, 0.1847], [-0.262, 0.1787], [-0.278, 0.1813], [-0.228, 0.1873]]},
        {tipo: 'dibujo', puntos: [[0.332, 0.2983], [0.382, 0.3043], [0.398, 0.3017], [0.348, 0.2957]]},
        {tipo: 'dibujo', puntos: [[0.348, 0.1873], [0.398, 0.1813], [0.382, 0.1787], [0.332, 0.1847]]},
        {tipo: 'dibujo', puntos: [[-0.339, 0.2843], [-0.369, 0.2888], [-0.351, 0.2912], [-0.321, 0.2867]]},
        {tipo: 'dibujo', puntos: [[-0.321, 0.1963], [-0.351, 0.1918], [-0.369, 0.1942], [-0.339, 0.1987]]},
        {tipo: 'dibujo', puntos: [[0.441, 0.2867], [0.471, 0.2912], [0.489, 0.2888], [0.459, 0.2843]]},
        {tipo: 'dibujo', puntos: [[0.459, 0.1987], [0.489, 0.1942], [0.471, 0.1918], [0.441, 0.1963]]},
        {tipo: 'dibujo', puntos: [[-0.53, 0.258], [-0.24, 0.257], [-0.24, 0.2558], [-0.53, 0.2568]]},
        {tipo: 'dibujo', puntos: [[0.38, 0.2575], [0.63, 0.2615], [0.63, 0.2603], [0.38, 0.2563]]},
        {tipo: 'dibujo', puntos: [[-0.53, 0.251], [-0.24, 0.25], [-0.24, 0.2488], [-0.53, 0.2498]]},
        {tipo: 'dibujo', puntos: [[0.38, 0.2505], [0.63, 0.2545], [0.63, 0.2533], [0.38, 0.2493]]},
        {tipo: 'dibujo', puntos: [[-0.53, 0.244], [-0.24, 0.243], [-0.24, 0.2418], [-0.53, 0.2428]]},
        {tipo: 'dibujo', puntos: [[0.38, 0.2435], [0.63, 0.2475], [0.63, 0.2463], [0.38, 0.2423]]},
        {tipo: 'dibujo', puntos: [[-0.53, 0.237], [-0.24, 0.236], [-0.24, 0.2348], [-0.53, 0.2358]]},
        {tipo: 'dibujo', puntos: [[0.38, 0.2365], [0.63, 0.2405], [0.63, 0.2393], [0.38, 0.2353]]},
        {tipo: 'dibujo', puntos: [[-0.53, 0.2305], [-0.24, 0.2295], [-0.24, 0.2283], [-0.53, 0.2293]]},
        {tipo: 'dibujo', puntos: [[0.38, 0.23], [0.63, 0.234], [0.63, 0.2328], [0.38, 0.2288]]},
        // ENGLISH MARKET, GIN, EXTRA DRY, LONDON DRY y los dos renglones de abajo.
        {tipo: 'texto', y: [0.2718, 0.2782], ancho: 0.346, x: 0.061, rot: 0.6, arco: -0.016, renglones: [{g: 0.0065, largo: 1, palabras: [7, 6]}]},
        {tipo: 'texto', y: [0.2263, 0.2582], ancho: 0.294, x: 0.061, rot: 1.1, renglones: [{g: 0.032, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.2072, 0.2142], ancho: 0.222, x: 0.063, rot: 0.5, renglones: [{g: 0.007, largo: 1, palabras: [5, 3]}]},
        {tipo: 'texto', y: [0.1265, 0.137], ancho: 0.357, x: 0.05, rot: 0.9, arco: -0.021, renglones: [{g: 0.0105, largo: 1, palabras: [6, 3]}]},
        {tipo: 'texto', y: [0.122, 0.13], ancho: 0.724, x: 0.037, rot: 0.9, arco: -0.055, renglones: [{g: 0.008, largo: 1, palabras: [8, 1, 7, 2, 2, 6, 7]}]},
        {tipo: 'texto', y: [0.1113, 0.1183], ancho: 0.667, x: 0.047, rot: 0.8, arco: -0.048, renglones: [{g: 0.007, largo: 1, palabras: [11, 2, 1, 3, 7, 3, 6]}]},
        // El cuello: la faja verde con su medallón chico y la plateada con el nombre.
        {tipo: 'dibujo', puntos: [[-1.15, 0.903], [1.15, 0.903], [1.15, 0.745], [-1.15, 0.745]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7185], [1.15, 0.7185], [1.15, 0.7173], [-1.15, 0.7173]]},
        {tipo: 'texto', y: [0.7245, 0.7355], ancho: 0.576, x: 0.037, renglones: [{g: 0.011, largo: 1, palabras: [2, 6]}]},
        {tipo: 'sello', y: 0.8215, x: 0.059, r: 0.034, renglones: []},
        {tipo: 'dibujo', puntos: [[-0.33, 0.8195], [-0.3, 0.8275], [-0.2, 0.8335], [0.22, 0.8335], [0.32, 0.828], [0.34, 0.82], [0.32, 0.811], [0.22, 0.807], [-0.22, 0.807], [-0.31, 0.812]]},
        {tipo: 'texto', y: [0.8113, 0.8277], ancho: 0.47, x: 0.029, renglones: [{g: 0.0165, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.835, 0.838], ancho: 0.581, x: 0.045, renglones: [{g: 0.003, largo: 1, palabras: [7, 6]}]},
        {tipo: 'texto', y: [0.802, 0.805], ancho: 0.563, x: 0.043, renglones: [{g: 0.003, largo: 1, palabras: [5, 3]}]},
        {tipo: 'dibujo', puntos: [[-0.33, 0.83], [-0.4, 0.83], [-0.4, 0.811], [-0.33, 0.811]]},
        {tipo: 'dibujo', puntos: [[0.34, 0.83], [0.4, 0.83], [0.4, 0.811], [0.34, 0.811]]},
        {tipo: 'dibujo', puntos: [[0.01, 0.857], [0.01, 0.8655], [0.03, 0.8655], [0.03, 0.857]]},
        {tipo: 'dibujo', puntos: [[0.03, 0.786], [0.03, 0.7775], [0.01, 0.7775], [0.01, 0.786]]},
        {tipo: 'dibujo', puntos: [[-0.126, 0.8464], [-0.176, 0.8519], [-0.164, 0.8541], [-0.114, 0.8486]]},
        {tipo: 'dibujo', puntos: [[0.154, 0.8486], [0.204, 0.8541], [0.216, 0.8519], [0.166, 0.8464]]},
        {tipo: 'dibujo', puntos: [[-0.114, 0.7944], [-0.164, 0.7889], [-0.176, 0.7911], [-0.126, 0.7966]]},
        {tipo: 'dibujo', puntos: [[0.166, 0.7966], [0.216, 0.7911], [0.204, 0.7889], [0.154, 0.7944]]},
        // La tapa dorada y el labio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.932], [-1.15, 0.932]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.953], [1.15, 0.953], [1.15, 0.9518], [-1.15, 0.9518]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.919], [1.15, 0.919], [1.15, 0.9178], [-1.15, 0.9178]]}
      ],
    },
    fabrizia_pistachio: {
      name: "Fabrizia Pistachio Cream Liqueur", asp: 3.964, yFull: 0.768, pourable: true,
      // La de Fabrizia Pistachio de 750 (tanda 17), la que factura Crown (antes
      // compraba Bespoke, que es otra botella). Vidrio opaco: yFull, el 95 % del volumen.
      p: [[0,0.2718], [0.0026,0.5821], [0.0097,0.859], [0.0226,0.9256], [0.0524,0.9966], [0.6061,1], [0.6384,0.9547], [0.6591,0.8847], [0.6818,0.7643], [0.7141,0.4917], [0.7277,0.4351], [0.7549,0.4087], [0.8441,0.386], [0.8952,0.3848], [0.912,0.4047], [0.9392,0.4051], [0.9592,0.3797], [0.969,0.3994], [0.9935,0.3991], [0.9974,0.3701], [1,0.2144]],
      // Las marcas (tanda 17, 2026-12-30), medidas en la misma foto.
      marcas: [
        // La etiqueta en arco con su borde verde y el filete.
        {tipo: 'dibujo', puntos: [[-0.745, 0.1265], [-0.745, 0.465], [-0.71, 0.492], [-0.64, 0.512], [-0.54, 0.528], [0.56, 0.528], [0.64, 0.514], [0.71, 0.495], [0.745, 0.47], [0.75, 0.13], [0.7, 0.125], [0.4, 0.1225], [0, 0.121], [-0.4, 0.1225]]},
        {tipo: 'dibujo', puntos: [[-0.72, 0.133], [-0.72, 0.462], [-0.68, 0.49], [-0.6, 0.51], [-0.5, 0.5235], [0.5, 0.5235], [0.6, 0.511], [0.68, 0.49], [0.71, 0.465], [0.71, 0.1335], [0.4, 0.1285], [0, 0.1265], [-0.4, 0.1285]]},
        // La cinta con CREMA di PISTACCHIO, en arco, y la calcomanía ovalada.
        {tipo: 'dibujo', puntos: [[-0.54, 0.534], [-0.4, 0.5475], [-0.2, 0.5575], [0, 0.5605], [0.2, 0.5575], [0.4, 0.5475], [0.55, 0.534], [0.51, 0.52], [0.51, 0.502], [0.36, 0.518], [0.37, 0.5215], [0.2, 0.532], [0, 0.5355], [-0.2, 0.532], [-0.37, 0.5215], [-0.35, 0.518], [-0.5, 0.5025], [-0.5, 0.519]]},
        {tipo: 'texto', y: [0.529, 0.537], ancho: 0.45, arco: 0.128, renglones: [{g: 0.008, largo: 1, palabras: [5, 2, 10]}]},
        {tipo: 'dibujo', puntos: [[0.52, 0.545], [0.55, 0.565], [0.62, 0.58], [0.72, 0.5865], [0.82, 0.585], [0.9, 0.57], [0.925, 0.545], [0.91, 0.52], [0.87, 0.502], [0.8, 0.495], [0.7, 0.496], [0.72, 0.503], [0.63, 0.515], [0.55, 0.53]]},
        {tipo: 'texto', y: [0.559, 0.569], ancho: 0.09, x: 0.76, rot: 10, renglones: [{g: 0.01, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.5398, 0.5487], ancho: 0.13, x: 0.76, rot: 0.9, renglones: [{g: 0.009, largo: 1, palabras: [10, 1]}]},
        {tipo: 'texto', y: [0.5212, 0.5302], ancho: 0.135, x: 0.755, rot: 0.8, renglones: [{g: 0.009, largo: 1, palabras: [4, 5]}]},
        // Los pistachos: las dos hojas, las tres nueces y sus cáscaras; la acuarela azul.
        {tipo: 'dibujo', puntos: [[-0.28, 0.504], [-0.2, 0.5], [-0.12, 0.495], [-0.08, 0.48], [0, 0.475], [0.02, 0.463], [0, 0.45], [-0.1, 0.4455], [-0.2, 0.445], [-0.35, 0.4405], [-0.39, 0.45], [-0.4, 0.46], [-0.37, 0.473], [-0.39, 0.481], [-0.37, 0.492]]},
        {tipo: 'dibujo', puntos: [[0.19, 0.498], [0.22, 0.489], [0.265, 0.477], [0.25, 0.4625], [0.12, 0.46], [0.02, 0.45], [0, 0.478], [0.06, 0.489]]},
        {tipo: 'dibujo', puntos: [[0.1, 0.452], [0.16, 0.46], [0.28, 0.4625], [0.4, 0.464], [0.45, 0.455], [0.43, 0.437], [0.37, 0.425], [0.31, 0.4125], [0.2, 0.42], [0.12, 0.438]]},
        {tipo: 'dibujo', puntos: [[-0.5, 0.42], [-0.44, 0.435], [-0.3, 0.443], [-0.1, 0.446], [0, 0.4405], [0.1, 0.43], [0.17, 0.4155], [0, 0.414], [-0.2, 0.418], [-0.4, 0.4165], [-0.52, 0.4115]]},
        {tipo: 'dibujo', puntos: [[-0.53, 0.395], [-0.5, 0.406], [-0.4, 0.414], [-0.25, 0.415], [-0.22, 0.404], [-0.3, 0.391], [-0.4, 0.384], [-0.5, 0.388]]},
        {tipo: 'dibujo', puntos: [[-0.43, 0.377], [-0.3, 0.3895], [-0.15, 0.401], [-0.07, 0.41], [-0.08, 0.39], [-0.15, 0.3805], [-0.3, 0.376]]},
        {tipo: 'dibujo', puntos: [[-0.05, 0.412], [-0.09, 0.395], [-0.06, 0.37], [0, 0.355], [0.12, 0.338], [0.22, 0.331], [0.26, 0.342], [0.25, 0.36], [0.17, 0.385], [0.05, 0.403]]},
        {tipo: 'dibujo', puntos: [[0, 0.412], [0.1, 0.4135], [0.3, 0.412], [0.45, 0.398], [0.53, 0.378], [0.52, 0.367], [0.45, 0.364], [0.43, 0.376], [0.35, 0.388], [0.2, 0.397], [0.05, 0.404]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.383], [0.28, 0.388], [0.38, 0.385], [0.43, 0.368], [0.42, 0.354], [0.36, 0.349], [0.27, 0.35], [0.25, 0.362]]},
        {tipo: 'dibujo', puntos: [[0.18, 0.5], [0.2, 0.515], [0.3, 0.517], [0.36, 0.498], [0.42, 0.487], [0.4, 0.47], [0.3, 0.464], [0.27, 0.48]]},
        {tipo: 'dibujo', puntos: [[-0.4, 0.375], [-0.35, 0.36], [-0.25, 0.346], [-0.1, 0.345], [-0.02, 0.355], [-0.08, 0.376]]},
        // Fabrizia, CALCADO; PISTACHI y su O verde.
        {tipo: 'dibujo', puntos: [[-0.467, 0.2411], [-0.533, 0.2417], [-0.581, 0.2464], [-0.613, 0.2561], [-0.618, 0.2658], [-0.612, 0.2697], [-0.59, 0.2732], [-0.564, 0.2739], [-0.544, 0.2738], [-0.495, 0.2697], [-0.477, 0.265], [-0.511, 0.2691], [-0.544, 0.2712], [-0.587, 0.2684], [-0.602, 0.2646], [-0.596, 0.2561], [-0.576, 0.249], [-0.533, 0.2437], [-0.497, 0.243], [-0.446, 0.2461], [-0.414, 0.251], [-0.388, 0.2574], [-0.336, 0.2807], [-0.338, 0.2842], [-0.379, 0.2843], [-0.41, 0.2857], [-0.432, 0.2885], [-0.438, 0.2917], [-0.39, 0.2882], [-0.327, 0.2891], [-0.3, 0.3169], [-0.323, 0.3191], [-0.513, 0.3237], [-0.554, 0.3236], [-0.605, 0.321], [-0.637, 0.3163], [-0.649, 0.3124], [-0.649, 0.304], [-0.637, 0.2995], [-0.618, 0.295], [-0.585, 0.2922], [-0.544, 0.2935], [-0.528, 0.2971], [-0.518, 0.2962], [-0.527, 0.2924], [-0.549, 0.2902], [-0.569, 0.2895], [-0.595, 0.2902], [-0.623, 0.2924], [-0.643, 0.2956], [-0.658, 0.2995], [-0.669, 0.3085], [-0.648, 0.3195], [-0.61, 0.325], [-0.579, 0.3268], [-0.544, 0.3276], [-0.492, 0.327], [-0.318, 0.3213], [-0.31, 0.3221], [-0.313, 0.3254], [-0.272, 0.3193], [-0.133, 0.3142], [-0.103, 0.3152], [-0.108, 0.3135], [-0.123, 0.3124], [-0.267, 0.3171], [-0.279, 0.3163], [-0.28, 0.304], [-0.293, 0.2891], [-0.246, 0.2887], [-0.164, 0.2818], [-0.128, 0.282], [-0.151, 0.2697], [-0.15, 0.2639], [-0.138, 0.2624], [-0.113, 0.2643], [-0.091, 0.2697], [-0.09, 0.2762], [-0.068, 0.2885], [-0.037, 0.2995], [0.004, 0.3085], [0.072, 0.3165], [0.128, 0.3197], [0.169, 0.3205], [0.236, 0.3197], [0.29, 0.3157], [0.32, 0.3085], [0.319, 0.3034], [0.308, 0.3005], [0.256, 0.2972], [0.2, 0.2974], [0.154, 0.3005], [0.144, 0.3028], [0.195, 0.2993], [0.256, 0.2993], [0.29, 0.3021], [0.303, 0.306], [0.289, 0.3124], [0.251, 0.3171], [0.2, 0.3192], [0.149, 0.3184], [0.087, 0.3146], [0.045, 0.3092], [0.004, 0.3008], [-0.038, 0.2859], [-0.036, 0.2839], [0.018, 0.282], [0.046, 0.2754], [0.064, 0.2768], [0.06, 0.282], [0.077, 0.2848], [0.092, 0.2848], [0.105, 0.2833], [0.113, 0.2799], [0.169, 0.2822], [0.131, 0.2697], [0.131, 0.2646], [0.142, 0.2626], [0.159, 0.2624], [0.172, 0.2639], [0.196, 0.2697], [0.218, 0.2788], [0.21, 0.284], [0.248, 0.2814], [0.228, 0.2658], [0.251, 0.2621], [0.268, 0.2639], [0.282, 0.2687], [0.315, 0.2717], [0.36, 0.2801], [0.344, 0.2816], [0.318, 0.2816], [0.307, 0.2807], [0.305, 0.2775], [0.297, 0.2773], [0.29, 0.2807], [0.308, 0.2841], [0.364, 0.2836], [0.406, 0.2846], [0.407, 0.2827], [0.373, 0.2781], [0.327, 0.2684], [0.39, 0.2631], [0.456, 0.2598], [0.497, 0.2598], [0.528, 0.2633], [0.508, 0.2667], [0.462, 0.2618], [0.429, 0.2639], [0.418, 0.2671], [0.418, 0.273], [0.433, 0.2788], [0.426, 0.284], [0.446, 0.2835], [0.461, 0.2814], [0.444, 0.2665], [0.45, 0.2639], [0.462, 0.263], [0.479, 0.2646], [0.499, 0.2697], [0.501, 0.2768], [0.522, 0.2827], [0.554, 0.2861], [0.574, 0.2861], [0.595, 0.2843], [0.621, 0.2846], [0.603, 0.271], [0.61, 0.2657], [0.627, 0.2671], [0.645, 0.2743], [0.657, 0.2743], [0.642, 0.2665], [0.626, 0.2637], [0.61, 0.2631], [0.579, 0.2654], [0.536, 0.2626], [0.508, 0.2585], [0.462, 0.2571], [0.385, 0.2605], [0.308, 0.2655], [0.297, 0.2653], [0.277, 0.2618], [0.246, 0.2614], [0.221, 0.2624], [0.195, 0.2659], [0.164, 0.2611], [0.133, 0.2611], [0.111, 0.2633], [0.1, 0.2671], [0.12, 0.2762], [0.113, 0.2772], [0.07, 0.2768], [0.045, 0.2723], [0.027, 0.2658], [-0.01, 0.2611], [-0.031, 0.2604], [-0.051, 0.2611], [-0.087, 0.266], [-0.118, 0.2611], [-0.144, 0.2611], [-0.174, 0.2639], [-0.205, 0.2618], [-0.226, 0.2617], [-0.256, 0.2643], [-0.274, 0.2697], [-0.268, 0.2775], [-0.24, 0.284], [-0.292, 0.2848], [-0.304, 0.2833], [-0.337, 0.2652], [-0.378, 0.2516], [-0.426, 0.2435]]},
        {tipo: 'texto', y: [0.2417, 0.2512], ancho: 0.348, x: 0.108, rot: 1.3, renglones: [{g: 0.0095, largo: 1, palabras: [8]}]},
        {tipo: 'sello', y: 0.2475, x: 0.52, r: 0.0045, renglones: []},
        // El pistacho chico, ALL NATURAL, la letra chica y la placa CREAM LIQUEUR.
        {tipo: 'dibujo', puntos: [[-0.15, 0.213], [-0.1, 0.224], [0, 0.228], [0.15, 0.2265], [0.225, 0.221], [0.2, 0.205], [0.12, 0.194], [0, 0.1875], [-0.04, 0.189], [0, 0.2], [0.08, 0.213], [0.17, 0.221], [0, 0.219]]},
        {tipo: 'dibujo', puntos: [[0.055, 0.208], [0.039, 0.2136], [-0.004, 0.217], [-0.056, 0.217], [-0.099, 0.2136], [-0.115, 0.208], [-0.099, 0.2024], [-0.056, 0.199], [-0.004, 0.199], [0.039, 0.2024]]},
        {tipo: 'texto', y: [0.175, 0.183], ancho: 0.446, x: 0.005, arco: -0.018, renglones: [{g: 0.008, largo: 1, palabras: [3, 7]}]},
        {tipo: 'texto', y: [0.1618, 0.1688], ancho: 0.651, x: -0.01, arco: -0.03, renglones: [{g: 0.007, largo: 1, palabras: [3, 8, 3, 2, 1, 3, 3, 2, 3]}]},
        {tipo: 'dibujo', puntos: [[-0.56, 0.1485], [-0.3, 0.1465], [0, 0.1455], [0.3, 0.1465], [0.555, 0.149], [0.555, 0.1355], [0.3, 0.134], [0, 0.132], [-0.3, 0.134], [-0.56, 0.136]]},
        {tipo: 'texto', y: [0.1375, 0.146], ancho: 0.506, x: -0.005, arco: -0.02, renglones: [{g: 0.0085, largo: 1, palabras: [5, 7]}]},
        // El cuello: la faja con sus dos bordes verdes, el mapa y Fabrizia SPIRITS.
        {tipo: 'dibujo', puntos: [[-1.15, 0.748], [1.15, 0.748], [1.15, 0.739], [-1.15, 0.739]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.841], [1.15, 0.841], [1.15, 0.8335], [-1.15, 0.8335]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7505], [1.15, 0.7505], [1.15, 0.7493], [-1.15, 0.7493]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.831], [1.15, 0.831], [1.15, 0.8298], [-1.15, 0.8298]]},
        {tipo: 'dibujo', puntos: [[0.295, 0.79], [0.276, 0.8065], [0.223, 0.8204], [0.144, 0.8297], [0.05, 0.833], [-0.044, 0.8297], [-0.123, 0.8204], [-0.176, 0.8065], [-0.195, 0.79], [-0.176, 0.7735], [-0.123, 0.7596], [-0.044, 0.7503], [0.05, 0.747], [0.144, 0.7503], [0.223, 0.7596], [0.276, 0.7735]]},
        {tipo: 'dibujo', puntos: [[-0.194, 0.7741], [-0.225, 0.7744], [-0.248, 0.7769], [-0.263, 0.7819], [-0.265, 0.787], [-0.262, 0.7891], [-0.252, 0.7909], [-0.24, 0.7912], [-0.23, 0.7912], [-0.207, 0.7891], [-0.199, 0.7866], [-0.215, 0.7887], [-0.23, 0.7898], [-0.25, 0.7884], [-0.258, 0.7864], [-0.255, 0.7819], [-0.245, 0.7782], [-0.225, 0.7755], [-0.208, 0.7751], [-0.184, 0.7767], [-0.169, 0.7793], [-0.157, 0.7826], [-0.133, 0.7948], [-0.133, 0.7966], [-0.153, 0.7967], [-0.167, 0.7974], [-0.178, 0.7989], [-0.18, 0.8006], [-0.158, 0.7987], [-0.128, 0.7992], [-0.116, 0.8137], [-0.126, 0.8149], [-0.216, 0.8173], [-0.235, 0.8172], [-0.259, 0.8159], [-0.274, 0.8134], [-0.28, 0.8114], [-0.28, 0.807], [-0.274, 0.8046], [-0.265, 0.8023], [-0.25, 0.8008], [-0.23, 0.8015], [-0.223, 0.8034], [-0.218, 0.8029], [-0.222, 0.8009], [-0.233, 0.7998], [-0.242, 0.7994], [-0.254, 0.7998], [-0.267, 0.8009], [-0.277, 0.8026], [-0.284, 0.8046], [-0.289, 0.8093], [-0.279, 0.8151], [-0.261, 0.818], [-0.247, 0.8189], [-0.23, 0.8193], [-0.206, 0.819], [-0.124, 0.816], [-0.12, 0.8165], [-0.122, 0.8182], [-0.102, 0.815], [-0.037, 0.8123], [-0.023, 0.8128], [-0.025, 0.812], [-0.032, 0.8114], [-0.1, 0.8138], [-0.106, 0.8134], [-0.106, 0.807], [-0.112, 0.7992], [-0.09, 0.799], [-0.052, 0.7954], [-0.035, 0.7955], [-0.046, 0.7891], [-0.045, 0.786], [-0.039, 0.7852], [-0.028, 0.7862], [-0.017, 0.7891], [-0.017, 0.7925], [-0.007, 0.7989], [0.008, 0.8046], [0.027, 0.8093], [0.059, 0.8135], [0.086, 0.8152], [0.105, 0.8156], [0.136, 0.8152], [0.162, 0.8131], [0.176, 0.8093], [0.175, 0.8067], [0.17, 0.8052], [0.146, 0.8034], [0.119, 0.8035], [0.098, 0.8052], [0.093, 0.8064], [0.117, 0.8045], [0.146, 0.8045], [0.162, 0.806], [0.168, 0.808], [0.161, 0.8114], [0.143, 0.8138], [0.119, 0.8149], [0.095, 0.8145], [0.066, 0.8125], [0.047, 0.8097], [0.027, 0.8053], [0.008, 0.7975], [0.008, 0.7965], [0.034, 0.7955], [0.047, 0.792], [0.055, 0.7928], [0.054, 0.7955], [0.062, 0.797], [0.069, 0.797], [0.075, 0.7962], [0.079, 0.7944], [0.105, 0.7956], [0.087, 0.7891], [0.087, 0.7864], [0.092, 0.7853], [0.1, 0.7852], [0.106, 0.786], [0.118, 0.7891], [0.128, 0.7938], [0.124, 0.7965], [0.142, 0.7952], [0.133, 0.787], [0.143, 0.7851], [0.151, 0.786], [0.158, 0.7885], [0.173, 0.7901], [0.195, 0.7945], [0.187, 0.7953], [0.175, 0.7953], [0.17, 0.7948], [0.169, 0.7931], [0.165, 0.793], [0.162, 0.7948], [0.17, 0.7966], [0.196, 0.7963], [0.216, 0.7968], [0.217, 0.7959], [0.201, 0.7934], [0.179, 0.7884], [0.209, 0.7856], [0.24, 0.7839], [0.259, 0.7839], [0.274, 0.7857], [0.264, 0.7875], [0.243, 0.7849], [0.227, 0.786], [0.222, 0.7877], [0.222, 0.7908], [0.229, 0.7938], [0.226, 0.7965], [0.235, 0.7963], [0.242, 0.7952], [0.234, 0.7874], [0.237, 0.786], [0.243, 0.7855], [0.251, 0.7864], [0.26, 0.7891], [0.261, 0.7928], [0.271, 0.7959], [0.286, 0.7976], [0.295, 0.7976], [0.305, 0.7967], [0.317, 0.7968], [0.309, 0.7897], [0.312, 0.787], [0.32, 0.7877], [0.329, 0.7915], [0.334, 0.7915], [0.327, 0.7874], [0.32, 0.7859], [0.312, 0.7856], [0.298, 0.7868], [0.277, 0.7853], [0.264, 0.7832], [0.243, 0.7825], [0.206, 0.7842], [0.17, 0.7869], [0.165, 0.7868], [0.156, 0.7849], [0.141, 0.7847], [0.129, 0.7852], [0.117, 0.7871], [0.102, 0.7846], [0.088, 0.7846], [0.078, 0.7857], [0.072, 0.7877], [0.082, 0.7925], [0.079, 0.793], [0.058, 0.7928], [0.047, 0.7904], [0.038, 0.787], [0.021, 0.7846], [0.011, 0.7842], [0.001, 0.7846], [-0.015, 0.7871], [-0.03, 0.7846], [-0.042, 0.7846], [-0.056, 0.786], [-0.071, 0.7849], [-0.081, 0.7849], [-0.095, 0.7862], [-0.103, 0.7891], [-0.101, 0.7931], [-0.087, 0.7965], [-0.112, 0.797], [-0.117, 0.7962], [-0.133, 0.7867], [-0.152, 0.7796], [-0.175, 0.7754]]},
        {tipo: 'texto', y: [0.7753, 0.7823], ancho: 0.566, x: 0.315, rot: -0.5, renglones: [{g: 0.007, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.7555, 0.7635], ancho: 0.739, x: 0.123, renglones: [{g: 0.008, largo: 1, palabras: [5, 7]}]},
        {tipo: 'texto', y: [0.787, 0.793], ancho: 0.076, x: -0.915, renglones: [{g: 0.006, largo: 1, palabras: [2]}]},
        // El corcho, el labio y la tapa azul.
        {tipo: 'dibujo', puntos: [[-0.25, 0.962], [-0.27, 0.94], [-0.26, 0.91], [-0.24, 0.9], [-0.2, 0.8915], [0.2, 0.8915], [0.26, 0.9], [0.28, 0.91], [0.28, 0.94], [0.27, 0.962]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9085], [1.15, 0.9085], [1.15, 0.9073], [-1.15, 0.9073]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.944], [1.15, 0.944], [1.15, 0.9428], [-1.15, 0.9428]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.963], [-1.15, 0.963]]}
      ],
    },
    // </tanda17>
    // <tanda18>
    luccio: {
      name: "Luccio Moscato d'Asti", asp: 4.31, yFull: 0.73, base: [0.108, 0.02], pourable: true,
      // La de Luccio Moscato d'Asti de 750 (tanda 18), con la etiqueta azul de hoy.
      // yFull vista en el cuello. El fondo hundido se ve entero en la foto; en la
      // orilla el vino baja casi hasta el pie, alrededor de él.
      p: [[0,0.3583], [0.0012,0.4759], [0.0099,0.7487], [0.0136,0.8075], [0.0236,0.9091], [0.0422,0.9709], [0.0658,0.9888], [0.1266,0.9946], [0.6104,0.9998], [0.6439,0.9795], [0.6712,0.8982], [0.6923,0.7694], [0.7221,0.4873], [0.7382,0.4185], [0.7978,0.4065], [0.9082,0.412], [0.9318,0.427], [0.9603,0.4017], [0.9814,0.4049], [0.9926,0.3403], [1,0.1809]],
      // Las marcas (tanda 18, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta azul y su celosía de rombos, a los dos lados.
        {tipo: 'dibujo', puntos: [[-0.815, 0.558], [0, 0.5605], [0.82, 0.558], [0.824, 0.1735], [0.5, 0.166], [0, 0.163], [-0.5, 0.166], [-0.815, 0.173]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.5343], [-0.68, 0.55], [-0.555, 0.5343], [-0.43, 0.55], [-0.305, 0.5343], [-0.305, 0.5343], [-0.43, 0.5185], [-0.555, 0.5343], [-0.68, 0.5185], [-0.8, 0.5343]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.5343], [0.467, 0.55], [0.592, 0.5343], [0.717, 0.55], [0.81, 0.5343], [0.81, 0.5343], [0.717, 0.5185], [0.592, 0.5343], [0.467, 0.5185], [0.342, 0.5343]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.5027], [-0.68, 0.5185], [-0.555, 0.5027], [-0.43, 0.5185], [-0.305, 0.5027], [-0.305, 0.5027], [-0.43, 0.487], [-0.555, 0.5027], [-0.68, 0.487], [-0.8, 0.5027]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.5027], [0.467, 0.5185], [0.592, 0.5027], [0.717, 0.5185], [0.81, 0.5027], [0.81, 0.5027], [0.717, 0.487], [0.592, 0.5027], [0.467, 0.487], [0.342, 0.5027]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.4713], [-0.68, 0.487], [-0.555, 0.4713], [-0.43, 0.487], [-0.305, 0.4713], [-0.305, 0.4713], [-0.43, 0.4555], [-0.555, 0.4713], [-0.68, 0.4555], [-0.8, 0.4713]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.4713], [0.467, 0.487], [0.592, 0.4713], [0.717, 0.487], [0.81, 0.4713], [0.81, 0.4713], [0.717, 0.4555], [0.592, 0.4713], [0.467, 0.4555], [0.342, 0.4713]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.4398], [-0.68, 0.4555], [-0.555, 0.4398], [-0.43, 0.4555], [-0.305, 0.4398], [-0.305, 0.4398], [-0.43, 0.424], [-0.555, 0.4398], [-0.68, 0.424], [-0.8, 0.4398]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.4398], [0.467, 0.4555], [0.592, 0.4398], [0.717, 0.4555], [0.81, 0.4398], [0.81, 0.4398], [0.717, 0.424], [0.592, 0.4398], [0.467, 0.424], [0.342, 0.4398]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.4083], [-0.68, 0.424], [-0.555, 0.4083], [-0.43, 0.424], [-0.305, 0.4083], [-0.305, 0.4083], [-0.43, 0.3925], [-0.555, 0.4083], [-0.68, 0.3925], [-0.8, 0.4083]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.4083], [0.467, 0.424], [0.592, 0.4083], [0.717, 0.424], [0.81, 0.4083], [0.81, 0.4083], [0.717, 0.3925], [0.592, 0.4083], [0.467, 0.3925], [0.342, 0.4083]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.3768], [-0.68, 0.3925], [-0.555, 0.3768], [-0.43, 0.3925], [-0.305, 0.3768], [-0.305, 0.3768], [-0.43, 0.361], [-0.555, 0.3768], [-0.68, 0.361], [-0.8, 0.3768]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.3768], [0.467, 0.3925], [0.592, 0.3768], [0.717, 0.3925], [0.81, 0.3768], [0.81, 0.3768], [0.717, 0.361], [0.592, 0.3768], [0.467, 0.361], [0.342, 0.3768]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.3453], [-0.68, 0.361], [-0.555, 0.3453], [-0.43, 0.361], [-0.305, 0.3453], [-0.305, 0.3453], [-0.43, 0.3295], [-0.555, 0.3453], [-0.68, 0.3295], [-0.8, 0.3453]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.3453], [0.467, 0.361], [0.592, 0.3453], [0.717, 0.361], [0.81, 0.3453], [0.81, 0.3453], [0.717, 0.3295], [0.592, 0.3453], [0.467, 0.3295], [0.342, 0.3453]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.3138], [-0.68, 0.3295], [-0.555, 0.3138], [-0.43, 0.3295], [-0.305, 0.3138], [-0.305, 0.3138], [-0.43, 0.298], [-0.555, 0.3138], [-0.68, 0.298], [-0.8, 0.3138]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.3138], [0.467, 0.3295], [0.592, 0.3138], [0.717, 0.3295], [0.81, 0.3138], [0.81, 0.3138], [0.717, 0.298], [0.592, 0.3138], [0.467, 0.298], [0.342, 0.3138]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.2823], [-0.68, 0.298], [-0.555, 0.2823], [-0.43, 0.298], [-0.305, 0.2823], [-0.305, 0.2823], [-0.43, 0.2665], [-0.555, 0.2823], [-0.68, 0.2665], [-0.8, 0.2823]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.2823], [0.467, 0.298], [0.592, 0.2823], [0.717, 0.298], [0.81, 0.2823], [0.81, 0.2823], [0.717, 0.2665], [0.592, 0.2823], [0.467, 0.2665], [0.342, 0.2823]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.2508], [-0.68, 0.2665], [-0.555, 0.2508], [-0.43, 0.2665], [-0.305, 0.2508], [-0.305, 0.2508], [-0.43, 0.235], [-0.555, 0.2508], [-0.68, 0.235], [-0.8, 0.2508]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.2508], [0.467, 0.2665], [0.592, 0.2508], [0.717, 0.2665], [0.81, 0.2508], [0.81, 0.2508], [0.717, 0.235], [0.592, 0.2508], [0.467, 0.235], [0.342, 0.2508]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.2193], [-0.68, 0.235], [-0.555, 0.2193], [-0.43, 0.235], [-0.305, 0.2193], [-0.305, 0.2193], [-0.43, 0.2035], [-0.555, 0.2193], [-0.68, 0.2035], [-0.8, 0.2193]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.2193], [0.467, 0.235], [0.592, 0.2193], [0.717, 0.235], [0.81, 0.2193], [0.81, 0.2193], [0.717, 0.2035], [0.592, 0.2193], [0.467, 0.2035], [0.342, 0.2193]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.1877], [-0.68, 0.2035], [-0.555, 0.1877], [-0.43, 0.2035], [-0.305, 0.1877], [-0.305, 0.1877], [-0.43, 0.172], [-0.555, 0.1877], [-0.68, 0.172], [-0.8, 0.1877]]},
        {tipo: 'dibujo', puntos: [[0.342, 0.1877], [0.467, 0.2035], [0.592, 0.1877], [0.717, 0.2035], [0.81, 0.1877], [0.81, 0.1877], [0.717, 0.172], [0.592, 0.1877], [0.467, 0.172], [0.342, 0.1877]]},
        // LUCCIO a su tamaño; PRODUCT OF ITALY; MOSCATO D’ASTI y D.O.C.G.
        {tipo: 'texto', y: [0.4667, 0.5082], ancho: 0.72, x: 0.01, renglones: [{g: 0.0415, largo: 1, justo: true, palabras: [6]}]},
        {tipo: 'texto', y: [0.4428, 0.4502], ancho: 0.525, x: 0.018, renglones: [{g: 0.0075, largo: 1, palabras: [7, 2, 5]}]},
        {tipo: 'texto', y: [0.3823, 0.4027], ancho: 0.642, x: 0.022, renglones: [{g: 0.0205, largo: 1, palabras: [7, 5]}]},
        {tipo: 'texto', y: [0.367, 0.374], ancho: 0.165, x: 0.028, renglones: [{g: 0.007, largo: 1, palabras: [7]}]},
        // El emblema de la L, con sus volutas y el año.
        {tipo: 'dibujo', puntos: [[0.179, 0.2654], [-0.078, 0.2654], [-0.094, 0.2664], [-0.052, 0.2708], [-0.052, 0.3071], [-0.089, 0.3096], [-0.086, 0.3121], [0.08, 0.3125], [0.094, 0.3114], [0.094, 0.3096], [0.06, 0.3068], [0.058, 0.2705], [0.08, 0.2685], [0.104, 0.2697], [0.156, 0.2785], [0.162, 0.2838], [0.19, 0.2848], [0.202, 0.2832], [0.199, 0.2695], [0.196, 0.2664]]},
        {tipo: 'dibujo', puntos: [[-0.126, 0.2744], [-0.162, 0.2767], [-0.172, 0.2807], [-0.164, 0.2835], [-0.122, 0.2888], [-0.106, 0.2934], [-0.123, 0.2997], [-0.174, 0.3031], [-0.193, 0.3032], [-0.225, 0.3022], [-0.255, 0.2987], [-0.257, 0.2913], [-0.235, 0.2893], [-0.217, 0.289], [-0.192, 0.2916], [-0.198, 0.2938], [-0.228, 0.2931], [-0.222, 0.2963], [-0.187, 0.2963], [-0.168, 0.2931], [-0.173, 0.2888], [-0.206, 0.2862], [-0.25, 0.2869], [-0.276, 0.2897], [-0.29, 0.294], [-0.276, 0.3012], [-0.224, 0.3055], [-0.231, 0.3083], [-0.223, 0.3105], [-0.189, 0.3092], [-0.199, 0.3046], [-0.179, 0.3038], [-0.162, 0.3052], [-0.185, 0.313], [-0.172, 0.3167], [-0.139, 0.319], [-0.122, 0.3179], [-0.156, 0.3123], [-0.153, 0.3068], [-0.112, 0.3021], [-0.087, 0.2959], [-0.093, 0.2906], [-0.148, 0.2807], [-0.148, 0.2792], [-0.122, 0.2757]]},
        {tipo: 'dibujo', puntos: [[0.238, 0.2868], [0.186, 0.2885], [0.17, 0.2928], [0.184, 0.2963], [0.225, 0.2973], [0.239, 0.2962], [0.239, 0.294], [0.227, 0.293], [0.202, 0.294], [0.206, 0.2911], [0.238, 0.2902], [0.262, 0.2924], [0.265, 0.2987], [0.238, 0.3022], [0.206, 0.3032], [0.16, 0.3025], [0.133, 0.3002], [0.113, 0.2947], [0.099, 0.2943], [0.093, 0.2953], [0.109, 0.3018], [0.166, 0.3099], [0.159, 0.3139], [0.13, 0.3158], [0.139, 0.3186], [0.178, 0.317], [0.198, 0.3129], [0.239, 0.3117], [0.231, 0.308], [0.187, 0.309], [0.183, 0.3068], [0.23, 0.3065], [0.262, 0.3047], [0.284, 0.3021], [0.3, 0.2978], [0.284, 0.2903]]},
        {tipo: 'dibujo', puntos: [[0.07, 0.2465], [0.058, 0.2478], [0.076, 0.2506], [0.079, 0.254], [0.056, 0.261], [0.075, 0.2616], [0.12, 0.2598], [0.187, 0.2598], [0.251, 0.2623], [0.268, 0.2652], [0.269, 0.2699], [0.245, 0.2751], [0.259, 0.2768], [0.276, 0.2757], [0.303, 0.2714], [0.307, 0.2686], [0.303, 0.2646], [0.286, 0.2614], [0.238, 0.2577], [0.104, 0.2572], [0.094, 0.2491]]},
        {tipo: 'dibujo', puntos: [[0.233, 0.2474], [0.176, 0.2492], [0.152, 0.2487], [0.141, 0.2522], [0.15, 0.2535], [0.179, 0.253], [0.23, 0.2548], [0.285, 0.2531], [0.286, 0.2498]]},
        {tipo: 'dibujo', puntos: [[-0.061, 0.2471], [-0.083, 0.2478], [-0.1, 0.2509], [-0.098, 0.2571], [-0.155, 0.2595], [-0.177, 0.2624], [-0.183, 0.2655], [-0.172, 0.2695], [-0.15, 0.2715], [-0.135, 0.2705], [-0.153, 0.2667], [-0.153, 0.2627], [-0.128, 0.2598], [-0.091, 0.2595], [-0.064, 0.2613], [-0.05, 0.2605], [-0.08, 0.2531]]},
        {tipo: 'dibujo', puntos: [[0.019, 0.3169], [-0.024, 0.3169], [-0.046, 0.3192], [-0.049, 0.3217], [-0.024, 0.323], [-0.011, 0.326], [0.044, 0.3213]]},
        {tipo: 'dibujo', puntos: [[-0.003, 0.2502], [-0.032, 0.255], [0.003, 0.2576], [0.027, 0.2566], [0.039, 0.2547]]},
        {tipo: 'dibujo', puntos: [[0.053, 0.325], [0.021, 0.326], [0.029, 0.3295], [0.048, 0.3301], [0.062, 0.3288], [0.062, 0.3257]]},
        {tipo: 'dibujo', puntos: [[-0.035, 0.325], [-0.065, 0.3254], [-0.068, 0.3285], [-0.059, 0.3298], [-0.026, 0.3285]]},
        {tipo: 'texto', y: [0.279, 0.285], ancho: 0.08, x: -0.331, renglones: [{g: 0.006, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.279, 0.285], ancho: 0.094, x: 0.36, renglones: [{g: 0.006, largo: 1, palabras: [4]}]},
        {tipo: 'sello', y: 0.327, x: -0.05, r: 0.002, renglones: []},
        {tipo: 'sello', y: 0.327, x: 0.05, r: 0.002, renglones: []},
        // Amore, la firma, con su rasgo.
        {tipo: 'dibujo', puntos: [[0.235, 0.2003], [0.201, 0.2012], [0.189, 0.2053], [0.214, 0.2088], [0.267, 0.2102], [0.283, 0.2117], [0.323, 0.2252], [0.342, 0.2281], [0.365, 0.2264], [0.366, 0.2099], [0.406, 0.2166], [0.484, 0.2194], [0.511, 0.2161], [0.537, 0.2219], [0.556, 0.2229], [0.58, 0.2205], [0.593, 0.2252], [0.607, 0.2265], [0.634, 0.2238], [0.666, 0.2281], [0.704, 0.2258], [0.67, 0.2184], [0.636, 0.2175], [0.615, 0.2149], [0.591, 0.2169], [0.543, 0.2121], [0.487, 0.2093], [0.455, 0.2113], [0.441, 0.2087], [0.417, 0.2091], [0.404, 0.2071], [0.363, 0.206], [0.345, 0.2006], [0.328, 0.2016], [0.324, 0.2055], [0.305, 0.2067]]},
        {tipo: 'dibujo', puntos: [[0.425, 0.1935], [0.396, 0.1935], [0.376, 0.1957], [0.398, 0.1998], [0.415, 0.1998], [0.419, 0.1973], [0.43, 0.1966], [0.586, 0.2085], [0.615, 0.2085], [0.629, 0.2066], [0.626, 0.2043], [0.599, 0.2058], [0.579, 0.2047], [0.559, 0.1975], [0.54, 0.1971], [0.524, 0.2014], [0.447, 0.1941]]},
        // La tapa azul: su orilla, los anillos de la rosca y la celosía.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.809], [-1.15, 0.809]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.973], [1.15, 0.973], [1.15, 0.9718], [-1.15, 0.9718]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.958], [1.15, 0.958], [1.15, 0.9568], [-1.15, 0.9568]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.919], [1.15, 0.919], [1.15, 0.9178], [-1.15, 0.9178]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.914], [1.15, 0.914], [1.15, 0.9128], [-1.15, 0.9128]]},
        {tipo: 'dibujo', puntos: [[-0.38, 0.8898], [-0.263, 0.904], [-0.135, 0.8898], [-0.007, 0.904], [0.122, 0.8898], [0.25, 0.904], [0.37, 0.8898], [0.37, 0.8898], [0.25, 0.8755], [0.122, 0.8898], [-0.007, 0.8755], [-0.135, 0.8898], [-0.263, 0.8755], [-0.38, 0.8898]]},
        {tipo: 'dibujo', puntos: [[-0.38, 0.8612], [-0.263, 0.8755], [-0.135, 0.8612], [-0.007, 0.8755], [0.122, 0.8612], [0.25, 0.8755], [0.37, 0.8612], [0.37, 0.8612], [0.25, 0.847], [0.122, 0.8612], [-0.007, 0.847], [-0.135, 0.8612], [-0.263, 0.847], [-0.38, 0.8612]]},
        {tipo: 'dibujo', puntos: [[-0.38, 0.8337], [-0.263, 0.848], [-0.135, 0.8337], [-0.007, 0.848], [0.122, 0.8337], [0.25, 0.848], [0.37, 0.8337], [0.37, 0.8337], [0.25, 0.8195], [0.122, 0.8337], [-0.007, 0.8195], [-0.135, 0.8337], [-0.263, 0.8195], [-0.38, 0.8337]]}
      ],
    },
    taylor_sherry: {
      name: "Taylor New York Dry Sherry 3 L", asp: 2.089, yFull: 0.8, pourable: true,
      // La de Taylor New York Dry Sherry de 3 L (tanda 18), la garrafa: es la de las
      // facturas de Crown. yFull vista en otra foto de la misma garrafa.
      p: [[0,0.1215], [0.0093,0.4664], [0.0249,0.679], [0.0426,0.7715], [0.0654,0.8533], [0.1132,0.97], [0.1454,1], [0.5556,1], [0.5898,0.9598], [0.622,0.8669], [0.6417,0.7677], [0.6843,0.4653], [0.7113,0.3772], [0.7342,0.3462], [0.8692,0.254], [0.8847,0.2619], [0.9003,0.3239], [0.9128,0.3304], [0.9283,0.2267], [0.9418,0.2271], [0.9522,0.2536], [0.9927,0.2463], [1,0.0924]],
      // Las marcas (tanda 18, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta: el panel negro de arriba y el papel, que acaba en punta.
        {tipo: 'dibujo', puntos: [[-0.642, 0.4325], [-0.35, 0.428], [-0.03, 0.4265], [0.3, 0.428], [0.578, 0.431], [0.582, 0.286], [0.556, 0.2755], [0.02, 0.131], [-0.03, 0.1245], [-0.084, 0.131], [-0.62, 0.273], [-0.642, 0.284]]},
        {tipo: 'dibujo', puntos: [[-0.642, 0.517], [0.578, 0.517], [0.578, 0.431], [0.3, 0.428], [-0.03, 0.4265], [-0.35, 0.428], [-0.642, 0.4325]]},
        {tipo: 'dibujo', puntos: [[-0.44, 0.5015], [-0.2, 0.4992], [-0.01, 0.4985], [0.2, 0.4987], [0.416, 0.4995], [0.416, 0.4983], [0.2, 0.4975], [-0.01, 0.4973], [-0.2, 0.498], [-0.44, 0.5003]]},
        {tipo: 'dibujo', puntos: [[-0.04, 0.4985], [-0.011, 0.503], [0.018, 0.4985], [-0.011, 0.494]]},
        // TAYLOR a su tamaño; NEW YORK; el rombo de 1880.
        {tipo: 'texto', y: [0.4522, 0.4907], ancho: 0.442, renglones: [{g: 0.0385, largo: 1, justo: true, palabras: [6]}]},
        {tipo: 'texto', y: [0.436, 0.4445], ancho: 0.127, x: -0.283, rot: -0.5, renglones: [{g: 0.0085, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.4363, 0.4447], ancho: 0.157, x: 0.262, rot: 0.8, renglones: [{g: 0.0085, largo: 1, palabras: [4]}]},
        {tipo: 'dibujo', puntos: [[-0.099, 0.4265], [-0.011, 0.446], [0.075, 0.4265], [-0.011, 0.406]]},
        {tipo: 'texto', y: [0.4343, 0.4387], ancho: 0.04, x: -0.01, renglones: [{g: 0.0045, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.4193, 0.4317], ancho: 0.061, x: -0.009, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [4]}]},
        {tipo: 'dibujo', puntos: [[-0.022, 0.414], [-0.011, 0.4165], [0, 0.414], [-0.011, 0.4115]]},
        // DRY SHERRY.
        {tipo: 'texto', y: [0.3825, 0.3995], ancho: 0.163, x: -0.008, renglones: [{g: 0.017, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.3593, 0.3757], ancho: 0.338, x: -0.008, renglones: [{g: 0.0165, largo: 1, palabras: [6]}]},
        // La letra manuscrita, partida por el rombo.
        {tipo: 'texto', y: [0.339, 0.347], ancho: 0.434, x: -0.015, renglones: [{g: 0.008, largo: 1, palabras: [5, 2, 5, 3, 8, 2, 6, 4]}]},
        {tipo: 'texto', y: [0.3168, 0.3238], ancho: 0.16, x: -0.293, renglones: [{g: 0.007, largo: 1, palabras: [7, 2, 7]}]},
        {tipo: 'texto', y: [0.3165, 0.3235], ancho: 0.159, x: 0.259, renglones: [{g: 0.007, largo: 1, palabras: [5, 6, 3]}]},
        {tipo: 'texto', y: [0.295, 0.303], ancho: 0.114, x: -0.339, renglones: [{g: 0.008, largo: 1, palabras: [6, 2]}]},
        {tipo: 'texto', y: [0.2955, 0.3025], ancho: 0.113, x: 0.303, renglones: [{g: 0.007, largo: 1, palabras: [9, 2]}]},
        {tipo: 'texto', y: [0.275, 0.282], ancho: 0.072, x: -0.381, renglones: [{g: 0.007, largo: 1, palabras: [1, 7]}]},
        {tipo: 'texto', y: [0.275, 0.282], ancho: 0.072, x: 0.345, renglones: [{g: 0.007, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.3015, 0.3044], ancho: 0.063, x: 0.56, rot: 90, renglones: [{g: 0.0029, largo: 1, palabras: [8]}]},
        // El rombo de la vid, con sus hojas calcadas.
        {tipo: 'dibujo', puntos: [[-0.365, 0.2475], [-0.014, 0.328], [0.33, 0.2485], [-0.019, 0.1645]]},
        {tipo: 'dibujo', puntos: [[-0.328, 0.2475], [-0.014, 0.3205], [0.2947, 0.2475], [-0.021, 0.1715]]},
        {tipo: 'dibujo', puntos: [[0.066, 0.2364], [0.055, 0.2377], [0.046, 0.2369], [0.03, 0.2395], [0.021, 0.2382], [0.014, 0.2418], [0.002, 0.2427], [0.004, 0.249], [0, 0.2511], [-0.009, 0.2506], [-0.012, 0.2466], [-0.026, 0.244], [-0.037, 0.2464], [-0.049, 0.2464], [-0.071, 0.2534], [-0.062, 0.2591], [-0.049, 0.2627], [-0.056, 0.2643], [-0.053, 0.2656], [-0.022, 0.2701], [-0.02, 0.2724], [-0.004, 0.2721], [0.01, 0.269], [0.004, 0.2663], [-0.037, 0.2584], [-0.045, 0.2513], [-0.039, 0.2508], [-0.032, 0.2573], [-0.008, 0.2615], [-0.027, 0.2549], [-0.026, 0.2488], [-0.016, 0.257], [0.017, 0.2657], [0.023, 0.2591], [0.011, 0.25], [0.021, 0.2461], [0.021, 0.2435], [0.035, 0.2416], [0.048, 0.2475], [0.054, 0.2414], [0.069, 0.2381]]},
        {tipo: 'dibujo', puntos: [[0.148, 0.2204], [0.138, 0.2216], [0.119, 0.2207], [0.129, 0.2233], [0.179, 0.2245], [0.192, 0.229], [0.194, 0.2329], [0.189, 0.2348], [0.175, 0.2358], [0.143, 0.2333], [0.136, 0.2349], [0.176, 0.2388], [0.191, 0.2427], [0.195, 0.2458], [0.2, 0.2459], [0.205, 0.244], [0.182, 0.2375], [0.184, 0.236], [0.202, 0.2359], [0.226, 0.2414], [0.226, 0.2399], [0.216, 0.2368], [0.199, 0.2347], [0.204, 0.2316], [0.191, 0.2259], [0.177, 0.2229], [0.15, 0.2223]]},
        {tipo: 'dibujo', puntos: [[-0.161, 0.2253], [-0.169, 0.2277], [-0.149, 0.2321], [-0.153, 0.2344], [-0.124, 0.2381], [-0.125, 0.2407], [-0.1, 0.2417], [-0.082, 0.2339], [-0.102, 0.2371], [-0.108, 0.2364], [-0.121, 0.2379], [-0.107, 0.2331], [-0.134, 0.2358], [-0.125, 0.2329], [-0.143, 0.2337], [-0.133, 0.231], [-0.146, 0.2313], [-0.155, 0.2285], [-0.154, 0.2264]]},
        {tipo: 'dibujo', puntos: [[0.105, 0.2536], [0.093, 0.2547], [0.095, 0.2581], [0.112, 0.2566], [0.126, 0.2567], [0.131, 0.2578], [0.111, 0.2595], [0.112, 0.2635], [0.123, 0.2644], [0.137, 0.2611], [0.15, 0.2612], [0.149, 0.2583], [0.141, 0.2556]]},
        {tipo: 'dibujo', puntos: [[0.022, 0.1879], [0.017, 0.1885], [0.018, 0.1926], [0.007, 0.1996], [0.053, 0.1982], [0.076, 0.2004], [0.091, 0.2046], [0.094, 0.2095], [0.101, 0.2105], [0.09, 0.2147], [0.073, 0.2157], [0.091, 0.2161], [0.107, 0.2126], [0.101, 0.2061], [0.074, 0.1975], [0.047, 0.1964], [0.02, 0.197], [0.025, 0.1898]]},
        {tipo: 'dibujo', puntos: [[0.079, 0.2421], [0.069, 0.2446], [0.067, 0.2422], [0.059, 0.2433], [0.06, 0.2472], [0.075, 0.2458], [0.058, 0.25], [0.052, 0.2549], [0.071, 0.2534], [0.041, 0.2603], [0.036, 0.2636], [0.051, 0.2608], [0.056, 0.2623], [0.064, 0.2601], [0.079, 0.251], [0.077, 0.2499], [0.067, 0.2505], [0.083, 0.2451], [0.084, 0.243]]},
        {tipo: 'dibujo', puntos: [[0.095, 0.2619], [0.093, 0.2682], [0.101, 0.2693], [0.119, 0.2684], [0.12, 0.27], [0.108, 0.2714], [0.108, 0.2726], [0.114, 0.275], [0.127, 0.2753], [0.132, 0.2731], [0.118, 0.2734], [0.116, 0.2713], [0.143, 0.2693], [0.146, 0.2674], [0.114, 0.2662]]},
        {tipo: 'dibujo', puntos: [[-0.005, 0.2808], [-0.017, 0.2813], [-0.015, 0.2866], [-0.03, 0.2882], [-0.012, 0.2897], [0.008, 0.3004], [0.013, 0.3078], [0.023, 0.3045], [-0.001, 0.2921], [-0.007, 0.2869]]},
        {tipo: 'dibujo', puntos: [[-0.219, 0.2453], [-0.24, 0.2477], [-0.245, 0.2508], [-0.234, 0.2521], [-0.242, 0.253], [-0.245, 0.2555], [-0.228, 0.2609], [-0.2, 0.2641], [-0.2, 0.2622], [-0.209, 0.2601], [-0.217, 0.2608], [-0.227, 0.2593], [-0.239, 0.2552], [-0.22, 0.2526], [-0.22, 0.2509], [-0.23, 0.2492]]},
        {tipo: 'dibujo', puntos: [[-0.068, 0.2245], [-0.098, 0.2286], [-0.101, 0.2279], [-0.09, 0.2248], [-0.114, 0.2283], [-0.11, 0.2245], [-0.136, 0.2292], [-0.114, 0.2297], [-0.108, 0.2309], [-0.088, 0.2298], [-0.073, 0.2263], [-0.061, 0.227], [-0.056, 0.2261], [-0.056, 0.2248]]},
        {tipo: 'dibujo', puntos: [[-0.002, 0.2217], [-0.027, 0.2234], [-0.049, 0.2293], [-0.053, 0.2279], [-0.06, 0.2281], [-0.069, 0.2321], [-0.062, 0.2331], [-0.062, 0.2347], [-0.047, 0.2335], [-0.024, 0.2253]]},
        {tipo: 'dibujo', puntos: [[0.052, 0.2006], [0.042, 0.2012], [0.052, 0.204], [0.045, 0.2082], [0.057, 0.2106], [0.067, 0.2106], [0.083, 0.2056], [0.077, 0.2047], [0.064, 0.2054]]},
        {tipo: 'dibujo', puntos: [[0.213, 0.2499], [0.206, 0.2573], [0.195, 0.2608], [0.176, 0.2609], [0.177, 0.2627], [0.169, 0.2638], [0.143, 0.2645], [0.177, 0.2651], [0.204, 0.2606], [0.216, 0.2558], [0.227, 0.2574], [0.235, 0.2567], [0.238, 0.2538], [0.233, 0.2535], [0.229, 0.2555], [0.22, 0.2555]]},
        {tipo: 'dibujo', puntos: [[-0.029, 0.2344], [-0.047, 0.2397], [-0.05, 0.2391], [-0.046, 0.2373], [-0.051, 0.2369], [-0.065, 0.2411], [-0.063, 0.2449], [-0.056, 0.2444], [-0.044, 0.2403], [-0.035, 0.2401], [-0.027, 0.2362]]},
        {tipo: 'dibujo', puntos: [[-0.259, 0.2349], [-0.271, 0.2372], [-0.272, 0.2388], [-0.268, 0.2392], [-0.262, 0.2362], [-0.257, 0.2403], [-0.255, 0.2382], [-0.25, 0.2383], [-0.258, 0.2451], [-0.251, 0.248], [-0.24, 0.2433], [-0.244, 0.2425], [-0.246, 0.2375]]},
        // ALCOHOL 18% BY VOLUME, en las dos orillas de la punta.
        {tipo: 'texto', y: [0.2067, 0.2142], ancho: 0.158, x: -0.281, rot: -46.5, renglones: [{g: 0.0075, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.1588, 0.1663], ancho: 0.053, x: -0.086, rot: -38.8, renglones: [{g: 0.0075, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.1598, 0.1673], ancho: 0.044, x: 0.043, rot: 45.4, renglones: [{g: 0.0075, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.2067, 0.2142], ancho: 0.162, x: 0.232, rot: 45.2, renglones: [{g: 0.0075, largo: 1, palabras: [6]}]},
        // La tapa negra con su rosca y el aro del vidrio para cargarla.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.9475], [-1.15, 0.9475]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.987], [1.15, 0.987], [1.15, 0.9858], [-1.15, 0.9858]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.975], [1.15, 0.975], [1.15, 0.9738], [-1.15, 0.9738]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.964], [1.15, 0.964], [1.15, 0.9628], [-1.15, 0.9628]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9225], [1.15, 0.9225], [1.15, 0.9213], [-1.15, 0.9213]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9], [1.15, 0.9], [1.15, 0.8988], [-1.15, 0.8988]]}
      ],
    },
    calypso: {
      name: "Calypso Silver Rum 1 L", asp: 3.6, yFull: 0.69, pourable: true,
      // La de Calypso Silver Rum de 1 L (tanda 18): la foto es de la ficha del
      // fabricante con el código de barras de Crown. yFull vista en el hombro.
      p: [[0,0.3498], [0.0046,0.609], [0.0137,0.8189], [0.0297,0.9176], [0.0514,0.9694], [0.072,0.9742], [0.0903,0.9356], [0.1189,0.9341], [0.4937,0.9754], [0.584,1], [0.6126,0.9485], [0.632,0.879], [0.6503,0.7813], [0.68,0.5367], [0.7051,0.4406], [0.9017,0.342], [0.9326,0.3825], [0.9874,0.3653], [0.9943,0.3328], [1,0.2453]],
      // Las marcas (tanda 18, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta oscura y encima el pergamino, con su orilla quemada.
        {tipo: 'dibujo', puntos: [[-0.88, 0.53], [-0.84, 0.541], [0.86, 0.541], [0.91, 0.53], [0.914, 0.113], [0.7, 0.094], [0.4, 0.0825], [0.05, 0.0785], [-0.35, 0.083], [-0.79, 0.1], [-0.88, 0.118], [-0.9, 0.15]]},
        {tipo: 'dibujo', puntos: [[-0.857, 0.51], [-0.7, 0.5155], [-0.46, 0.5125], [-0.1, 0.5105], [0.14, 0.5125], [0.53, 0.509], [0.84, 0.506], [0.87, 0.496], [0.9, 0.4375], [0.894, 0.298], [0.886, 0.225], [0.844, 0.1745], [0.817, 0.162], [0.594, 0.155], [0.38, 0.152], [0.35, 0.1705], [0.317, 0.152], [0.04, 0.1455], [-0.32, 0.1455], [-0.71, 0.156], [-0.81, 0.182], [-0.864, 0.217], [-0.872, 0.298], [-0.857, 0.4415], [-0.88, 0.4875]]},
        // CALYPSO, calcado letra por letra.
        {tipo: 'dibujo', puntos: [[0.181, 0.4342], [0.162, 0.436], [0.169, 0.4371], [0.158, 0.4389], [0.096, 0.4409], [0.111, 0.4418], [0.177, 0.4396], [0.204, 0.4423], [0.215, 0.4491], [0.215, 0.4783], [0.213, 0.4846], [0.196, 0.49], [0.156, 0.4917], [0.024, 0.4683], [0.015, 0.4451], [0.033, 0.4409], [0.029, 0.4394], [0.01, 0.4373], [-0.078, 0.4376], [-0.093, 0.4383], [-0.055, 0.4403], [-0.032, 0.4451], [-0.034, 0.4671], [-0.117, 0.4864], [-0.235, 0.5006], [-0.117, 0.4959], [-0.047, 0.4843], [0.004, 0.4721], [0.048, 0.4783], [0.063, 0.4851], [0.059, 0.4897], [0.041, 0.4918], [-0.002, 0.4934], [0.004, 0.4941], [0.076, 0.4927], [0.339, 0.4939], [0.374, 0.4921], [0.4, 0.4886], [0.429, 0.4791], [0.416, 0.4706], [0.366, 0.4642], [0.274, 0.4621], [0.264, 0.4583], [0.269, 0.4426], [0.344, 0.438], [0.187, 0.4379], [0.178, 0.4371]]},
        {tipo: 'dibujo', puntos: [[0.751, 0.4396], [0.72, 0.4407], [0.693, 0.4469], [0.67, 0.462], [0.67, 0.4734], [0.691, 0.4869], [0.715, 0.4931], [0.735, 0.4961], [0.769, 0.4973], [0.787, 0.4951], [0.811, 0.4871], [0.822, 0.4789], [0.824, 0.4634], [0.795, 0.4457], [0.778, 0.4416]]},
        {tipo: 'dibujo', puntos: [[-0.397, 0.4391], [-0.503, 0.4403], [-0.474, 0.4443], [-0.495, 0.4583], [-0.514, 0.4624], [-0.551, 0.4633], [-0.587, 0.4623], [-0.61, 0.4489], [-0.601, 0.4437], [-0.565, 0.4394], [-0.683, 0.4417], [-0.652, 0.444], [-0.606, 0.4617], [-0.615, 0.4641], [-0.659, 0.4649], [-0.594, 0.4671], [-0.539, 0.4961], [-0.514, 0.4936], [-0.432, 0.492], [-0.455, 0.4896], [-0.506, 0.4889], [-0.511, 0.4857], [-0.437, 0.4489]]},
        {tipo: 'dibujo', puntos: [[0.57, 0.4379], [0.413, 0.4383], [0.435, 0.4417], [0.455, 0.4536], [0.471, 0.4477], [0.495, 0.4437], [0.541, 0.4402], [0.582, 0.4413], [0.616, 0.4474], [0.616, 0.4543], [0.599, 0.4595], [0.497, 0.4666], [0.46, 0.4743], [0.46, 0.4817], [0.479, 0.4874], [0.516, 0.4924], [0.551, 0.4941], [0.665, 0.4923], [0.625, 0.4814], [0.612, 0.4877], [0.56, 0.4904], [0.525, 0.489], [0.499, 0.4831], [0.509, 0.4757], [0.541, 0.4722], [0.566, 0.4718], [0.607, 0.4684], [0.63, 0.4649], [0.647, 0.4589], [0.649, 0.4511], [0.638, 0.4466], [0.607, 0.4404]]},
        {tipo: 'dibujo', puntos: [[-0.121, 0.4379], [-0.369, 0.4383], [-0.347, 0.442], [-0.338, 0.4477], [-0.336, 0.4877], [-0.356, 0.4921], [-0.395, 0.4949], [-0.226, 0.4946], [-0.278, 0.4901], [-0.293, 0.4863], [-0.289, 0.4437], [-0.274, 0.4421], [-0.169, 0.4422], [-0.135, 0.4471], [-0.121, 0.454], [-0.11, 0.4406]]},
        {tipo: 'dibujo', puntos: [[-0.726, 0.4405], [-0.769, 0.4416], [-0.789, 0.4457], [-0.822, 0.464], [-0.818, 0.4791], [-0.797, 0.4923], [-0.773, 0.4971], [-0.745, 0.4996], [-0.665, 0.4928], [-0.636, 0.4931], [-0.681, 0.4802], [-0.691, 0.488], [-0.709, 0.4937], [-0.728, 0.4961], [-0.759, 0.4958], [-0.782, 0.488], [-0.797, 0.4783], [-0.799, 0.4631], [-0.791, 0.4549], [-0.764, 0.446], [-0.728, 0.4433], [-0.709, 0.446], [-0.681, 0.4544], [-0.665, 0.4554], [-0.695, 0.4437]]},
        // La pirata con su espada, el cofre, las palmeras y la orilla del mar.
        {tipo: 'dibujo', puntos: [[-0.107, 0.2716], [-0.198, 0.2733], [-0.214, 0.2757], [-0.237, 0.2729], [-0.243, 0.2803], [-0.225, 0.2911], [-0.178, 0.3], [-0.113, 0.326], [-0.12, 0.3349], [-0.076, 0.3329], [-0.062, 0.3354], [-0.072, 0.3406], [-0.002, 0.3426], [-0.016, 0.3486], [-0.056, 0.3483], [-0.078, 0.3629], [-0.105, 0.37], [-0.086, 0.3691], [-0.07, 0.3726], [-0.039, 0.3643], [-0.029, 0.368], [0.008, 0.3546], [0.011, 0.3691], [0.031, 0.3636], [0.043, 0.3704], [0.066, 0.3682], [0.093, 0.3699], [0.091, 0.3726], [0.119, 0.3714], [0.145, 0.3743], [0.133, 0.3757], [0.163, 0.3818], [0.186, 0.3811], [0.152, 0.3854], [0.086, 0.3846], [0.031, 0.3812], [0.008, 0.3774], [0.034, 0.3749], [0.016, 0.3706], [0.003, 0.3771], [-0.029, 0.3821], [-0.062, 0.3785], [-0.084, 0.3799], [-0.106, 0.3891], [-0.042, 0.394], [-0.067, 0.4003], [-0.06, 0.4131], [0.067, 0.4351], [0.097, 0.4373], [0.165, 0.4365], [0.163, 0.4394], [0.195, 0.4401], [0.212, 0.4458], [0.259, 0.4459], [0.276, 0.4413], [0.342, 0.4383], [0.171, 0.4366], [0.232, 0.4282], [0.27, 0.4301], [0.311, 0.4273], [0.375, 0.4291], [0.368, 0.4229], [0.404, 0.4177], [0.447, 0.3989], [0.445, 0.3931], [0.412, 0.3854], [0.364, 0.3845], [0.3, 0.3934], [0.28, 0.4004], [0.216, 0.3933], [0.181, 0.3921], [0.173, 0.4023], [0.15, 0.403], [0.15, 0.3937], [0.213, 0.3766], [0.168, 0.3663], [0.165, 0.3614], [0.141, 0.3606], [0.16, 0.3597], [0.161, 0.352], [0.058, 0.3468], [0.033, 0.3596], [0.041, 0.3471], [0.006, 0.3423], [0.018, 0.34], [0.006, 0.3383], [0.076, 0.3403], [0.121, 0.3461], [0.148, 0.3442], [0.16, 0.3491], [0.186, 0.3494], [0.272, 0.3343], [0.266, 0.3306], [0.236, 0.3291], [0.238, 0.3257], [0.257, 0.3245], [0.276, 0.328], [0.345, 0.2997], [0.431, 0.286], [0.366, 0.2923], [0.372, 0.283], [0.309, 0.3091], [0.281, 0.3117], [0.295, 0.3146], [0.286, 0.316], [0.274, 0.3142], [0.259, 0.3183], [0.278, 0.3234], [0.265, 0.3246], [0.255, 0.321], [0.23, 0.3222], [0.165, 0.3306], [0.104, 0.3269], [0.076, 0.3217], [0.071, 0.3026], [0.003, 0.2786]]},
        {tipo: 'dibujo', puntos: [[0.239, 0.1731], [0.2, 0.1731], [0.199, 0.1757], [0.174, 0.1766], [0.19, 0.206], [0.151, 0.2123], [0.105, 0.2154], [0.051, 0.21], [0.067, 0.206], [0.062, 0.1909], [0.033, 0.1899], [0.025, 0.194], [0.011, 0.188], [-0.014, 0.1867], [-0.043, 0.187], [-0.048, 0.1917], [-0.016, 0.202], [-0.018, 0.2083], [-0.056, 0.2118], [-0.078, 0.2099], [-0.091, 0.2134], [-0.156, 0.2091], [-0.163, 0.2109], [-0.14, 0.2117], [-0.167, 0.2126], [-0.196, 0.2083], [-0.22, 0.1894], [-0.243, 0.2067], [-0.263, 0.2025], [-0.298, 0.2035], [-0.344, 0.1991], [-0.405, 0.2002], [-0.395, 0.2074], [-0.42, 0.2043], [-0.416, 0.2334], [-0.385, 0.2317], [-0.373, 0.2274], [-0.393, 0.2111], [-0.368, 0.2149], [-0.343, 0.212], [-0.347, 0.2211], [-0.361, 0.2223], [-0.344, 0.229], [-0.26, 0.2331], [-0.292, 0.2691], [-0.338, 0.2851], [-0.336, 0.2891], [-0.312, 0.2909], [-0.325, 0.2961], [-0.383, 0.2914], [-0.358, 0.29], [-0.361, 0.2826], [-0.333, 0.2694], [-0.379, 0.2699], [-0.421, 0.274], [-0.42, 0.2911], [-0.385, 0.2926], [-0.42, 0.298], [-0.421, 0.3017], [-0.324, 0.3011], [-0.345, 0.3186], [-0.374, 0.3204], [-0.385, 0.3169], [-0.391, 0.3197], [-0.374, 0.3224], [-0.285, 0.3246], [-0.27, 0.3331], [-0.269, 0.326], [-0.305, 0.3177], [-0.278, 0.2886], [-0.253, 0.2854], [-0.271, 0.2826], [-0.259, 0.2809], [-0.264, 0.2726], [-0.212, 0.223], [-0.199, 0.224], [-0.204, 0.2318], [-0.109, 0.2295], [-0.103, 0.2272], [0.045, 0.2356], [0.062, 0.2256], [0.105, 0.2244], [0.119, 0.2205], [0.173, 0.22], [0.131, 0.2334], [0.147, 0.2611], [0.138, 0.2631], [0.115, 0.26], [0.112, 0.2809], [0.152, 0.3054], [0.193, 0.3113], [0.242, 0.2949], [0.242, 0.2643], [0.293, 0.244], [0.27, 0.2411], [0.31, 0.2374], [0.27, 0.2306], [0.271, 0.222], [0.297, 0.2226], [0.302, 0.2309], [0.352, 0.2374], [0.356, 0.2429], [0.405, 0.2329], [0.426, 0.2381], [0.469, 0.24], [0.468, 0.2117], [0.438, 0.2101], [0.422, 0.2126], [0.407, 0.2099], [0.35, 0.2098], [0.354, 0.2177], [0.319, 0.2091], [0.263, 0.2106], [0.281, 0.2066], [0.26, 0.1997], [0.262, 0.1786]]},
        {tipo: 'dibujo', puntos: [[0.399, 0.2473], [0.368, 0.2479], [0.353, 0.2534], [0.372, 0.2606], [0.401, 0.26], [0.298, 0.2966], [0.302, 0.3026], [0.405, 0.2637], [0.422, 0.2655], [0.451, 0.2569], [0.47, 0.2646], [0.47, 0.2549], [0.453, 0.2549], [0.466, 0.2517], [0.444, 0.2518], [0.442, 0.2477], [0.408, 0.2577], [0.386, 0.2566], [0.41, 0.2497]]},
        {tipo: 'dibujo', puntos: [[-0.319, 0.3256], [-0.352, 0.328], [-0.366, 0.344], [-0.394, 0.3446], [-0.368, 0.3529], [-0.329, 0.3507], [-0.347, 0.3457], [-0.316, 0.3466], [-0.285, 0.3391], [-0.335, 0.3354]]},
        {tipo: 'dibujo', puntos: [[-0.121, 0.4382], [-0.366, 0.4386], [-0.337, 0.4459], [-0.294, 0.4458], [-0.283, 0.4423], [-0.257, 0.4416], [-0.171, 0.4419], [-0.121, 0.4459]]},
        {tipo: 'dibujo', puntos: [[0.012, 0.4376], [-0.089, 0.4386], [-0.053, 0.4401], [-0.031, 0.4458], [0.012, 0.4459], [0.031, 0.4406]]},
        {tipo: 'dibujo', puntos: [[-0.218, 0.1902], [-0.245, 0.2061], [-0.292, 0.1991], [-0.379, 0.1973], [-0.537, 0.2011], [-0.547, 0.2061], [-0.578, 0.2066], [-0.559, 0.2077], [-0.576, 0.2111], [-0.563, 0.2137], [-0.621, 0.2127], [-0.674, 0.2177], [-0.752, 0.2323], [-0.759, 0.2581], [-0.648, 0.2498], [-0.615, 0.2436], [-0.582, 0.2434], [-0.605, 0.2323], [-0.59, 0.2285], [-0.567, 0.2286], [-0.579, 0.2351], [-0.556, 0.2424], [-0.533, 0.2433], [-0.426, 0.2384], [-0.411, 0.2345], [-0.352, 0.2355], [-0.365, 0.2331], [-0.356, 0.2274], [-0.327, 0.2314], [-0.263, 0.2329], [-0.296, 0.2694], [-0.34, 0.2851], [-0.323, 0.2927], [-0.356, 0.2906], [-0.359, 0.2829], [-0.329, 0.272], [-0.33, 0.2691], [-0.35, 0.2679], [-0.5, 0.2804], [-0.544, 0.2774], [-0.542, 0.2746], [-0.571, 0.274], [-0.608, 0.2794], [-0.609, 0.2877], [-0.638, 0.2998], [-0.29, 0.2999], [-0.276, 0.296], [-0.253, 0.2993], [-0.238, 0.2983], [-0.232, 0.2934], [-0.201, 0.2974], [-0.201, 0.2731], [-0.218, 0.2746], [-0.256, 0.2683], [-0.239, 0.2514], [-0.204, 0.2494], [-0.238, 0.2483], [-0.214, 0.226], [-0.212, 0.2314], [-0.201, 0.2314], [-0.201, 0.2054]]},
        {tipo: 'dibujo', puntos: [[-0.85, 0.344], [-0.8, 0.3505], [-0.86, 0.355], [-0.79, 0.3565], [-0.82, 0.3635], [-0.775, 0.3595], [-0.755, 0.368], [-0.735, 0.36], [-0.69, 0.364], [-0.715, 0.356], [-0.65, 0.353], [-0.71, 0.351], [-0.665, 0.341], [-0.735, 0.3485], [-0.745, 0.34], [-0.765, 0.3485]]},
        {tipo: 'dibujo', puntos: [[-0.743, 0.345], [-0.748, 0.32], [-0.762, 0.32], [-0.757, 0.345]]},
        {tipo: 'dibujo', puntos: [[-0.85, 0.302], [-0.8, 0.3075], [-0.84, 0.314], [-0.79, 0.3135], [-0.775, 0.3205], [-0.755, 0.314], [-0.7, 0.313], [-0.745, 0.308], [-0.71, 0.299], [-0.765, 0.306], [-0.78, 0.2985], [-0.79, 0.306]]},
        {tipo: 'dibujo', puntos: [[-0.763, 0.304], [-0.758, 0.268], [-0.772, 0.268], [-0.777, 0.304]]},
        {tipo: 'dibujo', puntos: [[-0.734, 0.304], [-0.729, 0.268], [-0.741, 0.268], [-0.746, 0.304]]},
        {tipo: 'dibujo', puntos: [[0.5, 0.302], [0.68, 0.2995], [0.88, 0.3015], [0.88, 0.3003], [0.68, 0.2983], [0.5, 0.3008]]},
        {tipo: 'dibujo', puntos: [[0.52, 0.286], [0.68, 0.2815], [0.86, 0.285], [0.86, 0.2838], [0.68, 0.2803], [0.52, 0.2848]]},
        {tipo: 'dibujo', puntos: [[0.4, 0.263], [0.55, 0.268], [0.73, 0.259], [0.73, 0.225], [0.42, 0.212], [0.42, 0.2108], [0.73, 0.2238], [0.73, 0.2578], [0.55, 0.2668], [0.4, 0.2618]]},
        // El medallón, con su palabra.
        {tipo: 'dibujo', puntos: [[0.894, 0.3585], [0.883, 0.3741], [0.85, 0.3882], [0.799, 0.3994], [0.734, 0.4065], [0.663, 0.409], [0.592, 0.4065], [0.527, 0.3994], [0.476, 0.3882], [0.443, 0.3741], [0.432, 0.3585], [0.443, 0.3429], [0.476, 0.3288], [0.527, 0.3176], [0.592, 0.3105], [0.663, 0.308], [0.734, 0.3105], [0.799, 0.3176], [0.85, 0.3288], [0.883, 0.3429]]},
        {tipo: 'dibujo', puntos: [[0.853, 0.359], [0.843, 0.3724], [0.815, 0.3846], [0.771, 0.3942], [0.716, 0.4004], [0.655, 0.4025], [0.594, 0.4004], [0.539, 0.3942], [0.495, 0.3846], [0.467, 0.3724], [0.457, 0.359], [0.467, 0.3456], [0.495, 0.3334], [0.539, 0.3238], [0.594, 0.3176], [0.655, 0.3155], [0.716, 0.3176], [0.771, 0.3238], [0.815, 0.3334], [0.843, 0.3456]]},
        {tipo: 'dibujo', puntos: [[0.628, 0.3576], [0.595, 0.3598], [0.584, 0.3584], [0.553, 0.3603], [0.545, 0.3651], [0.57, 0.3701], [0.607, 0.3713], [0.626, 0.37], [0.628, 0.3671], [0.595, 0.3695], [0.578, 0.3677], [0.573, 0.3651], [0.579, 0.3634], [0.621, 0.3598]]},
        {tipo: 'dibujo', puntos: [[0.588, 0.3465], [0.543, 0.3467], [0.543, 0.3529], [0.57, 0.3488], [0.597, 0.3488], [0.622, 0.3517], [0.63, 0.3558], [0.635, 0.3526], [0.624, 0.3494]]},
        {tipo: 'dibujo', puntos: [[0.695, 0.3476], [0.689, 0.3483], [0.696, 0.3514], [0.698, 0.3651], [0.688, 0.3674], [0.708, 0.3704], [0.707, 0.3577], [0.715, 0.3503]]},
        {tipo: 'dibujo', puntos: [[0.794, 0.3511], [0.781, 0.3526], [0.777, 0.356], [0.786, 0.3624], [0.794, 0.3536], [0.802, 0.3531], [0.827, 0.3545], [0.833, 0.3606], [0.844, 0.354], [0.835, 0.3527], [0.817, 0.3534]]},
        {tipo: 'dibujo', puntos: [[0.646, 0.3476], [0.641, 0.3486], [0.655, 0.3511], [0.657, 0.3554], [0.646, 0.3597], [0.662, 0.3609], [0.669, 0.3597], [0.668, 0.352], [0.678, 0.3491]]},
        {tipo: 'dibujo', puntos: [[0.751, 0.3508], [0.742, 0.3511], [0.731, 0.3603], [0.722, 0.3617], [0.728, 0.3635], [0.741, 0.3631], [0.744, 0.3583], [0.758, 0.3551]]},
        // Los dos renglones del pie, en sonrisa.
        {tipo: 'texto', y: [0.1345, 0.1425], ancho: 0.776, arco: -0.074, renglones: [{g: 0.008, largo: 1, palabras: [3, 4, 7, 7, 3, 7, 3, 5, 1, 5]}]},
        {tipo: 'texto', y: [0.119, 0.127], ancho: 0.724, x: -0.007, arco: -0.067, renglones: [{g: 0.008, largo: 1, palabras: [7, 2, 7, 5, 7, 3, 10, 2]}]},
        // La etiqueta del cuello: sus orillas quemadas y los dos nombres.
        {tipo: 'dibujo', puntos: [[-0.324, 0.893], [-0.25, 0.896], [-0.176, 0.892], [0.1, 0.896], [0.25, 0.8945], [0.34, 0.898], [0.38, 0.8], [0.418, 0.72], [0.254, 0.725], [0.1, 0.7215], [-0.176, 0.721], [-0.293, 0.7365], [-0.4, 0.732], [-0.36, 0.8]]},
        {tipo: 'texto', y: [0.8207, 0.8443], ancho: 0.953, x: 0.029, renglones: [{g: 0.0235, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.779, 0.803], ancho: 0.667, x: 0.028, renglones: [{g: 0.024, largo: 1, palabras: [6]}]},
        // La tapa plateada con sus estrías, su aro y el labio; y el relieve del pie.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.923], [-1.15, 0.923]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.948], [1.15, 0.948], [1.15, 0.9468], [-1.15, 0.9468]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.932], [1.15, 0.932], [1.15, 0.9308], [-1.15, 0.9308]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.915], [1.15, 0.915], [1.15, 0.9138], [-1.15, 0.9138]]},
        {tipo: 'dibujo', puntos: [[-0.273, 0.955], [-0.273, 0.985], [-0.267, 0.985], [-0.267, 0.955]]},
        {tipo: 'dibujo', puntos: [[-0.183, 0.955], [-0.183, 0.985], [-0.177, 0.985], [-0.177, 0.955]]},
        {tipo: 'dibujo', puntos: [[-0.093, 0.955], [-0.093, 0.985], [-0.087, 0.985], [-0.087, 0.955]]},
        {tipo: 'dibujo', puntos: [[-0.003, 0.955], [-0.003, 0.985], [0.003, 0.985], [0.003, 0.955]]},
        {tipo: 'dibujo', puntos: [[0.087, 0.955], [0.087, 0.985], [0.093, 0.985], [0.093, 0.955]]},
        {tipo: 'dibujo', puntos: [[0.177, 0.955], [0.177, 0.985], [0.183, 0.985], [0.183, 0.955]]},
        {tipo: 'dibujo', puntos: [[0.267, 0.955], [0.267, 0.985], [0.273, 0.985], [0.273, 0.955]]},
        {tipo: 'texto', y: [0.027, 0.039], ancho: 0.259, x: -0.784, rot: -17.4, renglones: [{g: 0.012, largo: 1, palabras: [2, 5]}]}
      ],
    },
    laurent_perrier: {
      name: "Laurent-Perrier La Cuvée Brut", asp: 3.648, yFull: 0.762, pourable: true,
      // La de Laurent-Perrier La Cuvée Brut de 750 (tanda 18), de la foto de wine.com.
      // La línea del líquido queda bajo el papel dorado: yFull, el 95 % del volumen.
      p: [[0,0.4432], [0.0031,0.7121], [0.0083,0.8561], [0.0166,0.928], [0.0343,0.9772], [0.1101,0.9962], [0.3718,0.9958], [0.4299,0.965], [0.4735,0.9117], [0.6584,0.5042], [0.7414,0.3879], [0.8432,0.3373], [0.865,0.346], [0.8899,0.3938], [0.9346,0.3535], [0.9813,0.3583], [0.9917,0.2919], [1,0.1406]],
      // Las marcas (tanda 18, 2026-12-31), medidas en la misma foto.
      marcas: [
        // El óvalo: la orilla dorada, el filo rojo y la greca de conchas.
        {tipo: 'dibujo', puntos: [[0.868, 0.2255], [0.855, 0.2549], [0.812, 0.2829], [0.732, 0.3079], [0.609, 0.3289], [0.44, 0.3446], [0.232, 0.3544], [0, 0.3577], [-0.232, 0.3544], [-0.44, 0.3446], [-0.609, 0.3289], [-0.732, 0.3079], [-0.812, 0.2829], [-0.855, 0.2549], [-0.868, 0.2255], [-0.855, 0.1961], [-0.812, 0.1681], [-0.732, 0.1431], [-0.609, 0.1221], [-0.44, 0.1064], [-0.232, 0.0966], [0, 0.0933], [0.232, 0.0966], [0.44, 0.1064], [0.609, 0.1221], [0.732, 0.1431], [0.812, 0.1681], [0.855, 0.1961]]},
        {tipo: 'dibujo', puntos: [[0.848, 0.2255], [0.834, 0.2536], [0.791, 0.2803], [0.711, 0.3042], [0.59, 0.3242], [0.425, 0.3392], [0.223, 0.3485], [0, 0.3517], [-0.223, 0.3485], [-0.425, 0.3392], [-0.59, 0.3242], [-0.711, 0.3042], [-0.791, 0.2803], [-0.834, 0.2536], [-0.848, 0.2255], [-0.834, 0.1974], [-0.791, 0.1707], [-0.711, 0.1468], [-0.59, 0.1268], [-0.425, 0.1118], [-0.223, 0.1025], [0, 0.0993], [0.223, 0.1025], [0.425, 0.1118], [0.59, 0.1268], [0.711, 0.1468], [0.791, 0.1707], [0.834, 0.1974]]},
        {tipo: 'dibujo', puntos: [[0.828, 0.2255], [0.814, 0.2528], [0.77, 0.2787], [0.691, 0.3019], [0.571, 0.3213], [0.411, 0.3359], [0.215, 0.3449], [0, 0.348], [-0.215, 0.3449], [-0.411, 0.3359], [-0.571, 0.3213], [-0.691, 0.3019], [-0.77, 0.2787], [-0.814, 0.2528], [-0.828, 0.2255], [-0.814, 0.1982], [-0.77, 0.1723], [-0.691, 0.1491], [-0.571, 0.1297], [-0.411, 0.1151], [-0.215, 0.1061], [0, 0.103], [0.215, 0.1061], [0.411, 0.1151], [0.571, 0.1297], [0.691, 0.1491], [0.77, 0.1723], [0.814, 0.1982]]},
        {tipo: 'dibujo', puntos: [[0.775, 0.2247], [0.758, 0.2509], [0.707, 0.2756], [0.615, 0.2973], [0.481, 0.3148], [0.305, 0.3271], [0.099, 0.3334], [-0.119, 0.3334], [-0.325, 0.3271], [-0.501, 0.3148], [-0.635, 0.2973], [-0.727, 0.2756], [-0.778, 0.2509], [-0.795, 0.2247], [-0.778, 0.1985], [-0.727, 0.1738], [-0.635, 0.1521], [-0.501, 0.1346], [-0.325, 0.1223], [-0.119, 0.116], [0.099, 0.116], [0.305, 0.1223], [0.481, 0.1346], [0.615, 0.1521], [0.707, 0.1738], [0.758, 0.1985]]},
        {tipo: 'dibujo', puntos: [[0.785, 0.2252], [0.812, 0.2335], [0.808, 0.2417], [0.773, 0.248], [0.792, 0.2579], [0.779, 0.2658], [0.734, 0.2697], [0.744, 0.2809], [0.722, 0.2881], [0.667, 0.2896], [0.666, 0.3015], [0.632, 0.3077], [0.568, 0.3066], [0.552, 0.3187], [0.507, 0.3236], [0.436, 0.32], [0.405, 0.3319], [0.349, 0.3353], [0.275, 0.3293], [0.228, 0.3404], [0.164, 0.3421], [0.094, 0.3341], [0.033, 0.3438], [-0.033, 0.3438], [-0.094, 0.3341], [-0.164, 0.3421], [-0.228, 0.3404], [-0.275, 0.3293], [-0.349, 0.3353], [-0.405, 0.3319], [-0.436, 0.32], [-0.507, 0.3236], [-0.552, 0.3187], [-0.568, 0.3066], [-0.632, 0.3077], [-0.666, 0.3015], [-0.667, 0.2896], [-0.722, 0.2881], [-0.744, 0.2809], [-0.734, 0.2697], [-0.779, 0.2658], [-0.792, 0.2579], [-0.773, 0.248], [-0.808, 0.2417], [-0.812, 0.2335], [-0.785, 0.2252], [-0.812, 0.2169], [-0.808, 0.2087], [-0.773, 0.2024], [-0.792, 0.1925], [-0.779, 0.1846], [-0.734, 0.1807], [-0.744, 0.1695], [-0.722, 0.1623], [-0.667, 0.1608], [-0.666, 0.1489], [-0.632, 0.1427], [-0.568, 0.1438], [-0.552, 0.1317], [-0.507, 0.1268], [-0.436, 0.1304], [-0.405, 0.1185], [-0.349, 0.1151], [-0.275, 0.1211], [-0.228, 0.11], [-0.164, 0.1083], [-0.094, 0.1163], [-0.033, 0.1066], [0.033, 0.1066], [0.094, 0.1163], [0.164, 0.1083], [0.228, 0.11], [0.275, 0.1211], [0.349, 0.1151], [0.405, 0.1185], [0.436, 0.1304], [0.507, 0.1268], [0.552, 0.1317], [0.568, 0.1438], [0.632, 0.1427], [0.666, 0.1489], [0.667, 0.1608], [0.722, 0.1623], [0.744, 0.1695], [0.734, 0.1807], [0.779, 0.1846], [0.792, 0.1925], [0.773, 0.2024], [0.808, 0.2087], [0.812, 0.2169]]},
        // LA CUVÉE en arco, CHAMPAGNE y el nombre a su tamaño.
        {tipo: 'texto', y: [0.3023, 0.3127], ancho: 0.095, x: -0.296, rot: 18, renglones: [{g: 0.0105, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.3048, 0.3152], ancho: 0.242, x: 0.116, rot: -11.4, arco: 0.085, renglones: [{g: 0.0105, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.2683, 0.2777], ancho: 0.391, x: -0.011, renglones: [{g: 0.0095, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.2162, 0.2348], ancho: 0.638, x: -0.01, renglones: [{g: 0.0185, largo: 1, palabras: [7, 7]}]},
        // El marco de volutas, igual arriba y abajo.
        {tipo: 'dibujo', puntos: [[-0.697, 0.226], [-0.697, 0.237], [-0.667, 0.2435], [-0.597, 0.248], [-0.436, 0.2465], [-0.326, 0.2445], [-0.27, 0.2495], [-0.295, 0.256], [-0.36, 0.255], [-0.36, 0.2538], [-0.295, 0.2548], [-0.27, 0.2483], [-0.326, 0.2433], [-0.436, 0.2453], [-0.597, 0.2468], [-0.667, 0.2423], [-0.697, 0.2358], [-0.697, 0.2248]]},
        {tipo: 'dibujo', puntos: [[-0.697, 0.225], [-0.697, 0.214], [-0.667, 0.2075], [-0.597, 0.203], [-0.436, 0.2045], [-0.326, 0.2065], [-0.27, 0.2015], [-0.295, 0.195], [-0.36, 0.196], [-0.36, 0.1948], [-0.295, 0.1938], [-0.27, 0.2003], [-0.326, 0.2053], [-0.436, 0.2033], [-0.597, 0.2018], [-0.667, 0.2063], [-0.697, 0.2128], [-0.697, 0.2238]]},
        {tipo: 'dibujo', puntos: [[0.348, 0.255], [0.283, 0.256], [0.258, 0.2495], [0.314, 0.2445], [0.424, 0.2465], [0.585, 0.248], [0.655, 0.2435], [0.685, 0.237], [0.685, 0.226], [0.685, 0.2248], [0.685, 0.2358], [0.655, 0.2423], [0.585, 0.2468], [0.424, 0.2453], [0.314, 0.2433], [0.258, 0.2483], [0.283, 0.2548], [0.348, 0.2538]]},
        {tipo: 'dibujo', puntos: [[0.348, 0.196], [0.283, 0.195], [0.258, 0.2015], [0.314, 0.2065], [0.424, 0.2045], [0.585, 0.203], [0.655, 0.2075], [0.685, 0.214], [0.685, 0.225], [0.685, 0.2238], [0.685, 0.2128], [0.655, 0.2063], [0.585, 0.2018], [0.424, 0.2033], [0.314, 0.2053], [0.258, 0.2003], [0.283, 0.1938], [0.348, 0.1948]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.257], [-0.225, 0.256], [-0.235, 0.249], [-0.195, 0.242], [-0.1145, 0.241], [-0.034, 0.248], [-0.01, 0.2565], [0.014, 0.248], [0.0945, 0.241], [0.175, 0.242], [0.215, 0.249], [0.205, 0.256], [0.15, 0.257], [0.15, 0.2558], [0.205, 0.2548], [0.215, 0.2478], [0.175, 0.2408], [0.0945, 0.2398], [0.014, 0.2468], [-0.01, 0.2553], [-0.034, 0.2468], [-0.1145, 0.2398], [-0.195, 0.2408], [-0.235, 0.2478], [-0.225, 0.2548], [-0.17, 0.2558]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.194], [-0.225, 0.195], [-0.235, 0.202], [-0.195, 0.209], [-0.1145, 0.21], [-0.034, 0.203], [-0.01, 0.1945], [0.014, 0.203], [0.0945, 0.21], [0.175, 0.209], [0.215, 0.202], [0.205, 0.195], [0.15, 0.194], [0.15, 0.1928], [0.205, 0.1938], [0.215, 0.2008], [0.175, 0.2078], [0.0945, 0.2088], [0.014, 0.2018], [-0.01, 0.1933], [-0.034, 0.2018], [-0.1145, 0.2088], [-0.195, 0.2078], [-0.235, 0.2008], [-0.225, 0.1938], [-0.17, 0.1928]]},
        {tipo: 'dibujo', puntos: [[-0.36, 0.2505], [-0.29, 0.251], [-0.215, 0.246], [-0.12, 0.2475], [-0.01, 0.2435], [0.1, 0.2475], [0.195, 0.246], [0.27, 0.251], [0.34, 0.2505], [0.34, 0.2493], [0.27, 0.2498], [0.195, 0.2448], [0.1, 0.2463], [-0.01, 0.2423], [-0.12, 0.2463], [-0.215, 0.2448], [-0.29, 0.2498], [-0.36, 0.2493]]},
        {tipo: 'dibujo', puntos: [[-0.36, 0.2005], [-0.29, 0.2], [-0.215, 0.205], [-0.12, 0.2035], [-0.01, 0.2075], [0.1, 0.2035], [0.195, 0.205], [0.27, 0.2], [0.34, 0.2005], [0.34, 0.1993], [0.27, 0.1988], [0.195, 0.2038], [0.1, 0.2023], [-0.01, 0.2063], [-0.12, 0.2023], [-0.215, 0.2038], [-0.29, 0.1988], [-0.36, 0.1993]]},
        // MAISON FONDÉE, 1812 y BRUT.
        {tipo: 'texto', y: [0.1785, 0.1835], ancho: 0.311, x: -0.01, renglones: [{g: 0.005, largo: 1, palabras: [6, 6]}]},
        {tipo: 'texto', y: [0.1665, 0.1745], ancho: 0.131, x: -0.005, renglones: [{g: 0.008, largo: 1, justo: true, palabras: [4]}]},
        {tipo: 'texto', y: [0.1348, 0.1433], ancho: 0.179, renglones: [{g: 0.0085, largo: 1, palabras: [4]}]},
        // El papel dorado: sus fajas, el nombre y la greca tenue.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.5815], [-1.15, 0.5815]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.5875], [-0.5, 0.5897], [0, 0.5905], [0.5, 0.5897], [1.15, 0.5875], [1.15, 0.5863], [0.5, 0.5885], [0, 0.5893], [-0.5, 0.5885], [-1.15, 0.5863]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.6005], [-0.5, 0.6028], [0, 0.6035], [0.5, 0.6028], [1.15, 0.6005], [1.15, 0.5993], [0.5, 0.6016], [0, 0.6023], [-0.5, 0.6016], [-1.15, 0.5993]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.6265], [-0.5, 0.6287], [0, 0.6295], [0.5, 0.6287], [1.15, 0.6265], [1.15, 0.6253], [0.5, 0.6275], [0, 0.6283], [-0.5, 0.6275], [-1.15, 0.6253]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.6415], [-0.5, 0.6437], [0, 0.6445], [0.5, 0.6437], [1.15, 0.6415], [1.15, 0.6403], [0.5, 0.6425], [0, 0.6433], [-0.5, 0.6425], [-1.15, 0.6403]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.6525], [-0.5, 0.6547], [0, 0.6555], [0.5, 0.6547], [1.15, 0.6525], [1.15, 0.6513], [0.5, 0.6535], [0, 0.6543], [-0.5, 0.6535], [-1.15, 0.6513]]},
        {tipo: 'dibujo', puntos: [[-0.72, 0.5924], [-0.665, 0.5983], [-0.609, 0.5929], [-0.554, 0.5987], [-0.498, 0.5933], [-0.443, 0.5991], [-0.388, 0.5937], [-0.332, 0.5994], [-0.277, 0.5939], [-0.221, 0.5996], [-0.166, 0.5941], [-0.111, 0.5998], [-0.055, 0.5942], [0, 0.5998], [0.056, 0.5942], [0.111, 0.5998], [0.166, 0.5941], [0.222, 0.5996], [0.277, 0.5939], [0.333, 0.5994], [0.388, 0.5937], [0.443, 0.5991], [0.499, 0.5933], [0.554, 0.5987], [0.61, 0.5929], [0.665, 0.5983], [0.72, 0.5924], [0.72, 0.5912], [0.665, 0.5971], [0.61, 0.5917], [0.554, 0.5975], [0.499, 0.5921], [0.443, 0.5979], [0.388, 0.5925], [0.333, 0.5982], [0.277, 0.5927], [0.222, 0.5984], [0.166, 0.5929], [0.111, 0.5986], [0.056, 0.593], [0, 0.5986], [-0.055, 0.593], [-0.111, 0.5986], [-0.166, 0.5929], [-0.221, 0.5984], [-0.277, 0.5927], [-0.332, 0.5982], [-0.388, 0.5925], [-0.443, 0.5979], [-0.498, 0.5921], [-0.554, 0.5975], [-0.609, 0.5917], [-0.665, 0.5971], [-0.72, 0.5912]]},
        {tipo: 'dibujo', puntos: [[-0.72, 0.6319], [-0.665, 0.6378], [-0.609, 0.6324], [-0.554, 0.6382], [-0.498, 0.6328], [-0.443, 0.6386], [-0.388, 0.6332], [-0.332, 0.6389], [-0.277, 0.6334], [-0.221, 0.6391], [-0.166, 0.6336], [-0.111, 0.6393], [-0.055, 0.6337], [0, 0.6393], [0.056, 0.6337], [0.111, 0.6393], [0.166, 0.6336], [0.222, 0.6391], [0.277, 0.6334], [0.333, 0.6389], [0.388, 0.6332], [0.443, 0.6386], [0.499, 0.6328], [0.554, 0.6382], [0.61, 0.6324], [0.665, 0.6378], [0.72, 0.6319], [0.72, 0.6307], [0.665, 0.6366], [0.61, 0.6312], [0.554, 0.637], [0.499, 0.6316], [0.443, 0.6374], [0.388, 0.632], [0.333, 0.6377], [0.277, 0.6322], [0.222, 0.6379], [0.166, 0.6324], [0.111, 0.6381], [0.056, 0.6325], [0, 0.6381], [-0.055, 0.6325], [-0.111, 0.6381], [-0.166, 0.6324], [-0.221, 0.6379], [-0.277, 0.6322], [-0.332, 0.6377], [-0.388, 0.632], [-0.443, 0.6374], [-0.498, 0.6316], [-0.554, 0.637], [-0.609, 0.6312], [-0.665, 0.6366], [-0.72, 0.6307]]},
        {tipo: 'texto', y: [0.6085, 0.622], ancho: 0.872, x: -0.015, rot: -1, arco: 0.011, renglones: [{g: 0.0135, largo: 1, palabras: [7, 7]}]},
        // Los cuatro renglones chicos, las plumas y las letras LP, calcadas.
        {tipo: 'texto', y: [0.7057, 0.7093], ancho: 0.415, x: -0.023, renglones: [{g: 0.0035, largo: 1, palabras: [2, 11, 2, 3]}]},
        {tipo: 'texto', y: [0.7002, 0.7037], ancho: 0.337, x: -0.008, renglones: [{g: 0.0035, largo: 1, palabras: [3, 6, 2, 5]}]},
        {tipo: 'texto', y: [0.6932, 0.6967], ancho: 0.416, x: -0.011, renglones: [{g: 0.0035, largo: 1, palabras: [8, 2, 9]}]},
        {tipo: 'texto', y: [0.6872, 0.6907], ancho: 0.408, x: -0.011, renglones: [{g: 0.0035, largo: 1, palabras: [9, 7, 7]}]},
        {tipo: 'dibujo', puntos: [[-0.045, 0.722], [-0.09, 0.729], [-0.075, 0.735], [-0.12, 0.7365], [-0.145, 0.7445], [-0.12, 0.749], [-0.075, 0.7475], [-0.04, 0.7435], [-0.055, 0.752], [-0.03, 0.7565], [0.005, 0.7565], [0.03, 0.752], [0.015, 0.7435], [0.055, 0.7475], [0.1, 0.7485], [0.13, 0.743], [0.1, 0.736], [0.06, 0.734], [0.07, 0.729], [0.09, 0.7185], [0.045, 0.7185], [-0.006, 0.7135], [-0.06, 0.7185]]},
        {tipo: 'dibujo', puntos: [[0.002, 0.7149], [-0.005, 0.7183], [-0.019, 0.7202], [-0.044, 0.7197], [-0.066, 0.7159], [-0.065, 0.7178], [-0.088, 0.7201], [-0.078, 0.7246], [-0.061, 0.7227], [-0.049, 0.724], [-0.088, 0.731], [-0.08, 0.7331], [-0.098, 0.7349], [-0.099, 0.7383], [-0.085, 0.7385], [-0.055, 0.7433], [-0.038, 0.7438], [-0.03, 0.7433], [-0.036, 0.7417], [-0.028, 0.7404], [-0.028, 0.737], [-0.013, 0.735], [-0.003, 0.7365], [-0.003, 0.7433], [0.001, 0.7394], [0.011, 0.7381], [0.025, 0.7399], [0.02, 0.7412], [0.032, 0.7408], [0.059, 0.7439], [0.053, 0.7386], [0.04, 0.7395], [0.026, 0.7373], [0.027, 0.7351], [0.053, 0.7344], [0.066, 0.7365], [0.078, 0.7359], [0.093, 0.7381], [0.097, 0.7405], [0.099, 0.7381], [0.076, 0.7331], [0.078, 0.7305], [0.053, 0.7248], [0.045, 0.7259], [0.063, 0.7298], [0.045, 0.7321], [0.034, 0.7312], [0.017, 0.7335], [-0.015, 0.7312], [-0.027, 0.7322], [-0.036, 0.7308], [-0.008, 0.7271], [0.017, 0.728], [0.03, 0.7251], [0.021, 0.7235], [0.034, 0.7212], [0.025, 0.7217], [0.007, 0.7194]]},
        {tipo: 'dibujo', puntos: [[0.03, 0.7437], [-0.005, 0.7464], [-0.004, 0.7497], [0.002, 0.75], [0.011, 0.7465], [0.027, 0.7469], [0.045, 0.7519], [0.048, 0.7479]]},
        {tipo: 'dibujo', puntos: [[0.061, 0.717], [0.04, 0.7214], [0.083, 0.7238], [0.084, 0.722], [0.056, 0.7183]]},
        {tipo: 'dibujo', puntos: [[0.049, 0.7777], [-0.029, 0.7783], [-0.005, 0.7832], [0.031, 0.812], [0.023, 0.8129], [-0.006, 0.8126], [-0.015, 0.8087], [-0.023, 0.808], [-0.042, 0.8083], [-0.05, 0.8094], [-0.05, 0.8115], [-0.027, 0.814], [0.131, 0.8139], [0.154, 0.8123], [0.177, 0.8087], [0.185, 0.8056], [0.184, 0.7993], [0.155, 0.7938], [0.121, 0.7924], [0.049, 0.7924], [0.031, 0.7812], [0.035, 0.7793], [0.053, 0.7786]]},
        {tipo: 'dibujo', puntos: [[0.076, 0.7697], [-0.074, 0.7722], [-0.165, 0.7705], [-0.143, 0.7757], [-0.113, 0.7993], [-0.111, 0.8019], [-0.129, 0.8043], [-0.128, 0.8053], [-0.049, 0.8056], [-0.065, 0.8035], [-0.073, 0.7996], [-0.102, 0.7748], [-0.019, 0.7766], [0.07, 0.7728], [0.11, 0.7725], [0.124, 0.7744], [0.104, 0.776], [0.1, 0.7791], [0.114, 0.781], [0.129, 0.7807], [0.145, 0.7775], [0.139, 0.7736], [0.114, 0.7707]]},
        // El bozal: su aro y los pliegues del papel.
        {tipo: 'dibujo', puntos: [[-1.15, 0.9085], [1.15, 0.9085], [1.15, 0.9073], [-1.15, 0.9073]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8925], [1.15, 0.8925], [1.15, 0.8913], [-1.15, 0.8913]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.881], [1.15, 0.881], [1.15, 0.8798], [-1.15, 0.8798]]},
        {tipo: 'dibujo', puntos: [[-0.253, 0.912], [-0.273, 0.98], [-0.267, 0.98], [-0.247, 0.912]]},
        {tipo: 'dibujo', puntos: [[-0.153, 0.915], [-0.173, 0.985], [-0.167, 0.985], [-0.147, 0.915]]},
        {tipo: 'dibujo', puntos: [[-0.053, 0.912], [-0.043, 0.975], [-0.037, 0.975], [-0.047, 0.912]]},
        {tipo: 'dibujo', puntos: [[0.097, 0.912], [0.117, 0.985], [0.123, 0.985], [0.103, 0.912]]},
        {tipo: 'dibujo', puntos: [[0.217, 0.912], [0.197, 0.985], [0.203, 0.985], [0.223, 0.912]]},
        {tipo: 'dibujo', puntos: [[0.297, 0.912], [0.297, 0.97], [0.303, 0.97], [0.303, 0.912]]}
      ],
    },
    gabbiano: {
      name: "Castello di Gabbiano Chianti Classico Riserva", asp: 4.265, yFull: 0.77, pourable: true,
      // La de Castello di Gabbiano Chianti Classico Riserva de 750 (tanda 18), la de
      // 2020 en wine.com. Vidrio oscuro: yFull, el 95 % del volumen.
      p: [[0,0.2619], [0.0041,0.5981], [0.0082,0.7421], [0.0123,0.812], [0.0184,0.8644], [0.0256,0.8906], [0.1474,0.9253], [0.6182,1], [0.6499,0.9646], [0.6766,0.883], [0.7011,0.7486], [0.7349,0.4586], [0.7503,0.3962], [0.9376,0.3754], [0.9498,0.4012], [0.9672,0.4006], [0.9918,0.3579], [0.9959,0.3181], [1,0.2112]],
      // Las marcas (tanda 18, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta gris, que da la vuelta.
        {tipo: 'dibujo', puntos: [[-1.15, 0.592], [-0.98, 0.5935], [-0.5, 0.5957], [0, 0.596], [0.5, 0.5957], [0.985, 0.5935], [1.15, 0.592], [1.15, 0.178], [0.91, 0.175], [0.5, 0.1715], [0, 0.17], [-0.5, 0.1715], [-0.9, 0.175], [-1.15, 0.178]]},
        // CASTELLO DI GABBIANO, cada renglón a su tamaño.
        {tipo: 'texto', y: [0.5367, 0.5503], ancho: 0.486, renglones: [{g: 0.0135, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.5028, 0.5232], ancho: 0.7, x: 0.005, renglones: [{g: 0.0205, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.527, 0.533], ancho: 0.034, x: 0.006, renglones: [{g: 0.006, largo: 1, justo: true, palabras: [2]}]},
        // El caballero con su estandarte.
        {tipo: 'dibujo', puntos: [[0.332, 0.318], [0.313, 0.3183], [0.325, 0.3245], [0.306, 0.3265], [0.265, 0.3204], [0.243, 0.3204], [0.271, 0.3337], [0.253, 0.336], [0.044, 0.3343], [0.011, 0.3501], [-0.026, 0.3536], [-0.083, 0.348], [-0.052, 0.3344], [-0.14, 0.3323], [-0.198, 0.347], [-0.227, 0.3495], [-0.292, 0.347], [-0.348, 0.3347], [-0.377, 0.3347], [-0.361, 0.3429], [-0.26, 0.3552], [-0.358, 0.3608], [-0.428, 0.3507], [-0.448, 0.3511], [-0.423, 0.3593], [-0.367, 0.3647], [-0.306, 0.3641], [-0.284, 0.3675], [-0.31, 0.3849], [-0.384, 0.3833], [-0.413, 0.3849], [-0.441, 0.3992], [-0.428, 0.4116], [-0.332, 0.4138], [-0.201, 0.4043], [-0.18, 0.4074], [-0.215, 0.4115], [-0.201, 0.4145], [-0.182, 0.4135], [-0.171, 0.4084], [-0.131, 0.4061], [-0.059, 0.4156], [-0.055, 0.4237], [-0.012, 0.435], [0.144, 0.433], [0.153, 0.4299], [0.131, 0.4245], [0.035, 0.4291], [0.009, 0.4268], [0.015, 0.4145], [0.035, 0.4122], [0.082, 0.4135], [0.135, 0.4033], [0.125, 0.3838], [0.105, 0.3818], [0.061, 0.3831], [0.044, 0.3808], [0.204, 0.3726], [0.263, 0.3664], [0.349, 0.3495], [0.456, 0.3439], [0.338, 0.3388], [0.362, 0.3245]]},
        {tipo: 'dibujo', puntos: [[-0.122, 0.4347], [-0.292, 0.436], [-0.368, 0.4565], [-0.157, 0.4505], [-0.064, 0.4371]]},
        {tipo: 'dibujo', puntos: [[-0.392, 0.464], [-0.185, 0.412], [-0.195, 0.4114], [-0.402, 0.4634]]},
        {tipo: 'dibujo', puntos: [[-0.36, 0.352], [-0.3, 0.358], [-0.2, 0.372], [-0.1, 0.38], [0, 0.374], [0.1, 0.36], [0.1, 0.3588], [0, 0.3728], [-0.1, 0.3788], [-0.2, 0.3708], [-0.3, 0.3568], [-0.36, 0.3508]]},
        {tipo: 'dibujo', puntos: [[0, 0.374], [0.05, 0.39], [0.14, 0.404], [0.14, 0.4028], [0.05, 0.3888], [0, 0.3728]]},
        // Los renglones de abajo, con su raya, y RISERVA.
        {tipo: 'texto', y: [0.2868, 0.2958], ancho: 0.54, renglones: [{g: 0.009, largo: 1, palabras: [7, 8]}]},
        {tipo: 'texto', y: [0.2708, 0.2768], ancho: 0.518, x: 0.008, renglones: [{g: 0.006, largo: 1, palabras: [13, 2, 7]}]},
        {tipo: 'texto', y: [0.2592, 0.2652], ancho: 0.5, x: 0.005, renglones: [{g: 0.006, largo: 1, palabras: [11, 1, 9]}]},
        {tipo: 'dibujo', puntos: [[-0.5, 0.2535], [0, 0.2525], [0.5, 0.2535], [0.5, 0.2523], [0, 0.2513], [-0.5, 0.2523]]},
        {tipo: 'texto', y: [0.2312, 0.2417], ancho: 0.305, renglones: [{g: 0.0105, largo: 1, palabras: [7]}]},
        // La cápsula negra: el nombre, la orilla y el labio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8125], [-1.15, 0.8125]]},
        {tipo: 'texto', y: [0.8578, 0.8642], ancho: 0.531, renglones: [{g: 0.0065, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.854, 0.857], ancho: 0.053, x: -0.005, renglones: [{g: 0.003, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.8413, 0.8518], ancho: 0.76, renglones: [{g: 0.0105, largo: 1, palabras: [8]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.978], [1.15, 0.978], [1.15, 0.9768], [-1.15, 0.9768]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9475], [1.15, 0.9475], [1.15, 0.9463], [-1.15, 0.9463]]}
      ],
    },
    cadrans: {
      name: "Les Cadrans de Lassègue", asp: 3.972, yFull: 0.76, pourable: true,
      // La de Les Cadrans de Lassègue Saint-Émilion Grand Cru de 750 (tanda 18), la de
      // 2020 en wine.com. Vidrio oscuro: yFull, el 95 % del volumen.
      p: [[0,0.2651], [0.004,0.6345], [0.0091,0.8353], [0.0152,0.9518], [0.0222,1], [0.6481,0.9999], [0.6724,0.9633], [0.7037,0.8549], [0.729,0.6936], [0.7533,0.4788], [0.7644,0.4258], [0.7816,0.4061], [0.8766,0.3896], [0.9444,0.3898], [0.9555,0.4136], [0.9798,0.4049], [0.9939,0.357], [1,0.2161]],
      // Las marcas (tanda 18, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta y su faja negra de abajo.
        {tipo: 'dibujo', puntos: [[-0.783, 0.5], [-0.77, 0.51], [0.765, 0.51], [0.78, 0.5], [0.78, 0.2595], [0.4, 0.2545], [0, 0.2525], [-0.4, 0.2545], [-0.783, 0.259]]},
        {tipo: 'dibujo', puntos: [[-0.783, 0.286], [-0.4, 0.2835], [0, 0.2825], [0.4, 0.2835], [0.78, 0.2865], [0.78, 0.2853], [0.4, 0.2823], [0, 0.2813], [-0.4, 0.2823], [-0.783, 0.2848]]},
        // El cuadro naranja: el trébol y sus cuatro hojas, las estrellas, los círculos y
        // los rayos.
        {tipo: 'dibujo', puntos: [[-0.308, 0.47], [0.293, 0.47], [0.293, 0.393], [-0.308, 0.393]]},
        {tipo: 'dibujo', puntos: [[0.284, 0.4315], [0.276, 0.4378], [0.25, 0.4432], [0.211, 0.4473], [0.161, 0.4492], [0.134, 0.4526], [0.12, 0.459], [0.088, 0.4642], [0.044, 0.4675], [-0.006, 0.4688], [-0.056, 0.4675], [-0.1, 0.4642], [-0.132, 0.459], [-0.146, 0.4526], [-0.173, 0.4492], [-0.223, 0.4473], [-0.263, 0.4433], [-0.29, 0.4378], [-0.298, 0.4315], [-0.29, 0.4252], [-0.263, 0.4197], [-0.223, 0.4157], [-0.173, 0.4138], [-0.147, 0.4103], [-0.133, 0.4038], [-0.102, 0.3983], [-0.057, 0.395], [-0.006, 0.3937], [0.045, 0.395], [0.09, 0.3983], [0.121, 0.4038], [0.135, 0.4103], [0.161, 0.4138], [0.211, 0.4157], [0.25, 0.4198], [0.276, 0.4252]]},
        {tipo: 'dibujo', puntos: [[0.101, 0.451], [0.09, 0.4568], [0.061, 0.4615], [0.018, 0.4641], [-0.03, 0.4641], [-0.073, 0.4615], [-0.102, 0.4568], [-0.113, 0.451], [-0.102, 0.4452], [-0.073, 0.4405], [-0.03, 0.4379], [0.018, 0.4379], [0.061, 0.4405], [0.09, 0.4452]]},
        {tipo: 'dibujo', puntos: [[-0.05, 0.4315], [-0.061, 0.4373], [-0.09, 0.442], [-0.133, 0.4446], [-0.181, 0.4446], [-0.224, 0.442], [-0.253, 0.4373], [-0.264, 0.4315], [-0.253, 0.4257], [-0.224, 0.421], [-0.181, 0.4184], [-0.133, 0.4184], [-0.09, 0.421], [-0.061, 0.4257]]},
        {tipo: 'dibujo', puntos: [[0.251, 0.4315], [0.24, 0.4373], [0.211, 0.442], [0.168, 0.4446], [0.12, 0.4446], [0.077, 0.442], [0.048, 0.4373], [0.037, 0.4315], [0.048, 0.4257], [0.077, 0.421], [0.12, 0.4184], [0.168, 0.4184], [0.211, 0.421], [0.24, 0.4257]]},
        {tipo: 'dibujo', puntos: [[0.101, 0.4115], [0.09, 0.4173], [0.061, 0.422], [0.018, 0.4246], [-0.03, 0.4246], [-0.073, 0.422], [-0.102, 0.4173], [-0.113, 0.4115], [-0.102, 0.4057], [-0.073, 0.401], [-0.03, 0.3984], [0.018, 0.3984], [0.061, 0.401], [0.09, 0.4057]]},
        {tipo: 'dibujo', puntos: [[-0.22, 0.4636], [-0.229, 0.4606], [-0.254, 0.4604], [-0.234, 0.4584], [-0.241, 0.4553], [-0.22, 0.4571], [-0.199, 0.4553], [-0.206, 0.4584], [-0.186, 0.4604], [-0.211, 0.4606]]},
        {tipo: 'dibujo', puntos: [[-0.178, 0.405], [-0.184, 0.4077], [-0.199, 0.4096], [-0.22, 0.4103], [-0.241, 0.4096], [-0.256, 0.4077], [-0.262, 0.405], [-0.256, 0.4024], [-0.241, 0.4004], [-0.22, 0.3997], [-0.199, 0.4004], [-0.184, 0.4024]]},
        {tipo: 'dibujo', puntos: [[0.207, 0.4636], [0.198, 0.4606], [0.173, 0.4604], [0.193, 0.4584], [0.186, 0.4553], [0.207, 0.4571], [0.228, 0.4553], [0.221, 0.4584], [0.241, 0.4604], [0.216, 0.4606]]},
        {tipo: 'dibujo', puntos: [[0.249, 0.405], [0.243, 0.4077], [0.228, 0.4096], [0.207, 0.4103], [0.186, 0.4096], [0.171, 0.4077], [0.165, 0.405], [0.171, 0.4024], [0.186, 0.4004], [0.207, 0.3997], [0.228, 0.4004], [0.243, 0.4024]]},
        {tipo: 'dibujo', puntos: [[-0.045, 0.4295], [-0.03, 0.4265], [-0.006, 0.4255], [0.018, 0.4265], [0.033, 0.4295]]},
        {tipo: 'dibujo', puntos: [[0.013, 0.4375], [0.12, 0.4245], [0.05, 0.4255]]},
        {tipo: 'dibujo', puntos: [[0.1, 0.4255], [0.14, 0.392], [0.14, 0.3908], [0.1, 0.4243]]},
        {tipo: 'dibujo', puntos: [[0.1, 0.4255], [0.2, 0.389], [0.2, 0.3878], [0.1, 0.4243]]},
        {tipo: 'dibujo', puntos: [[0.1, 0.4255], [0.27, 0.388], [0.27, 0.3868], [0.1, 0.4243]]},
        {tipo: 'dibujo', puntos: [[0.1, 0.4255], [0.29, 0.398], [0.29, 0.3968], [0.1, 0.4243]]},
        {tipo: 'dibujo', puntos: [[0.1, 0.4255], [0.29, 0.408], [0.29, 0.4068], [0.1, 0.4243]]},
        // LES CADRANS de LASSÈGUE, el año y la raya con sus puntas.
        {tipo: 'texto', y: [0.3603, 0.3747], ancho: 0.143, x: -0.438, renglones: [{g: 0.0145, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.36, 0.3755], ancho: 0.416, x: 0.181, renglones: [{g: 0.0155, largo: 1, palabras: [7]}]},
        {tipo: 'dibujo', puntos: [[-0.61, 0.3515], [-0.16, 0.35], [-0.16, 0.3488], [-0.61, 0.3503]]},
        {tipo: 'dibujo', puntos: [[0.17, 0.35], [0.62, 0.3515], [0.62, 0.3503], [0.17, 0.3488]]},
        {tipo: 'dibujo', puntos: [[-0.16, 0.352], [-0.077, 0.3495], [-0.16, 0.348]]},
        {tipo: 'dibujo', puntos: [[0.175, 0.352], [0.092, 0.3495], [0.175, 0.348]]},
        {tipo: 'texto', y: [0.3455, 0.3545], ancho: 0.042, x: 0.006, renglones: [{g: 0.009, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.3258, 0.3402], ancho: 0.435, x: 0.008, renglones: [{g: 0.0145, largo: 1, palabras: [8]}]},
        {tipo: 'dibujo', puntos: [[0.048, 0.3442], [0.078, 0.3422], [0.072, 0.3408], [0.042, 0.3428]]},
        {tipo: 'texto', y: [0.3083, 0.3177], ancho: 0.097, x: -0.008, renglones: [{g: 0.0095, largo: 1, justo: true, palabras: [4]}]},
        {tipo: 'texto', y: [0.2655, 0.275], ancho: 0.573, x: 0.006, arco: -0.014, renglones: [{g: 0.0095, largo: 1, palabras: [5, 7, 5, 3]}]},
        // La cápsula: el nombre y el trébol en relieve, tenues, y la faja dorada.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8005], [-1.15, 0.8005]]},
        {tipo: 'texto', y: [0.9248, 0.9333], ancho: 0.684, x: -0.024, renglones: [{g: 0.0085, largo: 1, palabras: [8]}]},
        {tipo: 'dibujo', puntos: [[-0.285, 0.9225], [0.277, 0.9225], [0.277, 0.839], [-0.285, 0.839]]},
        {tipo: 'dibujo', puntos: [[0.276, 0.8805], [0.268, 0.887], [0.244, 0.8927], [0.208, 0.897], [0.164, 0.8994], [0.141, 0.9036], [0.129, 0.9112], [0.098, 0.9174], [0.052, 0.9213], [0, 0.9228], [-0.052, 0.9213], [-0.098, 0.9174], [-0.129, 0.9112], [-0.141, 0.9036], [-0.165, 0.8996], [-0.21, 0.8971], [-0.246, 0.8928], [-0.27, 0.887], [-0.278, 0.8805], [-0.27, 0.874], [-0.246, 0.8682], [-0.21, 0.8639], [-0.165, 0.8614], [-0.141, 0.8574], [-0.128, 0.8501], [-0.097, 0.8439], [-0.052, 0.8399], [0, 0.8388], [0.052, 0.8399], [0.097, 0.8439], [0.128, 0.8501], [0.141, 0.8574], [0.164, 0.8616], [0.208, 0.864], [0.244, 0.8683], [0.268, 0.874]]},
        {tipo: 'dibujo', puntos: [[0.108, 0.9034], [0.097, 0.9098], [0.067, 0.915], [0.024, 0.9178], [-0.024, 0.9178], [-0.067, 0.915], [-0.097, 0.9098], [-0.108, 0.9034], [-0.097, 0.897], [-0.067, 0.8918], [-0.024, 0.889], [0.024, 0.889], [0.067, 0.8918], [0.097, 0.897]]},
        {tipo: 'dibujo', puntos: [[-0.03, 0.8805], [-0.041, 0.8869], [-0.071, 0.8921], [-0.114, 0.8949], [-0.162, 0.8949], [-0.205, 0.8921], [-0.235, 0.8869], [-0.246, 0.8805], [-0.235, 0.8741], [-0.205, 0.8689], [-0.162, 0.8661], [-0.114, 0.8661], [-0.071, 0.8689], [-0.041, 0.8741]]},
        {tipo: 'dibujo', puntos: [[0.243, 0.8805], [0.232, 0.8869], [0.202, 0.8921], [0.159, 0.8949], [0.111, 0.8949], [0.068, 0.8921], [0.038, 0.8869], [0.027, 0.8805], [0.038, 0.8741], [0.068, 0.8689], [0.111, 0.8661], [0.159, 0.8661], [0.202, 0.8689], [0.232, 0.8741]]},
        {tipo: 'dibujo', puntos: [[0.108, 0.858], [0.097, 0.8644], [0.067, 0.8696], [0.024, 0.8724], [-0.024, 0.8724], [-0.067, 0.8696], [-0.097, 0.8644], [-0.108, 0.858], [-0.097, 0.8516], [-0.067, 0.8464], [-0.024, 0.8436], [0.024, 0.8436], [0.067, 0.8464], [0.097, 0.8516]]},
        {tipo: 'dibujo', puntos: [[-0.215, 0.915], [-0.222, 0.9124], [-0.242, 0.9122], [-0.226, 0.9105], [-0.231, 0.9078], [-0.215, 0.9093], [-0.199, 0.9078], [-0.204, 0.9105], [-0.188, 0.9122], [-0.208, 0.9124]]},
        {tipo: 'dibujo', puntos: [[-0.175, 0.911], [-0.18, 0.9138], [-0.195, 0.9158], [-0.215, 0.9165], [-0.235, 0.9158], [-0.25, 0.9138], [-0.255, 0.911], [-0.25, 0.9083], [-0.235, 0.9062], [-0.215, 0.9055], [-0.195, 0.9062], [-0.18, 0.9083]]},
        {tipo: 'dibujo', puntos: [[-0.177, 0.852], [-0.182, 0.8548], [-0.196, 0.8568], [-0.215, 0.8575], [-0.234, 0.8568], [-0.248, 0.8548], [-0.253, 0.852], [-0.248, 0.8492], [-0.234, 0.8472], [-0.215, 0.8465], [-0.196, 0.8472], [-0.182, 0.8492]]},
        {tipo: 'dibujo', puntos: [[0.203, 0.915], [0.197, 0.9124], [0.177, 0.9122], [0.192, 0.9105], [0.187, 0.9078], [0.203, 0.9093], [0.22, 0.9078], [0.215, 0.9105], [0.23, 0.9122], [0.21, 0.9124]]},
        {tipo: 'dibujo', puntos: [[0.243, 0.911], [0.238, 0.9138], [0.223, 0.9158], [0.203, 0.9165], [0.183, 0.9158], [0.169, 0.9138], [0.163, 0.911], [0.169, 0.9083], [0.183, 0.9062], [0.203, 0.9055], [0.223, 0.9062], [0.238, 0.9083]]},
        {tipo: 'dibujo', puntos: [[0.241, 0.852], [0.236, 0.8548], [0.222, 0.8568], [0.203, 0.8575], [0.184, 0.8568], [0.171, 0.8548], [0.165, 0.852], [0.171, 0.8492], [0.184, 0.8472], [0.203, 0.8465], [0.222, 0.8472], [0.236, 0.8492]]},
        {tipo: 'dibujo', puntos: [[0, 0.8805], [0.035, 0.866], [0.0656, 0.8425], [0.0656, 0.8413], [0.035, 0.8648], [0, 0.8793]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8285], [-0.5, 0.83], [0, 0.8305], [0.5, 0.83], [1.15, 0.8285], [1.15, 0.8273], [0.5, 0.8288], [0, 0.8293], [-0.5, 0.8288], [-1.15, 0.8273]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8075], [-0.5, 0.8094], [0, 0.81], [0.5, 0.8094], [1.15, 0.8075], [1.15, 0.8063], [0.5, 0.8082], [0, 0.8088], [-0.5, 0.8082], [-1.15, 0.8063]]},
        {tipo: 'texto', y: [0.8143, 0.8227], ancho: 0.188, x: -0.671, renglones: [{g: 0.0085, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.814, 0.824], ancho: 0.618, x: 0.242, rot: -0.9, renglones: [{g: 0.01, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.8135, 0.8215], ancho: 0.025, x: -0.978, renglones: [{g: 0.008, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.8135, 0.8215], ancho: 0.025, x: 0.978, renglones: [{g: 0.008, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.985], [1.15, 0.985], [1.15, 0.9838], [-1.15, 0.9838]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.951], [1.15, 0.951], [1.15, 0.9498], [-1.15, 0.9498]]}
      ],
    },
    proverb: {
      name: "Proverb Merlot", asp: 3.992, yFull: 0.764, pourable: true,
      // La de Proverb Merlot de 750 (tanda 18), de la foto de una tienda. Vidrio
      // oscuro: yFull, el 95 % del volumen.
      p: [[0,0.5617], [0.0021,0.7787], [0.0075,0.8766], [0.0128,0.9234], [0.0235,0.9702], [0.0405,0.9947], [0.3582,1], [0.6375,0.9826], [0.6663,0.9453], [0.693,0.8527], [0.7175,0.7017], [0.7452,0.4618], [0.7559,0.4171], [0.7836,0.3959], [0.9041,0.4], [0.9168,0.3876], [0.935,0.4085], [0.9861,0.3909], [0.9947,0.352], [1,0.2356]],
      // Las marcas (tanda 18, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta celeste, que da la vuelta.
        {tipo: 'dibujo', puntos: [[-1.15, 0.551], [-0.97, 0.552], [-0.5, 0.5545], [0, 0.555], [0.5, 0.5545], [0.97, 0.552], [1.15, 0.551], [1.15, 0.272], [0.97, 0.271], [0.5, 0.2695], [0, 0.269], [-0.5, 0.2695], [-0.97, 0.271], [-1.15, 0.272]]},
        // La coma dorada.
        {tipo: 'dibujo', puntos: [[-0.648, 0.555], [-0.7, 0.535], [-0.72, 0.5145], [-0.71, 0.495], [-0.686, 0.48], [-0.6, 0.4575], [-0.45, 0.439], [-0.277, 0.427], [-0.073, 0.4235], [0.1, 0.427], [0.277, 0.4375], [0.394, 0.452], [0.45, 0.4725], [0.467, 0.4945], [0.475, 0.501], [0.496, 0.503], [0.53, 0.498], [0.55, 0.485], [0.558, 0.4725], [0.54, 0.443], [0.467, 0.421], [0.378, 0.404], [0.24, 0.39], [0.047, 0.378], [-0.2, 0.3685], [-0.445, 0.366], [-0.46, 0.3623], [-0.42, 0.3595], [-0.2, 0.3595], [0.02, 0.365], [0.24, 0.376], [0.406, 0.39], [0.544, 0.4055], [0.613, 0.42], [0.657, 0.443], [0.72, 0.4725], [0.745, 0.502], [0.715, 0.531], [0.65, 0.555]]},
        // El nombre, CALIFORNIA y la uva, con su raya de pie.
        {tipo: 'texto', y: [0.3283, 0.3478], ancho: 0.357, x: 0.287, renglones: [{g: 0.0195, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.3168, 0.3242], ancho: 0.25, x: 0.186, renglones: [{g: 0.0075, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.3028, 0.3112], ancho: 0.147, x: 0.089, renglones: [{g: 0.0085, largo: 1, palabras: [6]}]},
        {tipo: 'dibujo', puntos: [[-0.158, 0.301], [-0.158, 0.3495], [-0.146, 0.3495], [-0.146, 0.301]]},
        // La tapa dorada con su rosca.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8025], [-1.15, 0.8025]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.98], [1.15, 0.98], [1.15, 0.9788], [-1.15, 0.9788]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.968], [1.15, 0.968], [1.15, 0.9668], [-1.15, 0.9668]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.945], [1.15, 0.945], [1.15, 0.9438], [-1.15, 0.9438]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.927], [1.15, 0.927], [1.15, 0.9258], [-1.15, 0.9258]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.912], [1.15, 0.912], [1.15, 0.9108], [-1.15, 0.9108]]}
      ],
    },
    cakebread: {
      name: "Cakebread Cellars Chardonnay", asp: 3.667, yFull: 0.822, pourable: true,
      // La de Cakebread Cellars Chardonnay de 750 (tanda 18), la de 2024 en wine.com,
      // la de las facturas de Crown. yFull vista bajo la cápsula.
      p: [[0,0.004], [0.0011,0.8294], [0.0065,0.9008], [0.0152,0.9524], [0.026,0.9841], [0.0411,0.9998], [0.4578,1], [0.4903,0.9824], [0.5584,0.8767], [0.711,0.4973], [0.7716,0.3993], [0.8474,0.3494], [0.9426,0.3414], [0.9535,0.3643], [0.9729,0.3634], [0.9913,0.3147], [1,0.169]],
      // Las marcas (tanda 18, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta y su filete hundido.
        {tipo: 'dibujo', puntos: [[-0.795, 0.434], [-0.4, 0.438], [0, 0.4395], [0.4, 0.438], [0.8, 0.434], [0.8, 0.0795], [0, 0.079], [-0.795, 0.0795]]},
        {tipo: 'dibujo', puntos: [[-0.745, 0.425], [0, 0.4305], [0.75, 0.425], [0.75, 0.0895], [-0.745, 0.0895]]},
        // El nombre en dos renglones y el racimo calcado.
        {tipo: 'texto', y: [0.3818, 0.4073], ancho: 0.587, renglones: [{g: 0.0255, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.3473, 0.3727], ancho: 0.393, renglones: [{g: 0.0255, largo: 1, palabras: [7]}]},
        {tipo: 'dibujo', puntos: [[0.004, 0.2248], [-0.038, 0.2265], [-0.07, 0.2338], [-0.043, 0.2373], [-0.074, 0.2384], [-0.062, 0.2419], [-0.073, 0.2433], [-0.085, 0.2424], [-0.109, 0.2449], [-0.155, 0.2391], [-0.209, 0.2373], [-0.187, 0.2424], [-0.224, 0.2503], [-0.216, 0.2608], [-0.283, 0.2622], [-0.252, 0.2651], [-0.259, 0.2665], [-0.276, 0.2678], [-0.293, 0.2643], [-0.328, 0.2624], [-0.254, 0.276], [-0.294, 0.2811], [-0.196, 0.2884], [-0.214, 0.2906], [-0.238, 0.2892], [-0.224, 0.2914], [-0.247, 0.2952], [-0.236, 0.2992], [-0.225, 0.2965], [-0.238, 0.2949], [-0.22, 0.2932], [-0.206, 0.2963], [-0.211, 0.3009], [-0.186, 0.3019], [-0.214, 0.306], [-0.194, 0.3044], [-0.178, 0.306], [-0.169, 0.3009], [-0.161, 0.304], [-0.141, 0.3045], [-0.103, 0.2992], [-0.075, 0.3021], [-0.058, 0.3001], [-0.027, 0.3036], [-0.058, 0.3122], [-0.046, 0.3144], [-0.078, 0.322], [-0.077, 0.3256], [0.056, 0.3067], [0.075, 0.3082], [0.055, 0.3109], [0.056, 0.3142], [0.075, 0.3143], [0.089, 0.3174], [0.109, 0.3158], [0.126, 0.3171], [0.123, 0.3077], [0.111, 0.3088], [0.068, 0.3028], [0.089, 0.2992], [0.188, 0.3066], [0.264, 0.3046], [0.255, 0.2968], [0.272, 0.2938], [0.251, 0.2919], [0.302, 0.2854], [0.336, 0.2744], [0.324, 0.2657], [0.297, 0.2633], [0.301, 0.2516], [0.23, 0.2533], [0.218, 0.2489], [0.228, 0.247], [0.212, 0.2462], [0.179, 0.2356], [0.143, 0.2375], [0.073, 0.2368]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.29], [-0.18, 0.272], [-0.13, 0.252], [-0.05, 0.235], [-0.05, 0.2338], [-0.13, 0.2508], [-0.18, 0.2708], [-0.17, 0.2888]]},
        {tipo: 'dibujo', puntos: [[-0.08, 0.297], [0.03, 0.299], [0.12, 0.294], [0.17, 0.28], [0.17, 0.2788], [0.12, 0.2928], [0.03, 0.2978], [-0.08, 0.2958]]},
        {tipo: 'dibujo', puntos: [[0.17, 0.28], [0.12, 0.256], [0.04, 0.237], [0.04, 0.2358], [0.12, 0.2548], [0.17, 0.2788]]},
        // La uva y NAPA VALLEY.
        {tipo: 'texto', y: [0.1502, 0.1658], ancho: 0.434, renglones: [{g: 0.0155, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.1202, 0.1298], ancho: 0.328, renglones: [{g: 0.0095, largo: 1, palabras: [4, 6]}]},
        // La cápsula verde, con su nombre, su raya dorada y el labio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8265], [-1.15, 0.8265]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.837], [-0.5, 0.8396], [0, 0.8405], [0.5, 0.8396], [1.15, 0.837], [1.15, 0.8358], [0.5, 0.8384], [0, 0.8393], [-0.5, 0.8384], [-1.15, 0.8358]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8335], [-0.5, 0.8361], [0, 0.837], [0.5, 0.8361], [1.15, 0.8335], [1.15, 0.8323], [0.5, 0.8349], [0, 0.8358], [-0.5, 0.8349], [-1.15, 0.8323]]},
        {tipo: 'texto', y: [0.8442, 0.8518], ancho: 0.779, arco: 0.034, renglones: [{g: 0.0075, largo: 1, palabras: [9, 7]}]},
        {tipo: 'sello', y: 0.8465, x: -0.887, r: 0.0008, renglones: []},
        {tipo: 'sello', y: 0.8465, x: 0.887, r: 0.0008, renglones: []},
        {tipo: 'dibujo', puntos: [[-1.15, 0.977], [1.15, 0.977], [1.15, 0.9758], [-1.15, 0.9758]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.95], [1.15, 0.95], [1.15, 0.9488], [-1.15, 0.9488]]}
      ],
    },
    fleur_de_mer: {
      name: "Fleur de Mer Côtes de Provence Rosé", asp: 3.64, yFull: 0.748, base: [0.097, 0.02], pourable: true,
      // La de Fleur de Mer Côtes de Provence Rosé de 750 (tanda 18), la de 2025 en
      // wine.com. yFull, el 95 % del volumen. La punta del fondo hundido queda detrás
      // de la etiqueta: sale de la curva de sus dos lados.
      p: [[0,0.1743], [0.0031,0.5606], [0.0083,0.7765], [0.0166,0.9432], [0.0291,1], [0.3309,0.9734], [0.3913,0.9536], [0.4433,0.8974], [0.487,0.8181], [0.6139,0.4931], [0.6826,0.3698], [0.7388,0.322], [0.9376,0.3296], [0.9542,0.352], [0.9906,0.3519], [0.9958,0.3296], [1,0.2575]],
      // Las marcas (tanda 18, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta lila.
        {tipo: 'dibujo', puntos: [[-0.917, 0.3265], [-0.45, 0.3245], [0, 0.324], [0.45, 0.3245], [0.923, 0.327], [0.923, 0.0755], [0.5, 0.0705], [0, 0.069], [-0.5, 0.0705], [-0.917, 0.075]]},
        // El escudo dorado: la corona, las dos figuras y la flor.
        {tipo: 'dibujo', puntos: [[-0.03, 0.2283], [-0.042, 0.2294], [-0.048, 0.2341], [-0.131, 0.2408], [-0.192, 0.2518], [-0.195, 0.2573], [-0.218, 0.2625], [-0.228, 0.269], [-0.183, 0.2765], [-0.194, 0.2812], [-0.174, 0.2845], [-0.144, 0.2822], [-0.131, 0.2858], [-0.104, 0.2814], [-0.068, 0.2871], [-0.122, 0.2719], [-0.111, 0.2672], [-0.121, 0.2633], [-0.138, 0.2635], [-0.155, 0.2659], [-0.163, 0.2622], [-0.107, 0.251], [-0.077, 0.2419], [-0.038, 0.2382], [-0.023, 0.2425], [0.013, 0.24], [0.036, 0.2417], [0.034, 0.2401], [0.045, 0.2389], [0.08, 0.2408], [0.101, 0.244], [0.174, 0.264], [0.165, 0.2659], [0.146, 0.2632], [0.126, 0.2643], [0.124, 0.2737], [0.077, 0.2875], [0.087, 0.2875], [0.09, 0.2854], [0.117, 0.2812], [0.134, 0.2855], [0.161, 0.2827], [0.17, 0.2869], [0.178, 0.287], [0.207, 0.282], [0.198, 0.2755], [0.241, 0.2693], [0.198, 0.2505], [0.148, 0.2416], [0.065, 0.2354], [0.051, 0.2331], [0.046, 0.2287], [0.034, 0.2291], [0.015, 0.2343], [-0.013, 0.2362], [-0.021, 0.2352], [-0.018, 0.2305]]},
        {tipo: 'dibujo', puntos: [[0.023, 0.2497], [-0.021, 0.2499], [-0.046, 0.2523], [-0.076, 0.2596], [-0.084, 0.2646], [-0.074, 0.2737], [-0.054, 0.2784], [-0.015, 0.2829], [0.034, 0.2821], [0.071, 0.2781], [0.088, 0.2739], [0.094, 0.2664], [0.088, 0.2596], [0.058, 0.2521]]},
        {tipo: 'dibujo', puntos: [[0.068, 0.2908], [0.008, 0.2925], [-0.038, 0.2923], [-0.061, 0.2908], [-0.08, 0.2955], [-0.042, 0.2992], [-0.017, 0.2985], [0.009, 0.3001], [0.036, 0.2988], [0.055, 0.2998], [0.071, 0.2968], [0.092, 0.2958], [0.082, 0.2919]]},
        {tipo: 'sello', y: 0.302, x: -0.11, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.3045, x: -0.059, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.306, x: -0.002, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.3045, x: 0.056, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.302, x: 0.107, r: 0.0011, renglones: []},
        {tipo: 'dibujo', puntos: [[0.089, 0.265], [0.082, 0.2717], [0.062, 0.2774], [0.032, 0.2812], [-0.003, 0.2825], [-0.038, 0.2812], [-0.068, 0.2774], [-0.088, 0.2717], [-0.095, 0.265], [-0.088, 0.2583], [-0.068, 0.2526], [-0.038, 0.2488], [-0.003, 0.2475], [0.032, 0.2488], [0.062, 0.2526], [0.082, 0.2583]]},
        {tipo: 'dibujo', puntos: [[-0.003, 0.2785], [0.018, 0.2715], [0.012, 0.267], [0.045, 0.2685], [0.05, 0.262], [0.02, 0.2625], [0.012, 0.2575], [-0.003, 0.2525], [-0.018, 0.2575], [-0.026, 0.2625], [-0.056, 0.262], [-0.051, 0.2685], [-0.018, 0.267], [-0.024, 0.2715]]},
        // El nombre manuscrito, calcado con sus rasgos.
        {tipo: 'dibujo', puntos: [[-0.693, 0.1784], [-0.744, 0.1792], [-0.773, 0.1812], [-0.807, 0.1857], [-0.824, 0.1912], [-0.825, 0.198], [-0.807, 0.2047], [-0.78, 0.2093], [-0.744, 0.2124], [-0.688, 0.2134], [-0.638, 0.2114], [-0.585, 0.2194], [-0.534, 0.2228], [-0.474, 0.2246], [-0.405, 0.2246], [-0.331, 0.2228], [-0.159, 0.2138], [-0.057, 0.2114], [0.027, 0.2125], [0.068, 0.2148], [0.093, 0.2186], [0.101, 0.2183], [0.08, 0.2137], [0.045, 0.2114], [-0.076, 0.2101], [-0.17, 0.2125], [-0.381, 0.2215], [-0.481, 0.2226], [-0.549, 0.2204], [-0.601, 0.2164], [-0.631, 0.211], [-0.603, 0.2053], [-0.61, 0.1961], [-0.589, 0.1937], [-0.574, 0.1937], [-0.502, 0.2144], [-0.472, 0.2196], [-0.449, 0.2215], [-0.439, 0.2201], [-0.504, 0.2084], [-0.561, 0.193], [-0.53, 0.1924], [-0.502, 0.1937], [-0.475, 0.1975], [-0.456, 0.2028], [-0.446, 0.2016], [-0.452, 0.1977], [-0.483, 0.193], [-0.504, 0.1917], [-0.566, 0.1913], [-0.63, 0.1813]]},
        {tipo: 'dibujo', puntos: [[0.686, 0.1547], [0.633, 0.1552], [0.585, 0.1588], [0.549, 0.1652], [0.528, 0.1736], [0.475, 0.1714], [0.491, 0.1736], [0.531, 0.1756], [0.534, 0.1829], [0.556, 0.1922], [0.663, 0.2181], [0.605, 0.212], [0.557, 0.2048], [0.455, 0.1844], [0.443, 0.1852], [0.443, 0.1902], [0.508, 0.2103], [0.451, 0.202], [0.358, 0.1833], [0.333, 0.1812], [0.321, 0.1824], [0.321, 0.1847], [0.367, 0.1976], [0.379, 0.1978], [0.387, 0.1961], [0.339, 0.1836], [0.372, 0.1883], [0.443, 0.2035], [0.507, 0.2133], [0.528, 0.2155], [0.545, 0.2155], [0.552, 0.2138], [0.465, 0.1915], [0.468, 0.1894], [0.556, 0.2071], [0.648, 0.2194], [0.674, 0.2215], [0.69, 0.2203], [0.69, 0.2177], [0.579, 0.1902], [0.556, 0.1769], [0.678, 0.177], [0.727, 0.1749], [0.767, 0.1708], [0.779, 0.166], [0.768, 0.1608], [0.739, 0.1571]]},
        {tipo: 'dibujo', puntos: [[-0.388, 0.1781], [-0.401, 0.1785], [-0.356, 0.183], [-0.345, 0.1902], [-0.314, 0.1939], [-0.301, 0.1936], [-0.298, 0.192], [-0.31, 0.1878], [-0.338, 0.1834], [-0.326, 0.1802], [-0.271, 0.1856], [-0.233, 0.1921], [-0.224, 0.1902], [-0.247, 0.185], [-0.242, 0.1815], [-0.17, 0.1926], [-0.162, 0.1909], [-0.19, 0.1831], [-0.188, 0.1815], [-0.178, 0.1815], [-0.128, 0.1881], [-0.072, 0.1983], [-0.063, 0.1967], [-0.073, 0.1948], [-0.073, 0.1889], [-0.093, 0.1831], [-0.089, 0.1804], [-0.053, 0.1818], [-0.009, 0.1882], [-0.001, 0.1881], [-0.021, 0.1834], [-0.076, 0.1783], [-0.095, 0.1784], [-0.111, 0.1808], [-0.11, 0.185], [-0.09, 0.1899], [-0.093, 0.1918], [-0.15, 0.1825], [-0.18, 0.1794], [-0.201, 0.1802], [-0.212, 0.1837], [-0.241, 0.1799], [-0.256, 0.1797], [-0.275, 0.1835], [-0.318, 0.1789], [-0.333, 0.1786], [-0.354, 0.1812]]},
        {tipo: 'dibujo', puntos: [[0.129, 0.1833], [0.1, 0.1844], [0.097, 0.1915], [0.051, 0.1882], [0.039, 0.1891], [0.041, 0.1915], [0.063, 0.1947], [0.097, 0.1956], [0.108, 0.1971], [0.195, 0.2151], [0.212, 0.217], [0.22, 0.2154], [0.132, 0.1964], [0.109, 0.1894], [0.109, 0.1857], [0.123, 0.1846], [0.175, 0.1896], [0.193, 0.1972], [0.22, 0.2009], [0.235, 0.2006], [0.24, 0.199], [0.2, 0.1915], [0.208, 0.1894], [0.239, 0.1896], [0.278, 0.1949], [0.285, 0.1938], [0.235, 0.1875], [0.201, 0.1875], [0.188, 0.1891]]},
        {tipo: 'dibujo', puntos: [[0.799, 0.1815], [0.761, 0.182], [0.74, 0.1852], [0.738, 0.1899], [0.76, 0.1961], [0.756, 0.1978], [0.674, 0.1867], [0.653, 0.1851], [0.634, 0.186], [0.623, 0.1922], [0.637, 0.1933], [0.674, 0.2001], [0.694, 0.2006], [0.698, 0.1972], [0.647, 0.1909], [0.647, 0.1876], [0.663, 0.1877], [0.706, 0.193], [0.76, 0.2027], [0.773, 0.2032], [0.777, 0.2019], [0.768, 0.1995], [0.783, 0.1964], [0.761, 0.1904], [0.761, 0.1852], [0.78, 0.1833], [0.807, 0.1833], [0.837, 0.1853], [0.844, 0.1847], [0.837, 0.1833]]},
        {tipo: 'dibujo', puntos: [[-0.434, 0.1781], [-0.451, 0.1798], [-0.449, 0.1865], [-0.366, 0.2099], [-0.354, 0.2103], [-0.348, 0.2079], [-0.444, 0.1837], [-0.444, 0.1803]]},
        // CÔTES DE PROVENCE, ROSÉ y el renglón entre sus dos rayas.
        {tipo: 'texto', y: [0.162, 0.1715], ancho: 0.467, x: -0.005, renglones: [{g: 0.0095, largo: 1, palabras: [5, 2, 8]}]},
        {tipo: 'texto', y: [0.1343, 0.1438], ancho: 0.18, x: 0.009, renglones: [{g: 0.0095, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.095, 0.102], ancho: 0.602, x: 0.005, arco: -0.009, renglones: [{g: 0.007, largo: 1, palabras: [7, 9, 2, 2, 9, 2, 5, 6]}]},
        {tipo: 'dibujo', puntos: [[-0.63, 0.1065], [0, 0.104], [0.646, 0.1065], [0.646, 0.1053], [0, 0.1028], [-0.63, 0.1053]]},
        {tipo: 'dibujo', puntos: [[-0.63, 0.0935], [0, 0.0912], [0.646, 0.0935], [0.646, 0.0923], [0, 0.09], [-0.63, 0.0923]]},
        {tipo: 'texto', y: [0.0948, 0.0973], ancho: 0.08, x: 0.901, rot: 90, renglones: [{g: 0.0025, largo: 1, palabras: [10]}]},
        // La cápsula dorada, con su labio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.791], [-1.15, 0.791]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.947], [1.15, 0.947], [1.15, 0.9458], [-1.15, 0.9458]]}
      ],
    },
    line39: {
      name: "Line 39 Merlot", asp: 3.715, yFull: 0.753, pourable: true,
      // La de Line 39 Merlot de 750 (tanda 18), de la foto de wine.com. Vidrio oscuro:
      // yFull, el 95 % del volumen.
      p: [[0,0.2769], [0.0052,0.6269], [0.0093,0.75], [0.0166,0.8462], [0.029,0.8962], [0.6087,0.9999], [0.6418,0.9631], [0.6718,0.8704], [0.6946,0.7428], [0.7277,0.4693], [0.7402,0.4087], [0.7578,0.3852], [0.8043,0.3655], [0.9317,0.3616], [0.942,0.384], [0.9679,0.38], [0.9762,0.3521], [0.9917,0.3361], [0.9959,0.2919], [1,0.1911]],
      // Las marcas (tanda 18, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca.
        {tipo: 'dibujo', puntos: [[-0.895, 0.588], [0.895, 0.588], [0.84, 0.2305], [0.45, 0.225], [0, 0.2235], [-0.45, 0.225], [-0.84, 0.23]]},
        // LINE y el 39 calcado, sobre su raya gris.
        {tipo: 'texto', y: [0.4698, 0.4902], ancho: 0.243, x: -0.488, rot: -0.9, renglones: [{g: 0.0205, largo: 1, palabras: [4]}]},
        {tipo: 'dibujo', puntos: [[0.115, 0.4489], [0.071, 0.4495], [0.08, 0.4568], [0.076, 0.4635], [0.052, 0.4705], [0.01, 0.4762], [-0.081, 0.4812], [-0.193, 0.4808], [-0.187, 0.4832], [-0.022, 0.5052], [-0.242, 0.5055], [-0.273, 0.5032], [-0.312, 0.4972], [-0.277, 0.5143], [0.081, 0.5142], [0.082, 0.5116], [-0.094, 0.4903], [-0.109, 0.4871], [-0.094, 0.4854], [-0.017, 0.4843], [0.025, 0.4822], [0.066, 0.479], [0.106, 0.4737], [0.135, 0.4661], [0.143, 0.4599], [0.135, 0.4498]]},
        {tipo: 'dibujo', puntos: [[0.019, 0.4091], [-0.073, 0.4101], [-0.081, 0.4115], [-0.013, 0.4121], [0.094, 0.4153], [0.154, 0.4192], [0.212, 0.4262], [0.243, 0.4314], [0.276, 0.4402], [0.291, 0.4488], [0.297, 0.4643], [0.274, 0.479], [0.244, 0.4854], [0.21, 0.4897], [0.142, 0.4929], [0.071, 0.4918], [0.015, 0.488], [-0.029, 0.4902], [0.067, 0.496], [0.137, 0.4968], [0.187, 0.4957], [0.274, 0.4904], [0.308, 0.4861], [0.343, 0.4785], [0.366, 0.4658], [0.366, 0.456], [0.349, 0.4431], [0.302, 0.4299], [0.235, 0.4198], [0.137, 0.4122]]},
        {tipo: 'dibujo', puntos: [[0.092, 0.4383], [0.004, 0.4404], [-0.051, 0.4454], [-0.083, 0.4501], [-0.114, 0.4591], [-0.12, 0.4648], [-0.116, 0.4726], [-0.106, 0.476], [-0.049, 0.4744], [-0.057, 0.4656], [-0.039, 0.4552], [-0.004, 0.4486], [0.052, 0.4443], [0.115, 0.4437], [0.179, 0.4474], [0.214, 0.4532], [0.238, 0.4638], [0.252, 0.4636], [0.243, 0.4545], [0.206, 0.4453], [0.154, 0.4404]]},
        {tipo: 'dibujo', puntos: [[-0.088, 0.4269], [-0.177, 0.428], [-0.244, 0.4324], [-0.299, 0.4405], [-0.318, 0.4472], [-0.306, 0.447], [-0.243, 0.4369], [-0.183, 0.4326], [-0.106, 0.4318], [-0.019, 0.4359], [0.044, 0.4335], [-0.017, 0.429]]},
        {tipo: 'dibujo', puntos: [[-0.873, 0.467], [-0.175, 0.4635], [-0.175, 0.46], [-0.873, 0.463]]},
        {tipo: 'dibujo', puntos: [[0.428, 0.4635], [0.873, 0.4672], [0.873, 0.4637], [0.428, 0.46]]},
        // MERLOT y CALIFORNIA.
        {tipo: 'texto', y: [0.3075, 0.316], ancho: 0.184, x: -0.556, rot: -1.8, renglones: [{g: 0.0085, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.287, 0.297], ancho: 0.318, x: -0.424, rot: -2, renglones: [{g: 0.01, largo: 1, palabras: [10]}]},
        // El sello tenue, que se sale por la orilla: sus aros, su letra y la figura.
        {tipo: 'dibujo', puntos: [[0.853, 0.347], [0.853, 0.3621], [0.853, 0.3759], [0.853, 0.3874], [0.853, 0.3957], [0.792, 0.4], [0.698, 0.4], [0.607, 0.3957], [0.528, 0.3874], [0.466, 0.3759], [0.426, 0.3621], [0.413, 0.347], [0.426, 0.3319], [0.466, 0.3181], [0.528, 0.3066], [0.607, 0.2983], [0.698, 0.294], [0.792, 0.294], [0.853, 0.2983], [0.853, 0.3066], [0.853, 0.3181], [0.853, 0.3319]]},
        {tipo: 'dibujo', puntos: [[0.853, 0.347], [0.853, 0.3612], [0.853, 0.3743], [0.853, 0.3852], [0.853, 0.3929], [0.79, 0.397], [0.7, 0.397], [0.614, 0.3929], [0.539, 0.3852], [0.48, 0.3743], [0.443, 0.3612], [0.43, 0.347], [0.443, 0.3328], [0.48, 0.3197], [0.539, 0.3088], [0.614, 0.3011], [0.7, 0.297], [0.79, 0.297], [0.853, 0.3011], [0.853, 0.3088], [0.853, 0.3197], [0.853, 0.3328]]},
        {tipo: 'dibujo', puntos: [[0.853, 0.347], [0.853, 0.3584], [0.853, 0.3689], [0.853, 0.3776], [0.838, 0.3838], [0.777, 0.3871], [0.713, 0.3871], [0.652, 0.3838], [0.598, 0.3776], [0.556, 0.3689], [0.529, 0.3584], [0.52, 0.347], [0.529, 0.3356], [0.556, 0.3251], [0.598, 0.3164], [0.652, 0.3102], [0.713, 0.3069], [0.777, 0.3069], [0.838, 0.3102], [0.853, 0.3164], [0.853, 0.3251], [0.853, 0.3356]]},
        {tipo: 'dibujo', puntos: [[0.853, 0.347], [0.853, 0.3576], [0.853, 0.3673], [0.853, 0.3753], [0.83, 0.3811], [0.774, 0.3841], [0.716, 0.3841], [0.66, 0.3811], [0.611, 0.3753], [0.573, 0.3673], [0.548, 0.3576], [0.54, 0.347], [0.548, 0.3364], [0.573, 0.3267], [0.611, 0.3187], [0.66, 0.3129], [0.716, 0.3099], [0.774, 0.3099], [0.83, 0.3129], [0.853, 0.3187], [0.853, 0.3267], [0.853, 0.3364]]},
        {tipo: 'texto', y: [0.361, 0.369], ancho: 0.093, x: 0.504, rot: 67.7, renglones: [{g: 0.008, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.3852, 0.3932], ancho: 0.122, x: 0.722, rot: 15, renglones: [{g: 0.008, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.3235, 0.3315], ancho: 0.094, x: 0.514, rot: -62, renglones: [{g: 0.008, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.3023, 0.3103], ancho: 0.126, x: 0.706, rot: -14.7, renglones: [{g: 0.008, largo: 1, palabras: [6]}]},
        {tipo: 'dibujo', puntos: [[0.6, 0.343], [0.63, 0.36], [0.7, 0.371], [0.78, 0.368], [0.82, 0.361], [0.8, 0.35], [0.75, 0.344], [0.79, 0.335], [0.76, 0.325], [0.69, 0.319], [0.64, 0.325], [0.66, 0.334]]},
        // La cápsula morada, con su labio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.78], [-1.15, 0.78]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9745], [1.15, 0.9745], [1.15, 0.9733], [-1.15, 0.9733]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.943], [1.15, 0.943], [1.15, 0.9418], [-1.15, 0.9418]]}
      ],
    },
    // </tanda18>
    // <tanda19>
    bentleys_peach: {
      name: "Bentley's Peach 1 L", asp: 3.544, yFull: 0.776, pourable: true,
      // La de Bentley's Peach de 1 L (tanda 19), la de sus facturas. La línea del
      // líquido queda bajo el papel del cuello: yFull, el 95 % del volumen.
      p: [[0,0.0295], [0.0024,0.6574], [0.0071,0.8344], [0.0131,0.8976], [0.025,0.9651], [0.0392,1], [0.0749,0.9995], [0.0892,0.9693], [0.5731,0.9886], [0.5898,0.9678], [0.6136,0.9039], [0.6445,0.7809], [0.6718,0.5452], [0.6908,0.4665], [0.8966,0.3669], [0.9287,0.3917], [0.9857,0.3827], [0.9905,0.3668], [0.9941,0.3275], [1,0.1669]],
      // Las marcas (tanda 19, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta de color, con su arco de arriba, su franja y la raya del pie.
        {tipo: 'dibujo', puntos: [[-0.864, 0.272], [-0.6, 0.2495], [-0.4, 0.241], [-0.2, 0.2365], [0, 0.2345], [0.2, 0.2362], [0.4, 0.241], [0.6, 0.2495], [0.8, 0.264], [0.855, 0.272], [0.862, 0.145], [-0.872, 0.145]]},
        {tipo: 'dibujo', puntos: [[-0.86, 0.13], [0.862, 0.13], [0.82, 0.1235], [0, 0.1205], [-0.82, 0.1235]]},
        // BENTLEY'S, que se lee de pie, a su tamaño.
        {tipo: 'texto', y: [0.3382, 0.4142], ancho: 0.912, x: 0.007, rot: 90, renglones: [{g: 0.076, largo: 1, palabras: [8]}]},
        {tipo: 'sello', y: 0.4985, x: 0.354, r: 0.0014, renglones: []},
        // PEACH a su tamaño, LIQUEUR y el renglón del alcohol.
        {tipo: 'texto', y: [0.19, 0.223], ancho: 0.334, x: 0.019, renglones: [{g: 0.033, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'texto', y: [0.169, 0.177], ancho: 0.149, x: 0.026, renglones: [{g: 0.008, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.1323, 0.1398], ancho: 0.473, x: 0.024, renglones: [{g: 0.0075, largo: 1, palabras: [3, 7, 3, 6]}]},
        // El papel del cuello: sus dos fajas negras con su raya, y los dos nombres.
        {tipo: 'dibujo', puntos: [[-1.15, 0.7145], [1.15, 0.7145], [1.15, 0.7025], [-1.15, 0.7025]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.775], [1.15, 0.775], [1.15, 0.7185], [-1.15, 0.7185]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8785], [1.15, 0.8785], [1.15, 0.775], [-1.15, 0.775]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8865], [1.15, 0.8865], [1.15, 0.8785], [-1.15, 0.8785]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.902], [1.15, 0.902], [1.15, 0.891], [-1.15, 0.891]]},
        {tipo: 'texto', y: [0.7298, 0.7622], ancho: 0.907, x: -0.034, renglones: [{g: 0.0325, largo: 1, justo: true, palabras: [8]}]},
        {tipo: 'texto', y: [0.816, 0.836], ancho: 0.505, x: 0.026, renglones: [{g: 0.02, largo: 1, justo: true, palabras: [5]}]},
        // La tapa negra y el aro del vidrio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.9225], [-1.15, 0.9225]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.939], [1.15, 0.939], [1.15, 0.9378], [-1.15, 0.9378]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.913], [1.15, 0.913], [1.15, 0.9118], [-1.15, 0.9118]]}
      ],
    },
    dekuyper_apple: {
      name: "DeKuyper Sour Apple Pucker 1 L", asp: 3.321, yFull: 0.733, pourable: true,
      // La de DeKuyper Sour Apple Pucker de 1 L (tanda 19), la foto con su código de
      // barras. El líquido llega bajo el papel del cuello: yFull, el 95 % del volumen.
      p: [[0,0.3503], [0.0024,0.7123], [0.0059,0.85], [0.0107,0.8933], [0.019,0.9248], [0.0581,0.9899], [0.5711,0.9878], [0.6066,1], [0.6232,0.9852], [0.6422,0.914], [0.6884,0.4986], [0.6991,0.4397], [0.7097,0.4094], [0.9064,0.3271], [0.9254,0.3579], [0.987,0.3494], [0.9941,0.3185], [1,0.2447]],
      // Las marcas (tanda 19, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta de puntas redondas y su franja negra con las dos rayas.
        {tipo: 'dibujo', puntos: [[-0.958, 0.53], [-0.93, 0.548], [-0.88, 0.5575], [0.89, 0.5575], [0.94, 0.547], [0.955, 0.53], [0.955, 0.14], [0.92, 0.127], [0.87, 0.1215], [-0.86, 0.1215], [-0.92, 0.128], [-0.955, 0.143]]},
        {tipo: 'dibujo', puntos: [[-0.957, 0.47], [0.955, 0.47], [0.955, 0.4688], [-0.957, 0.4688]]},
        {tipo: 'dibujo', puntos: [[-0.94, 0.547], [0.94, 0.547], [0.94, 0.5458], [-0.94, 0.5458]]},
        {tipo: 'dibujo', puntos: [[-0.957, 0.4815], [0.955, 0.4815], [0.955, 0.4803], [-0.957, 0.4803]]},
        {tipo: 'dibujo', puntos: [[-0.95, 0.5465], [-0.695, 0.5465], [-0.695, 0.4815], [-0.957, 0.4815]]},
        {tipo: 'dibujo', puntos: [[-0.825, 0.4965], [-0.783, 0.5094], [-0.754, 0.5176], [-0.749, 0.5237], [-0.76, 0.5288], [-0.779, 0.5305], [-0.802, 0.5295], [-0.825, 0.5257], [-0.848, 0.5295], [-0.871, 0.5305], [-0.89, 0.5288], [-0.901, 0.5237], [-0.896, 0.5176], [-0.867, 0.5094]]},
        {tipo: 'dibujo', puntos: [[-0.849, 0.5087], [-0.802, 0.5196], [-0.816, 0.5223], [-0.81, 0.5244], [-0.796, 0.5213], [-0.787, 0.5237], [-0.781, 0.521], [-0.79, 0.5186], [-0.785, 0.5152], [-0.793, 0.5142], [-0.798, 0.5176], [-0.843, 0.5067]]},
        {tipo: 'dibujo', puntos: [[-0.869, 0.521], [-0.867, 0.5142], [-0.855, 0.5087], [-0.834, 0.5053], [-0.811, 0.5074], [-0.811, 0.5062], [-0.834, 0.5041], [-0.855, 0.5075], [-0.867, 0.513], [-0.869, 0.5198]]},
        // DE KUYPER, con su K grande, y SINCE 1695.
        {tipo: 'texto', y: [0.508, 0.532], ancho: 0.172, x: -0.435, renglones: [{g: 0.024, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.508, 0.5364], ancho: 0.11, x: -0.075, renglones: [{g: 0.0285, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.508, 0.532], ancho: 0.419, x: 0.465, renglones: [{g: 0.024, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'texto', y: [0.4943, 0.5028], ancho: 0.19, x: -0.423, renglones: [{g: 0.0085, largo: 1, palabras: [5, 4]}]},
        // Las dos manzanas, sus rabos y sus hojas.
        {tipo: 'dibujo', puntos: [[-0.625, 0.275], [-0.715, 0.3], [-0.767, 0.33], [-0.788, 0.355], [-0.767, 0.385], [-0.715, 0.415], [-0.62, 0.437], [-0.506, 0.453], [-0.35, 0.4605], [-0.194, 0.46], [-0.006, 0.455], [0.16, 0.445], [0.265, 0.43], [0.348, 0.41], [0.406, 0.385], [0.427, 0.36], [0.415, 0.335], [0.39, 0.31], [0.358, 0.29], [0.317, 0.2745]]},
        {tipo: 'dibujo', puntos: [[0.175, 0.4425], [0.285, 0.4565], [0.43, 0.46], [0.6, 0.46], [0.744, 0.452], [0.86, 0.435], [0.91, 0.41], [0.935, 0.375], [0.92, 0.335], [0.88, 0.305], [0.785, 0.28], [0.72, 0.2745], [0.33, 0.2745], [0.39, 0.31], [0.427, 0.36], [0.348, 0.41], [0.265, 0.43]]},
        {tipo: 'dibujo', puntos: [[-0.356, 0.4585], [-0.372, 0.44], [-0.385, 0.42], [-0.385, 0.4188], [-0.372, 0.4388], [-0.356, 0.4573]]},
        {tipo: 'dibujo', puntos: [[-0.54, 0.413], [-0.46, 0.405], [-0.4, 0.409], [-0.31, 0.424], [-0.31, 0.4228], [-0.4, 0.4078], [-0.46, 0.4038], [-0.54, 0.4118]]},
        {tipo: 'dibujo', puntos: [[0.717, 0.444], [0.69, 0.436], [0.665, 0.427], [0.665, 0.4258], [0.69, 0.4348], [0.717, 0.4428]]},
        {tipo: 'dibujo', puntos: [[0.53, 0.442], [0.58, 0.43], [0.665, 0.426], [0.74, 0.432], [0.74, 0.4308], [0.665, 0.4248], [0.58, 0.4288], [0.53, 0.4408]]},
        {tipo: 'dibujo', puntos: [[-0.073, 0.459], [0.015, 0.47], [0.12, 0.475], [0.254, 0.48], [0.285, 0.468], [0.306, 0.457], [0.175, 0.443], [0.1, 0.452], [-0.006, 0.4565]]},
        {tipo: 'dibujo', puntos: [[0.16, 0.448], [0.2, 0.464], [0.245, 0.477], [0.245, 0.4758], [0.2, 0.4628], [0.16, 0.4468]]},
        {tipo: 'dibujo', puntos: [[0.535, 0.4597], [0.6, 0.472], [0.7, 0.4825], [0.806, 0.4845], [0.91, 0.4825], [0.94, 0.471], [0.92, 0.44], [0.894, 0.4275], [0.84, 0.441], [0.744, 0.452], [0.64, 0.459]]},
        {tipo: 'dibujo', puntos: [[0.88, 0.45], [0.84, 0.467], [0.78, 0.481], [0.78, 0.4798], [0.84, 0.4658], [0.88, 0.4488]]},
        {tipo: 'dibujo', puntos: [[-0.694, 0.416], [-0.767, 0.4195], [-0.85, 0.4185], [-0.923, 0.404], [-0.958, 0.385], [-0.944, 0.367], [-0.871, 0.355], [-0.78, 0.344], [-0.785, 0.36], [-0.767, 0.385], [-0.715, 0.412]]},
        {tipo: 'dibujo', puntos: [[-0.79, 0.362], [-0.84, 0.385], [-0.86, 0.407], [-0.86, 0.4058], [-0.84, 0.3838], [-0.79, 0.3608]]},
        // La cinta verde con sus orillas doradas.
        {tipo: 'dibujo', puntos: [[-0.955, 0.266], [-0.72, 0.2678], [-0.685, 0.27], [-0.664, 0.2745], [0.662, 0.2745], [0.685, 0.27], [0.73, 0.2668], [0.955, 0.266], [0.955, 0.178], [0.73, 0.177], [0.68, 0.173], [0.658, 0.1665], [-0.67, 0.167], [-0.69, 0.1755], [-0.955, 0.178]]},
        // Pucker manuscrito, calcado, y los labios.
        {tipo: 'dibujo', puntos: [[0.152, 0.2443], [0.112, 0.2458], [0.092, 0.2506], [0.092, 0.255], [0.13, 0.2576], [0.148, 0.2631], [0.126, 0.2631], [0.099, 0.2598], [0.066, 0.2533], [0.049, 0.2464], [0.04, 0.2482], [0.054, 0.2556], [0.049, 0.2567], [-0.021, 0.247], [-0.043, 0.2454], [-0.078, 0.2467], [-0.089, 0.2485], [-0.094, 0.253], [-0.127, 0.2479], [-0.159, 0.2458], [-0.168, 0.2479], [-0.159, 0.253], [-0.163, 0.2537], [-0.206, 0.2473], [-0.226, 0.2458], [-0.237, 0.2479], [-0.237, 0.2521], [-0.197, 0.2661], [-0.18, 0.2633], [-0.225, 0.25], [-0.22, 0.2478], [-0.161, 0.2564], [-0.128, 0.2643], [-0.114, 0.264], [-0.113, 0.263], [-0.15, 0.2506], [-0.144, 0.2484], [-0.11, 0.2525], [-0.057, 0.2628], [-0.02, 0.2655], [0.01, 0.2629], [0.008, 0.2604], [-0.005, 0.2577], [-0.018, 0.2574], [-0.001, 0.2624], [-0.012, 0.2643], [-0.02, 0.264], [-0.062, 0.2565], [-0.07, 0.2521], [-0.061, 0.2472], [-0.03, 0.2478], [0.034, 0.2565], [0.069, 0.2636], [0.108, 0.2793], [0.124, 0.283], [0.132, 0.2802], [0.128, 0.2767], [0.09, 0.2654], [0.08, 0.2601], [0.087, 0.259], [0.122, 0.264], [0.146, 0.2647], [0.164, 0.2636], [0.164, 0.2592], [0.15, 0.2567], [0.101, 0.2541], [0.131, 0.247], [0.148, 0.2455], [0.166, 0.2461]]},
        {tipo: 'dibujo', puntos: [[0.23, 0.2458], [0.197, 0.2467], [0.18, 0.2503], [0.186, 0.2565], [0.21, 0.2627], [0.234, 0.2652], [0.252, 0.2655], [0.27, 0.2639], [0.276, 0.2618], [0.26, 0.2576], [0.206, 0.2544], [0.2, 0.2491], [0.222, 0.2469], [0.253, 0.2491], [0.278, 0.253], [0.351, 0.2675], [0.37, 0.2675], [0.357, 0.2627], [0.374, 0.2601], [0.348, 0.2524], [0.345, 0.2494], [0.35, 0.2478], [0.36, 0.2481], [0.394, 0.2532], [0.37, 0.2479], [0.348, 0.2463], [0.33, 0.2482], [0.336, 0.2544], [0.355, 0.2604], [0.344, 0.2631], [0.266, 0.2493]]},
        {tipo: 'dibujo', puntos: [[-0.287, 0.2632], [-0.299, 0.2636], [-0.266, 0.2656], [-0.237, 0.269], [-0.214, 0.2755], [-0.216, 0.282], [-0.237, 0.2861], [-0.285, 0.2883], [-0.343, 0.2852], [-0.367, 0.2811], [-0.384, 0.2755], [-0.384, 0.267], [-0.398, 0.2695], [-0.4, 0.2764], [-0.386, 0.2823], [-0.364, 0.2856], [-0.315, 0.2889], [-0.272, 0.2892], [-0.236, 0.2877], [-0.212, 0.2852], [-0.196, 0.2823], [-0.19, 0.277], [-0.192, 0.2737], [-0.213, 0.2688], [-0.258, 0.2644]]},
        {tipo: 'dibujo', puntos: [[-0.34, 0.2461], [-0.357, 0.2515], [-0.349, 0.2616], [-0.288, 0.285], [-0.279, 0.2853], [-0.271, 0.2829], [-0.275, 0.2796], [-0.337, 0.2571]]},
        {tipo: 'dibujo', puntos: [[0.529, 0.2464], [0.486, 0.2478], [0.466, 0.2508], [0.428, 0.2633], [0.43, 0.2651], [0.449, 0.265], [0.494, 0.2687], [0.518, 0.2691], [0.573, 0.2637], [0.601, 0.2521]]},
        {tipo: 'dibujo', puntos: [[0.45, 0.263], [0.5, 0.257], [0.545, 0.256], [0.585, 0.252], [0.585, 0.2508], [0.545, 0.2548], [0.5, 0.2558], [0.45, 0.2618]]},
        // SOUR APPLE a su tamaño y su renglón entre dos rayas.
        {tipo: 'texto', y: [0.2055, 0.2345], ancho: 0.758, x: -0.005, renglones: [{g: 0.029, largo: 1, justo: true, palabras: [4, 5]}]},
        {tipo: 'texto', y: [0.1827, 0.1913], ancho: 0.594, renglones: [{g: 0.0085, largo: 1, palabras: [5, 1, 4, 8]}]},
        {tipo: 'dibujo', puntos: [[-0.73, 0.188], [-0.616, 0.188], [-0.616, 0.1868], [-0.73, 0.1868]]},
        {tipo: 'dibujo', puntos: [[0.61, 0.188], [0.735, 0.188], [0.735, 0.1868], [0.61, 0.1868]]},
        // La manzana de abajo con su hoja, y el sello chico.
        {tipo: 'dibujo', puntos: [[-0.215, 0.1665], [-0.13, 0.148], [-0.048, 0.134], [0.04, 0.1215], [0.725, 0.1215], [0.787, 0.135], [0.833, 0.155], [0.845, 0.1755], [0.73, 0.177], [0.68, 0.173], [0.658, 0.1665]]},
        {tipo: 'dibujo', puntos: [[-0.2, 0.1665], [-0.142, 0.155], [0.015, 0.15], [0.18, 0.149], [0.35, 0.152], [0.436, 0.158], [0.44, 0.1665]]},
        {tipo: 'dibujo', puntos: [[0.526, 0.123], [0.578, 0.135], [0.65, 0.139], [0.65, 0.1378], [0.578, 0.1338], [0.526, 0.1218]]},
        {tipo: 'dibujo', puntos: [[-0.852, 0.139], [-0.855, 0.1416], [-0.862, 0.1433], [-0.87, 0.1433], [-0.877, 0.1416], [-0.88, 0.139], [-0.877, 0.1364], [-0.87, 0.1347], [-0.862, 0.1347], [-0.855, 0.1364]]},
        {tipo: 'texto', y: [0.1363, 0.1408], ancho: 0.047, x: -0.798, renglones: [{g: 0.0045, largo: 1, palabras: [9]}]},
        // ONE LITER, en relieve en el vidrio.
        {tipo: 'texto', y: [0.018, 0.036], ancho: 0.496, x: -0.007, renglones: [{g: 0.018, largo: 1, palabras: [3, 5]}]},
        // El papel del cuello: los nombres, el corazón, los tres renglones y la firma.
        {tipo: 'dibujo', puntos: [[-1.15, 0.735], [1.15, 0.735], [1.15, 0.725], [-1.15, 0.725]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7322], [1.15, 0.7322], [1.15, 0.731], [-1.15, 0.731]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7505], [1.15, 0.7505], [1.15, 0.735], [-1.15, 0.735]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8495], [1.15, 0.8495], [1.15, 0.7505], [-1.15, 0.7505]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.896], [1.15, 0.896], [1.15, 0.8495], [-1.15, 0.8495]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.906], [1.15, 0.906], [1.15, 0.896], [-1.15, 0.896]]},
        {tipo: 'texto', y: [0.739, 0.747], ancho: 0.269, x: -0.731, renglones: [{g: 0.008, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.739, 0.747], ancho: 0.351, x: 0.226, renglones: [{g: 0.008, largo: 1, palabras: [2, 5]}]},
        {tipo: 'texto', y: [0.739, 0.747], ancho: 0.09, x: 0.91, renglones: [{g: 0.008, largo: 1, palabras: [3]}]},
        {tipo: 'sello', y: 0.743, x: -0.31, r: 0.0012, renglones: []},
        {tipo: 'sello', y: 0.743, x: 0.705, r: 0.0012, renglones: []},
        {tipo: 'dibujo', puntos: [[-0.031, 0.7621], [-0.043, 0.7627], [-0.019, 0.7675], [-0.022, 0.769], [-0.055, 0.7681], [-0.069, 0.7688], [-0.079, 0.7679], [-0.091, 0.7691], [-0.144, 0.7683], [-0.152, 0.7692], [-0.161, 0.7683], [-0.159, 0.7707], [-0.165, 0.7715], [-0.191, 0.7681], [-0.193, 0.7693], [-0.182, 0.7707], [-0.187, 0.7717], [-0.224, 0.7673], [-0.238, 0.7625], [-0.241, 0.7636], [-0.231, 0.7678], [-0.208, 0.7725], [-0.199, 0.7738], [-0.187, 0.7724], [-0.173, 0.773], [-0.144, 0.7805], [-0.13, 0.7824], [-0.125, 0.7808], [-0.158, 0.7734], [-0.152, 0.7707], [-0.136, 0.7725], [-0.124, 0.7713], [-0.112, 0.7738], [-0.104, 0.7728], [-0.094, 0.7738], [-0.085, 0.7727], [-0.057, 0.7762], [0.02, 0.7818], [0.027, 0.7817], [0.016, 0.7801], [-0.066, 0.7737], [-0.077, 0.7703], [-0.071, 0.77], [-0.055, 0.7723], [-0.049, 0.7701], [-0.026, 0.7712], [-0.008, 0.7704], [0.022, 0.773], [0.031, 0.7718], [0.045, 0.7729], [0.053, 0.7719], [0.061, 0.7726], [0.069, 0.7719], [0.081, 0.7738], [0.087, 0.7737], [0.092, 0.7713], [0.111, 0.7743], [0.11, 0.7775], [0.128, 0.7746], [0.119, 0.7728], [0.124, 0.7715], [0.136, 0.7727], [0.15, 0.7716], [0.163, 0.7724], [0.171, 0.7712], [0.185, 0.7715], [0.203, 0.7704], [0.218, 0.7726], [0.226, 0.7722], [0.193, 0.7682], [0.183, 0.7702], [0.171, 0.7698], [0.161, 0.7709], [0.15, 0.7689], [0.138, 0.77], [0.124, 0.7695], [0.114, 0.7706], [0.087, 0.7689], [0.061, 0.7689], [0.047, 0.7713], [0.041, 0.7692], [0.007, 0.769], [-0.001, 0.7663], [-0.024, 0.7641]]},
        {tipo: 'dibujo', puntos: [[-0.185, 0.7784], [-0.191, 0.7784], [-0.191, 0.7799], [-0.178, 0.7811], [-0.17, 0.7841], [-0.157, 0.7856], [-0.157, 0.7838]]},
        {tipo: 'dibujo', puntos: [[-0.258, 0.7558], [-0.264, 0.7562], [-0.264, 0.758], [-0.246, 0.7609], [-0.247, 0.758]]},
        {tipo: 'dibujo', puntos: [[0.126, 0.7775], [0.116, 0.7805], [0.124, 0.7821], [0.132, 0.7821], [0.137, 0.7805]]},
        {tipo: 'dibujo', puntos: [[-0.02, 0.772], [0.03, 0.779], [0.137, 0.7855], [0.254, 0.788], [0.254, 0.7868], [0.137, 0.7843], [0.03, 0.7778], [-0.02, 0.7708]]},
        {tipo: 'texto', y: [0.7968, 0.8053], ancho: 0.374, renglones: [{g: 0.0085, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.8103, 0.8187], ancho: 0.772, renglones: [{g: 0.0085, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.8243, 0.8327], ancho: 0.707, x: 0.007, renglones: [{g: 0.0085, largo: 1, palabras: [3, 5]}]},
        {tipo: 'texto', y: [0.8818, 0.8902], ancho: 0.682, x: -0.009, renglones: [{g: 0.0085, largo: 1, palabras: [2, 6]}]},
        {tipo: 'texto', y: [0.8702, 0.8798], ancho: 0.748, x: -0.015, renglones: [{g: 0.0095, largo: 1, palabras: [4, 5]}]},
        {tipo: 'texto', y: [0.86, 0.867], ancho: 0.9, x: 0.046, renglones: [{g: 0.007, largo: 1, palabras: [9, 7]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8925], [1.15, 0.8925], [1.15, 0.8913], [-1.15, 0.8913]]},
        {tipo: 'dibujo', puntos: [[0, 0.8425], [0.035, 0.8488], [0.06, 0.8527], [0.064, 0.8557], [0.054, 0.8582], [0.038, 0.859], [0.019, 0.8585], [0, 0.8567], [-0.019, 0.8585], [-0.038, 0.859], [-0.054, 0.8582], [-0.064, 0.8557], [-0.06, 0.8527], [-0.035, 0.8488]]},
        {tipo: 'dibujo', puntos: [[-0.02, 0.8484], [0.019, 0.8537], [0.008, 0.855], [0.013, 0.856], [0.024, 0.8545], [0.032, 0.8557], [0.037, 0.8544], [0.029, 0.8532], [0.033, 0.8516], [0.027, 0.8511], [0.023, 0.8527], [-0.015, 0.8475]]},
        {tipo: 'dibujo', puntos: [[-0.037, 0.8544], [-0.035, 0.8511], [-0.026, 0.8484], [-0.008, 0.8468], [0.012, 0.8478], [0.012, 0.8466], [-0.008, 0.8456], [-0.026, 0.8472], [-0.035, 0.8499], [-0.037, 0.8532]]},
        // La tapa negra con su aro de seguridad, y el aro del vidrio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.928], [-1.15, 0.928]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9545], [1.15, 0.9545], [1.15, 0.9533], [-1.15, 0.9533]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.945], [1.15, 0.945], [1.15, 0.9438], [-1.15, 0.9438]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.921], [1.15, 0.921], [1.15, 0.9198], [-1.15, 0.9198]]}
      ],
    },
    dekuyper_watermelon: {
      name: "DeKuyper Watermelon Pucker", asp: 3.055, yFull: 0.775, pourable: true,
      // La de DeKuyper Watermelon Pucker de 750 (tanda 19): el código de barras de
      // Crown es el de la botella de 750, que es otra que la de litro. El líquido llega
      // bajo el papel del cuello: yFull, el 95 % del volumen.
      p: [[0,0.3608], [0.0027,0.7299], [0.0067,0.8529], [0.0161,0.9103], [0.047,0.9779], [0.0698,1], [0.1342,0.9882], [0.4309,0.9999], [0.4497,0.971], [0.4685,0.9072], [0.4805,0.8342], [0.5114,0.5702], [0.5356,0.47], [0.557,0.4234], [0.898,0.3448], [0.9678,0.344], [0.9879,0.3331], [1,0.2697]],
      // Las marcas (tanda 19, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta, que da la vuelta, y su franja negra con las dos rayas.
        {tipo: 'dibujo', puntos: [[-1.15, 0.38], [1.15, 0.38], [1.15, 0.1245], [0.5, 0.121], [0, 0.12], [-0.5, 0.121], [-1.15, 0.1245]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.309], [1.15, 0.309], [1.15, 0.3078], [-1.15, 0.3078]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.3745], [1.15, 0.3745], [1.15, 0.3733], [-1.15, 0.3733]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.3135], [1.15, 0.3135], [1.15, 0.3123], [-1.15, 0.3123]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.374], [-0.62, 0.374], [-0.62, 0.3135], [-1.15, 0.3135]]},
        {tipo: 'dibujo', puntos: [[-0.803, 0.3285], [-0.748, 0.3403], [-0.71, 0.3477], [-0.703, 0.3533], [-0.718, 0.3579], [-0.743, 0.3595], [-0.773, 0.3586], [-0.803, 0.3552], [-0.833, 0.3586], [-0.863, 0.3595], [-0.888, 0.3579], [-0.903, 0.3533], [-0.896, 0.3477], [-0.858, 0.3403]]},
        {tipo: 'dibujo', puntos: [[-0.835, 0.3397], [-0.773, 0.3496], [-0.791, 0.3521], [-0.783, 0.3539], [-0.765, 0.3511], [-0.753, 0.3533], [-0.745, 0.3508], [-0.757, 0.3487], [-0.751, 0.3456], [-0.761, 0.3446], [-0.767, 0.3477], [-0.827, 0.3378]]},
        {tipo: 'dibujo', puntos: [[-0.861, 0.3508], [-0.858, 0.3446], [-0.843, 0.3397], [-0.815, 0.3366], [-0.785, 0.3384], [-0.785, 0.3372], [-0.815, 0.3354], [-0.843, 0.3385], [-0.858, 0.3434], [-0.861, 0.3496]]},
        // DE KUYPER, con su K grande, y SINCE 1695.
        {tipo: 'texto', y: [0.338, 0.3584], ancho: 0.146, x: -0.42, renglones: [{g: 0.0205, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.338, 0.362], ancho: 0.084, x: -0.129, renglones: [{g: 0.024, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.338, 0.3584], ancho: 0.379, x: 0.344, renglones: [{g: 0.0205, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'sello', y: 0.356, x: 0.745, r: 0.0022, renglones: []},
        {tipo: 'texto', y: [0.327, 0.335], ancho: 0.179, x: -0.383, renglones: [{g: 0.008, largo: 1, palabras: [5, 4]}]},
        // La sandía con sus rayas, la rebanada con sus semillas y las hojas.
        {tipo: 'dibujo', puntos: [[-0.035, 0.2365], [0.02, 0.255], [0.043, 0.278], [0.03, 0.298], [0.012, 0.31], [0.106, 0.3105], [0.236, 0.306], [0.344, 0.296], [0.43, 0.284], [0.484, 0.27], [0.489, 0.255], [0.463, 0.243], [0.44, 0.2365]]},
        {tipo: 'dibujo', puntos: [[0.05, 0.31], [0.2, 0.285], [0.398, 0.25], [0.398, 0.2488], [0.2, 0.2838], [0.05, 0.3088]]},
        {tipo: 'dibujo', puntos: [[0.035, 0.285], [0.2, 0.263], [0.398, 0.25], [0.398, 0.2488], [0.2, 0.2618], [0.035, 0.2838]]},
        {tipo: 'dibujo', puntos: [[0.15, 0.309], [0.3, 0.288], [0.398, 0.25], [0.398, 0.2488], [0.3, 0.2868], [0.15, 0.3078]]},
        {tipo: 'dibujo', puntos: [[0.28, 0.303], [0.42, 0.278], [0.398, 0.25], [0.398, 0.2488], [0.42, 0.2768], [0.28, 0.3018]]},
        {tipo: 'dibujo', puntos: [[-0.035, 0.317], [0, 0.312], [0.03, 0.298], [0.043, 0.278], [0.026, 0.258], [-0.035, 0.2365], [-0.536, 0.2365], [-0.597, 0.242], [-0.5, 0.258], [-0.283, 0.288], [-0.09, 0.311]]},
        {tipo: 'dibujo', puntos: [[-0.067, 0.3125], [-0.006, 0.3], [0.002, 0.28], [-0.013, 0.262], [-0.078, 0.2365], [-0.078, 0.2353], [-0.013, 0.2608], [0.002, 0.2788], [-0.006, 0.2988], [-0.067, 0.3113]]},
        {tipo: 'dibujo', puntos: [[-0.271, 0.269], [-0.275, 0.2708], [-0.283, 0.2716], [-0.291, 0.2708], [-0.295, 0.269], [-0.291, 0.2672], [-0.283, 0.2664], [-0.275, 0.2672]]},
        {tipo: 'dibujo', puntos: [[-0.163, 0.268], [-0.167, 0.2698], [-0.175, 0.2706], [-0.183, 0.2698], [-0.187, 0.268], [-0.183, 0.2662], [-0.175, 0.2654], [-0.167, 0.2662]]},
        {tipo: 'dibujo', puntos: [[-0.198, 0.284], [-0.202, 0.2858], [-0.21, 0.2866], [-0.218, 0.2858], [-0.222, 0.284], [-0.218, 0.2822], [-0.21, 0.2814], [-0.202, 0.2822]]},
        {tipo: 'dibujo', puntos: [[-0.098, 0.255], [-0.102, 0.2568], [-0.11, 0.2576], [-0.118, 0.2568], [-0.122, 0.255], [-0.118, 0.2532], [-0.11, 0.2524], [-0.102, 0.2532]]},
        {tipo: 'dibujo', puntos: [[-0.303, 0.25], [-0.307, 0.2518], [-0.315, 0.2526], [-0.323, 0.2518], [-0.327, 0.25], [-0.323, 0.2482], [-0.315, 0.2474], [-0.307, 0.2482]]},
        {tipo: 'dibujo', puntos: [[-0.423, 0.2465], [-0.427, 0.2483], [-0.435, 0.2491], [-0.443, 0.2483], [-0.447, 0.2465], [-0.443, 0.2447], [-0.435, 0.2439], [-0.427, 0.2447]]},
        {tipo: 'dibujo', puntos: [[-0.003, 0.2705], [-0.007, 0.2723], [-0.015, 0.2731], [-0.023, 0.2723], [-0.027, 0.2705], [-0.023, 0.2687], [-0.015, 0.2679], [-0.007, 0.2687]]},
        {tipo: 'dibujo', puntos: [[-0.74, 0.236], [-0.715, 0.247], [-0.71, 0.2555], [-0.66, 0.257], [-0.615, 0.255], [-0.6, 0.246], [-0.615, 0.2365], [-0.65, 0.229], [-0.71, 0.229]]},
        {tipo: 'dibujo', puntos: [[-0.597, 0.2435], [-0.575, 0.2545], [-0.545, 0.2535]]},
        {tipo: 'dibujo', puntos: [[0.489, 0.2605], [0.527, 0.2605], [0.55, 0.25], [0.58, 0.25], [0.6, 0.2385], [0.463, 0.2365]]},
        {tipo: 'dibujo', puntos: [[0.603, 0.237], [0.668, 0.2385], [0.705, 0.2295], [0.647, 0.2285]]},
        // La cinta rosada con sus orillas doradas.
        {tipo: 'dibujo', puntos: [[-1.15, 0.2285], [-0.715, 0.2278], [-0.655, 0.229], [-0.63, 0.2365], [0.603, 0.2365], [0.614, 0.2295], [0.69, 0.2275], [1.15, 0.2285], [1.15, 0.1655], [0.687, 0.1655], [0.644, 0.163], [0.618, 0.155], [-0.626, 0.155], [-0.66, 0.1635], [-1.15, 0.164]]},
        // Pucker manuscrito y los labios.
        {tipo: 'dibujo', puntos: [[0.107, 0.2125], [0.077, 0.2137], [0.062, 0.2176], [0.062, 0.2211], [0.09, 0.2232], [0.104, 0.2276], [0.088, 0.2276], [0.068, 0.2249], [0.043, 0.2197], [0.031, 0.2142], [0.024, 0.2156], [0.034, 0.2216], [0.031, 0.2224], [-0.021, 0.2147], [-0.037, 0.2134], [-0.063, 0.2144], [-0.071, 0.2159], [-0.075, 0.2195], [-0.099, 0.2154], [-0.122, 0.2137], [-0.129, 0.2154], [-0.122, 0.2195], [-0.125, 0.22], [-0.157, 0.2149], [-0.172, 0.2137], [-0.18, 0.2154], [-0.18, 0.2188], [-0.15, 0.23], [-0.138, 0.2277], [-0.171, 0.2171], [-0.167, 0.2153], [-0.124, 0.2222], [-0.1, 0.2285], [-0.089, 0.2283], [-0.089, 0.2275], [-0.116, 0.2176], [-0.111, 0.2158], [-0.086, 0.2191], [-0.047, 0.2273], [-0.02, 0.2295], [0.002, 0.2274], [0.001, 0.2254], [-0.009, 0.2232], [-0.019, 0.223], [-0.006, 0.227], [-0.014, 0.2285], [-0.02, 0.2283], [-0.051, 0.2223], [-0.057, 0.2188], [-0.05, 0.2148], [-0.027, 0.2153], [0.02, 0.2223], [0.046, 0.228], [0.074, 0.2406], [0.086, 0.2435], [0.092, 0.2413], [0.089, 0.2385], [0.061, 0.2294], [0.054, 0.2252], [0.059, 0.2243], [0.085, 0.2283], [0.102, 0.2289], [0.116, 0.228], [0.116, 0.2244], [0.105, 0.2224], [0.069, 0.2204], [0.091, 0.2147], [0.104, 0.2135], [0.117, 0.2139]]},
        {tipo: 'dibujo', puntos: [[0.164, 0.2137], [0.14, 0.2144], [0.127, 0.2173], [0.132, 0.2223], [0.149, 0.2273], [0.167, 0.2293], [0.18, 0.2295], [0.194, 0.2282], [0.198, 0.2265], [0.186, 0.2232], [0.146, 0.2206], [0.142, 0.2163], [0.158, 0.2146], [0.181, 0.2163], [0.2, 0.2195], [0.253, 0.2311], [0.267, 0.2311], [0.258, 0.2273], [0.27, 0.2252], [0.251, 0.219], [0.249, 0.2166], [0.253, 0.2153], [0.26, 0.2155], [0.285, 0.2196], [0.267, 0.2154], [0.251, 0.2141], [0.238, 0.2156], [0.242, 0.2206], [0.256, 0.2254], [0.248, 0.2276], [0.191, 0.2165]]},
        {tipo: 'dibujo', puntos: [[-0.217, 0.2277], [-0.226, 0.228], [-0.201, 0.2296], [-0.18, 0.2323], [-0.163, 0.2375], [-0.164, 0.2427], [-0.18, 0.246], [-0.215, 0.2478], [-0.258, 0.2453], [-0.276, 0.242], [-0.288, 0.2375], [-0.288, 0.2307], [-0.299, 0.2327], [-0.3, 0.2382], [-0.29, 0.243], [-0.273, 0.2456], [-0.237, 0.2483], [-0.206, 0.2485], [-0.179, 0.2473], [-0.161, 0.2453], [-0.15, 0.243], [-0.145, 0.2387], [-0.147, 0.2361], [-0.162, 0.2321], [-0.195, 0.2286]]},
        {tipo: 'dibujo', puntos: [[-0.256, 0.2139], [-0.268, 0.2183], [-0.262, 0.2264], [-0.217, 0.2451], [-0.211, 0.2454], [-0.205, 0.2434], [-0.208, 0.2408], [-0.254, 0.2228]]},
        {tipo: 'dibujo', puntos: [[0.392, 0.2147], [0.365, 0.2153], [0.343, 0.2185], [0.319, 0.2285], [0.381, 0.232], [0.427, 0.2282], [0.452, 0.2191]]},
        {tipo: 'dibujo', puntos: [[0.32, 0.224], [0.37, 0.2215], [0.41, 0.221], [0.45, 0.2185], [0.45, 0.2173], [0.41, 0.2198], [0.37, 0.2203], [0.32, 0.2228]]},
        // WATERMELON a su tamaño y su renglón entre dos rayas.
        {tipo: 'texto', y: [0.1867, 0.2053], ancho: 0.615, x: -0.006, renglones: [{g: 0.0185, largo: 1, justo: true, palabras: [10]}]},
        {tipo: 'texto', y: [0.1678, 0.1753], ancho: 0.428, renglones: [{g: 0.0075, largo: 1, palabras: [5, 1, 4, 8]}]},
        {tipo: 'dibujo', puntos: [[-0.58, 0.172], [-0.459, 0.172], [-0.459, 0.1708], [-0.58, 0.1708]]},
        {tipo: 'dibujo', puntos: [[0.45, 0.172], [0.565, 0.172], [0.565, 0.1708], [0.45, 0.1708]]},
        // La sandía de abajo y el sello chico.
        {tipo: 'dibujo', puntos: [[-0.264, 0.155], [-0.248, 0.137], [-0.209, 0.1205], [0.467, 0.1205], [0.53, 0.137], [0.553, 0.155]]},
        {tipo: 'dibujo', puntos: [[-0.2, 0.15], [0.05, 0.144], [0.25, 0.153], [0.25, 0.1518], [0.05, 0.1428], [-0.2, 0.1488]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.128], [0.1, 0.133], [0.33, 0.153], [0.33, 0.1518], [0.1, 0.1318], [-0.17, 0.1268]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.1215], [0.36, 0.137], [0.38, 0.154], [0.38, 0.1528], [0.36, 0.1358], [0.2, 0.1203]]},
        {tipo: 'dibujo', puntos: [[0.37, 0.1215], [0.46, 0.137], [0.44, 0.154], [0.44, 0.1528], [0.46, 0.1358], [0.37, 0.1203]]},
        {tipo: 'dibujo', puntos: [[-0.878, 0.138], [-0.883, 0.1404], [-0.895, 0.1418], [-0.909, 0.1418], [-0.921, 0.1404], [-0.926, 0.138], [-0.921, 0.1356], [-0.909, 0.1342], [-0.895, 0.1342], [-0.883, 0.1356]]},
        {tipo: 'texto', y: [0.1353, 0.1398], ancho: 0.078, x: -0.786, renglones: [{g: 0.0045, largo: 1, palabras: [9]}]},
        // 750 ml, en relieve en el vidrio.
        {tipo: 'texto', y: [0.02, 0.042], ancho: 0.156, x: -0.177, renglones: [{g: 0.022, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.02, 0.042], ancho: 0.108, x: 0.189, renglones: [{g: 0.022, largo: 1, palabras: [2]}]},
        // El papel del cuello: los nombres, el corazón, los tres renglones y la firma.
        {tipo: 'dibujo', puntos: [[-1.15, 0.599], [1.15, 0.599], [1.15, 0.577], [-1.15, 0.577]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.5875], [1.15, 0.5875], [1.15, 0.5863], [-1.15, 0.5863]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.6165], [1.15, 0.6165], [1.15, 0.599], [-1.15, 0.599]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.782], [1.15, 0.782], [1.15, 0.6165], [-1.15, 0.6165]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.866], [1.15, 0.866], [1.15, 0.782], [-1.15, 0.782]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8935], [1.15, 0.8935], [1.15, 0.866], [-1.15, 0.866]]},
        {tipo: 'texto', y: [0.603, 0.612], ancho: 0.282, x: -0.729, renglones: [{g: 0.009, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.603, 0.612], ancho: 0.319, x: 0.205, renglones: [{g: 0.009, largo: 1, palabras: [2, 5]}]},
        {tipo: 'texto', y: [0.603, 0.612], ancho: 0.108, x: 0.908, renglones: [{g: 0.009, largo: 1, palabras: [4]}]},
        {tipo: 'sello', y: 0.6075, x: -0.292, r: 0.0016, renglones: []},
        {tipo: 'sello', y: 0.6075, x: 0.686, r: 0.0016, renglones: []},
        {tipo: 'dibujo', puntos: [[-0.045, 0.6351], [-0.057, 0.6351], [-0.06, 0.6362], [-0.022, 0.6443], [-0.025, 0.6457], [-0.08, 0.6448], [-0.098, 0.6461], [-0.113, 0.6445], [-0.139, 0.6471], [-0.164, 0.6464], [-0.172, 0.6452], [-0.189, 0.6465], [-0.203, 0.6452], [-0.215, 0.647], [-0.23, 0.6455], [-0.234, 0.647], [-0.212, 0.6487], [-0.199, 0.6518], [-0.178, 0.6492], [-0.164, 0.6539], [-0.15, 0.6519], [-0.131, 0.6538], [-0.123, 0.6517], [-0.064, 0.6592], [0.066, 0.6686], [0.187, 0.6739], [0.263, 0.6755], [0.258, 0.6744], [0.121, 0.6699], [0.023, 0.6642], [-0.084, 0.6548], [-0.105, 0.6517], [-0.112, 0.6483], [-0.103, 0.6472], [-0.076, 0.652], [-0.073, 0.6503], [-0.081, 0.648], [-0.076, 0.6469], [-0.051, 0.6498], [-0.045, 0.6473], [-0.025, 0.6505], [-0.025, 0.648], [-0.018, 0.647], [0.006, 0.6504], [0.016, 0.6495], [0.037, 0.6528], [0.051, 0.6505], [0.068, 0.6528], [0.075, 0.6517], [0.063, 0.6493], [0.068, 0.648], [0.091, 0.6523], [0.101, 0.652], [0.101, 0.65], [0.092, 0.6487], [0.098, 0.6473], [0.115, 0.6503], [0.116, 0.6534], [0.123, 0.6542], [0.132, 0.6537], [0.129, 0.6517], [0.137, 0.6493], [0.163, 0.6547], [0.159, 0.6611], [0.168, 0.6644], [0.191, 0.6674], [0.199, 0.6668], [0.199, 0.6644], [0.177, 0.6574], [0.193, 0.6547], [0.176, 0.652], [0.176, 0.6507], [0.182, 0.6499], [0.203, 0.6525], [0.213, 0.6509], [0.232, 0.6518], [0.252, 0.6496], [0.269, 0.651], [0.281, 0.6486], [0.311, 0.653], [0.32, 0.6531], [0.281, 0.6459], [0.269, 0.6456], [0.26, 0.6486], [0.242, 0.6473], [0.236, 0.6493], [0.213, 0.6458], [0.203, 0.6483], [0.189, 0.6468], [0.17, 0.6484], [0.156, 0.6476], [0.148, 0.6481], [0.133, 0.6459], [0.107, 0.6468], [0.092, 0.6455], [0.08, 0.6474], [0.066, 0.6461], [0.027, 0.6471], [-0.006, 0.6395], [-0.016, 0.6386], [0.002, 0.6446], [-0.002, 0.6453], [-0.011, 0.644]]},
        {tipo: 'dibujo', puntos: [[-0.326, 0.6221], [-0.358, 0.6225], [-0.354, 0.6332], [-0.343, 0.6366], [-0.346, 0.6377], [-0.357, 0.6378], [-0.357, 0.6389], [-0.351, 0.6404], [-0.338, 0.6399], [-0.327, 0.6426], [-0.332, 0.6436], [-0.355, 0.643], [-0.355, 0.645], [-0.346, 0.6466], [-0.353, 0.65], [-0.332, 0.6534], [-0.353, 0.654], [-0.353, 0.6554], [-0.344, 0.6565], [-0.319, 0.6564], [-0.329, 0.653], [-0.322, 0.649], [-0.34, 0.647], [-0.326, 0.6446], [-0.286, 0.6534], [-0.266, 0.6611], [-0.279, 0.6671], [-0.292, 0.6648], [-0.297, 0.6611], [-0.308, 0.6607], [-0.311, 0.6628], [-0.302, 0.6661], [-0.282, 0.6698], [-0.273, 0.67], [-0.267, 0.6651], [-0.256, 0.6647], [-0.232, 0.6718], [-0.223, 0.6726], [-0.221, 0.6718], [-0.251, 0.6641], [-0.273, 0.655], [-0.258, 0.6515], [-0.246, 0.6518], [-0.224, 0.6584], [-0.212, 0.6587], [-0.216, 0.6611], [-0.198, 0.6661], [-0.185, 0.6676], [-0.178, 0.6661], [-0.201, 0.6628], [-0.197, 0.6618], [-0.191, 0.6628], [-0.188, 0.6621], [-0.232, 0.6534], [-0.219, 0.6523], [-0.221, 0.6505], [-0.238, 0.6508], [-0.283, 0.6408], [-0.289, 0.6405], [-0.299, 0.642], [-0.306, 0.6413], [-0.323, 0.6305], [-0.339, 0.6252], [-0.33, 0.6235], [-0.322, 0.6245], [-0.317, 0.6238]]},
        {tipo: 'texto', y: [0.6937, 0.7033], ancho: 0.388, renglones: [{g: 0.0095, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.7172, 0.7268], ancho: 0.786, renglones: [{g: 0.0095, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.7412, 0.7508], ancho: 0.731, x: -0.007, renglones: [{g: 0.0095, largo: 1, palabras: [3, 5]}]},
        {tipo: 'dibujo', puntos: [[0, 0.767], [0.061, 0.7795], [0.102, 0.7875], [0.11, 0.7934], [0.093, 0.7984], [0.066, 0.8], [0.033, 0.799], [0, 0.7954], [-0.033, 0.799], [-0.066, 0.8], [-0.093, 0.7984], [-0.11, 0.7934], [-0.102, 0.7875], [-0.061, 0.7795]]},
        {tipo: 'dibujo', puntos: [[-0.035, 0.7789], [0.033, 0.7894], [0.013, 0.7921], [0.022, 0.7941], [0.042, 0.7911], [0.055, 0.7934], [0.064, 0.7908], [0.051, 0.7884], [0.057, 0.7852], [0.046, 0.7842], [0.04, 0.7875], [-0.026, 0.7769]]},
        {tipo: 'dibujo', puntos: [[-0.064, 0.7908], [-0.061, 0.7842], [-0.044, 0.7789], [-0.013, 0.7756], [0.02, 0.7776], [0.02, 0.7764], [-0.013, 0.7744], [-0.044, 0.7777], [-0.061, 0.783], [-0.064, 0.7896]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.863], [1.15, 0.863], [1.15, 0.8618], [-1.15, 0.8618]]},
        {tipo: 'texto', y: [0.8085, 0.8155], ancho: 0.88, x: -0.014, renglones: [{g: 0.007, largo: 1, palabras: [9, 7]}]},
        {tipo: 'texto', y: [0.8223, 0.8367], ancho: 0.99, x: -0.007, renglones: [{g: 0.0145, largo: 1, justo: true, palabras: [10]}]},
        {tipo: 'texto', y: [0.8458, 0.8542], ancho: 0.643, x: -0.023, renglones: [{g: 0.0085, largo: 1, palabras: [2, 6]}]},
        // La tapa negra con su aro de seguridad, y el aro del vidrio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.924], [-1.15, 0.924]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.953], [1.15, 0.953], [1.15, 0.9518], [-1.15, 0.9518]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.94], [1.15, 0.94], [1.15, 0.9388], [-1.15, 0.9388]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.914], [1.15, 0.914], [1.15, 0.9128], [-1.15, 0.9128]]}
      ],
    },
    mr_boston_cacao: {
      name: "Mr. Boston Creme de Cacao 1 L", asp: 3.544, yFull: 0.755, pourable: true,
      // La de Mr. Boston Creme de Cacao de 1 L (tanda 19): la oscura y la blanca
      // llevan el mismo vidrio y la misma etiqueta. El líquido llega bajo el papel del
      // cuello: yFull, el 95 % del volumen.
      p: [[0,0.1382], [0.0047,0.5419], [0.0125,0.8073], [0.0187,0.8791], [0.0281,0.9344], [0.0406,0.9762], [0.0562,0.9999], [0.0811,1], [0.0983,0.9603], [0.1076,0.9566], [0.5055,0.9787], [0.5835,0.9987], [0.6069,0.9629], [0.6396,0.8531], [0.6615,0.7238], [0.6864,0.5146], [0.7051,0.4407], [0.9142,0.3355], [0.9345,0.3647], [0.9828,0.3579], [0.9922,0.3272], [1,0.2179]],
      // Las marcas (tanda 19, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta en arco con su filete, y los dos escalones de cada lado.
        {tipo: 'dibujo', puntos: [[-0.768, 0.41], [-0.736, 0.43], [-0.683, 0.46], [-0.6, 0.485], [-0.47, 0.503], [-0.3, 0.5135], [0, 0.518], [0.296, 0.5135], [0.477, 0.503], [0.604, 0.487], [0.7, 0.462], [0.764, 0.43], [0.79, 0.41], [0.785, 0.0925], [0.5, 0.085], [0, 0.0805], [-0.5, 0.085], [-0.783, 0.0925]]},
        {tipo: 'dibujo', puntos: [[-0.74, 0.405], [-0.7, 0.434], [-0.64, 0.459], [-0.55, 0.482], [-0.42, 0.4975], [-0.25, 0.508], [0, 0.5115], [0.25, 0.508], [0.43, 0.4975], [0.56, 0.482], [0.65, 0.459], [0.715, 0.434], [0.755, 0.405], [0.745, 0.099], [0.45, 0.092], [0, 0.0885], [-0.45, 0.092], [-0.745, 0.099]]},
        {tipo: 'dibujo', puntos: [[-0.775, 0.405], [-0.83, 0.395], [-0.87, 0.378], [-0.875, 0.0955], [-0.783, 0.0925]]},
        {tipo: 'dibujo', puntos: [[-0.875, 0.352], [-0.917, 0.34], [-0.935, 0.32], [-0.935, 0.0985], [-0.875, 0.0955]]},
        {tipo: 'dibujo', puntos: [[0.79, 0.405], [0.87, 0.39], [0.902, 0.375], [0.89, 0.0955], [0.785, 0.0925]]},
        {tipo: 'dibujo', puntos: [[0.902, 0.352], [0.945, 0.335], [0.96, 0.31], [0.935, 0.0985], [0.89, 0.0955]]},
        // Mr. Boston: el sombrero, el pelo y el perfil; ESTD 1933.
        {tipo: 'dibujo', puntos: [[-0.003, 0.4215], [-0.012, 0.422], [-0.025, 0.4276], [-0.066, 0.4257], [-0.097, 0.4282], [-0.106, 0.4306], [-0.099, 0.4333], [-0.12, 0.4368], [-0.124, 0.4411], [-0.156, 0.4438], [-0.124, 0.4512], [-0.124, 0.4536], [-0.138, 0.4572], [-0.174, 0.4569], [-0.206, 0.4583], [-0.216, 0.461], [-0.211, 0.4633], [-0.202, 0.4634], [-0.185, 0.4609], [-0.16, 0.4617], [-0.033, 0.4724], [0.05, 0.4752], [0.155, 0.4744], [0.221, 0.4709], [0.252, 0.4661], [0.255, 0.4618], [0.232, 0.4561], [0.179, 0.4516], [0.171, 0.4426], [0.129, 0.4473], [0.131, 0.4536], [0.108, 0.4564], [0.087, 0.4551], [0.078, 0.4516], [0.054, 0.4485], [0.039, 0.4485], [0.045, 0.4536], [0.005, 0.4579], [0.023, 0.4606], [0.017, 0.4619], [-0.055, 0.4616], [-0.111, 0.4587], [-0.116, 0.4563], [-0.104, 0.4516], [-0.133, 0.4446], [-0.102, 0.4442], [-0.112, 0.4407], [-0.105, 0.439], [-0.086, 0.4401], [-0.068, 0.4395], [-0.072, 0.4379], [-0.091, 0.4381], [-0.098, 0.4368], [-0.077, 0.4345], [-0.09, 0.4314], [-0.081, 0.4294], [-0.058, 0.4288], [-0.022, 0.4308], [-0.008, 0.43], [0.001, 0.4251]]},
        {tipo: 'dibujo', puntos: [[-0.124, 0.4702], [-0.133, 0.4704], [-0.143, 0.477], [-0.173, 0.4844], [-0.159, 0.4871], [-0.108, 0.4915], [-0.047, 0.4943], [0.069, 0.4959], [0.147, 0.4943], [0.183, 0.4902], [0.173, 0.4852], [0.171, 0.4761], [0.111, 0.478], [-0.006, 0.4776], [-0.088, 0.4744]]},
        {tipo: 'dibujo', puntos: [[-0.08, 0.4539], [-0.097, 0.4548], [-0.097, 0.4568], [-0.044, 0.4577], [-0.027, 0.4563], [-0.028, 0.4547], [-0.055, 0.4553]]},
        {tipo: 'texto', y: [0.4313, 0.4397], ancho: 0.095, x: -0.328, renglones: [{g: 0.0085, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.4298, 0.4382], ancho: 0.093, x: 0.344, renglones: [{g: 0.0085, largo: 1, palabras: [4]}]},
        // MR. BOSTON: la M grande, la R chica y BOSTON; sus dos renglones.
        {tipo: 'texto', y: [0.382, 0.418], ancho: 0.094, x: -0.602, renglones: [{g: 0.036, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3821, 0.4035], ancho: 0.067, x: -0.398, renglones: [{g: 0.0215, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3795, 0.4165], ancho: 0.502, x: 0.201, renglones: [{g: 0.037, largo: 1, justo: true, palabras: [6]}]},
        {tipo: 'texto', y: [0.3645, 0.3725], ancho: 0.425, x: 0.014, renglones: [{g: 0.008, largo: 1, palabras: [6, 10]}]},
        {tipo: 'texto', y: [0.3515, 0.3595], ancho: 0.249, x: 0.014, renglones: [{g: 0.008, largo: 1, palabras: [6, 2]}]},
        // El medallón: el rombo con sus arcos y volutas, la caja y sus rayos.
        {tipo: 'dibujo', puntos: [[0, 0.3325], [0.36, 0.2825], [0.36, 0.2813], [0, 0.3313]]},
        {tipo: 'dibujo', puntos: [[0, 0.3225], [0.288, 0.2825], [0.288, 0.2813], [0, 0.3213]]},
        {tipo: 'dibujo', puntos: [[0.196, 0.3145], [0.309, 0.305], [0.433, 0.292], [0.489, 0.2825], [0.489, 0.2813], [0.433, 0.2908], [0.309, 0.3038], [0.196, 0.3133]]},
        {tipo: 'dibujo', puntos: [[0.206, 0.308], [0.34, 0.298], [0.443, 0.2825], [0.443, 0.2813], [0.34, 0.2968], [0.206, 0.3068]]},
        {tipo: 'dibujo', puntos: [[0, 0.3155], [0.057, 0.308], [0.052, 0.3], [0.103, 0.292], [0.103, 0.2825], [0.103, 0.2813], [0.103, 0.2908], [0.052, 0.2988], [0.057, 0.3068], [0, 0.3143]]},
        {tipo: 'dibujo', puntos: [[0.124, 0.2825], [0.144, 0.295], [0.201, 0.299], [0.242, 0.294], [0.216, 0.288], [0.17, 0.2865], [0.17, 0.2853], [0.216, 0.2868], [0.242, 0.2928], [0.201, 0.2978], [0.144, 0.2938], [0.124, 0.2813]]},
        {tipo: 'dibujo', puntos: [[0, 0.3325], [-0.36, 0.2825], [-0.36, 0.2813], [0, 0.3313]]},
        {tipo: 'dibujo', puntos: [[0, 0.3225], [-0.288, 0.2825], [-0.288, 0.2813], [0, 0.3213]]},
        {tipo: 'dibujo', puntos: [[-0.196, 0.3145], [-0.309, 0.305], [-0.433, 0.292], [-0.489, 0.2825], [-0.489, 0.2813], [-0.433, 0.2908], [-0.309, 0.3038], [-0.196, 0.3133]]},
        {tipo: 'dibujo', puntos: [[-0.206, 0.308], [-0.34, 0.298], [-0.443, 0.2825], [-0.443, 0.2813], [-0.34, 0.2968], [-0.206, 0.3068]]},
        {tipo: 'dibujo', puntos: [[0, 0.3155], [-0.057, 0.308], [-0.052, 0.3], [-0.103, 0.292], [-0.103, 0.2825], [-0.103, 0.2813], [-0.103, 0.2908], [-0.052, 0.2988], [-0.057, 0.3068], [0, 0.3143]]},
        {tipo: 'dibujo', puntos: [[-0.124, 0.2825], [-0.144, 0.295], [-0.201, 0.299], [-0.242, 0.294], [-0.216, 0.288], [-0.17, 0.2865], [-0.17, 0.2853], [-0.216, 0.2868], [-0.242, 0.2928], [-0.201, 0.2978], [-0.144, 0.2938], [-0.124, 0.2813]]},
        {tipo: 'dibujo', puntos: [[0, 0.1515], [0.36, 0.2015], [0.36, 0.2003], [0, 0.1503]]},
        {tipo: 'dibujo', puntos: [[0, 0.1615], [0.288, 0.2015], [0.288, 0.2003], [0, 0.1603]]},
        {tipo: 'dibujo', puntos: [[0.196, 0.1695], [0.309, 0.179], [0.433, 0.192], [0.489, 0.2015], [0.489, 0.2003], [0.433, 0.1908], [0.309, 0.1778], [0.196, 0.1683]]},
        {tipo: 'dibujo', puntos: [[0.206, 0.176], [0.34, 0.186], [0.443, 0.2015], [0.443, 0.2003], [0.34, 0.1848], [0.206, 0.1748]]},
        {tipo: 'dibujo', puntos: [[0, 0.1685], [0.057, 0.176], [0.052, 0.184], [0.103, 0.192], [0.103, 0.2015], [0.103, 0.2003], [0.103, 0.1908], [0.052, 0.1828], [0.057, 0.1748], [0, 0.1673]]},
        {tipo: 'dibujo', puntos: [[0.124, 0.2015], [0.144, 0.189], [0.201, 0.185], [0.242, 0.19], [0.216, 0.196], [0.17, 0.1975], [0.17, 0.1963], [0.216, 0.1948], [0.242, 0.1888], [0.201, 0.1838], [0.144, 0.1878], [0.124, 0.2003]]},
        {tipo: 'dibujo', puntos: [[0, 0.1515], [-0.36, 0.2015], [-0.36, 0.2003], [0, 0.1503]]},
        {tipo: 'dibujo', puntos: [[0, 0.1615], [-0.288, 0.2015], [-0.288, 0.2003], [0, 0.1603]]},
        {tipo: 'dibujo', puntos: [[-0.196, 0.1695], [-0.309, 0.179], [-0.433, 0.192], [-0.489, 0.2015], [-0.489, 0.2003], [-0.433, 0.1908], [-0.309, 0.1778], [-0.196, 0.1683]]},
        {tipo: 'dibujo', puntos: [[-0.206, 0.176], [-0.34, 0.186], [-0.443, 0.2015], [-0.443, 0.2003], [-0.34, 0.1848], [-0.206, 0.1748]]},
        {tipo: 'dibujo', puntos: [[0, 0.1685], [-0.057, 0.176], [-0.052, 0.184], [-0.103, 0.192], [-0.103, 0.2015], [-0.103, 0.2003], [-0.103, 0.1908], [-0.052, 0.1828], [-0.057, 0.1748], [0, 0.1673]]},
        {tipo: 'dibujo', puntos: [[-0.124, 0.2015], [-0.144, 0.189], [-0.201, 0.185], [-0.242, 0.19], [-0.216, 0.196], [-0.17, 0.1975], [-0.17, 0.1963], [-0.216, 0.1948], [-0.242, 0.1888], [-0.201, 0.1838], [-0.144, 0.1878], [-0.124, 0.2003]]},
        {tipo: 'dibujo', puntos: [[-0.68, 0.2845], [-0.3, 0.282], [0, 0.281], [0.3, 0.282], [0.693, 0.2845], [0.693, 0.2075], [0.3, 0.205], [0, 0.204], [-0.3, 0.205], [-0.68, 0.2075]]},
        {tipo: 'dibujo', puntos: [[-0.63, 0.2755], [0, 0.272], [0.638, 0.2755], [0.638, 0.2165], [0, 0.213], [-0.63, 0.2165]]},
        {tipo: 'dibujo', puntos: [[-0.755, 0.2645], [-0.68, 0.2645], [-0.68, 0.2633], [-0.755, 0.2633]]},
        {tipo: 'dibujo', puntos: [[0.693, 0.2645], [0.768, 0.2645], [0.768, 0.2633], [0.693, 0.2633]]},
        {tipo: 'dibujo', puntos: [[-0.77, 0.259], [-0.68, 0.259], [-0.68, 0.2578], [-0.77, 0.2578]]},
        {tipo: 'dibujo', puntos: [[0.693, 0.259], [0.783, 0.259], [0.783, 0.2578], [0.693, 0.2578]]},
        {tipo: 'dibujo', puntos: [[-0.783, 0.2535], [-0.68, 0.2535], [-0.68, 0.2523], [-0.783, 0.2523]]},
        {tipo: 'dibujo', puntos: [[0.693, 0.2535], [0.796, 0.2535], [0.796, 0.2523], [0.693, 0.2523]]},
        {tipo: 'dibujo', puntos: [[-0.783, 0.248], [-0.68, 0.248], [-0.68, 0.2468], [-0.783, 0.2468]]},
        {tipo: 'dibujo', puntos: [[0.693, 0.248], [0.796, 0.248], [0.796, 0.2468], [0.693, 0.2468]]},
        {tipo: 'dibujo', puntos: [[-0.783, 0.2425], [-0.68, 0.2425], [-0.68, 0.2413], [-0.783, 0.2413]]},
        {tipo: 'dibujo', puntos: [[0.693, 0.2425], [0.796, 0.2425], [0.796, 0.2413], [0.693, 0.2413]]},
        {tipo: 'dibujo', puntos: [[-0.783, 0.237], [-0.68, 0.237], [-0.68, 0.2358], [-0.783, 0.2358]]},
        {tipo: 'dibujo', puntos: [[0.693, 0.237], [0.796, 0.237], [0.796, 0.2358], [0.693, 0.2358]]},
        {tipo: 'dibujo', puntos: [[-0.77, 0.2325], [-0.68, 0.2325], [-0.68, 0.2313], [-0.77, 0.2313]]},
        {tipo: 'dibujo', puntos: [[0.693, 0.2325], [0.783, 0.2325], [0.783, 0.2313], [0.693, 0.2313]]},
        {tipo: 'dibujo', puntos: [[-0.735, 0.228], [-0.68, 0.228], [-0.68, 0.2268], [-0.735, 0.2268]]},
        {tipo: 'dibujo', puntos: [[0.693, 0.228], [0.748, 0.228], [0.748, 0.2268], [0.693, 0.2268]]},
        // CREME DE CACAO, cada palabra a su tamaño.
        {tipo: 'texto', y: [0.2452, 0.2657], ancho: 0.395, x: 0.008, renglones: [{g: 0.0205, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'texto', y: [0.2233, 0.2378], ancho: 0.103, x: -0.422, renglones: [{g: 0.0145, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.221, 0.2426], ancho: 0.398, x: 0.145, renglones: [{g: 0.0215, largo: 1, justo: true, palabras: [5]}]},
        // LIQUEUR y los dos renglones del pie, en sonrisa.
        {tipo: 'texto', y: [0.121, 0.132], ancho: 0.246, renglones: [{g: 0.011, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.1128, 0.1203], ancho: 0.733, arco: -0.023, renglones: [{g: 0.0075, largo: 1, palabras: [8, 1, 7, 2, 2, 6, 7]}]},
        {tipo: 'texto', y: [0.1022, 0.1098], ancho: 0.728, arco: -0.023, renglones: [{g: 0.0075, largo: 1, palabras: [10, 2, 3, 6, 3, 3, 5]}]},
        // El papel del cuello: sus orillas doradas, el nombre en relieve y el medallón.
        {tipo: 'dibujo', puntos: [[-1.15, 0.738], [1.15, 0.738], [1.15, 0.712], [-1.15, 0.712]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8945], [1.15, 0.8945], [1.15, 0.738], [-1.15, 0.738]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.904], [1.15, 0.904], [1.15, 0.8945], [-1.15, 0.8945]]},
        {tipo: 'texto', y: [0.7205, 0.7305], ancho: 0.277, x: 0.076, renglones: [{g: 0.01, largo: 1, palabras: [6]}]},
        {tipo: 'dibujo', puntos: [[0.048, 0.8615], [0.258, 0.835], [0.258, 0.8338], [0.048, 0.8603]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.8562], [0.216, 0.835], [0.216, 0.8338], [0.048, 0.855]]},
        {tipo: 'dibujo', puntos: [[0.162, 0.8519], [0.228, 0.8469], [0.3, 0.84], [0.333, 0.835], [0.333, 0.8338], [0.3, 0.8388], [0.228, 0.8457], [0.162, 0.8507]]},
        {tipo: 'dibujo', puntos: [[0.168, 0.8485], [0.246, 0.8432], [0.306, 0.835], [0.306, 0.8338], [0.246, 0.842], [0.168, 0.8473]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.8525], [0.081, 0.8485], [0.078, 0.8442], [0.108, 0.84], [0.108, 0.835], [0.108, 0.8338], [0.108, 0.8388], [0.078, 0.843], [0.081, 0.8473], [0.048, 0.8513]]},
        {tipo: 'dibujo', puntos: [[0.12, 0.835], [0.132, 0.8416], [0.165, 0.8437], [0.189, 0.8411], [0.174, 0.8379], [0.147, 0.8371], [0.147, 0.8359], [0.174, 0.8367], [0.189, 0.8399], [0.165, 0.8425], [0.132, 0.8404], [0.12, 0.8338]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.8615], [-0.162, 0.835], [-0.162, 0.8338], [0.048, 0.8603]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.8562], [-0.12, 0.835], [-0.12, 0.8338], [0.048, 0.855]]},
        {tipo: 'dibujo', puntos: [[-0.066, 0.8519], [-0.132, 0.8469], [-0.204, 0.84], [-0.237, 0.835], [-0.237, 0.8338], [-0.204, 0.8388], [-0.132, 0.8457], [-0.066, 0.8507]]},
        {tipo: 'dibujo', puntos: [[-0.072, 0.8485], [-0.15, 0.8432], [-0.21, 0.835], [-0.21, 0.8338], [-0.15, 0.842], [-0.072, 0.8473]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.8525], [0.015, 0.8485], [0.018, 0.8442], [-0.012, 0.84], [-0.012, 0.835], [-0.012, 0.8338], [-0.012, 0.8388], [0.018, 0.843], [0.015, 0.8473], [0.048, 0.8513]]},
        {tipo: 'dibujo', puntos: [[-0.024, 0.835], [-0.036, 0.8416], [-0.069, 0.8437], [-0.093, 0.8411], [-0.078, 0.8379], [-0.051, 0.8371], [-0.051, 0.8359], [-0.078, 0.8367], [-0.093, 0.8399], [-0.069, 0.8425], [-0.036, 0.8404], [-0.024, 0.8338]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.7655], [0.258, 0.792], [0.258, 0.7908], [0.048, 0.7643]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.7708], [0.216, 0.792], [0.216, 0.7908], [0.048, 0.7696]]},
        {tipo: 'dibujo', puntos: [[0.162, 0.7751], [0.228, 0.7801], [0.3, 0.787], [0.333, 0.792], [0.333, 0.7908], [0.3, 0.7858], [0.228, 0.7789], [0.162, 0.7739]]},
        {tipo: 'dibujo', puntos: [[0.168, 0.7785], [0.246, 0.7838], [0.306, 0.792], [0.306, 0.7908], [0.246, 0.7826], [0.168, 0.7773]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.7745], [0.081, 0.7785], [0.078, 0.7828], [0.108, 0.787], [0.108, 0.792], [0.108, 0.7908], [0.108, 0.7858], [0.078, 0.7816], [0.081, 0.7773], [0.048, 0.7733]]},
        {tipo: 'dibujo', puntos: [[0.12, 0.792], [0.132, 0.7854], [0.165, 0.7833], [0.189, 0.7859], [0.174, 0.7891], [0.147, 0.7899], [0.147, 0.7887], [0.174, 0.7879], [0.189, 0.7847], [0.165, 0.7821], [0.132, 0.7842], [0.12, 0.7908]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.7655], [-0.162, 0.792], [-0.162, 0.7908], [0.048, 0.7643]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.7708], [-0.12, 0.792], [-0.12, 0.7908], [0.048, 0.7696]]},
        {tipo: 'dibujo', puntos: [[-0.066, 0.7751], [-0.132, 0.7801], [-0.204, 0.787], [-0.237, 0.792], [-0.237, 0.7908], [-0.204, 0.7858], [-0.132, 0.7789], [-0.066, 0.7739]]},
        {tipo: 'dibujo', puntos: [[-0.072, 0.7785], [-0.15, 0.7838], [-0.21, 0.792], [-0.21, 0.7908], [-0.15, 0.7826], [-0.072, 0.7773]]},
        {tipo: 'dibujo', puntos: [[0.048, 0.7745], [0.015, 0.7785], [0.018, 0.7828], [-0.012, 0.787], [-0.012, 0.792], [-0.012, 0.7908], [-0.012, 0.7858], [0.018, 0.7816], [0.015, 0.7773], [0.048, 0.7733]]},
        {tipo: 'dibujo', puntos: [[-0.024, 0.792], [-0.036, 0.7854], [-0.069, 0.7833], [-0.093, 0.7859], [-0.078, 0.7891], [-0.051, 0.7899], [-0.051, 0.7887], [-0.078, 0.7879], [-0.093, 0.7847], [-0.069, 0.7821], [-0.036, 0.7842], [-0.024, 0.7908]]},
        {tipo: 'dibujo', puntos: [[-0.323, 0.834], [0.38, 0.834], [0.38, 0.796], [-0.323, 0.796]]},
        {tipo: 'dibujo', puntos: [[-0.297, 0.8305], [0.355, 0.8305], [0.355, 0.7995], [-0.297, 0.7995]]},
        {tipo: 'texto', y: [0.817, 0.828], ancho: 0.626, x: 0.118, renglones: [{g: 0.011, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'texto', y: [0.8043, 0.8127], ancho: 0.159, x: -0.566, renglones: [{g: 0.0085, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.8033, 0.8148], ancho: 0.61, x: 0.324, renglones: [{g: 0.0115, largo: 1, justo: true, palabras: [5]}]},
        // La tapa negra con sus estrías, y el aro del vidrio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.9315], [-1.15, 0.9315]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.96], [1.15, 0.96], [1.15, 0.9588], [-1.15, 0.9588]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.945], [1.15, 0.945], [1.15, 0.9438], [-1.15, 0.9438]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.92], [1.15, 0.92], [1.15, 0.9188], [-1.15, 0.9188]]},
        // ONE LITER, en relieve en el pie.
        {tipo: 'texto', y: [0.0265, 0.0395], ancho: 0.389, x: -0.482, rot: -4.4, renglones: [{g: 0.013, largo: 1, palabras: [3, 5]}]}
      ],
    },
    brady_sirah: {
      name: "Brady Vineyard Petite Sirah", asp: 3.643, yFull: 0.775, pourable: true,
      // La de Brady Vineyard Petite Sirah de 750 (tanda 19), de la foto de wine.com.
      // Vidrio oscuro: yFull, el 95 % del volumen.
      p: [[0,0.375], [0.004,0.7463], [0.0081,0.8787], [0.0141,0.9375], [0.0242,0.9779], [0.0454,1], [0.441,0.9999], [0.4955,0.9616], [0.551,0.885], [0.6024,0.7766], [0.6973,0.5391], [0.7699,0.4246], [0.8204,0.3938], [0.9213,0.3678], [0.9395,0.369], [0.9495,0.3928], [0.9738,0.392], [0.9939,0.3455], [1,0.1993]],
      // Las marcas (tanda 19, 2026-12-31), medidas en la misma foto.
      marcas: [
        // Las dos etiquetas.
        {tipo: 'dibujo', puntos: [[-0.806, 0.3945], [0, 0.3935], [0.5, 0.3945], [0.822, 0.3965], [0.822, 0.176], [0.4, 0.1725], [0, 0.171], [-0.4, 0.172], [-0.806, 0.174]]},
        {tipo: 'dibujo', puntos: [[-0.806, 0.1605], [-0.4, 0.1585], [0, 0.158], [0.4, 0.1595], [0.822, 0.162], [0.822, 0.0815], [0.4, 0.077], [0, 0.0755], [-0.4, 0.0765], [-0.8, 0.08]]},
        // El lupino, calcado con sus hojas y su raíz.
        {tipo: 'dibujo', puntos: [[-0.134, 0.2552], [-0.18, 0.2571], [-0.136, 0.2576], [-0.119, 0.2567], [-0.081, 0.2597], [-0.039, 0.2598], [0.001, 0.2639], [-0.026, 0.2676], [-0.033, 0.2704], [-0.013, 0.2718], [0.006, 0.268], [0.014, 0.2689], [-0.005, 0.2747], [-0.046, 0.2752], [-0.005, 0.2775], [-0.025, 0.281], [-0.035, 0.2824], [-0.075, 0.2818], [-0.059, 0.2841], [-0.08, 0.2881], [-0.044, 0.287], [-0.031, 0.2901], [-0.034, 0.2916], [-0.051, 0.2939], [-0.075, 0.2916], [-0.123, 0.2895], [-0.126, 0.2909], [-0.113, 0.2931], [-0.168, 0.2962], [-0.132, 0.2973], [-0.074, 0.2953], [-0.074, 0.2965], [-0.114, 0.3004], [-0.118, 0.303], [-0.11, 0.3039], [-0.096, 0.3021], [-0.083, 0.3024], [-0.042, 0.3063], [-0.05, 0.3071], [-0.108, 0.3071], [-0.121, 0.306], [-0.118, 0.3086], [-0.097, 0.3105], [-0.127, 0.3146], [-0.094, 0.3122], [-0.079, 0.3162], [-0.07, 0.313], [-0.036, 0.3151], [-0.057, 0.3174], [-0.024, 0.3173], [-0.02, 0.3197], [0.007, 0.3174], [0.026, 0.3214], [0.013, 0.3257], [0.022, 0.3267], [0.013, 0.3283], [-0.013, 0.3288], [-0.013, 0.3262], [-0.026, 0.3249], [-0.064, 0.3248], [-0.073, 0.3262], [-0.053, 0.3282], [-0.055, 0.3318], [-0.033, 0.3317], [-0.025, 0.333], [-0.022, 0.3353], [-0.038, 0.3385], [-0.024, 0.3416], [-0.035, 0.3449], [-0.003, 0.3491], [-0.017, 0.3507], [0.017, 0.3572], [0.04, 0.3528], [0.055, 0.3527], [0.076, 0.3504], [0.08, 0.3486], [0.063, 0.3431], [0.087, 0.3398], [0.079, 0.3373], [0.084, 0.3353], [0.101, 0.3343], [0.115, 0.3317], [0.101, 0.3289], [0.075, 0.3286], [0.062, 0.3294], [0.052, 0.3327], [0.044, 0.332], [0.031, 0.3282], [0.03, 0.3234], [0.037, 0.3224], [0.056, 0.3232], [0.034, 0.3179], [0.034, 0.3123], [0.044, 0.3108], [0.061, 0.3133], [0.046, 0.3159], [0.079, 0.3145], [0.088, 0.3186], [0.105, 0.3173], [0.123, 0.3179], [0.119, 0.3158], [0.138, 0.3126], [0.094, 0.3128], [0.079, 0.3085], [0.066, 0.31], [0.042, 0.306], [0.044, 0.2994], [0.06, 0.2974], [0.049, 0.2911], [0.051, 0.281], [0.059, 0.2789], [0.08, 0.2772], [0.062, 0.2659], [-0.059, 0.2565], [-0.118, 0.2564]]},
        {tipo: 'dibujo', puntos: [[0.088, 0.2796], [0.148, 0.2926], [0.112, 0.2968], [0.103, 0.2999], [0.127, 0.2997], [0.147, 0.296], [0.153, 0.2964], [0.184, 0.3022], [0.168, 0.3032], [0.165, 0.3073], [0.18, 0.3119], [0.194, 0.3108], [0.204, 0.3062], [0.269, 0.3088], [0.263, 0.3069], [0.213, 0.3037], [0.224, 0.3022], [0.248, 0.3017], [0.267, 0.2974], [0.184, 0.2931], [0.217, 0.289], [0.167, 0.2905], [0.153, 0.2857], [0.143, 0.285], [0.127, 0.2867]]},
        {tipo: 'dibujo', puntos: [[0.142, 0.2676], [0.126, 0.2692], [0.127, 0.2726], [0.097, 0.274], [0.117, 0.2745], [0.125, 0.2771], [0.151, 0.2739], [0.188, 0.2753], [0.214, 0.2742], [0.186, 0.2719], [0.199, 0.2694], [0.158, 0.2697]]},
        // BRADY a su tamaño, VINEYARD, la uva y el lugar.
        {tipo: 'texto', y: [0.2097, 0.2343], ancho: 0.592, x: 0.009, rot: 0.7, renglones: [{g: 0.0245, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.192, 0.201], ancho: 0.461, x: 0.016, rot: 0.5, renglones: [{g: 0.009, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.1125, 0.1215], ancho: 0.382, x: 0.011, rot: 0.5, renglones: [{g: 0.009, largo: 1, palabras: [6, 5]}]},
        {tipo: 'texto', y: [0.0925, 0.1015], ancho: 0.303, x: 0.02, rot: 0.7, renglones: [{g: 0.009, largo: 1, palabras: [4, 6]}]},
        {tipo: 'texto', y: [0.1171, 0.1209], ancho: 0.175, x: -0.749, rot: 90, renglones: [{g: 0.0038, largo: 1, palabras: [3, 5, 2, 3]}]},
        // La cápsula negra, con su labio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.789], [-1.15, 0.789]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9475], [1.15, 0.9475], [1.15, 0.9463], [-1.15, 0.9463]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.981], [1.15, 0.981], [1.15, 0.9798], [-1.15, 0.9798]]}
      ],
    },
    red_schooner: {
      name: "Red Schooner Voyage 12", asp: 3.848, yFull: 0.749, pourable: true,
      // La de Red Schooner Voyage 12, Malbec, de 750 (tanda 19): la etiqueta plana de
      // la bodega, enrollada sobre la foto. Vidrio oscuro: yFull, el 95 % del volumen.
      p: [[0,0.4688], [0.0041,0.8633], [0.0091,0.9219], [0.0152,0.9414], [0.601,0.9996], [0.6406,0.9657], [0.6772,0.8725], [0.7056,0.7468], [0.7503,0.4694], [0.7726,0.3951], [0.7929,0.3713], [0.9218,0.3633], [0.9462,0.3645], [0.9553,0.3901], [0.9777,0.385], [0.9929,0.3255], [1,0.1356]],
      // Las marcas (tanda 19, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta de esquinas cortadas: su orilla, el filo, el papel y el marco.
        {tipo: 'dibujo', puntos: [[-0.858, 0.583], [-0.42, 0.5865], [0, 0.5885], [0.473, 0.5865], [0.858, 0.583], [0.953, 0.54], [0.925, 0.188], [0.823, 0.145], [0.25, 0.1355], [-0.25, 0.1355], [-0.816, 0.145], [-0.935, 0.19], [-0.958, 0.535]]},
        {tipo: 'dibujo', puntos: [[-0.835, 0.576], [0, 0.582], [0.814, 0.576], [0.91, 0.535], [0.89, 0.19], [0.79, 0.151], [-0.79, 0.1505], [-0.9, 0.19], [-0.92, 0.53]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.5585], [0, 0.562], [0.805, 0.5585], [0.9, 0.527], [0.87, 0.197], [0.787, 0.1685], [-0.78, 0.169], [-0.875, 0.2], [-0.894, 0.527]]},
        {tipo: 'dibujo', puntos: [[-0.826, 0.5215], [0, 0.525], [0.835, 0.5215], [0.8, 0.195], [-0.804, 0.195]]},
        {tipo: 'dibujo', puntos: [[-0.805, 0.518], [0, 0.5215], [0.812, 0.518], [0.778, 0.1985], [-0.782, 0.1985]]},
        // RED SCHOONER a su tamaño, entre sus dos puntos, y el renglón de abajo.
        {tipo: 'texto', y: [0.529, 0.547], ancho: 0.762, x: 0.017, arco: 0.013, renglones: [{g: 0.018, largo: 1, palabras: [3, 8]}]},
        {tipo: 'sello', y: 0.5355, x: -0.8, r: 0.0016, renglones: []},
        {tipo: 'sello', y: 0.5355, x: 0.8, r: 0.0016, renglones: []},
        {tipo: 'texto', y: [0.1757, 0.1872], ancho: 0.752, renglones: [{g: 0.0115, largo: 1, palabras: [3, 4, 2, 3, 5]}]},
        // La cinta con su nombre y sus dos colas.
        {tipo: 'dibujo', puntos: [[-0.458, 0.4815], [-0.38, 0.487], [-0.234, 0.4915], [-0.067, 0.494], [0.1, 0.4925], [0.274, 0.4865], [0.267, 0.479], [0.184, 0.4825], [0.017, 0.4845], [-0.15, 0.483], [-0.297, 0.4785], [-0.37, 0.47], [-0.464, 0.4715]]},
        {tipo: 'texto', y: [0.4815, 0.4875], ancho: 0.296, x: -0.123, rot: 3, arco: 0.052, renglones: [{g: 0.006, largo: 1, palabras: [6, 6]}]},
        {tipo: 'dibujo', puntos: [[-0.37, 0.477], [-0.3, 0.4685], [-0.2, 0.473], [-0.1, 0.465], [0, 0.461], [0.08, 0.4615], [0.08, 0.457], [-0.03, 0.4575], [-0.13, 0.4605], [-0.22, 0.466], [-0.33, 0.464]]},
        {tipo: 'dibujo', puntos: [[0.25, 0.478], [0.33, 0.475], [0.4, 0.466], [0.5, 0.463], [0.61, 0.461], [0.61, 0.453], [0.5, 0.4565], [0.38, 0.46], [0.28, 0.4655], [0.16, 0.4685], [0.17, 0.479]]},
        {tipo: 'dibujo', puntos: [[0.61, 0.4575], [0.7, 0.462], [0.78, 0.4665], [0.78, 0.4653], [0.7, 0.4608], [0.61, 0.4563]]},
        {tipo: 'dibujo', puntos: [[0.65, 0.459], [0.72, 0.4585], [0.78, 0.4555], [0.78, 0.4543], [0.72, 0.4573], [0.65, 0.4578]]},
        // Las montañas, los cerros, la orilla del río y la casa de techo rojo.
        {tipo: 'dibujo', puntos: [[-0.19, 0.405], [-0.18, 0.43], [-0.15, 0.445], [-0.088, 0.4525], [-0.036, 0.454], [0.006, 0.445], [0.048, 0.433], [0.1, 0.4355], [0.163, 0.4485], [0.267, 0.4535], [0.35, 0.4495], [0.38, 0.437], [0.39, 0.425], [0.435, 0.411], [0.445, 0.402], [0.445, 0.4008], [0.435, 0.4098], [0.39, 0.4238], [0.38, 0.4358], [0.35, 0.4483], [0.267, 0.4523], [0.163, 0.4473], [0.1, 0.4343], [0.048, 0.4318], [0.006, 0.4438], [-0.036, 0.4528], [-0.088, 0.4513], [-0.15, 0.4438], [-0.18, 0.4288], [-0.19, 0.4038]]},
        {tipo: 'dibujo', puntos: [[0.006, 0.445], [0.02, 0.43], [0.1, 0.42], [0.1, 0.4188], [0.02, 0.4288], [0.006, 0.4438]]},
        {tipo: 'dibujo', puntos: [[0.35, 0.4495], [0.3, 0.435], [0.31, 0.42], [0.24, 0.405], [0.24, 0.4038], [0.31, 0.4188], [0.3, 0.4338], [0.35, 0.4483]]},
        {tipo: 'dibujo', puntos: [[-0.495, 0.42], [-0.297, 0.4315], [-0.255, 0.414], [-0.17, 0.4], [-0.34, 0.4], [-0.464, 0.409]]},
        {tipo: 'dibujo', puntos: [[-0.79, 0.41], [-0.6, 0.412], [-0.55, 0.43], [-0.42, 0.435], [-0.297, 0.4315], [-0.297, 0.4303], [-0.42, 0.4338], [-0.55, 0.4288], [-0.6, 0.4108], [-0.79, 0.4088]]},
        {tipo: 'dibujo', puntos: [[0.435, 0.411], [0.5, 0.421], [0.62, 0.421], [0.67, 0.412], [0.78, 0.408], [0.78, 0.4068], [0.67, 0.4108], [0.62, 0.4198], [0.5, 0.4198], [0.435, 0.4098]]},
        {tipo: 'dibujo', puntos: [[-0.79, 0.392], [-0.6, 0.396], [-0.4, 0.392], [-0.17, 0.394], [0.1, 0.392], [0.4, 0.393], [0.6, 0.39], [0.78, 0.392], [0.78, 0.3908], [0.6, 0.3888], [0.4, 0.3918], [0.1, 0.3908], [-0.17, 0.3928], [-0.4, 0.3908], [-0.6, 0.3948], [-0.79, 0.3908]]},
        {tipo: 'dibujo', puntos: [[-0.785, 0.322], [-0.593, 0.332], [-0.55, 0.345], [-0.362, 0.3595], [-0.234, 0.371], [-0.067, 0.377], [-0.067, 0.3758], [-0.234, 0.3698], [-0.362, 0.3583], [-0.55, 0.3438], [-0.593, 0.3308], [-0.785, 0.3208]]},
        {tipo: 'dibujo', puntos: [[0.78, 0.311], [0.664, 0.328], [0.54, 0.34], [0.475, 0.35], [0.39, 0.355], [0.29, 0.3675], [0.184, 0.3725], [0.184, 0.3713], [0.29, 0.3663], [0.39, 0.3538], [0.475, 0.3488], [0.54, 0.3388], [0.664, 0.3268], [0.78, 0.3098]]},
        {tipo: 'dibujo', puntos: [[-0.13, 0.389], [0.02, 0.389], [0.03, 0.3845], [-0.14, 0.3845]]},
        {tipo: 'dibujo', puntos: [[0.35, 0.332], [0.42, 0.3385], [0.5, 0.3365], [0.6, 0.329], [0.45, 0.326]]},
        // La goleta: el casco, los palos y las velas; y los botes, calcados.
        {tipo: 'dibujo', puntos: [[-0.19, 0.341], [-0.165, 0.332], [-0.07, 0.3285], [-0.034, 0.3325], [-0.03, 0.341], [-0.11, 0.3375]]},
        {tipo: 'dibujo', puntos: [[-0.121, 0.338], [-0.126, 0.3765], [-0.114, 0.3765], [-0.109, 0.338]]},
        {tipo: 'dibujo', puntos: [[-0.19, 0.34], [-0.195, 0.368], [-0.185, 0.368], [-0.18, 0.34]]},
        {tipo: 'dibujo', puntos: [[-0.05, 0.34], [-0.045, 0.367], [-0.035, 0.367], [-0.04, 0.34]]},
        {tipo: 'dibujo', puntos: [[-0.27, 0.353], [-0.15, 0.3565], [-0.05, 0.351], [-0.05, 0.343], [-0.15, 0.3465], [-0.25, 0.345]]},
        {tipo: 'dibujo', puntos: [[-0.2, 0.3645], [-0.06, 0.3635], [-0.05, 0.3575], [-0.2, 0.3585]]},
        {tipo: 'dibujo', puntos: [[-0.12, 0.375], [-0.27, 0.348], [-0.27, 0.3468], [-0.12, 0.3738]]},
        {tipo: 'dibujo', puntos: [[-0.12, 0.375], [0.046, 0.345], [0.046, 0.3438], [-0.12, 0.3738]]},
        {tipo: 'dibujo', puntos: [[0.041, 0.335], [0.041, 0.356], [0.051, 0.356], [0.051, 0.335]]},
        {tipo: 'dibujo', puntos: [[-0.766, 0.2459], [-0.793, 0.2482], [-0.785, 0.2503], [-0.799, 0.2525], [-0.726, 0.2533], [-0.706, 0.2591], [-0.726, 0.2594], [-0.717, 0.2607], [-0.725, 0.2629], [-0.707, 0.2614], [-0.692, 0.2629], [-0.681, 0.2693], [-0.693, 0.2708], [-0.727, 0.2682], [-0.727, 0.2712], [-0.771, 0.2734], [-0.77, 0.2761], [-0.784, 0.2787], [-0.771, 0.2807], [-0.774, 0.2838], [-0.748, 0.2803], [-0.736, 0.282], [-0.711, 0.2799], [-0.712, 0.2782], [-0.684, 0.2767], [-0.654, 0.2766], [-0.672, 0.2799], [-0.668, 0.2829], [-0.621, 0.28], [-0.613, 0.2818], [-0.602, 0.2799], [-0.583, 0.2799], [-0.587, 0.2787], [-0.559, 0.2746], [-0.534, 0.2754], [-0.541, 0.2733], [-0.59, 0.2715], [-0.617, 0.2728], [-0.633, 0.2707], [-0.623, 0.2728], [-0.65, 0.2754], [-0.667, 0.2688], [-0.625, 0.2655], [-0.596, 0.266], [-0.578, 0.2636], [-0.564, 0.2666], [-0.547, 0.2624], [-0.528, 0.264], [-0.544, 0.2675], [-0.523, 0.2672], [-0.529, 0.2599], [-0.613, 0.2578], [-0.648, 0.259], [-0.682, 0.2627], [-0.708, 0.2602], [-0.702, 0.2548], [-0.695, 0.2541], [-0.684, 0.2559], [-0.678, 0.254], [-0.654, 0.2534], [-0.658, 0.2508], [-0.674, 0.2491], [-0.684, 0.2506], [-0.727, 0.2492], [-0.764, 0.2501]]},
        {tipo: 'dibujo', puntos: [[-0.332, 0.2332], [-0.348, 0.234], [-0.338, 0.2386], [-0.355, 0.2401], [-0.366, 0.2386], [-0.353, 0.2373], [-0.359, 0.236], [-0.379, 0.2367], [-0.381, 0.2389], [-0.4, 0.2381], [-0.389, 0.2367], [-0.42, 0.2367], [-0.437, 0.2371], [-0.421, 0.2378], [-0.428, 0.2391], [-0.555, 0.2414], [-0.564, 0.2401], [-0.547, 0.2381], [-0.566, 0.2355], [-0.586, 0.2369], [-0.598, 0.235], [-0.608, 0.2431], [-0.549, 0.245], [-0.557, 0.2434], [-0.537, 0.2418], [-0.52, 0.246], [-0.51, 0.2433], [-0.486, 0.2421], [-0.479, 0.246], [-0.454, 0.2409], [-0.424, 0.2403], [-0.419, 0.2416], [-0.446, 0.2434], [-0.436, 0.2457], [-0.404, 0.2447], [-0.385, 0.2473], [-0.375, 0.24], [-0.349, 0.2414], [-0.36, 0.2439], [-0.344, 0.246], [-0.327, 0.2419], [-0.339, 0.2398], [-0.302, 0.2373], [-0.319, 0.2355], [-0.318, 0.2334]]},
        {tipo: 'dibujo', puntos: [[-0.647, 0.2837], [-0.67, 0.2859], [-0.688, 0.2844], [-0.751, 0.2916], [-0.74, 0.2931], [-0.742, 0.298], [-0.689, 0.2923], [-0.664, 0.2924], [-0.605, 0.2858], [-0.633, 0.2856]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.2557], [-0.248, 0.2561], [-0.207, 0.2565], [-0.189, 0.2586], [-0.187, 0.2805], [-0.201, 0.2846], [-0.248, 0.2853], [-0.18, 0.2857], [-0.131, 0.2881], [-0.131, 0.286], [-0.184, 0.2843], [-0.183, 0.281], [-0.155, 0.2799], [-0.184, 0.2792], [-0.172, 0.2772], [-0.182, 0.2751], [-0.131, 0.2741], [-0.184, 0.2731], [-0.174, 0.2715], [-0.131, 0.2713], [-0.184, 0.2701], [-0.182, 0.2662], [-0.167, 0.2652], [-0.183, 0.2632], [-0.152, 0.2624], [-0.182, 0.2607], [-0.187, 0.2574]]},
        // El óvalo claro, VOYAGE en arco y el 12 calcado; las olas.
        {tipo: 'dibujo', puntos: [[0.465, 0.2825], [0.449, 0.2926], [0.404, 0.302], [0.332, 0.3101], [0.238, 0.3163], [0.128, 0.3202], [0.01, 0.3215], [-0.108, 0.3202], [-0.217, 0.3163], [-0.312, 0.3101], [-0.384, 0.302], [-0.429, 0.2926], [-0.445, 0.2825], [-0.429, 0.2724], [-0.384, 0.263], [-0.312, 0.2549], [-0.218, 0.2487], [-0.108, 0.2448], [0.01, 0.2435], [0.128, 0.2448], [0.238, 0.2487], [0.332, 0.2549], [0.404, 0.263], [0.449, 0.2724]]},
        {tipo: 'texto', y: [0.2928, 0.3032], ancho: 0.32, arco: 0.091, renglones: [{g: 0.0105, largo: 1, palabras: [6]}]},
        {tipo: 'dibujo', puntos: [[-0.222, 0.276], [-0.175, 0.2795], [-0.14, 0.2875], [-0.122, 0.289], [-0.122, 0.2565], [-0.105, 0.254], [-0.005, 0.2535], [-0.005, 0.252], [-0.222, 0.252], [-0.222, 0.2535], [-0.2, 0.2565], [-0.197, 0.2755]]},
        {tipo: 'dibujo', puntos: [[-0.19, 0.2765], [-0.13, 0.2765], [-0.13, 0.2753], [-0.19, 0.2753]]},
        {tipo: 'dibujo', puntos: [[-0.19, 0.2715], [-0.13, 0.2715], [-0.13, 0.2703], [-0.19, 0.2703]]},
        {tipo: 'dibujo', puntos: [[-0.19, 0.2665], [-0.13, 0.2665], [-0.13, 0.2653], [-0.19, 0.2653]]},
        {tipo: 'dibujo', puntos: [[-0.19, 0.2615], [-0.13, 0.2615], [-0.13, 0.2603], [-0.19, 0.2603]]},
        {tipo: 'dibujo', puntos: [[0.019, 0.2755], [0.025, 0.2815], [0.061, 0.286], [0.123, 0.288], [0.207, 0.2865], [0.265, 0.2805], [0.27, 0.2735], [0.238, 0.2655], [0.165, 0.2605], [0.113, 0.2565], [0.207, 0.256], [0.232, 0.2575], [0.249, 0.263], [0.27, 0.2635], [0.265, 0.252], [0.015, 0.252], [0.015, 0.2555], [0.061, 0.2615], [0.134, 0.2675], [0.155, 0.2745], [0.145, 0.2835], [0.113, 0.285], [0.082, 0.2815], [0.109, 0.2775], [0.098, 0.2715], [0.055, 0.2695]]},
        {tipo: 'dibujo', puntos: [[0.17, 0.2815], [0.25, 0.2815], [0.25, 0.2803], [0.17, 0.2803]]},
        {tipo: 'dibujo', puntos: [[0.17, 0.2765], [0.25, 0.2765], [0.25, 0.2753], [0.17, 0.2753]]},
        {tipo: 'dibujo', puntos: [[0.17, 0.2715], [0.25, 0.2715], [0.25, 0.2703], [0.17, 0.2703]]},
        {tipo: 'dibujo', puntos: [[-0.77, 0.2278], [-0.674, 0.2322], [-0.578, 0.2278], [-0.481, 0.2322], [-0.385, 0.2278], [-0.289, 0.2322], [-0.193, 0.2278], [-0.097, 0.2322], [0, 0.2278], [0.096, 0.2322], [0.192, 0.2278], [0.288, 0.2322], [0.384, 0.2278], [0.481, 0.2322], [0.577, 0.2278], [0.673, 0.2322], [0.769, 0.2278], [0.769, 0.2266], [0.673, 0.231], [0.577, 0.2266], [0.481, 0.231], [0.384, 0.2266], [0.288, 0.231], [0.192, 0.2266], [0.096, 0.231], [0, 0.2266], [-0.097, 0.231], [-0.193, 0.2266], [-0.289, 0.231], [-0.385, 0.2266], [-0.481, 0.231], [-0.578, 0.2266], [-0.674, 0.231], [-0.77, 0.2266]]},
        {tipo: 'dibujo', puntos: [[-0.77, 0.2173], [-0.674, 0.2217], [-0.578, 0.2173], [-0.481, 0.2217], [-0.385, 0.2173], [-0.289, 0.2217], [-0.193, 0.2173], [-0.097, 0.2217], [0, 0.2173], [0.096, 0.2217], [0.192, 0.2173], [0.288, 0.2217], [0.384, 0.2173], [0.481, 0.2217], [0.577, 0.2173], [0.673, 0.2217], [0.769, 0.2173], [0.769, 0.2161], [0.673, 0.2205], [0.577, 0.2161], [0.481, 0.2205], [0.384, 0.2161], [0.288, 0.2205], [0.192, 0.2161], [0.096, 0.2205], [0, 0.2161], [-0.097, 0.2205], [-0.193, 0.2161], [-0.289, 0.2205], [-0.385, 0.2161], [-0.481, 0.2205], [-0.578, 0.2161], [-0.674, 0.2205], [-0.77, 0.2161]]},
        {tipo: 'dibujo', puntos: [[-0.77, 0.2068], [-0.674, 0.2112], [-0.578, 0.2068], [-0.481, 0.2112], [-0.385, 0.2068], [-0.289, 0.2112], [-0.193, 0.2068], [-0.097, 0.2112], [0, 0.2068], [0.096, 0.2112], [0.192, 0.2068], [0.288, 0.2112], [0.384, 0.2068], [0.481, 0.2112], [0.577, 0.2068], [0.673, 0.2112], [0.769, 0.2068], [0.769, 0.2056], [0.673, 0.21], [0.577, 0.2056], [0.481, 0.21], [0.384, 0.2056], [0.288, 0.21], [0.192, 0.2056], [0.096, 0.21], [0, 0.2056], [-0.097, 0.21], [-0.193, 0.2056], [-0.289, 0.21], [-0.385, 0.2056], [-0.481, 0.21], [-0.578, 0.2056], [-0.674, 0.21], [-0.77, 0.2056]]},
        // El sello del pie, con sus tres letras.
        {tipo: 'dibujo', puntos: [[0, 0.1605], [0.09, 0.1585], [0.12, 0.1555], [0.17, 0.1545], [0.205, 0.15], [0.236, 0.148], [0.255, 0.1405], [0.236, 0.1335], [0.195, 0.1305], [0.15, 0.126], [0.09, 0.125], [0.05, 0.123], [0, 0.12], [-0.05, 0.123], [-0.09, 0.125], [-0.15, 0.126], [-0.195, 0.1305], [-0.236, 0.1335], [-0.255, 0.1405], [-0.236, 0.148], [-0.205, 0.15], [-0.17, 0.1545], [-0.12, 0.1555], [-0.09, 0.1585]]},
        {tipo: 'texto', y: [0.1333, 0.1478], ancho: 0.021, renglones: [{g: 0.0145, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.137, 0.143], ancho: 0.031, x: -0.082, renglones: [{g: 0.006, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.137, 0.143], ancho: 0.031, x: 0.082, renglones: [{g: 0.006, largo: 1, justo: true, palabras: [1]}]},
        // La cápsula roja, con su labio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.814], [-1.15, 0.814]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9565], [1.15, 0.9565], [1.15, 0.9553], [-1.15, 0.9553]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.982], [1.15, 0.982], [1.15, 0.9808], [-1.15, 0.9808]]}
      ],
    },
    san_angelo: {
      name: "Banfi San Angelo Pinot Grigio", asp: 4.278, yFull: 0.738, base: [0.1, 0.012], pourable: true,
      // La de Banfi San Angelo Pinot Grigio de 750 (tanda 19), la de 2024 en wine.com.
      // yFull vista en el hombro. El fondo hundido sube detrás de la etiqueta y el vino
      // lo hace ver más ancho: en base va el arco con su mismo volumen.
      p: [[0,0.1366], [0.0062,0.5947], [0.0165,0.8326], [0.0247,0.9119], [0.034,0.9572], [0.0608,0.9955], [0.6375,0.9982], [0.6622,0.9541], [0.6952,0.8101], [0.7116,0.6879], [0.7364,0.4456], [0.7467,0.3935], [0.7889,0.3657], [0.9876,0.3691], [0.9959,0.3268], [1,0.2291]],
      // Las marcas (tanda 19, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta, con su orilla de arriba ondulada.
        {tipo: 'dibujo', puntos: [[-0.865, 0.446], [-0.712, 0.448], [-0.557, 0.4535], [-0.4, 0.4615], [-0.246, 0.4715], [-0.13, 0.4755], [0, 0.477], [0.142, 0.4755], [0.277, 0.4705], [0.413, 0.461], [0.549, 0.4525], [0.704, 0.4475], [0.836, 0.446], [0.842, 0.136], [0.45, 0.134], [0, 0.133], [-0.45, 0.1345], [-0.86, 0.138]]},
        // El escudo: la corona, el águila, los montes con su copa y la cinta de BANFI.
        {tipo: 'dibujo', puntos: [[-0.146, 0.4475], [-0.13, 0.45], [-0.095, 0.451], [-0.05, 0.4517], [0, 0.452], [0.05, 0.4517], [0.095, 0.451], [0.13, 0.45], [0.142, 0.4475], [0.108, 0.4375], [0.05, 0.4365], [-0.05, 0.4365], [-0.11, 0.4375]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.4455], [0, 0.4475], [0.136, 0.4455], [0.136, 0.4443], [0, 0.4463], [-0.14, 0.4443]]},
        {tipo: 'dibujo', puntos: [[-0.12, 0.4405], [0, 0.4425], [0.12, 0.4405], [0.12, 0.4393], [0, 0.4413], [-0.12, 0.4393]]},
        {tipo: 'dibujo', puntos: [[-0.061, 0.4445], [-0.065, 0.4454], [-0.075, 0.4458], [-0.085, 0.4454], [-0.089, 0.4445], [-0.085, 0.4436], [-0.075, 0.4432], [-0.065, 0.4436]]},
        {tipo: 'dibujo', puntos: [[0.014, 0.4445], [0.01, 0.4454], [0, 0.4458], [-0.01, 0.4454], [-0.014, 0.4445], [-0.01, 0.4436], [0, 0.4432], [0.01, 0.4436]]},
        {tipo: 'dibujo', puntos: [[0.089, 0.4445], [0.085, 0.4454], [0.075, 0.4458], [0.065, 0.4454], [0.061, 0.4445], [0.065, 0.4436], [0.075, 0.4432], [0.085, 0.4436]]},
        {tipo: 'dibujo', puntos: [[-0.132, 0.436], [0.13, 0.436], [0.13, 0.4035], [0.115, 0.401], [0.05, 0.3995], [0, 0.397], [-0.05, 0.3995], [-0.117, 0.401], [-0.132, 0.4035]]},
        {tipo: 'dibujo', puntos: [[-0.132, 0.4175], [0.13, 0.4175], [0.13, 0.4163], [-0.132, 0.4163]]},
        {tipo: 'dibujo', puntos: [[-0.132, 0.4155], [0.13, 0.4155], [0.13, 0.4143], [-0.132, 0.4143]]},
        {tipo: 'dibujo', puntos: [[0, 0.434], [0.02, 0.4305], [0.055, 0.4325], [0.1, 0.434], [0.075, 0.429], [0.045, 0.4255], [0.02, 0.4245], [0.035, 0.4205], [0.01, 0.421], [0, 0.4185], [-0.01, 0.421], [-0.035, 0.4205], [-0.02, 0.4245], [-0.045, 0.4255], [-0.075, 0.429], [-0.1, 0.434], [-0.055, 0.4325], [-0.02, 0.4305]]},
        {tipo: 'dibujo', puntos: [[-0.052, 0.4105], [-0.055, 0.4123], [-0.065, 0.413], [-0.075, 0.4123], [-0.079, 0.4105], [-0.075, 0.4087], [-0.065, 0.408], [-0.055, 0.4087]]},
        {tipo: 'dibujo', puntos: [[-0.037, 0.4055], [-0.04, 0.4073], [-0.05, 0.408], [-0.06, 0.4073], [-0.064, 0.4055], [-0.06, 0.4037], [-0.05, 0.403], [-0.04, 0.4037]]},
        {tipo: 'dibujo', puntos: [[-0.067, 0.4055], [-0.07, 0.4073], [-0.08, 0.408], [-0.09, 0.4073], [-0.093, 0.4055], [-0.09, 0.4037], [-0.08, 0.403], [-0.07, 0.4037]]},
        {tipo: 'dibujo', puntos: [[0.079, 0.4105], [0.075, 0.4123], [0.065, 0.413], [0.055, 0.4123], [0.052, 0.4105], [0.055, 0.4087], [0.065, 0.408], [0.075, 0.4087]]},
        {tipo: 'dibujo', puntos: [[0.064, 0.4055], [0.06, 0.4073], [0.05, 0.408], [0.04, 0.4073], [0.037, 0.4055], [0.04, 0.4037], [0.05, 0.403], [0.06, 0.4037]]},
        {tipo: 'dibujo', puntos: [[0.093, 0.4055], [0.09, 0.4073], [0.08, 0.408], [0.07, 0.4073], [0.067, 0.4055], [0.07, 0.4037], [0.08, 0.403], [0.09, 0.4037]]},
        {tipo: 'dibujo', puntos: [[-0.03, 0.4125], [0.03, 0.4125], [0.015, 0.4095], [0.005, 0.4085], [0.005, 0.405], [0.018, 0.403], [-0.018, 0.403], [-0.005, 0.405], [-0.005, 0.4085], [-0.015, 0.4095]]},
        {tipo: 'dibujo', puntos: [[-0.165, 0.399], [-0.09, 0.3965], [0, 0.3978], [0.09, 0.3965], [0.165, 0.399], [0.16, 0.3885], [0.08, 0.3895], [0, 0.3905], [-0.08, 0.3895], [-0.155, 0.388]]},
        {tipo: 'dibujo', puntos: [[-0.205, 0.402], [-0.12, 0.4], [-0.11, 0.3965], [-0.165, 0.399], [-0.16, 0.394], [-0.195, 0.3955], [-0.175, 0.3985]]},
        {tipo: 'dibujo', puntos: [[0.205, 0.402], [0.12, 0.4], [0.11, 0.3965], [0.165, 0.399], [0.16, 0.394], [0.195, 0.3955], [0.175, 0.3985]]},
        {tipo: 'texto', y: [0.39, 0.394], ancho: 0.125, arco: 0.051, renglones: [{g: 0.004, largo: 1, palabras: [5]}]},
        // El castillo: sus torres, los techos, las ventanas y el campo.
        {tipo: 'dibujo', puntos: [[-0.41, 0.35], [-0.33, 0.352], [-0.32, 0.362], [-0.13, 0.3635], [-0.13, 0.3623], [-0.32, 0.3608], [-0.33, 0.3508], [-0.41, 0.3488]]},
        {tipo: 'dibujo', puntos: [[-0.115, 0.3785], [-0.07, 0.3785], [-0.07, 0.372], [-0.08, 0.37], [-0.08, 0.36], [-0.115, 0.36], [-0.115, 0.37], [-0.125, 0.373]]},
        {tipo: 'dibujo', puntos: [[-0.09, 0.3785], [-0.09, 0.3805], [-0.08, 0.3805], [-0.08, 0.3785]]},
        {tipo: 'dibujo', puntos: [[0.08, 0.369], [0.13, 0.369], [0.13, 0.349], [0.085, 0.349]]},
        {tipo: 'dibujo', puntos: [[0.12, 0.369], [0.12, 0.3715], [0.13, 0.3715], [0.13, 0.369]]},
        {tipo: 'dibujo', puntos: [[-0.08, 0.3635], [0.085, 0.366], [0.085, 0.3648], [-0.08, 0.3623]]},
        {tipo: 'dibujo', puntos: [[-0.13, 0.36], [0.09, 0.359], [0.095, 0.335], [-0.13, 0.334]]},
        {tipo: 'dibujo', puntos: [[-0.35, 0.3505], [-0.13, 0.351], [-0.13, 0.334], [-0.35, 0.336]]},
        {tipo: 'dibujo', puntos: [[-0.32, 0.362], [-0.13, 0.3625], [-0.14, 0.355], [-0.29, 0.354]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.359], [0.42, 0.3585], [0.42, 0.3535], [0.2, 0.3525]]},
        {tipo: 'dibujo', puntos: [[0.55, 0.355], [0.77, 0.3555], [0.78, 0.351], [0.55, 0.35]]},
        {tipo: 'dibujo', puntos: [[-0.097, 0.3443], [-0.097, 0.3467], [-0.083, 0.3467], [-0.083, 0.3443]]},
        {tipo: 'dibujo', puntos: [[-0.037, 0.3443], [-0.037, 0.3467], [-0.023, 0.3467], [-0.023, 0.3443]]},
        {tipo: 'dibujo', puntos: [[0.023, 0.3443], [0.023, 0.3467], [0.037, 0.3467], [0.037, 0.3443]]},
        {tipo: 'dibujo', puntos: [[-0.097, 0.3383], [-0.097, 0.3407], [-0.083, 0.3407], [-0.083, 0.3383]]},
        {tipo: 'dibujo', puntos: [[-0.037, 0.3383], [-0.037, 0.3407], [-0.023, 0.3407], [-0.023, 0.3383]]},
        {tipo: 'dibujo', puntos: [[0.018, 0.3383], [0.018, 0.3407], [0.032, 0.3407], [0.032, 0.3383]]},
        {tipo: 'dibujo', puntos: [[0.053, 0.3383], [0.053, 0.3407], [0.067, 0.3407], [0.067, 0.3383]]},
        {tipo: 'dibujo', puntos: [[-0.317, 0.3383], [-0.317, 0.3407], [-0.303, 0.3407], [-0.303, 0.3383]]},
        {tipo: 'dibujo', puntos: [[-0.267, 0.3383], [-0.267, 0.3407], [-0.253, 0.3407], [-0.253, 0.3383]]},
        {tipo: 'dibujo', puntos: [[-0.217, 0.3383], [-0.217, 0.3407], [-0.203, 0.3407], [-0.203, 0.3383]]},
        {tipo: 'dibujo', puntos: [[-0.167, 0.3383], [-0.167, 0.3407], [-0.153, 0.3407], [-0.153, 0.3383]]},
        {tipo: 'dibujo', puntos: [[-0.297, 0.3458], [-0.297, 0.3482], [-0.283, 0.3482], [-0.283, 0.3458]]},
        {tipo: 'dibujo', puntos: [[-0.237, 0.3458], [-0.237, 0.3482], [-0.223, 0.3482], [-0.223, 0.3458]]},
        {tipo: 'dibujo', puntos: [[-0.177, 0.3458], [-0.177, 0.3482], [-0.163, 0.3482], [-0.163, 0.3458]]},
        {tipo: 'dibujo', puntos: [[0.243, 0.3533], [0.243, 0.3557], [0.257, 0.3557], [0.257, 0.3533]]},
        {tipo: 'dibujo', puntos: [[0.303, 0.3533], [0.303, 0.3557], [0.317, 0.3557], [0.317, 0.3533]]},
        {tipo: 'dibujo', puntos: [[0.363, 0.3533], [0.363, 0.3557], [0.377, 0.3557], [0.377, 0.3533]]},
        {tipo: 'dibujo', puntos: [[-0.2, 0.3285], [-0.1, 0.3305], [0, 0.3315], [0.1, 0.33], [0.13, 0.336], [0.2, 0.345], [0.27, 0.349], [0.37, 0.345], [0.44, 0.335], [0.4, 0.326], [0.38, 0.318], [0.25, 0.3195], [0.1, 0.3215], [-0.05, 0.3225], [-0.17, 0.323]]},
        {tipo: 'dibujo', puntos: [[-0.754, 0.343], [-0.74, 0.357], [-0.726, 0.343]]},
        {tipo: 'dibujo', puntos: [[-0.694, 0.342], [-0.68, 0.3545], [-0.666, 0.342]]},
        {tipo: 'dibujo', puntos: [[-0.514, 0.34], [-0.5, 0.353], [-0.486, 0.34]]},
        {tipo: 'dibujo', puntos: [[-0.474, 0.342], [-0.46, 0.355], [-0.446, 0.342]]},
        {tipo: 'dibujo', puntos: [[-0.314, 0.318], [-0.3, 0.329], [-0.286, 0.318]]},
        {tipo: 'dibujo', puntos: [[-0.164, 0.311], [-0.15, 0.324], [-0.136, 0.311]]},
        {tipo: 'dibujo', puntos: [[0.166, 0.357], [0.18, 0.3655], [0.194, 0.357]]},
        {tipo: 'dibujo', puntos: [[0.206, 0.357], [0.22, 0.366], [0.234, 0.357]]},
        {tipo: 'dibujo', puntos: [[0.676, 0.345], [0.69, 0.358], [0.704, 0.345]]},
        {tipo: 'dibujo', puntos: [[0.736, 0.344], [0.75, 0.3575], [0.764, 0.344]]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.331], [-0.6, 0.334], [-0.4, 0.332], [-0.2, 0.329], [-0.2, 0.3278], [-0.4, 0.3308], [-0.6, 0.3328], [-0.8, 0.3298]]},
        {tipo: 'dibujo', puntos: [[-0.62, 0.323], [-0.4, 0.3185], [-0.1, 0.3165], [0.2, 0.318], [0.5, 0.3215], [0.65, 0.328], [0.8, 0.34], [0.8, 0.3388], [0.65, 0.3268], [0.5, 0.3203], [0.2, 0.3168], [-0.1, 0.3153], [-0.4, 0.3173], [-0.62, 0.3218]]},
        {tipo: 'dibujo', puntos: [[0.44, 0.335], [0.6, 0.334], [0.78, 0.345], [0.78, 0.3438], [0.6, 0.3328], [0.44, 0.3338]]},
        {tipo: 'dibujo', puntos: [[-0.74, 0.3525], [-0.55, 0.348], [-0.41, 0.347], [-0.41, 0.3458], [-0.55, 0.3468], [-0.74, 0.3513]]},
        // San Angelo manuscrito, calcado con sus rasgos.
        {tipo: 'dibujo', puntos: [[0.207, 0.2574], [0.191, 0.2582], [0.197, 0.2603], [0.238, 0.2645], [0.304, 0.2691], [0.275, 0.2685], [0.264, 0.2701], [0.22, 0.2679], [0.206, 0.2691], [0.209, 0.271], [0.271, 0.2788], [0.23, 0.276], [0.159, 0.2685], [0.14, 0.2683], [0.218, 0.2783], [0.183, 0.2771], [0.216, 0.2797], [0.23, 0.2794], [0.236, 0.2778], [0.269, 0.2797], [0.282, 0.2797], [0.292, 0.2783], [0.281, 0.276], [0.221, 0.2696], [0.225, 0.269], [0.264, 0.2713], [0.303, 0.2763], [0.348, 0.2794], [0.368, 0.2802], [0.411, 0.2796], [0.357, 0.272], [0.416, 0.2779], [0.467, 0.2802], [0.474, 0.2786], [0.456, 0.2761], [0.405, 0.2738], [0.387, 0.2714], [0.385, 0.2697], [0.403, 0.2695], [0.445, 0.2725], [0.507, 0.2818], [0.568, 0.289], [0.617, 0.2929], [0.622, 0.2912], [0.615, 0.2895], [0.546, 0.2813], [0.481, 0.2752], [0.455, 0.2698], [0.499, 0.2721], [0.54, 0.2782], [0.579, 0.281], [0.596, 0.2796], [0.584, 0.2751], [0.692, 0.2825], [0.718, 0.2825], [0.734, 0.2804], [0.725, 0.275], [0.692, 0.2713], [0.678, 0.2718], [0.673, 0.2737], [0.694, 0.2766], [0.701, 0.2752], [0.683, 0.2735], [0.684, 0.2727], [0.698, 0.2728], [0.714, 0.2747], [0.725, 0.2786], [0.723, 0.2804], [0.711, 0.2815], [0.685, 0.2812], [0.654, 0.2794], [0.568, 0.2735], [0.518, 0.2687], [0.504, 0.2692], [0.498, 0.2708], [0.449, 0.2685], [0.436, 0.2707], [0.39, 0.2682], [0.374, 0.2692], [0.368, 0.2716], [0.325, 0.2688], [0.25, 0.26]]},
        {tipo: 'dibujo', puntos: [[0.134, 0.2641], [0.1, 0.2649], [0.085, 0.2688], [0.126, 0.2789], [0.098, 0.2786], [0.051, 0.2728], [0, 0.2685], [-0.088, 0.2653], [-0.123, 0.2664], [-0.146, 0.2685], [-0.157, 0.2706], [-0.157, 0.2745], [-0.126, 0.2792], [-0.088, 0.282], [-0.042, 0.2833], [0.009, 0.282], [0.023, 0.2794], [0.02, 0.2778], [0.002, 0.2748], [-0.029, 0.2726], [-0.073, 0.2723], [-0.093, 0.2741], [-0.097, 0.2757], [-0.088, 0.2766], [-0.077, 0.2734], [-0.059, 0.2728], [-0.01, 0.2747], [0.012, 0.2788], [0.008, 0.2804], [-0.018, 0.2825], [-0.086, 0.2812], [-0.144, 0.2755], [-0.151, 0.2714], [-0.135, 0.2683], [-0.097, 0.2666], [-0.057, 0.2677], [0.01, 0.2727], [0.062, 0.2783], [0.046, 0.2791], [0.08, 0.2801], [0.194, 0.2918], [0.247, 0.2951], [0.295, 0.2964], [0.167, 0.2806], [0.187, 0.2798], [0.154, 0.2787], [0.105, 0.2714], [0.096, 0.2675], [0.11, 0.2654], [0.137, 0.2651], [0.165, 0.267]]},
        {tipo: 'dibujo', puntos: [[-0.262, 0.2682], [-0.286, 0.2682], [-0.296, 0.2698], [-0.228, 0.2778], [-0.229, 0.2787], [-0.281, 0.2752], [-0.341, 0.2687], [-0.388, 0.2685], [-0.399, 0.2709], [-0.434, 0.2688], [-0.444, 0.2709], [-0.423, 0.2746], [-0.368, 0.2789], [-0.31, 0.2791], [-0.374, 0.2717], [-0.386, 0.2698], [-0.381, 0.269], [-0.341, 0.2711], [-0.273, 0.2792], [-0.256, 0.2794], [-0.253, 0.2783], [-0.225, 0.2794], [-0.213, 0.2783], [-0.215, 0.277], [-0.282, 0.2692], [-0.249, 0.2695], [-0.19, 0.2739], [-0.216, 0.271]]},
        {tipo: 'dibujo', puntos: [[-0.526, 0.2685], [-0.564, 0.2685], [-0.599, 0.2703], [-0.548, 0.2692], [-0.498, 0.2716], [-0.444, 0.2786], [-0.418, 0.2863], [-0.463, 0.2833], [-0.462, 0.2794], [-0.489, 0.2756], [-0.533, 0.2733], [-0.564, 0.2739], [-0.533, 0.2739], [-0.499, 0.2755], [-0.471, 0.2788], [-0.469, 0.2824], [-0.531, 0.2803], [-0.597, 0.282], [-0.621, 0.2763], [-0.622, 0.2783], [-0.602, 0.2827], [-0.557, 0.2808], [-0.498, 0.2818], [-0.477, 0.284], [-0.507, 0.2856], [-0.544, 0.2857], [-0.587, 0.2835], [-0.54, 0.2862], [-0.507, 0.2861], [-0.463, 0.2842], [-0.406, 0.2886], [-0.352, 0.2978], [-0.333, 0.299], [-0.318, 0.2987], [-0.314, 0.2974], [-0.33, 0.2947], [-0.408, 0.2868], [-0.418, 0.2801], [-0.441, 0.2744], [-0.474, 0.2708]]},
        // La uva, TOSCANA y los tres renglones de Castello Banfi.
        {tipo: 'texto', y: [0.228, 0.24], ancho: 0.396, x: -0.005, renglones: [{g: 0.012, largo: 1, palabras: [5, 6]}]},
        {tipo: 'texto', y: [0.1948, 0.2063], ancho: 0.239, x: -0.012, renglones: [{g: 0.0115, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.1885, 0.1925], ancho: 0.042, x: -0.013, renglones: [{g: 0.004, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.1722, 0.1767], ancho: 0.228, x: -0.012, renglones: [{g: 0.0045, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.1578, 0.1683], ancho: 0.405, x: -0.009, renglones: [{g: 0.0105, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'texto', y: [0.1502, 0.1537], ancho: 0.229, x: -0.012, renglones: [{g: 0.0035, largo: 1, palabras: [10]}]},
        // El escudo en relieve del vidrio, con su corona y su cinta.
        {tipo: 'dibujo', puntos: [[-0.28, 0.671], [-0.18, 0.6725], [-0.04, 0.673], [0.08, 0.671], [0.14, 0.668], [0.14, 0.6668], [0.08, 0.6698], [-0.04, 0.6718], [-0.18, 0.6713], [-0.28, 0.6698]]},
        {tipo: 'dibujo', puntos: [[-0.236, 0.6725], [-0.236, 0.6765], [-0.224, 0.6765], [-0.224, 0.6725]]},
        {tipo: 'dibujo', puntos: [[-0.176, 0.6725], [-0.176, 0.6765], [-0.164, 0.6765], [-0.164, 0.6725]]},
        {tipo: 'dibujo', puntos: [[-0.126, 0.6725], [-0.126, 0.6765], [-0.114, 0.6765], [-0.114, 0.6725]]},
        {tipo: 'dibujo', puntos: [[-0.076, 0.6725], [-0.076, 0.6765], [-0.064, 0.6765], [-0.064, 0.6725]]},
        {tipo: 'dibujo', puntos: [[-0.026, 0.6725], [-0.026, 0.6765], [-0.014, 0.6765], [-0.014, 0.6725]]},
        {tipo: 'dibujo', puntos: [[0.034, 0.6725], [0.034, 0.6765], [0.046, 0.6765], [0.046, 0.6725]]},
        {tipo: 'dibujo', puntos: [[0.084, 0.6725], [0.084, 0.6765], [0.096, 0.6765], [0.096, 0.6725]]},
        {tipo: 'dibujo', puntos: [[-0.27, 0.668], [-0.243, 0.656], [-0.19, 0.6535], [-0.05, 0.6525], [0.09, 0.6535], [0.14, 0.668], [0.14, 0.6668], [0.09, 0.6523], [-0.05, 0.6513], [-0.19, 0.6523], [-0.243, 0.6548], [-0.27, 0.6668]]},
        {tipo: 'dibujo', puntos: [[-0.297, 0.648], [0.197, 0.648], [0.197, 0.595], [0.15, 0.59], [0, 0.587], [-0.05, 0.581], [-0.1, 0.587], [-0.25, 0.59], [-0.297, 0.595]]},
        {tipo: 'dibujo', puntos: [[-0.297, 0.613], [0.197, 0.613], [0.197, 0.6118], [-0.297, 0.6118]]},
        {tipo: 'dibujo', puntos: [[-0.05, 0.645], [-0.02, 0.638], [0.05, 0.641], [0.14, 0.645], [0.09, 0.634], [0.02, 0.629], [-0.05, 0.619], [-0.12, 0.629], [-0.19, 0.634], [-0.24, 0.645], [-0.15, 0.641], [-0.08, 0.638]]},
        {tipo: 'dibujo', puntos: [[-0.166, 0.604], [-0.173, 0.6072], [-0.19, 0.6085], [-0.207, 0.6072], [-0.214, 0.604], [-0.207, 0.6008], [-0.19, 0.5995], [-0.173, 0.6008]]},
        {tipo: 'dibujo', puntos: [[-0.196, 0.595], [-0.203, 0.5982], [-0.22, 0.5995], [-0.237, 0.5982], [-0.244, 0.595], [-0.237, 0.5918], [-0.22, 0.5905], [-0.203, 0.5918]]},
        {tipo: 'dibujo', puntos: [[-0.141, 0.595], [-0.148, 0.5982], [-0.165, 0.5995], [-0.182, 0.5982], [-0.189, 0.595], [-0.182, 0.5918], [-0.165, 0.5905], [-0.148, 0.5918]]},
        {tipo: 'dibujo', puntos: [[0.074, 0.604], [0.067, 0.6072], [0.05, 0.6085], [0.033, 0.6072], [0.026, 0.604], [0.033, 0.6008], [0.05, 0.5995], [0.067, 0.6008]]},
        {tipo: 'dibujo', puntos: [[0.044, 0.595], [0.037, 0.5982], [0.02, 0.5995], [0.003, 0.5982], [-0.004, 0.595], [0.003, 0.5918], [0.02, 0.5905], [0.037, 0.5918]]},
        {tipo: 'dibujo', puntos: [[0.104, 0.595], [0.097, 0.5982], [0.08, 0.5995], [0.063, 0.5982], [0.056, 0.595], [0.063, 0.5918], [0.08, 0.5905], [0.097, 0.5918]]},
        {tipo: 'dibujo', puntos: [[-0.11, 0.606], [-0.05, 0.601], [-0.05, 0.592], [-0.05, 0.5908], [-0.05, 0.5998], [-0.11, 0.6048]]},
        {tipo: 'dibujo', puntos: [[-0.47, 0.589], [-0.315, 0.589], [-0.33, 0.58], [-0.17, 0.577], [0, 0.5775], [0.17, 0.58], [0.2, 0.586], [0.22, 0.58], [0.32, 0.577], [0.367, 0.568], [0.27, 0.567], [0.2, 0.556], [0.05, 0.5595], [-0.12, 0.56], [-0.33, 0.5545], [-0.37, 0.568], [-0.47, 0.569], [-0.42, 0.579]]},
        {tipo: 'texto', y: [0.5603, 0.5707], ancho: 0.254, x: -0.08, arco: 0.034, renglones: [{g: 0.0105, largo: 1, palabras: [5]}]},
        // La cápsula morada: los anillos de la rosca y el nombre de pie, calcado.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.811], [-1.15, 0.811]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.948], [1.15, 0.948], [1.15, 0.9468], [-1.15, 0.9468]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9405], [1.15, 0.9405], [1.15, 0.9393], [-1.15, 0.9393]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9305], [1.15, 0.9305], [1.15, 0.9293], [-1.15, 0.9293]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.925], [1.15, 0.925], [1.15, 0.9238], [-1.15, 0.9238]]},
        {tipo: 'dibujo', puntos: [[0.085, 0.8799], [0.082, 0.8787], [0.071, 0.8791], [0.051, 0.8822], [0.028, 0.8871], [0.031, 0.8849], [0.024, 0.8841], [0.034, 0.8808], [0.028, 0.8798], [0.019, 0.88], [-0.019, 0.8846], [-0.005, 0.8816], [0.031, 0.8763], [0.032, 0.8749], [-0.017, 0.8807], [-0.011, 0.8781], [-0.023, 0.8805], [-0.022, 0.8816], [-0.014, 0.882], [-0.023, 0.8845], [-0.023, 0.8854], [-0.017, 0.8862], [-0.005, 0.8854], [0.026, 0.8809], [0.029, 0.8812], [0.018, 0.8841], [-0.007, 0.887], [-0.022, 0.8904], [-0.026, 0.8918], [-0.023, 0.895], [0.014, 0.891], [-0.015, 0.8954], [-0.026, 0.8992], [-0.018, 0.8997], [-0.006, 0.8984], [0.005, 0.8946], [0.017, 0.8933], [0.025, 0.8931], [0.026, 0.8944], [0.012, 0.8976], [-0.034, 0.9022], [-0.069, 0.9067], [-0.088, 0.9104], [-0.079, 0.9107], [-0.071, 0.9102], [-0.031, 0.9051], [-0.001, 0.9002], [0.025, 0.8983], [0.014, 0.9016], [-0.016, 0.9046], [-0.03, 0.9075], [-0.023, 0.9088], [-0.001, 0.9079], [-0.037, 0.9159], [-0.037, 0.9179], [-0.027, 0.9191], [0, 0.9184], [0.018, 0.9159], [0.015, 0.9149], [0.006, 0.9145], [-0.008, 0.9161], [-0.001, 0.9166], [0.007, 0.9153], [0.011, 0.9153], [0.01, 0.9164], [0.001, 0.9176], [-0.018, 0.9184], [-0.027, 0.9182], [-0.032, 0.9173], [-0.031, 0.9154], [-0.022, 0.9131], [0.007, 0.9067], [0.03, 0.903], [0.028, 0.902], [0.02, 0.9015], [0.031, 0.8979], [0.021, 0.8969], [0.033, 0.8935], [0.028, 0.8923], [0.016, 0.8918], [0.03, 0.8886], [0.073, 0.8831]]},
        {tipo: 'dibujo', puntos: [[0.053, 0.8744], [0.049, 0.8719], [0.03, 0.8708], [-0.019, 0.8738], [-0.018, 0.8718], [0.01, 0.8683], [0.031, 0.8645], [0.047, 0.8579], [0.042, 0.8553], [0.031, 0.8536], [0.021, 0.8528], [0.002, 0.8528], [-0.021, 0.8551], [-0.035, 0.8579], [-0.041, 0.8614], [-0.035, 0.8651], [-0.022, 0.8662], [-0.014, 0.866], [0.001, 0.8646], [0.011, 0.8623], [0.013, 0.859], [0.004, 0.8576], [-0.004, 0.8573], [-0.008, 0.8579], [0.007, 0.8587], [0.01, 0.8601], [0.001, 0.8637], [-0.019, 0.8654], [-0.027, 0.8651], [-0.037, 0.8631], [-0.031, 0.8581], [-0.003, 0.8538], [0.017, 0.8532], [0.032, 0.8544], [0.041, 0.8573], [0.035, 0.8602], [0.011, 0.8652], [-0.017, 0.8691], [-0.02, 0.8679], [-0.025, 0.8704], [-0.082, 0.8789], [-0.099, 0.8828], [-0.105, 0.8864], [-0.028, 0.8769], [-0.024, 0.8784], [-0.018, 0.8759], [0.017, 0.8723], [0.036, 0.8716], [0.046, 0.8727], [0.048, 0.8747], [0.039, 0.8767]]},
        {tipo: 'dibujo', puntos: [[0.033, 0.845], [0.033, 0.8432], [0.025, 0.8425], [-0.014, 0.8475], [-0.018, 0.8474], [-0.001, 0.8436], [0.03, 0.8391], [0.031, 0.8356], [0.02, 0.8348], [0.03, 0.8322], [0.02, 0.8315], [0.002, 0.833], [-0.019, 0.8371], [-0.02, 0.8414], [0.016, 0.8367], [0.025, 0.8358], [0.029, 0.8361], [0.019, 0.8391], [-0.021, 0.8442], [-0.022, 0.8454], [-0.017, 0.8457], [-0.022, 0.8477], [-0.017, 0.8486], [-0.01, 0.8485], [0.028, 0.8435], [0.026, 0.846], [0.005, 0.8503], [0.019, 0.8484]]},
        {tipo: 'dibujo', puntos: [[0.031, 0.8254], [0.031, 0.8225], [0.023, 0.8199], [0.028, 0.8237], [0.016, 0.8274], [-0.018, 0.8315], [-0.056, 0.8334], [-0.041, 0.83], [-0.022, 0.8301], [-0.003, 0.8281], [0.008, 0.8248], [0.005, 0.8225], [0.005, 0.8248], [-0.003, 0.8274], [-0.019, 0.8295], [-0.037, 0.8296], [-0.026, 0.825], [-0.035, 0.8201], [-0.007, 0.8183], [-0.017, 0.8182], [-0.038, 0.8197], [-0.029, 0.8231], [-0.034, 0.8274], [-0.044, 0.829], [-0.052, 0.8268], [-0.053, 0.824], [-0.042, 0.8208], [-0.055, 0.8243], [-0.055, 0.8268], [-0.045, 0.83], [-0.067, 0.8343], [-0.112, 0.8383], [-0.118, 0.8397], [-0.116, 0.8408], [-0.11, 0.8411], [-0.097, 0.8399], [-0.058, 0.8341], [-0.025, 0.8334], [0.003, 0.8317], [0.02, 0.8292]]}
      ],
    },
    ridge_east_bench: {
      name: "Ridge East Bench Zinfandel", asp: 4.158, yFull: 0.779, pourable: true,
      // La de Ridge East Bench Zinfandel de 750 (tanda 19), la de 2024 de la bodega y
      // de sus facturas. yFull vista en el cuello, bajo el corcho.
      p: [[0,0.3885], [0.0035,0.7194], [0.0087,0.8849], [0.0138,0.9424], [0.0294,0.9856], [0.0588,1], [0.6194,0.9998], [0.6471,0.9671], [0.6747,0.8953], [0.7076,0.7393], [0.7457,0.4876], [0.763,0.43], [0.8149,0.382], [0.8875,0.3667], [0.9535,0.364], [0.9575,0.387], [0.985,0.387], [0.9915,0.36], [1,0.24]],
      // Las marcas (tanda 19, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta blanca y sus cuatro rayas.
        {tipo: 'dibujo', puntos: [[-0.99, 0.517], [0, 0.518], [0.977, 0.517], [0.985, 0.2025], [0.5, 0.1985], [0, 0.197], [-0.5, 0.1985], [-0.985, 0.202]]},
        {tipo: 'dibujo', puntos: [[-0.96, 0.5055], [0, 0.505], [0.945, 0.5055], [0.945, 0.5043], [0, 0.5038], [-0.96, 0.5043]]},
        {tipo: 'dibujo', puntos: [[-0.96, 0.4565], [0, 0.4555], [0.945, 0.4565], [0.945, 0.4553], [0, 0.4543], [-0.96, 0.4553]]},
        {tipo: 'dibujo', puntos: [[-0.96, 0.4078], [0, 0.406], [0.945, 0.4078], [0.945, 0.4066], [0, 0.4048], [-0.96, 0.4066]]},
        {tipo: 'dibujo', puntos: [[-0.96, 0.359], [0, 0.3565], [0.945, 0.359], [0.945, 0.3578], [0, 0.3553], [-0.96, 0.3578]]},
        // RIDGE, el año, EAST BENCH y ZINFANDEL, a su tamaño.
        {tipo: 'texto', y: [0.4627, 0.4982], ancho: 0.42, x: -0.52, renglones: [{g: 0.0355, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'texto', y: [0.4627, 0.4982], ancho: 0.285, x: 0.628, renglones: [{g: 0.0355, largo: 1, justo: true, palabras: [4]}]},
        {tipo: 'texto', y: [0.414, 0.449], ancho: 0.288, x: -0.642, renglones: [{g: 0.035, largo: 1, justo: true, palabras: [4]}]},
        {tipo: 'texto', y: [0.414, 0.449], ancho: 0.53, x: 0.315, renglones: [{g: 0.035, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'texto', y: [0.3635, 0.3985], ancho: 0.835, x: -0.105, renglones: [{g: 0.035, largo: 1, justo: true, palabras: [9]}]},
        // La letra chica.
        {tipo: 'texto', y: [0.2663, 0.2747], ancho: 0.246, x: -0.709, rot: -1, renglones: [{g: 0.0085, largo: 1, palabras: [7, 5]}]},
        {tipo: 'texto', y: [0.2528, 0.2612], ancho: 0.268, x: -0.688, rot: -0.9, renglones: [{g: 0.0085, largo: 1, palabras: [3, 5, 6]}]},
        {tipo: 'texto', y: [0.2422, 0.2507], ancho: 0.253, x: -0.703, rot: -0.9, renglones: [{g: 0.0085, largo: 1, palabras: [6, 6]}]},
        {tipo: 'texto', y: [0.2663, 0.2747], ancho: 0.367, x: 0.22, rot: 0.6, renglones: [{g: 0.0085, largo: 1, palabras: [4, 9]}]},
        {tipo: 'texto', y: [0.2415, 0.25], ancho: 0.528, x: 0.381, rot: 1.6, renglones: [{g: 0.0085, largo: 1, palabras: [5, 7, 2, 6]}]},
        {tipo: 'texto', y: [0.2317, 0.2402], ancho: 0.934, x: -0.022, arco: -0.009, renglones: [{g: 0.0085, largo: 1, palabras: [6, 8, 1, 7, 2, 5, 9]}]},
        {tipo: 'texto', y: [0.2208, 0.2293], ancho: 0.913, x: -0.043, arco: -0.009, renglones: [{g: 0.0085, largo: 1, palabras: [3, 6, 7, 5, 10, 2, 5]}]},
        // La cápsula plateada, con su labio.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.888], [-1.15, 0.888]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9575], [1.15, 0.9575], [1.15, 0.9563], [-1.15, 0.9563]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.984], [1.15, 0.984], [1.15, 0.9828], [-1.15, 0.9828]]}
      ],
    },
    roederer: {
      name: "Roederer Estate Brut", asp: 3.651, yFull: 0.773, pourable: true,
      // La de Roederer Estate Brut de 750 (tanda 19), de la foto de wine.com. La línea
      // del líquido queda bajo el papel del cuello: yFull, el 95 % del volumen.
      p: [[0,0.327], [0.0042,0.6236], [0.0125,0.81], [0.0208,0.8936], [0.0417,0.9637], [0.0719,0.9923], [0.3708,0.9997], [0.4104,0.9798], [0.4562,0.9192], [0.6135,0.5524], [0.6667,0.4624], [0.7271,0.3898], [0.7958,0.3431], [0.8417,0.331], [0.8677,0.3444], [0.8833,0.4104], [0.9812,0.3566], [0.9865,0.3341], [0.9917,0.2778], [1,0.0839]],
      // Las marcas (tanda 19, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta negra, con su copete, y los dos filetes dorados.
        {tipo: 'dibujo', puntos: [[-0.948, 0.267], [-0.77, 0.264], [-0.572, 0.2605], [-0.473, 0.2605], [-0.414, 0.2645], [-0.362, 0.2735], [-0.2, 0.2735], [-0.176, 0.2795], [-0.018, 0.2815], [0.18, 0.2795], [0.2, 0.2735], [0.352, 0.273], [0.398, 0.264], [0.467, 0.26], [0.616, 0.2595], [0.948, 0.2645], [0.949, 0.0715], [0.5, 0.0645], [0, 0.059], [-0.5, 0.066], [-0.939, 0.0745]]},
        {tipo: 'dibujo', puntos: [[-0.932, 0.26], [-0.513, 0.2535], [-0.434, 0.2545], [-0.374, 0.2605], [-0.325, 0.2675], [-0.206, 0.2685], [-0.156, 0.2755], [0, 0.277], [0.156, 0.2755], [0.204, 0.2685], [0.329, 0.267], [0.378, 0.26], [0.428, 0.2545], [0.497, 0.2515], [0.616, 0.2525], [0.933, 0.259], [0.925, 0.0775], [0.5, 0.0695], [0, 0.065], [-0.5, 0.0705], [-0.925, 0.0785]]},
        {tipo: 'dibujo', puntos: [[-0.913, 0.2555], [-0.498, 0.249], [-0.421, 0.25], [-0.363, 0.256], [-0.315, 0.263], [-0.2, 0.264], [-0.151, 0.271], [0, 0.2725], [0.151, 0.271], [0.198, 0.264], [0.319, 0.2625], [0.367, 0.2555], [0.415, 0.25], [0.482, 0.247], [0.604, 0.248], [0.914, 0.2545], [0.906, 0.0813], [0.485, 0.0733], [0, 0.0688], [-0.485, 0.0743], [-0.906, 0.0823]]},
        // El escudo de RE con sus filos, calcado, y la cinta con sus rizos.
        {tipo: 'dibujo', puntos: [[-0.11, 0.2595], [0.1, 0.259], [0.175, 0.2495], [0.17, 0.2275], [0.1, 0.2185], [-0.05, 0.2245], [-0.16, 0.2315], [-0.165, 0.25]]},
        {tipo: 'dibujo', puntos: [[-0.085, 0.255], [0.08, 0.2545], [0.137, 0.2465], [0.135, 0.23], [0.075, 0.219], [-0.04, 0.2235], [-0.125, 0.23], [-0.127, 0.247]]},
        {tipo: 'texto', y: [0.2352, 0.2477], ancho: 0.035, x: -0.041, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.2278, 0.2403], ancho: 0.034, x: 0.049, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'dibujo', puntos: [[-0.315, 0.234], [-0.2, 0.2315], [-0.08, 0.225], [0.04, 0.219], [0.16, 0.217], [0.3, 0.2185], [0.3, 0.207], [0.16, 0.2055], [0.03, 0.2065], [-0.1, 0.2125], [-0.22, 0.219], [-0.315, 0.2215]]},
        {tipo: 'texto', y: [0.217, 0.2225], ancho: 0.288, x: -0.008, rot: -11.3, arco: -0.045, renglones: [{g: 0.0055, largo: 1, palabras: [8, 6]}]},
        {tipo: 'dibujo', puntos: [[-0.315, 0.234], [-0.36, 0.232], [-0.37, 0.215], [-0.3, 0.206], [-0.27, 0.2085], [-0.31, 0.2135], [-0.29, 0.219], [-0.22, 0.219], [-0.17, 0.2125], [-0.19, 0.2085], [-0.22, 0.2105], [-0.22, 0.2093], [-0.19, 0.2073], [-0.17, 0.2113], [-0.22, 0.2178], [-0.29, 0.2178], [-0.31, 0.2123], [-0.27, 0.2073], [-0.3, 0.2048], [-0.37, 0.2138], [-0.36, 0.2308], [-0.315, 0.2328]]},
        {tipo: 'dibujo', puntos: [[0.3, 0.2185], [0.345, 0.222], [0.35, 0.231], [0.31, 0.234], [0.28, 0.2315], [0.33, 0.2285], [0.33, 0.2273], [0.28, 0.2303], [0.31, 0.2328], [0.35, 0.2298], [0.345, 0.2208], [0.3, 0.2173]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.2175], [0.2, 0.23], [0.23, 0.2335], [0.27, 0.2305], [0.25, 0.227], [0.28, 0.2255], [0.3, 0.2185], [0.3, 0.2173], [0.28, 0.2243], [0.25, 0.2258], [0.27, 0.2293], [0.23, 0.2323], [0.2, 0.2288], [0.2, 0.2163]]},
        // ROEDERER ESTATE a su tamaño, en sonrisa, con el rasgo de su R.
        {tipo: 'texto', y: [0.1732, 0.1948], ancho: 0.87, arco: -0.023, renglones: [{g: 0.0215, largo: 1, palabras: [8, 6]}]},
        {tipo: 'dibujo', puntos: [[-0.8, 0.176], [-0.77, 0.168], [-0.72, 0.1635], [-0.655, 0.1635], [-0.655, 0.1623], [-0.72, 0.1623], [-0.77, 0.1668], [-0.8, 0.1748]]},
        // BRUT y los dos renglones del pie, en sonrisa.
        {tipo: 'texto', y: [0.1268, 0.1413], ancho: 0.222, x: 0.008, renglones: [{g: 0.0145, largo: 1, justo: true, palabras: [4]}]},
        {tipo: 'texto', y: [0.0955, 0.105], ancho: 0.489, arco: -0.015, renglones: [{g: 0.0095, largo: 1, palabras: [8, 6]}]},
        {tipo: 'texto', y: [0.085, 0.0935], ancho: 0.637, x: 0.006, arco: -0.012, renglones: [{g: 0.0085, largo: 1, palabras: [6, 7, 9, 4]}]},
        // El papel cobrizo, con su punta, el collar claro y el octágono dentado de RE.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.7], [0.313, 0.6995], [0.225, 0.689], [0.118, 0.678], [0, 0.675], [-0.114, 0.678], [-0.2, 0.685], [-0.35, 0.6985], [-1.15, 0.7]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.752], [-0.28, 0.752], [-0.21, 0.77], [0.17, 0.77], [0.246, 0.752], [1.15, 0.752], [1.15, 0.7], [0.313, 0.6995], [0.225, 0.689], [0.118, 0.678], [0, 0.675], [-0.114, 0.678], [-0.2, 0.685], [-0.35, 0.6985], [-1.15, 0.7]]},
        {tipo: 'dibujo', puntos: [[-0.19, 0.763], [0.146, 0.763], [0.25, 0.745], [0.218, 0.7065], [-0.006, 0.6875], [-0.24, 0.704], [-0.27, 0.746]]},
        {tipo: 'dibujo', puntos: [[-0.128, 0.7546], [-0.113, 0.7564], [-0.084, 0.7546], [-0.066, 0.7564], [-0.04, 0.7546], [-0.019, 0.7564], [0.004, 0.7546], [0.027, 0.7564], [0.047, 0.7546], [0.074, 0.7564], [0.091, 0.7546], [0.113, 0.7546], [0.135, 0.7543], [0.139, 0.7505], [0.163, 0.7499], [0.166, 0.7464], [0.191, 0.7455], [0.192, 0.7423], [0.204, 0.7403], [0.19, 0.7365], [0.202, 0.7342], [0.188, 0.7308], [0.2, 0.7281], [0.187, 0.7251], [0.198, 0.7219], [0.185, 0.7193], [0.196, 0.7158], [0.183, 0.7136], [0.182, 0.7107], [0.175, 0.7082], [0.146, 0.7078], [0.136, 0.705], [0.109, 0.7048], [0.097, 0.7019], [0.073, 0.7019], [0.059, 0.6987], [0.036, 0.6989], [0.02, 0.6956], [0, 0.696], [-0.02, 0.6955], [-0.038, 0.6988], [-0.061, 0.6985], [-0.077, 0.7017], [-0.102, 0.7016], [-0.115, 0.7045], [-0.143, 0.7046], [-0.154, 0.7074], [-0.184, 0.7077], [-0.192, 0.7102], [-0.206, 0.7125], [-0.194, 0.7163], [-0.208, 0.719], [-0.196, 0.7225], [-0.21, 0.7255], [-0.198, 0.7286], [-0.212, 0.732], [-0.2, 0.7347], [-0.214, 0.7385], [-0.202, 0.7408], [-0.202, 0.7442], [-0.177, 0.7454], [-0.176, 0.7491], [-0.153, 0.75], [-0.149, 0.754]]},
        {tipo: 'dibujo', puntos: [[-0.12, 0.7527], [0.105, 0.7527], [0.179, 0.7412], [0.17, 0.7117], [0, 0.6979], [-0.18, 0.7113], [-0.189, 0.7398]]},
        {tipo: 'dibujo', puntos: [[-0.085, 0.744], [0.07, 0.744], [0.113, 0.7365], [0.105, 0.718], [0, 0.709], [-0.115, 0.7175], [-0.125, 0.7355]]},
        {tipo: 'dibujo', puntos: [[-0.065, 0.7405], [0.055, 0.7405], [0.09, 0.734], [0.083, 0.72], [0, 0.713], [-0.09, 0.7195], [-0.1, 0.733]]},
        {tipo: 'texto', y: [0.7258, 0.7353], ancho: 0.062, x: -0.114, renglones: [{g: 0.0095, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.7212, 0.7308], ancho: 0.058, x: 0.063, renglones: [{g: 0.0095, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7485], [-0.3, 0.7485], [-0.3, 0.7473], [-1.15, 0.7473]]},
        {tipo: 'dibujo', puntos: [[0.28, 0.7485], [1.15, 0.7485], [1.15, 0.7473], [0.28, 0.7473]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.744], [-0.3, 0.744], [-0.3, 0.7428], [-1.15, 0.7428]]},
        {tipo: 'dibujo', puntos: [[0.28, 0.744], [1.15, 0.744], [1.15, 0.7428], [0.28, 0.7428]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7095], [-0.33, 0.7095], [-0.28, 0.7055], [-0.28, 0.7043], [-0.33, 0.7083], [-1.15, 0.7083]]},
        {tipo: 'dibujo', puntos: [[0.26, 0.7055], [0.31, 0.7095], [1.15, 0.7095], [1.15, 0.7083], [0.31, 0.7083], [0.26, 0.7043]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7055], [-0.33, 0.7055], [-0.28, 0.7015], [-0.28, 0.7003], [-0.33, 0.7043], [-1.15, 0.7043]]},
        {tipo: 'dibujo', puntos: [[0.26, 0.7015], [0.31, 0.7055], [1.15, 0.7055], [1.15, 0.7043], [0.31, 0.7043], [0.26, 0.7003]]},
        // El bozal: las costuras del papel y sus pliegues.
        {tipo: 'dibujo', puntos: [[-0.44, 0.8542], [-0.4, 0.8578], [-0.36, 0.8542], [-0.32, 0.8578], [-0.28, 0.8542], [-0.24, 0.8578], [-0.2, 0.8542], [-0.16, 0.8578], [-0.12, 0.8542], [-0.08, 0.8578], [-0.04, 0.8542], [0, 0.8578], [0.04, 0.8542], [0.08, 0.8578], [0.12, 0.8542], [0.16, 0.8578], [0.2, 0.8542], [0.24, 0.8578], [0.28, 0.8542], [0.32, 0.8578], [0.36, 0.8542], [0.4, 0.8578], [0.44, 0.8542], [0.44, 0.853], [0.4, 0.8566], [0.36, 0.853], [0.32, 0.8566], [0.28, 0.853], [0.24, 0.8566], [0.2, 0.853], [0.16, 0.8566], [0.12, 0.853], [0.08, 0.8566], [0.04, 0.853], [0, 0.8566], [-0.04, 0.853], [-0.08, 0.8566], [-0.12, 0.853], [-0.16, 0.8566], [-0.2, 0.853], [-0.24, 0.8566], [-0.28, 0.853], [-0.32, 0.8566], [-0.36, 0.853], [-0.4, 0.8566], [-0.44, 0.853]]},
        {tipo: 'dibujo', puntos: [[-0.44, 0.9467], [-0.4, 0.9503], [-0.36, 0.9467], [-0.32, 0.9503], [-0.28, 0.9467], [-0.24, 0.9503], [-0.2, 0.9467], [-0.16, 0.9503], [-0.12, 0.9467], [-0.08, 0.9503], [-0.04, 0.9467], [0, 0.9503], [0.04, 0.9467], [0.08, 0.9503], [0.12, 0.9467], [0.16, 0.9503], [0.2, 0.9467], [0.24, 0.9503], [0.28, 0.9467], [0.32, 0.9503], [0.36, 0.9467], [0.4, 0.9503], [0.44, 0.9467], [0.44, 0.9455], [0.4, 0.9491], [0.36, 0.9455], [0.32, 0.9491], [0.28, 0.9455], [0.24, 0.9491], [0.2, 0.9455], [0.16, 0.9491], [0.12, 0.9455], [0.08, 0.9491], [0.04, 0.9455], [0, 0.9491], [-0.04, 0.9455], [-0.08, 0.9491], [-0.12, 0.9455], [-0.16, 0.9491], [-0.2, 0.9455], [-0.24, 0.9491], [-0.28, 0.9455], [-0.32, 0.9491], [-0.36, 0.9455], [-0.4, 0.9491], [-0.44, 0.9455]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.881], [1.15, 0.881], [1.15, 0.8798], [-1.15, 0.8798]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.983], [0, 0.985], [1.15, 0.983], [1.15, 0.9818], [0, 0.9838], [-1.15, 0.9818]]},
        {tipo: 'dibujo', puntos: [[-0.303, 0.89], [-0.293, 0.975], [-0.287, 0.975], [-0.297, 0.89]]},
        {tipo: 'dibujo', puntos: [[-0.203, 0.915], [-0.213, 0.975], [-0.207, 0.975], [-0.197, 0.915]]},
        {tipo: 'dibujo', puntos: [[-0.143, 0.881], [-0.103, 0.98], [-0.097, 0.98], [-0.137, 0.881]]},
        {tipo: 'dibujo', puntos: [[-0.043, 0.905], [-0.033, 0.985], [-0.027, 0.985], [-0.037, 0.905]]},
        {tipo: 'dibujo', puntos: [[0.067, 0.91], [0.057, 0.98], [0.063, 0.98], [0.073, 0.91]]},
        {tipo: 'dibujo', puntos: [[0.157, 0.905], [0.177, 0.975], [0.183, 0.975], [0.163, 0.905]]},
        {tipo: 'dibujo', puntos: [[0.257, 0.89], [0.257, 0.978], [0.263, 0.978], [0.263, 0.89]]},
        {tipo: 'dibujo', puntos: [[0.327, 0.89], [0.317, 0.975], [0.323, 0.975], [0.333, 0.89]]}
      ],
    },
    // </tanda19>
    // <tanda20>
    hennessy: {
      name: "Hennessy VS", asp: 2.763, yFull: 0.631, base: [0.026, 0.043], pourable: true,
      // La de Hennessy V.S de 750 (tanda 20), la que da el código de barras de Crown.
      // El líquido llega a .631, a media curva del hombro: yFull, el 95 % del volumen.
      p: [[0,0.1721], [0.005,0.4439], [0.0112,0.6332], [0.0174,0.7261], [0.0249,0.7778], [0.0361,0.8095], [0.0535,0.8975], [0.1046,0.9289], [0.2727,0.9804], [0.4296,1], [0.477,0.9882], [0.5691,0.4427], [0.5841,0.3891], [0.6077,0.3406], [0.8767,0.2858], [0.9054,0.3061], [0.9813,0.2986], [0.9925,0.2866], [1,0.1989]],
      // Las marcas (tanda 20, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta crema, con sus esquinas redondas.
        {tipo: 'dibujo', puntos: [[-0.88, 0.388], [-0.875, 0.396], [-0.84, 0.4], [0.835, 0.4], [0.865, 0.396], [0.87, 0.388], [0.845, 0.27], [0.812, 0.16], [0.795, 0.143], [0.755, 0.1382], [0.4, 0.1335], [0, 0.132], [-0.4, 0.1335], [-0.77, 0.1385], [-0.815, 0.1435], [-0.83, 0.16], [-0.857, 0.27]]},
        // La guirnalda de parra con sus uvas, calcada.
        {tipo: 'dibujo', puntos: [[-0.281, 0.3355], [-0.295, 0.3425], [-0.306, 0.34], [-0.293, 0.3355], [-0.311, 0.3381], [-0.307, 0.3418], [-0.315, 0.344], [-0.307, 0.3465], [-0.318, 0.3481], [-0.298, 0.3496], [-0.335, 0.3559], [-0.317, 0.3565], [-0.323, 0.3596], [-0.307, 0.3585], [-0.302, 0.3624], [-0.271, 0.3602], [-0.289, 0.3531], [-0.266, 0.3539], [-0.238, 0.3583], [-0.263, 0.3624], [-0.247, 0.3633], [-0.258, 0.3649], [-0.256, 0.3681], [-0.214, 0.3673], [-0.209, 0.3706], [-0.178, 0.3743], [-0.162, 0.3705], [-0.162, 0.3667], [-0.194, 0.363], [-0.156, 0.3613], [-0.148, 0.354], [-0.176, 0.3535], [-0.19, 0.3474], [-0.219, 0.3448], [-0.241, 0.3462], [-0.262, 0.351], [-0.287, 0.3515], [-0.291, 0.3502], [-0.273, 0.3497], [-0.258, 0.345]]},
        {tipo: 'dibujo', puntos: [[-0.758, 0.2091], [-0.789, 0.211], [-0.791, 0.2126], [-0.778, 0.2145], [-0.799, 0.2147], [-0.8, 0.2192], [-0.787, 0.221], [-0.791, 0.2227], [-0.767, 0.2207], [-0.758, 0.2222], [-0.753, 0.2307], [-0.743, 0.2307], [-0.718, 0.2374], [-0.712, 0.2352], [-0.692, 0.2347], [-0.702, 0.2335], [-0.702, 0.2307], [-0.693, 0.2293], [-0.682, 0.2302], [-0.668, 0.227], [-0.672, 0.2229], [-0.656, 0.221], [-0.667, 0.2186], [-0.649, 0.2176], [-0.652, 0.2148], [-0.642, 0.213], [-0.656, 0.2105], [-0.686, 0.2128], [-0.705, 0.2121], [-0.732, 0.2186]]},
        {tipo: 'dibujo', puntos: [[-0.228, 0.1771], [-0.316, 0.1786], [-0.382, 0.1871], [-0.391, 0.1909], [-0.383, 0.1895], [-0.341, 0.1905], [-0.341, 0.1927], [-0.357, 0.1936], [-0.348, 0.1977], [-0.358, 0.1993], [-0.359, 0.2028], [-0.339, 0.1989], [-0.329, 0.1924], [-0.342, 0.1883], [-0.366, 0.1877], [-0.363, 0.1859], [-0.331, 0.1817], [-0.268, 0.1824], [-0.318, 0.1893], [-0.316, 0.1907], [-0.293, 0.1887], [-0.313, 0.1924], [-0.298, 0.194], [-0.296, 0.1971], [-0.309, 0.1965], [-0.293, 0.1997], [-0.252, 0.1936], [-0.266, 0.1859], [-0.243, 0.1817], [-0.21, 0.179]]},
        {tipo: 'dibujo', puntos: [[-0.744, 0.3411], [-0.789, 0.3446], [-0.782, 0.3485], [-0.763, 0.349], [-0.773, 0.3533], [-0.76, 0.352], [-0.754, 0.3531], [-0.765, 0.3575], [-0.782, 0.3593], [-0.789, 0.3647], [-0.769, 0.3602], [-0.755, 0.3597], [-0.749, 0.3558], [-0.729, 0.3561], [-0.724, 0.358], [-0.741, 0.3585], [-0.756, 0.3635], [-0.745, 0.3633], [-0.745, 0.3611], [-0.732, 0.3594], [-0.713, 0.3585], [-0.703, 0.3603], [-0.714, 0.3568], [-0.71, 0.3546], [-0.701, 0.3536], [-0.691, 0.3555], [-0.685, 0.3543], [-0.709, 0.3521], [-0.701, 0.3489], [-0.684, 0.3509], [-0.704, 0.3431]]},
        {tipo: 'dibujo', puntos: [[-0.519, 0.1724], [-0.567, 0.1725], [-0.585, 0.1765], [-0.569, 0.175], [-0.569, 0.1781], [-0.562, 0.1772], [-0.553, 0.1789], [-0.541, 0.1768], [-0.526, 0.1784], [-0.505, 0.1773], [-0.51, 0.1797], [-0.526, 0.1792], [-0.541, 0.1813], [-0.555, 0.1792], [-0.563, 0.1815], [-0.544, 0.1828], [-0.557, 0.1874], [-0.536, 0.1873], [-0.541, 0.1913], [-0.525, 0.1915], [-0.532, 0.189], [-0.521, 0.1873], [-0.511, 0.1893], [-0.517, 0.1915], [-0.507, 0.1905], [-0.498, 0.1916], [-0.512, 0.1868], [-0.508, 0.1845], [-0.493, 0.1855], [-0.484, 0.1827], [-0.471, 0.1832], [-0.471, 0.187], [-0.495, 0.1874], [-0.479, 0.1896], [-0.451, 0.1837], [-0.483, 0.1813], [-0.492, 0.179], [-0.472, 0.1775], [-0.49, 0.1769], [-0.496, 0.1742]]},
        {tipo: 'dibujo', puntos: [[-0.373, 0.3442], [-0.38, 0.3446], [-0.367, 0.3468], [-0.378, 0.3465], [-0.378, 0.3498], [-0.396, 0.3487], [-0.391, 0.346], [-0.399, 0.3484], [-0.394, 0.3512], [-0.373, 0.3534], [-0.393, 0.3568], [-0.375, 0.3577], [-0.387, 0.3608], [-0.376, 0.3607], [-0.371, 0.3627], [-0.386, 0.3632], [-0.393, 0.3655], [-0.379, 0.3652], [-0.385, 0.368], [-0.372, 0.3674], [-0.364, 0.371], [-0.359, 0.3669], [-0.332, 0.3674], [-0.332, 0.3624], [-0.366, 0.359], [-0.345, 0.3543], [-0.345, 0.3502]]},
        {tipo: 'dibujo', puntos: [[-0.753, 0.1792], [-0.762, 0.1803], [-0.737, 0.1849], [-0.714, 0.1971], [-0.744, 0.1982], [-0.762, 0.1955], [-0.74, 0.194], [-0.748, 0.1918], [-0.742, 0.1865], [-0.755, 0.1838], [-0.764, 0.1924], [-0.781, 0.1949], [-0.77, 0.1955], [-0.773, 0.2015], [-0.753, 0.1982], [-0.746, 0.1993], [-0.763, 0.2033], [-0.76, 0.2065], [-0.739, 0.1995], [-0.705, 0.2017], [-0.694, 0.1986], [-0.707, 0.1974], [-0.734, 0.1826], [-0.708, 0.1849], [-0.707, 0.1877], [-0.691, 0.1902], [-0.702, 0.1927], [-0.691, 0.1939], [-0.687, 0.1887], [-0.73, 0.18]]},
        {tipo: 'dibujo', puntos: [[-0.798, 0.2763], [-0.8, 0.2877], [-0.782, 0.2876], [-0.771, 0.2911], [-0.763, 0.3033], [-0.755, 0.2976], [-0.772, 0.2864], [-0.766, 0.2839], [-0.779, 0.2839], [-0.796, 0.2796], [-0.765, 0.2801], [-0.753, 0.2906], [-0.737, 0.2836], [-0.767, 0.2773]]},
        {tipo: 'dibujo', puntos: [[-0.767, 0.2565], [-0.8, 0.2578], [-0.8, 0.2668], [-0.787, 0.2722], [-0.767, 0.2716], [-0.756, 0.2668], [-0.779, 0.2615], [-0.77, 0.2584], [-0.761, 0.2629], [-0.751, 0.2621]]},
        {tipo: 'dibujo', puntos: [[-0.417, 0.1665], [-0.424, 0.1666], [-0.406, 0.1691], [-0.408, 0.1728], [-0.419, 0.1744], [-0.426, 0.1724], [-0.426, 0.1753], [-0.445, 0.1723], [-0.445, 0.174], [-0.433, 0.1769], [-0.419, 0.1764], [-0.397, 0.1815], [-0.417, 0.1822], [-0.417, 0.179], [-0.424, 0.1789], [-0.429, 0.1828], [-0.393, 0.1828], [-0.381, 0.1812], [-0.414, 0.1753], [-0.391, 0.177], [-0.376, 0.1758], [-0.376, 0.1787], [-0.368, 0.1715], [-0.386, 0.169], [-0.379, 0.1731], [-0.393, 0.1748], [-0.401, 0.1731], [-0.4, 0.1678]]},
        {tipo: 'dibujo', puntos: [[-0.765, 0.2365], [-0.8, 0.2394], [-0.794, 0.247], [-0.776, 0.2456], [-0.779, 0.244], [-0.796, 0.2444], [-0.787, 0.2418], [-0.761, 0.2453], [-0.782, 0.251], [-0.76, 0.2491], [-0.751, 0.246], [-0.771, 0.241], [-0.767, 0.2394], [-0.753, 0.2425], [-0.749, 0.241]]},
        {tipo: 'dibujo', puntos: [[-0.785, 0.3165], [-0.8, 0.3166], [-0.8, 0.3229], [-0.79, 0.3222], [-0.798, 0.3197], [-0.787, 0.3181], [-0.783, 0.3232], [-0.772, 0.3227], [-0.77, 0.325], [-0.779, 0.327], [-0.799, 0.3245], [-0.8, 0.326], [-0.775, 0.3306], [-0.78, 0.3372], [-0.764, 0.3309], [-0.772, 0.3278], [-0.761, 0.3257], [-0.763, 0.3219]]},
        {tipo: 'dibujo', puntos: [[-0.648, 0.244], [-0.695, 0.2488], [-0.72, 0.2543], [-0.724, 0.2519], [-0.714, 0.2497], [-0.724, 0.2487], [-0.732, 0.2579], [-0.72, 0.2564], [-0.691, 0.2568], [-0.707, 0.254]]},
        {tipo: 'dibujo', puntos: [[0.736, 0.1783], [0.701, 0.1812], [0.699, 0.1831], [0.71, 0.184], [0.68, 0.1986], [0.689, 0.2026], [0.694, 0.1995], [0.721, 0.1989], [0.713, 0.2025], [0.696, 0.2014], [0.715, 0.2072], [0.736, 0.2083], [0.725, 0.2145], [0.745, 0.217], [0.736, 0.2185], [0.725, 0.2166], [0.715, 0.2177], [0.687, 0.211], [0.674, 0.2119], [0.641, 0.2094], [0.631, 0.2123], [0.641, 0.2167], [0.697, 0.2179], [0.689, 0.2208], [0.675, 0.2193], [0.646, 0.2201], [0.667, 0.2226], [0.684, 0.2223], [0.683, 0.2263], [0.663, 0.2241], [0.658, 0.2257], [0.691, 0.2296], [0.684, 0.2335], [0.687, 0.2348], [0.697, 0.2338], [0.703, 0.237], [0.738, 0.2307], [0.742, 0.2249], [0.767, 0.2283], [0.777, 0.2251], [0.765, 0.2223], [0.779, 0.2221], [0.789, 0.2167], [0.77, 0.2101], [0.735, 0.2067], [0.757, 0.2005], [0.759, 0.1943], [0.737, 0.1856]]},
        {tipo: 'dibujo', puntos: [[0.259, 0.3449], [0.223, 0.3479], [0.217, 0.3534], [0.184, 0.3546], [0.188, 0.3606], [0.23, 0.363], [0.2, 0.3667], [0.202, 0.3711], [0.216, 0.3737], [0.232, 0.372], [0.235, 0.3688], [0.245, 0.3705], [0.25, 0.3673], [0.269, 0.3681], [0.278, 0.3652], [0.285, 0.3673], [0.292, 0.3664], [0.281, 0.3633], [0.292, 0.3615], [0.274, 0.3577], [0.306, 0.3524]]},
        {tipo: 'dibujo', puntos: [[0.286, 0.1771], [0.24, 0.177], [0.217, 0.179], [0.268, 0.1856], [0.255, 0.194], [0.266, 0.1953], [0.269, 0.1929], [0.292, 0.1993], [0.297, 0.1977], [0.284, 0.1946], [0.292, 0.1938], [0.307, 0.1984], [0.313, 0.1965], [0.302, 0.1946], [0.321, 0.1899], [0.304, 0.1859], [0.278, 0.1853], [0.263, 0.1821], [0.326, 0.1817], [0.355, 0.1848], [0.364, 0.1868], [0.337, 0.1884], [0.328, 0.1924], [0.355, 0.2021], [0.345, 0.1974], [0.354, 0.1933], [0.339, 0.1924], [0.338, 0.1904], [0.379, 0.1893], [0.397, 0.1926], [0.397, 0.1915], [0.383, 0.1868], [0.353, 0.1828], [0.356, 0.1815]]},
        {tipo: 'dibujo', puntos: [[0.789, 0.2749], [0.753, 0.2763], [0.73, 0.2824], [0.736, 0.2869], [0.729, 0.2849], [0.713, 0.2861], [0.717, 0.2878], [0.74, 0.2886], [0.736, 0.2927], [0.748, 0.2945], [0.749, 0.3057], [0.758, 0.2992], [0.77, 0.3004], [0.761, 0.3026], [0.768, 0.3053], [0.788, 0.3039], [0.789, 0.2911], [0.777, 0.292], [0.79, 0.2867]]},
        {tipo: 'dibujo', puntos: [[0.555, 0.1711], [0.551, 0.1736], [0.503, 0.1724], [0.463, 0.1775], [0.482, 0.1784], [0.479, 0.1804], [0.464, 0.1808], [0.451, 0.1837], [0.469, 0.1887], [0.485, 0.1865], [0.465, 0.1865], [0.469, 0.182], [0.506, 0.1849], [0.484, 0.1915], [0.49, 0.1933], [0.51, 0.1867], [0.531, 0.1906], [0.529, 0.1865], [0.547, 0.1865], [0.55, 0.1849], [0.534, 0.1824], [0.545, 0.1803], [0.553, 0.1813], [0.546, 0.1781], [0.555, 0.1745], [0.567, 0.1747]]},
        {tipo: 'dibujo', puntos: [[0.744, 0.339], [0.701, 0.3431], [0.717, 0.3446], [0.71, 0.3465], [0.694, 0.3465], [0.712, 0.3502], [0.694, 0.3527], [0.746, 0.3492], [0.748, 0.3518], [0.715, 0.3536], [0.701, 0.358], [0.718, 0.3569], [0.744, 0.3595], [0.77, 0.3591], [0.775, 0.3652], [0.788, 0.3615], [0.751, 0.3518], [0.768, 0.3508], [0.769, 0.3493], [0.745, 0.3468], [0.78, 0.3479], [0.786, 0.344], [0.779, 0.3414]]},
        {tipo: 'dibujo', puntos: [[0.326, 0.3352], [0.322, 0.3372], [0.336, 0.3407], [0.321, 0.342], [0.305, 0.3362], [0.287, 0.344], [0.298, 0.3487], [0.323, 0.3506], [0.31, 0.3521], [0.316, 0.3537], [0.301, 0.358], [0.302, 0.3603], [0.316, 0.3594], [0.319, 0.3621], [0.362, 0.3555], [0.329, 0.3512], [0.328, 0.3489], [0.347, 0.3471], [0.336, 0.3465], [0.344, 0.3406]]},
        {tipo: 'dibujo', puntos: [[0.402, 0.3435], [0.369, 0.3493], [0.372, 0.3543], [0.391, 0.3568], [0.388, 0.359], [0.36, 0.3611], [0.356, 0.3639], [0.36, 0.3677], [0.379, 0.3668], [0.388, 0.3695], [0.398, 0.367], [0.411, 0.3671], [0.405, 0.3655], [0.416, 0.3646], [0.419, 0.3618], [0.412, 0.3604], [0.392, 0.3627], [0.403, 0.3593], [0.398, 0.3527], [0.416, 0.3509], [0.425, 0.3471], [0.414, 0.3452], [0.418, 0.3478], [0.402, 0.3495], [0.402, 0.3465], [0.391, 0.3459]]},
        {tipo: 'dibujo', puntos: [[0.758, 0.2552], [0.739, 0.2603], [0.744, 0.2619], [0.753, 0.2592], [0.762, 0.2603], [0.742, 0.2668], [0.756, 0.2709], [0.777, 0.2709], [0.79, 0.2653], [0.789, 0.2572]]},
        {tipo: 'dibujo', puntos: [[0.755, 0.2353], [0.735, 0.2391], [0.745, 0.2416], [0.735, 0.2453], [0.763, 0.25], [0.777, 0.2481], [0.789, 0.24], [0.776, 0.2366]]},
        {tipo: 'dibujo', puntos: [[0.784, 0.3147], [0.761, 0.3192], [0.752, 0.3188], [0.749, 0.3158], [0.747, 0.3169], [0.777, 0.3362], [0.79, 0.335], [0.79, 0.3232], [0.772, 0.3216], [0.789, 0.3216]]},
        {tipo: 'dibujo', puntos: [[0.691, 0.2428], [0.678, 0.2432], [0.686, 0.2447], [0.682, 0.2473], [0.638, 0.2432], [0.693, 0.2519], [0.685, 0.2559], [0.708, 0.2555], [0.712, 0.2568], [0.699, 0.2581], [0.713, 0.2582], [0.724, 0.2565], [0.721, 0.2494]]},
        {tipo: 'dibujo', puntos: [[0.416, 0.1662], [0.393, 0.1675], [0.396, 0.1725], [0.388, 0.1744], [0.375, 0.1728], [0.383, 0.1687], [0.365, 0.1706], [0.368, 0.1781], [0.376, 0.1756], [0.386, 0.1769], [0.397, 0.1749], [0.406, 0.1759], [0.363, 0.1815], [0.393, 0.1819], [0.406, 0.1775], [0.416, 0.1759], [0.426, 0.1766], [0.434, 0.174], [0.445, 0.1762], [0.438, 0.1718], [0.422, 0.1743], [0.405, 0.1734], [0.4, 0.1691]]},
        {tipo: 'dibujo', puntos: [[0.717, 0.3035], [0.682, 0.3048], [0.711, 0.3085], [0.687, 0.3095], [0.694, 0.3114], [0.717, 0.3094], [0.731, 0.3116], [0.734, 0.3085], [0.729, 0.3067], [0.722, 0.3082], [0.716, 0.3073], [0.726, 0.3051]]},
        {tipo: 'dibujo', puntos: [[-0.665, 0.3675], [-0.658, 0.3727], [-0.641, 0.371], [-0.645, 0.3755], [-0.625, 0.3779], [-0.643, 0.3807], [-0.639, 0.3859], [-0.655, 0.3842], [-0.665, 0.3905], [-0.675, 0.3842], [-0.691, 0.3859], [-0.687, 0.3807], [-0.705, 0.3779], [-0.685, 0.3755], [-0.689, 0.371], [-0.672, 0.3727]]},
        {tipo: 'dibujo', puntos: [[-0.55, 0.371], [-0.542, 0.3744], [-0.523, 0.3733], [-0.528, 0.3763], [-0.505, 0.3778], [-0.525, 0.3796], [-0.521, 0.383], [-0.539, 0.3819], [-0.55, 0.386], [-0.561, 0.3819], [-0.579, 0.383], [-0.575, 0.3796], [-0.595, 0.3778], [-0.573, 0.3763], [-0.577, 0.3733], [-0.558, 0.3744]]},
        {tipo: 'dibujo', puntos: [[-0.56, 0.359], [-0.553, 0.3619], [-0.536, 0.3609], [-0.54, 0.3635], [-0.52, 0.3649], [-0.538, 0.3665], [-0.534, 0.3694], [-0.55, 0.3684], [-0.56, 0.372], [-0.57, 0.3684], [-0.586, 0.3694], [-0.582, 0.3665], [-0.6, 0.3649], [-0.58, 0.3635], [-0.584, 0.3609], [-0.567, 0.3619]]},
        {tipo: 'dibujo', puntos: [[-0.43, 0.366], [-0.423, 0.37], [-0.406, 0.3687], [-0.41, 0.3723], [-0.39, 0.3741], [-0.408, 0.3764], [-0.404, 0.3804], [-0.42, 0.379], [-0.43, 0.384], [-0.44, 0.379], [-0.456, 0.3804], [-0.452, 0.3764], [-0.47, 0.3741], [-0.45, 0.3723], [-0.454, 0.3687], [-0.437, 0.37]]},
        {tipo: 'dibujo', puntos: [[0.455, 0.3655], [0.462, 0.3695], [0.479, 0.3682], [0.475, 0.3718], [0.495, 0.3736], [0.477, 0.3759], [0.481, 0.3799], [0.465, 0.3785], [0.455, 0.3835], [0.445, 0.3785], [0.429, 0.3799], [0.433, 0.3759], [0.415, 0.3736], [0.435, 0.3718], [0.431, 0.3682], [0.448, 0.3695]]},
        {tipo: 'dibujo', puntos: [[0.56, 0.3705], [0.568, 0.3739], [0.587, 0.3728], [0.583, 0.3758], [0.605, 0.3773], [0.585, 0.3791], [0.589, 0.3825], [0.571, 0.3814], [0.56, 0.3855], [0.549, 0.3814], [0.531, 0.3825], [0.535, 0.3791], [0.515, 0.3773], [0.538, 0.3758], [0.533, 0.3728], [0.552, 0.3739]]},
        {tipo: 'dibujo', puntos: [[0.55, 0.359], [0.557, 0.3619], [0.574, 0.3609], [0.57, 0.3635], [0.59, 0.3649], [0.572, 0.3665], [0.576, 0.3694], [0.56, 0.3684], [0.55, 0.372], [0.54, 0.3684], [0.524, 0.3694], [0.528, 0.3665], [0.51, 0.3649], [0.53, 0.3635], [0.526, 0.3609], [0.543, 0.3619]]},
        {tipo: 'dibujo', puntos: [[0.68, 0.3675], [0.687, 0.3727], [0.704, 0.371], [0.7, 0.3755], [0.72, 0.3779], [0.702, 0.3807], [0.706, 0.3859], [0.69, 0.3842], [0.68, 0.3905], [0.67, 0.3842], [0.654, 0.3859], [0.658, 0.3807], [0.64, 0.3779], [0.66, 0.3755], [0.656, 0.371], [0.673, 0.3727]]},
        {tipo: 'dibujo', puntos: [[-0.59, 0.2], [-0.584, 0.2038], [-0.569, 0.2025], [-0.573, 0.2059], [-0.555, 0.2077], [-0.571, 0.2098], [-0.567, 0.2136], [-0.581, 0.2123], [-0.59, 0.217], [-0.599, 0.2123], [-0.613, 0.2136], [-0.609, 0.2098], [-0.625, 0.2077], [-0.607, 0.2059], [-0.611, 0.2025], [-0.596, 0.2038]]},
        {tipo: 'dibujo', puntos: [[-0.645, 0.1775], [-0.64, 0.1804], [-0.627, 0.1794], [-0.63, 0.182], [-0.615, 0.1833], [-0.629, 0.185], [-0.626, 0.1879], [-0.638, 0.1869], [-0.645, 0.1905], [-0.652, 0.1869], [-0.664, 0.1879], [-0.661, 0.185], [-0.675, 0.1833], [-0.66, 0.182], [-0.663, 0.1794], [-0.65, 0.1804]]},
        {tipo: 'dibujo', puntos: [[0.59, 0.2], [0.596, 0.2038], [0.611, 0.2025], [0.607, 0.2059], [0.625, 0.2077], [0.609, 0.2098], [0.613, 0.2136], [0.599, 0.2123], [0.59, 0.217], [0.581, 0.2123], [0.567, 0.2136], [0.571, 0.2098], [0.555, 0.2077], [0.573, 0.2059], [0.569, 0.2025], [0.584, 0.2038]]},
        {tipo: 'dibujo', puntos: [[0.63, 0.1775], [0.635, 0.1804], [0.648, 0.1794], [0.645, 0.182], [0.66, 0.1833], [0.646, 0.185], [0.649, 0.1879], [0.637, 0.1869], [0.63, 0.1905], [0.623, 0.1869], [0.611, 0.1879], [0.614, 0.185], [0.6, 0.1833], [0.615, 0.182], [0.612, 0.1794], [0.625, 0.1804]]},
        {tipo: 'dibujo', puntos: [[-0.73, 0.206], [-0.66, 0.194], [-0.57, 0.1845], [-0.57, 0.1833], [-0.66, 0.1928], [-0.73, 0.2048]]},
        {tipo: 'dibujo', puntos: [[0.72, 0.206], [0.65, 0.194], [0.57, 0.1845], [0.57, 0.1833], [0.65, 0.1928], [0.72, 0.2048]]},
        // El brazo del hacha, calcado.
        {tipo: 'dibujo', puntos: [[0.121, 0.31], [0.101, 0.3103], [0.087, 0.3127], [0.063, 0.3118], [0.047, 0.3136], [0.015, 0.3127], [0.006, 0.3139], [-0.004, 0.3127], [-0.039, 0.3136], [-0.047, 0.3119], [-0.058, 0.3115], [-0.085, 0.3127], [-0.085, 0.31], [-0.115, 0.311], [-0.117, 0.3151], [-0.106, 0.317], [-0.083, 0.3172], [-0.068, 0.3195], [-0.047, 0.3194], [-0.084, 0.3272], [-0.056, 0.3335], [-0.013, 0.3381], [-0.011, 0.3418], [0.004, 0.3422], [-0.078, 0.3398], [-0.097, 0.338], [-0.108, 0.3397], [-0.106, 0.3417], [-0.016, 0.3443], [0.003, 0.3466], [0.023, 0.3464], [0.034, 0.3488], [0.047, 0.3476], [0.086, 0.3474], [0.082, 0.3455], [0.054, 0.3444], [0.046, 0.3412], [-0.003, 0.336], [-0.022, 0.3319], [-0.024, 0.33], [0.054, 0.3209], [0.08, 0.3195], [0.095, 0.3172], [0.121, 0.3167], [0.129, 0.3157], [0.139, 0.3123]]},
        {tipo: 'dibujo', puntos: [[0.095, 0.3427], [0.09, 0.344], [0.089, 0.3481], [0.076, 0.3496], [0.075, 0.351], [0.061, 0.3495], [0.053, 0.3506], [0.062, 0.3537], [0.085, 0.3554], [0.113, 0.355], [0.126, 0.3531], [0.107, 0.3493], [0.118, 0.3459], [0.102, 0.3446]]},
        {tipo: 'dibujo', puntos: [[-0.083, 0.3302], [-0.099, 0.3306], [-0.087, 0.3342], [-0.063, 0.3376], [-0.044, 0.3372]]},
        // Hennessy, a su tamaño, con su H alta.
        {tipo: 'texto', y: [0.268, 0.313], ancho: 0.089, x: -0.511, renglones: [{g: 0.045, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.2677, 0.3012], ancho: 0.504, x: 0.112, renglones: [{g: 0.0335, largo: 1, justo: true, palabras: [7]}]},
        // VERY SPECIAL, COGNAC y el renglón manuscrito.
        {tipo: 'texto', y: [0.2367, 0.2522], ancho: 0.473, x: -0.005, renglones: [{g: 0.0155, largo: 1, justo: true, palabras: [4, 7]}]},
        {tipo: 'texto', y: [0.1737, 0.1842], ancho: 0.212, x: 0.008, renglones: [{g: 0.0105, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.1485, 0.1575], ancho: 0.593, x: -0.005, renglones: [{g: 0.009, largo: 1, palabras: [8, 1, 7, 2, 6, 6]}]},
        // El 1765 en relieve en el vidrio.
        {tipo: 'texto', y: [0.0795, 0.1055], ancho: 0.216, x: 0.032, renglones: [{g: 0.026, largo: 1, palabras: [4]}]},
        // El medallón negro del hombro: su aro dorado, el brazo y 1765.
        {tipo: 'dibujo', puntos: [[0.455, 0.5465], [0.442, 0.5583], [0.403, 0.5695], [0.342, 0.5793], [0.261, 0.5872], [0.165, 0.5928], [0.059, 0.5956], [-0.049, 0.5956], [-0.155, 0.5928], [-0.251, 0.5872], [-0.332, 0.5793], [-0.393, 0.5695], [-0.432, 0.5583], [-0.445, 0.5465], [-0.432, 0.5347], [-0.393, 0.5235], [-0.332, 0.5137], [-0.251, 0.5058], [-0.155, 0.5002], [-0.049, 0.4974], [0.059, 0.4974], [0.165, 0.5002], [0.261, 0.5058], [0.342, 0.5137], [0.403, 0.5235], [0.442, 0.5347]]},
        {tipo: 'dibujo', puntos: [[0.38, 0.541], [0.367, 0.5525], [0.329, 0.5633], [0.269, 0.5725], [0.19, 0.5795], [0.098, 0.584], [0, 0.5855], [-0.098, 0.584], [-0.19, 0.5795], [-0.269, 0.5725], [-0.329, 0.5633], [-0.367, 0.5525], [-0.38, 0.541], [-0.367, 0.5295], [-0.329, 0.5188], [-0.269, 0.5095], [-0.19, 0.5025], [-0.098, 0.498], [0, 0.4965], [0.098, 0.498], [0.19, 0.5025], [0.269, 0.5095], [0.329, 0.5188], [0.367, 0.5295]]},
        {tipo: 'dibujo', puntos: [[0.363, 0.541], [0.351, 0.5519], [0.314, 0.5621], [0.257, 0.5708], [0.182, 0.5775], [0.094, 0.5818], [0, 0.5832], [-0.094, 0.5818], [-0.181, 0.5775], [-0.257, 0.5708], [-0.314, 0.5621], [-0.351, 0.5519], [-0.363, 0.541], [-0.351, 0.5301], [-0.314, 0.5199], [-0.257, 0.5112], [-0.182, 0.5045], [-0.094, 0.5002], [0, 0.4988], [0.094, 0.5002], [0.182, 0.5045], [0.257, 0.5112], [0.314, 0.5199], [0.351, 0.5301]]},
        {tipo: 'dibujo', puntos: [[0.159, 0.5239], [0.147, 0.5242], [0.108, 0.5311], [0.087, 0.5328], [0.075, 0.5321], [0.092, 0.5295], [0.108, 0.529], [0.108, 0.5276], [0.094, 0.5269], [0.073, 0.5279], [0.054, 0.5303], [0.034, 0.5282], [-0.006, 0.53], [-0.023, 0.5279], [-0.042, 0.5276], [-0.07, 0.529], [-0.078, 0.527], [-0.099, 0.526], [-0.149, 0.5278], [-0.156, 0.5262], [-0.14, 0.5244], [-0.169, 0.5242], [-0.175, 0.5277], [-0.163, 0.5297], [-0.132, 0.5307], [-0.104, 0.5337], [-0.071, 0.5342], [-0.117, 0.5402], [-0.123, 0.5423], [-0.019, 0.5545], [-0.028, 0.5574], [-0.082, 0.5561], [-0.151, 0.5525], [-0.155, 0.5551], [-0.016, 0.5603], [-0.001, 0.5622], [0.006, 0.5612], [0.027, 0.5616], [0.039, 0.5642], [0.063, 0.5624], [0.106, 0.563], [0.109, 0.5612], [0.065, 0.5599], [0.046, 0.5563], [0.013, 0.5546], [-0.022, 0.5508], [-0.051, 0.5458], [-0.003, 0.5427], [0.135, 0.5307], [0.154, 0.5313], [0.171, 0.5303], [0.185, 0.528], [0.185, 0.5258], [0.175, 0.5242]]},
        {tipo: 'dibujo', puntos: [[0.13, 0.5584], [0.13, 0.5646], [0.114, 0.564], [0.105, 0.5654], [0.106, 0.5674], [0.073, 0.565], [0.077, 0.5671], [0.114, 0.5699], [0.168, 0.568], [0.171, 0.5665], [0.149, 0.5648], [0.143, 0.5632], [0.149, 0.5616], [0.157, 0.5621], [0.158, 0.5607], [0.14, 0.5602]]},
        {tipo: 'dibujo', puntos: [[0.027, 0.517], [0.003, 0.5182], [0.002, 0.5224], [0.022, 0.5253], [0.046, 0.5266], [0.049, 0.5258], [0.038, 0.5246], [0.05, 0.5224], [0.05, 0.5202]]},
        {tipo: 'dibujo', puntos: [[0.066, 0.5142], [0.052, 0.5145], [0.05, 0.5162], [0.071, 0.5158], [0.083, 0.5184], [0.066, 0.5193], [0.064, 0.5215], [0.082, 0.5244], [0.102, 0.5244], [0.102, 0.523], [0.08, 0.5221], [0.096, 0.5199], [0.096, 0.5177]]},
        {tipo: 'dibujo', puntos: [[-0.051, 0.5145], [-0.057, 0.5146], [-0.056, 0.5162], [-0.03, 0.5221], [-0.051, 0.5238], [-0.007, 0.5246], [-0.006, 0.5232]]},
        {tipo: 'dibujo', puntos: [[-0.13, 0.545], [-0.137, 0.5461], [-0.127, 0.5489], [-0.076, 0.5535], [-0.081, 0.5517]]},
        {tipo: 'dibujo', puntos: [[-0.073, 0.5167], [-0.092, 0.5167], [-0.095, 0.5177], [-0.084, 0.5227], [-0.07, 0.5243], [-0.064, 0.523], [-0.072, 0.5199], [-0.068, 0.5174]]},
        {tipo: 'dibujo', puntos: [[0.05, 0.4965], [0.04, 0.4991], [0.015, 0.5008], [-0.015, 0.5008], [-0.04, 0.4991], [-0.05, 0.4965], [-0.04, 0.4939], [-0.015, 0.4922], [0.015, 0.4922], [0.04, 0.4939]]},
        // La cápsula dorada con la firma, y la tapa cuadriculada.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.69], [-1.15, 0.69]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7005], [1.15, 0.7005], [1.15, 0.6993], [-1.15, 0.6993]]},
        {tipo: 'dibujo', puntos: [[-0.083, 0.7977], [-0.086, 0.7995], [-0.071, 0.8045], [-0.063, 0.8051], [-0.05, 0.8042], [-0.033, 0.8095], [-0.016, 0.812], [-0.008, 0.8118], [0.023, 0.818], [0.039, 0.8165], [0.046, 0.8176], [0.055, 0.82], [0.055, 0.8244], [0.062, 0.8266], [0.075, 0.8266], [0.082, 0.8232], [0.09, 0.8249], [0.11, 0.8356], [0.113, 0.846], [0.128, 0.8366], [0.14, 0.8413], [0.157, 0.837], [0.169, 0.843], [0.182, 0.8383], [0.19, 0.8407], [0.193, 0.8403], [0.197, 0.8329], [0.19, 0.8363], [0.175, 0.8355], [0.163, 0.8366], [0.153, 0.8297], [0.145, 0.8286], [0.142, 0.8294], [0.146, 0.8341], [0.139, 0.8358], [0.133, 0.8341], [0.132, 0.8257], [0.12, 0.8222], [0.106, 0.8219], [0.097, 0.8246], [0.078, 0.8196], [0.057, 0.8176], [0.034, 0.8116], [0.023, 0.8116], [0.013, 0.813], [-0.007, 0.806], [-0.027, 0.8071], [-0.054, 0.799], [-0.063, 0.7988], [-0.077, 0.8008]]},
        {tipo: 'dibujo', puntos: [[-0.166, 0.7709], [-0.18, 0.7749], [-0.186, 0.7802], [-0.2, 0.7797], [-0.211, 0.776], [-0.222, 0.778], [-0.215, 0.7839], [-0.232, 0.7979], [-0.23, 0.8005], [-0.217, 0.7951], [-0.21, 0.7833], [-0.199, 0.7823], [-0.191, 0.7836], [-0.187, 0.7876], [-0.183, 0.7854], [-0.171, 0.7842], [-0.182, 0.7805], [-0.164, 0.7724]]},
        {tipo: 'dibujo', puntos: [[0.259, 0.8119], [0.247, 0.8122], [0.217, 0.8157], [0.207, 0.8197], [0.209, 0.8213], [0.224, 0.8179], [0.256, 0.8144]]},
        {tipo: 'dibujo', puntos: [[-0.095, 0.7926], [-0.102, 0.7928], [-0.115, 0.7961], [-0.104, 0.7988], [-0.088, 0.7967]]},
        {tipo: 'dibujo', puntos: [[-0.145, 0.7854], [-0.161, 0.7867], [-0.158, 0.7908], [-0.152, 0.7914], [-0.146, 0.7905], [-0.149, 0.7883], [-0.137, 0.7867]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.905], [1.15, 0.905], [1.15, 0.9038], [-1.15, 0.9038]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.912], [1.15, 0.912], [1.15, 0.9108], [-1.15, 0.9108]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.955], [1.15, 0.955], [1.15, 0.9538], [-1.15, 0.9538]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.965], [1.15, 0.965], [1.15, 0.9638], [-1.15, 0.9638]]},
        {tipo: 'dibujo', puntos: [[-0.3, 0.968], [-0.18, 0.996], [-0.18, 0.9948], [-0.3, 0.9668]]},
        {tipo: 'dibujo', puntos: [[-0.18, 0.968], [-0.3, 0.996], [-0.3, 0.9948], [-0.18, 0.9668]]},
        {tipo: 'dibujo', puntos: [[-0.22, 0.968], [-0.1, 0.996], [-0.1, 0.9948], [-0.22, 0.9668]]},
        {tipo: 'dibujo', puntos: [[-0.1, 0.968], [-0.22, 0.996], [-0.22, 0.9948], [-0.1, 0.9668]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.968], [-0.02, 0.996], [-0.02, 0.9948], [-0.14, 0.9668]]},
        {tipo: 'dibujo', puntos: [[-0.02, 0.968], [-0.14, 0.996], [-0.14, 0.9948], [-0.02, 0.9668]]},
        {tipo: 'dibujo', puntos: [[-0.06, 0.968], [0.06, 0.996], [0.06, 0.9948], [-0.06, 0.9668]]},
        {tipo: 'dibujo', puntos: [[0.06, 0.968], [-0.06, 0.996], [-0.06, 0.9948], [0.06, 0.9668]]},
        {tipo: 'dibujo', puntos: [[0.02, 0.968], [0.14, 0.996], [0.14, 0.9948], [0.02, 0.9668]]},
        {tipo: 'dibujo', puntos: [[0.14, 0.968], [0.02, 0.996], [0.02, 0.9948], [0.14, 0.9668]]},
        {tipo: 'dibujo', puntos: [[0.1, 0.968], [0.22, 0.996], [0.22, 0.9948], [0.1, 0.9668]]},
        {tipo: 'dibujo', puntos: [[0.22, 0.968], [0.1, 0.996], [0.1, 0.9948], [0.22, 0.9668]]},
        {tipo: 'dibujo', puntos: [[0.18, 0.968], [0.3, 0.996], [0.3, 0.9948], [0.18, 0.9668]]},
        {tipo: 'dibujo', puntos: [[0.3, 0.968], [0.18, 0.996], [0.18, 0.9948], [0.3, 0.9668]]}
      ],
    },
    stoli: {
      name: "Stolichnaya 1 L", asp: 4.377, yFull: 0.735, pourable: true,
      // La de Stoli (Stolichnaya) de 1 L (tanda 20): las facturas de Crown son de la
      // botella de litro, y la foto de su ficha también. El líquido llega a .735, bajo
      // el cuello: yFull, el 95 % del volumen.
      p: [[0,0.1822], [0.0052,0.7653], [0.0104,0.9019], [0.0166,0.9702], [0.0239,0.9976], [0.0375,0.9999], [0.0718,0.9927], [0.1051,0.9433], [0.6587,0.9964], [0.6733,0.9638], [0.6857,0.9044], [0.6993,0.7907], [0.7284,0.4934], [0.7544,0.3576], [0.7638,0.3322], [0.7867,0.3248], [0.796,0.3675], [0.8221,0.3888], [0.9896,0.3823], [0.9948,0.3623], [1,0.2497]],
      // Las marcas (tanda 20, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La cinta roja con sus dos fajas doradas y STOLI, a su tamaño.
        {tipo: 'dibujo', puntos: [[-0.92, 0.6195], [-0.5, 0.6212], [0, 0.622], [0.5, 0.6215], [0.945, 0.6198], [0.945, 0.5215], [-0.92, 0.5215]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.6147], [0, 0.6155], [0.945, 0.6147], [0.945, 0.6072], [0, 0.608], [-0.92, 0.6072]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.6095], [0.945, 0.6095], [0.945, 0.6083], [-0.92, 0.6083]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.5347], [0, 0.5355], [0.945, 0.5347], [0.945, 0.5282], [0, 0.529], [-0.92, 0.5282]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.5332], [0.945, 0.5332], [0.945, 0.532], [-0.92, 0.532]]},
        {tipo: 'texto', y: [0.546, 0.596], ancho: 0.793, x: 0.013, renglones: [{g: 0.05, largo: 1, justo: true, palabras: [5]}]},
        // La etiqueta blanca, cortada en diagonal, con su cinta dorada.
        {tipo: 'dibujo', puntos: [[-0.77, 0.514], [0.77, 0.514], [0.77, 0.3215], [-0.77, 0.262]]},
        {tipo: 'dibujo', puntos: [[-0.74, 0.2715], [0.76, 0.3205], [0.76, 0.312], [-0.74, 0.2645]]},
        // Los edificios en gris de detrás.
        {tipo: 'dibujo', puntos: [[-0.235, 0.437], [-0.225, 0.482], [-0.19, 0.4925], [-0.06, 0.4925], [-0.03, 0.482], [-0.03, 0.4375], [-0.02, 0.36], [-0.285, 0.36]]},
        {tipo: 'dibujo', puntos: [[0.025, 0.505], [0.025, 0.486], [0.025, 0.4848], [0.025, 0.5038]]},
        {tipo: 'dibujo', puntos: [[-0.02, 0.486], [0.075, 0.486], [0.1, 0.455], [0.155, 0.385], [-0.02, 0.385]]},
        {tipo: 'dibujo', puntos: [[0.13, 0.4385], [0.33, 0.4385], [0.36, 0.402], [0.345, 0.36], [0.24, 0.3495], [0.11, 0.353]]},
        {tipo: 'dibujo', puntos: [[0.135, 0.43], [0.24, 0.4275], [0.345, 0.432], [0.345, 0.4308], [0.24, 0.4263], [0.135, 0.4288]]},
        {tipo: 'dibujo', puntos: [[0.135, 0.421], [0.24, 0.4185], [0.345, 0.423], [0.345, 0.4218], [0.24, 0.4173], [0.135, 0.4198]]},
        {tipo: 'dibujo', puntos: [[0.135, 0.4115], [0.24, 0.409], [0.345, 0.4135], [0.345, 0.4123], [0.24, 0.4078], [0.135, 0.4103]]},
        {tipo: 'dibujo', puntos: [[0.135, 0.4025], [0.24, 0.4], [0.345, 0.4045], [0.345, 0.4033], [0.24, 0.3988], [0.135, 0.4013]]},
        {tipo: 'dibujo', puntos: [[0.135, 0.3925], [0.24, 0.39], [0.345, 0.3945], [0.345, 0.3933], [0.24, 0.3888], [0.135, 0.3913]]},
        {tipo: 'dibujo', puntos: [[0.135, 0.375], [0.24, 0.3725], [0.345, 0.377], [0.345, 0.3758], [0.24, 0.3713], [0.135, 0.3738]]},
        {tipo: 'dibujo', puntos: [[0.135, 0.366], [0.24, 0.3635], [0.345, 0.368], [0.345, 0.3668], [0.24, 0.3623], [0.135, 0.3648]]},
        {tipo: 'dibujo', puntos: [[0.425, 0.434], [0.425, 0.404], [0.425, 0.4028], [0.425, 0.4328]]},
        {tipo: 'dibujo', puntos: [[0.385, 0.404], [0.5, 0.404], [0.545, 0.4], [0.6, 0.366], [0.385, 0.366]]},
        {tipo: 'dibujo', puntos: [[-0.46, 0.4015], [-0.375, 0.4015], [-0.34, 0.403], [-0.29, 0.403], [-0.29, 0.367], [-0.52, 0.367], [-0.46, 0.38]]},
        {tipo: 'dibujo', puntos: [[-0.39, 0.438], [-0.37, 0.428], [-0.31, 0.4205], [-0.25, 0.42], [-0.25, 0.4188], [-0.31, 0.4193], [-0.37, 0.4268], [-0.39, 0.4368]]},
        {tipo: 'dibujo', puntos: [[-0.505, 0.3605], [-0.03, 0.3605], [-0.03, 0.3568], [-0.505, 0.3568]]},
        {tipo: 'dibujo', puntos: [[-0.435, 0.3562], [-0.375, 0.3562], [-0.375, 0.339], [-0.435, 0.339]]},
        {tipo: 'dibujo', puntos: [[-0.3, 0.3562], [-0.12, 0.3562], [-0.12, 0.3435], [-0.3, 0.3435]]},
        {tipo: 'dibujo', puntos: [[0, 0.3605], [0.1, 0.3605], [0.1, 0.332], [0.04, 0.3295], [0, 0.332]]},
        {tipo: 'dibujo', puntos: [[-0.29, 0.335], [-0.02, 0.335], [0.02, 0.33], [0.07, 0.3305], [0.07, 0.324], [-0.29, 0.324]]},
        {tipo: 'dibujo', puntos: [[0.12, 0.3425], [0.54, 0.3445], [0.54, 0.3415], [0.12, 0.3395]]},
        {tipo: 'dibujo', puntos: [[0.14, 0.336], [0.24, 0.339], [0.345, 0.336], [0.345, 0.3285], [0.215, 0.3205], [0.14, 0.328]]},
        {tipo: 'dibujo', puntos: [[0.375, 0.339], [0.475, 0.339], [0.475, 0.332], [0.375, 0.332]]},
        // Los letreros: VODKA a su tamaño y los cuatro renglones, con su raya.
        {tipo: 'texto', y: [0.4791, 0.4859], ancho: 0.44, x: 0.008, renglones: [{g: 0.0068, largo: 1, palabras: [3, 8]}]},
        {tipo: 'texto', y: [0.4413, 0.4677], ancho: 0.597, x: 0.01, renglones: [{g: 0.0265, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'texto', y: [0.4133, 0.4207], ancho: 0.654, x: 0.044, renglones: [{g: 0.0075, largo: 1, palabras: [3, 6, 2, 6]}]},
        {tipo: 'dibujo', puntos: [[-0.31, 0.3972], [0.33, 0.3972], [0.33, 0.3958], [-0.31, 0.3958]]},
        {tipo: 'texto', y: [0.377, 0.384], ancho: 0.593, x: 0.005, renglones: [{g: 0.007, largo: 1, palabras: [13, 7]}]},
        {tipo: 'texto', y: [0.3627, 0.3697], ancho: 0.7, renglones: [{g: 0.007, largo: 1, palabras: [3, 9, 10]}]},
        // Stoli manuscrito, calcado, y el renglón del alcohol.
        {tipo: 'dibujo', puntos: [[-0.615, 0.2819], [-0.645, 0.2819], [-0.662, 0.2843], [-0.656, 0.2872], [-0.612, 0.2934], [-0.658, 0.2972], [-0.684, 0.3015], [-0.682, 0.3065], [-0.659, 0.3119], [-0.629, 0.3151], [-0.599, 0.3167], [-0.574, 0.3169], [-0.547, 0.3154], [-0.547, 0.3129], [-0.597, 0.3139], [-0.629, 0.312], [-0.659, 0.307], [-0.662, 0.3039], [-0.638, 0.2996], [-0.583, 0.2962], [-0.548, 0.2999], [-0.548, 0.3023], [-0.564, 0.3036], [-0.539, 0.308], [-0.526, 0.3089], [-0.515, 0.3072], [-0.499, 0.3073], [-0.496, 0.3062], [-0.522, 0.3031], [-0.53, 0.296], [-0.522, 0.2947], [-0.502, 0.3018], [-0.485, 0.3042], [-0.462, 0.3044], [-0.442, 0.3014], [-0.432, 0.302], [-0.417, 0.3158], [-0.396, 0.3198], [-0.375, 0.3205], [-0.364, 0.3192], [-0.363, 0.3143], [-0.342, 0.3143], [-0.336, 0.313], [-0.346, 0.3117], [-0.36, 0.3125], [-0.372, 0.3109], [-0.406, 0.3015], [-0.396, 0.3004], [-0.383, 0.3014], [-0.363, 0.3093], [-0.346, 0.3109], [-0.338, 0.3098], [-0.342, 0.3033], [-0.321, 0.3039], [-0.323, 0.3019], [-0.346, 0.3003], [-0.371, 0.3011], [-0.399, 0.2977], [-0.433, 0.2995], [-0.446, 0.2985], [-0.461, 0.295], [-0.481, 0.2939], [-0.501, 0.2943], [-0.526, 0.2915], [-0.545, 0.2919], [-0.558, 0.2956], [-0.565, 0.2945], [-0.559, 0.2921], [-0.564, 0.2859]]},
        {tipo: 'sello', y: 0.306, x: -0.281, r: 0.0025, renglones: []},
        {tipo: 'texto', y: [0.3148, 0.3222], ancho: 0.29, x: 0.458, rot: 14.5, renglones: [{g: 0.0075, largo: 1, palabras: [3, 8, 3, 5, 2]}]},
        // El sello amarillo a medias bajo la cinta, con su V.
        {tipo: 'dibujo', puntos: [[0.105, 0.2905], [0.12, 0.282], [0.17, 0.27], [0.26, 0.2595], [0.36, 0.2542], [0.44, 0.2532], [0.55, 0.2562], [0.65, 0.2645], [0.72, 0.276], [0.753, 0.29], [0.75, 0.311]]},
        {tipo: 'dibujo', puntos: [[0.155, 0.2895], [0.17, 0.281], [0.23, 0.27], [0.32, 0.2615], [0.43, 0.258], [0.54, 0.2605], [0.63, 0.268], [0.685, 0.28], [0.705, 0.293], [0.7, 0.3085]]},
        {tipo: 'dibujo', puntos: [[0.365, 0.299], [0.435, 0.279], [0.5, 0.2965], [0.6, 0.2965], [0.595, 0.285], [0.53, 0.2755], [0.44, 0.273], [0.35, 0.276], [0.3, 0.283], [0.31, 0.284], [0.37, 0.2775], [0.44, 0.2752], [0.52, 0.2782], [0.565, 0.2865], [0.565, 0.2935], [0.52, 0.2935], [0.44, 0.2825], [0.4, 0.2985]]},
        {tipo: 'texto', y: [0.2747, 0.2807], ancho: 0.073, x: 0.269, rot: -41.2, renglones: [{g: 0.006, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.2708, 0.2772], ancho: 0.189, x: 0.529, rot: 19.8, arco: -0.09, renglones: [{g: 0.0065, largo: 1, palabras: [8]}]},
        // Los tres letreros en relieve, que se leen de pie, y los aros del fondo.
        {tipo: 'texto', y: [0.1524, 0.1626], ancho: 0.626, x: -0.762, rot: 90, renglones: [{g: 0.0103, largo: 1, palabras: [2, 7, 5]}]},
        {tipo: 'texto', y: [0.1631, 0.1768], ancho: 0.648, x: -0.148, rot: 90, renglones: [{g: 0.0137, largo: 1, palabras: [3, 8, 6]}]},
        {tipo: 'texto', y: [0.1673, 0.1776], ancho: 0.764, x: 0.777, rot: 90, renglones: [{g: 0.0103, largo: 1, palabras: [4, 7, 7]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.045], [-0.69, 0.0409], [-0.345, 0.0391], [0, 0.0385], [0.345, 0.0391], [0.69, 0.0409], [1.15, 0.045], [1.15, 0.0438], [0.69, 0.0397], [0.345, 0.0379], [0, 0.0373], [-0.345, 0.0379], [-0.69, 0.0397], [-1.15, 0.0438]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.0614], [-0.69, 0.0583], [-0.345, 0.0569], [0, 0.0565], [0.345, 0.0569], [0.69, 0.0583], [1.15, 0.0614], [1.15, 0.0602], [0.69, 0.0571], [0.345, 0.0557], [0, 0.0553], [-0.345, 0.0557], [-0.69, 0.0571], [-1.15, 0.0602]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.0824], [-0.69, 0.0793], [-0.345, 0.0779], [0, 0.0775], [0.345, 0.0779], [0.69, 0.0793], [1.15, 0.0824], [1.15, 0.0812], [0.69, 0.0781], [0.345, 0.0767], [0, 0.0763], [-0.345, 0.0767], [-0.69, 0.0781], [-1.15, 0.0812]]},
        // El escudo en relieve del hombro.
        {tipo: 'dibujo', puntos: [[0.31, 0.7012], [0.297, 0.7084], [0.261, 0.715], [0.203, 0.7205], [0.129, 0.7245], [0.044, 0.7265], [-0.044, 0.7265], [-0.129, 0.7245], [-0.203, 0.7205], [-0.261, 0.715], [-0.297, 0.7084], [-0.31, 0.7012], [-0.297, 0.694], [-0.261, 0.6874], [-0.203, 0.6819], [-0.129, 0.6779], [-0.044, 0.6759], [0.044, 0.6759], [0.129, 0.6779], [0.203, 0.6819], [0.261, 0.6874], [0.297, 0.694]]},
        {tipo: 'dibujo', puntos: [[-0.31, 0.6985], [-0.1, 0.7022], [0, 0.6862], [0.09, 0.7012], [0.25, 0.6995], [0.25, 0.6983], [0.09, 0.7], [0, 0.685], [-0.1, 0.701], [-0.31, 0.6973]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.7125], [-0.08, 0.7045], [-0.08, 0.7033], [-0.17, 0.7113]]},
        {tipo: 'dibujo', puntos: [[-0.085, 0.718], [-0.045, 0.706], [-0.045, 0.7048], [-0.085, 0.7168]]},
        {tipo: 'dibujo', puntos: [[0, 0.7205], [0, 0.7005], [0, 0.6993], [0, 0.7193]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.718], [0.045, 0.706], [0.045, 0.7048], [0.075, 0.7168]]},
        {tipo: 'dibujo', puntos: [[0.16, 0.7125], [0.08, 0.7045], [0.08, 0.7033], [0.16, 0.7113]]},
        {tipo: 'dibujo', puntos: [[-0.5, 0.7275], [0.48, 0.7275], [0.48, 0.7263], [-0.5, 0.7263]]},
        // La cápsula roja: sus hilos dorados, los cuatro renglones que dan la vuelta e IMPORTED.
        {tipo: 'dibujo', puntos: [[-1.15, 0.8225], [1.15, 0.8225], [1.15, 0.813], [-1.15, 0.813]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8305], [1.15, 0.8305], [1.15, 0.8225], [-1.15, 0.8225]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8485], [1.15, 0.8485], [1.15, 0.8305], [-1.15, 0.8305]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.923], [1.15, 0.923], [1.15, 0.8485], [-1.15, 0.8485]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.935], [1.15, 0.935], [1.15, 0.923], [-1.15, 0.923]]},
        {tipo: 'texto', y: [0.9056, 0.9181], ancho: 0.348, x: -0.645, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [4]}]},
        {tipo: 'texto', y: [0.9056, 0.9181], ancho: 0.329, x: 0.148, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'texto', y: [0.9056, 0.9181], ancho: 0.213, x: 0.793, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'texto', y: [0.8702, 0.8827], ancho: 0.348, x: -0.644, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [4]}]},
        {tipo: 'texto', y: [0.8702, 0.8827], ancho: 0.328, x: 0.148, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'texto', y: [0.8702, 0.8827], ancho: 0.212, x: 0.792, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'texto', y: [0.8882, 0.9007], ancho: 0.187, x: -0.805, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'texto', y: [0.8882, 0.9007], ancho: 0.296, x: -0.077, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.8882, 0.9007], ancho: 0.271, x: 0.734, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'texto', y: [0.8535, 0.8659], ancho: 0.187, x: -0.804, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'texto', y: [0.8535, 0.8659], ancho: 0.296, x: -0.077, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.8535, 0.8659], ancho: 0.27, x: 0.733, renglones: [{g: 0.0125, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'texto', y: [0.8353, 0.8433], ancho: 0.733, x: -0.103, renglones: [{g: 0.008, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.8353, 0.8433], ancho: 0.064, x: 0.939, renglones: [{g: 0.008, largo: 1, palabras: [2]}]},
        // La tapa dorada, con su estriado y su canto verde.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.935], [-1.15, 0.935]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9415], [1.15, 0.9415], [1.15, 0.9403], [-1.15, 0.9403]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.952], [1.15, 0.952], [1.15, 0.9508], [-1.15, 0.9508]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9905], [-0.2, 0.993], [0.2, 0.993], [1.15, 0.9905], [1.15, 0.9893], [0.2, 0.9918], [-0.2, 0.9918], [-1.15, 0.9893]]},
        {tipo: 'dibujo', puntos: [[-0.351, 0.954], [-0.351, 0.99], [-0.345, 0.99], [-0.345, 0.954]]},
        {tipo: 'dibujo', puntos: [[-0.293, 0.954], [-0.293, 0.99], [-0.287, 0.99], [-0.287, 0.954]]},
        {tipo: 'dibujo', puntos: [[-0.235, 0.954], [-0.235, 0.99], [-0.229, 0.99], [-0.229, 0.954]]},
        {tipo: 'dibujo', puntos: [[-0.177, 0.954], [-0.177, 0.99], [-0.171, 0.99], [-0.171, 0.954]]},
        {tipo: 'dibujo', puntos: [[-0.119, 0.954], [-0.119, 0.99], [-0.113, 0.99], [-0.113, 0.954]]},
        {tipo: 'dibujo', puntos: [[-0.061, 0.954], [-0.061, 0.99], [-0.055, 0.99], [-0.055, 0.954]]},
        {tipo: 'dibujo', puntos: [[-0.003, 0.954], [-0.003, 0.99], [0.003, 0.99], [0.003, 0.954]]},
        {tipo: 'dibujo', puntos: [[0.055, 0.954], [0.055, 0.99], [0.061, 0.99], [0.061, 0.954]]},
        {tipo: 'dibujo', puntos: [[0.113, 0.954], [0.113, 0.99], [0.119, 0.99], [0.119, 0.954]]},
        {tipo: 'dibujo', puntos: [[0.171, 0.954], [0.171, 0.99], [0.177, 0.99], [0.177, 0.954]]},
        {tipo: 'dibujo', puntos: [[0.229, 0.954], [0.229, 0.99], [0.235, 0.99], [0.235, 0.954]]},
        {tipo: 'dibujo', puntos: [[0.287, 0.954], [0.287, 0.99], [0.293, 0.99], [0.293, 0.954]]},
        {tipo: 'dibujo', puntos: [[0.345, 0.954], [0.345, 0.99], [0.351, 0.99], [0.351, 0.954]]}
      ],
    },
    stoli_raspberry: {
      name: "Stoli Razberi 1 L", asp: 4.377, yFull: 0.735, pourable: true,
      // La de Stoli Raspberry (Razberi) de 1 L (tanda 20): el código de barras de Crown
      // es el de la botella de litro. El mismo vidrio que stoli, copiado literal.
      p: [[0,0.1822], [0.0052,0.7653], [0.0104,0.9019], [0.0166,0.9702], [0.0239,0.9976], [0.0375,0.9999], [0.0718,0.9927], [0.1051,0.9433], [0.6587,0.9964], [0.6733,0.9638], [0.6857,0.9044], [0.6993,0.7907], [0.7284,0.4934], [0.7544,0.3576], [0.7638,0.3322], [0.7867,0.3248], [0.796,0.3675], [0.8221,0.3888], [0.9896,0.3823], [0.9948,0.3623], [1,0.2497]],
      // Las marcas (tanda 20, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La cinta roja con sus dos fajas doradas y STOLI, a su tamaño.
        {tipo: 'dibujo', puntos: [[-0.92, 0.6195], [-0.5, 0.6212], [0, 0.622], [0.5, 0.6215], [0.945, 0.6198], [0.945, 0.5215], [-0.92, 0.5215]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.6147], [0, 0.6155], [0.945, 0.6147], [0.945, 0.6072], [0, 0.608], [-0.92, 0.6072]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.6095], [0.945, 0.6095], [0.945, 0.6083], [-0.92, 0.6083]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.5347], [0, 0.5355], [0.945, 0.5347], [0.945, 0.5282], [0, 0.529], [-0.92, 0.5282]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.5332], [0.945, 0.5332], [0.945, 0.532], [-0.92, 0.532]]},
        {tipo: 'texto', y: [0.546, 0.596], ancho: 0.793, x: 0.013, renglones: [{g: 0.05, largo: 1, justo: true, palabras: [5]}]},
        // La etiqueta blanca, cortada en diagonal, con su cinta dorada.
        {tipo: 'dibujo', puntos: [[-0.745, 0.5152], [0.774, 0.5152], [0.774, 0.3165], [-0.769, 0.262]]},
        {tipo: 'dibujo', puntos: [[-0.692, 0.2735], [0.701, 0.319], [0.701, 0.311], [-0.692, 0.2665]]},
        // Las frambuesas y sus hojas, calcadas.
        {tipo: 'dibujo', puntos: [[0, 0.3264], [-0.068, 0.3269], [-0.134, 0.3316], [-0.179, 0.3378], [-0.245, 0.3527], [-0.357, 0.351], [-0.438, 0.3565], [-0.491, 0.3665], [-0.491, 0.3845], [-0.472, 0.3861], [-0.371, 0.3856], [-0.355, 0.3875], [-0.369, 0.3921], [-0.462, 0.3912], [-0.468, 0.3956], [-0.301, 0.3941], [-0.301, 0.3924], [-0.322, 0.3924], [-0.332, 0.3905], [-0.329, 0.3881], [-0.301, 0.3857], [-0.232, 0.387], [-0.157, 0.3856], [-0.134, 0.3872], [-0.153, 0.3921], [-0.21, 0.3908], [-0.249, 0.3918], [-0.281, 0.3938], [-0.263, 0.3954], [-0.143, 0.394], [-0.101, 0.3954], [-0.058, 0.393], [-0.091, 0.3911], [-0.086, 0.3893], [-0.104, 0.3883], [-0.102, 0.3867], [-0.007, 0.3841], [0.016, 0.3848], [0.024, 0.3872], [0.141, 0.3853], [0.247, 0.3851], [0.259, 0.3862], [0.214, 0.3906], [0.129, 0.3922], [0.038, 0.3924], [0.022, 0.3887], [0.019, 0.3909], [-0.009, 0.393], [0.016, 0.3946], [0.093, 0.3959], [0.129, 0.3945], [0.385, 0.3947], [0.392, 0.3902], [0.36, 0.3884], [0.339, 0.3918], [0.312, 0.3926], [0.276, 0.3895], [0.292, 0.3875], [0.275, 0.386], [0.287, 0.3846], [0.314, 0.3867], [0.417, 0.3847], [0.405, 0.3688], [0.336, 0.3584], [0.252, 0.3556], [0.195, 0.3561], [0.161, 0.3512], [0.169, 0.3436], [0.155, 0.3389], [0.082, 0.3289]]},
        {tipo: 'dibujo', puntos: [[0.472, 0.426], [-0.537, 0.426], [-0.553, 0.4354], [-0.542, 0.4495], [-0.453, 0.4638], [-0.378, 0.4683], [-0.322, 0.4685], [-0.236, 0.4632], [-0.231, 0.4591], [-0.324, 0.4663], [-0.339, 0.4649], [-0.318, 0.4591], [-0.409, 0.4623], [-0.428, 0.4609], [-0.398, 0.4564], [-0.326, 0.4513], [-0.311, 0.4359], [-0.272, 0.4371], [-0.216, 0.4429], [-0.134, 0.4386], [-0.126, 0.4402], [-0.199, 0.4506], [-0.118, 0.4531], [-0.167, 0.4576], [-0.115, 0.463], [-0.026, 0.4622], [0.04, 0.4584], [0.077, 0.459], [0.199, 0.4706], [0.349, 0.4731], [0.433, 0.4701], [0.508, 0.4564], [0.518, 0.4379]]},
        {tipo: 'dibujo', puntos: [[0.618, 0.3317], [0.491, 0.3329], [0.413, 0.3375], [0.391, 0.3411], [0.379, 0.3491], [0.413, 0.3633], [0.446, 0.3704], [0.5, 0.3755], [0.573, 0.3755], [0.63, 0.3732], [0.686, 0.3665], [0.714, 0.3585], [0.726, 0.3494], [0.71, 0.3416], [0.682, 0.3355]]},
        {tipo: 'dibujo', puntos: [[-0.533, 0.4543], [-0.604, 0.4569], [-0.552, 0.464], [-0.537, 0.4641], [-0.477, 0.4713], [-0.42, 0.4741], [-0.272, 0.4745], [-0.243, 0.4834], [-0.143, 0.4945], [-0.123, 0.4934], [-0.113, 0.4888], [-0.086, 0.4876], [-0.039, 0.4786], [-0.029, 0.4735], [0.014, 0.4695], [0.006, 0.467], [0.04, 0.4631], [0.057, 0.4672], [0.094, 0.4685], [0.084, 0.4698], [0.051, 0.4704], [0.059, 0.4721], [0.119, 0.4716], [0.129, 0.4702], [0.113, 0.4644], [0.088, 0.4612], [0.077, 0.4601], [0.057, 0.4607], [0.04, 0.4598], [-0.016, 0.463], [-0.104, 0.4653], [-0.155, 0.4622], [-0.166, 0.463], [-0.206, 0.4616], [-0.274, 0.468], [-0.369, 0.47], [-0.451, 0.4651]]},
        {tipo: 'dibujo', puntos: [[0.199, 0.4714], [0.179, 0.4731], [0.164, 0.4719], [0.147, 0.4725], [0.166, 0.4743], [0.232, 0.4744], [0.24, 0.4753], [0.164, 0.4845], [0.107, 0.4886], [0.115, 0.4915], [0.172, 0.4931], [0.343, 0.489], [0.376, 0.4874], [0.437, 0.4796], [0.438, 0.477], [0.409, 0.4729], [0.338, 0.4751], [0.31, 0.4732], [0.294, 0.4744], [0.256, 0.4743]]},
        {tipo: 'dibujo', puntos: [[-0.279, 0.4386], [-0.284, 0.4407], [-0.303, 0.442], [-0.313, 0.4508], [-0.298, 0.4523], [-0.281, 0.4507], [-0.269, 0.4526], [-0.289, 0.4545], [-0.327, 0.4528], [-0.356, 0.4562], [-0.396, 0.4581], [-0.382, 0.4592], [-0.338, 0.4573], [-0.303, 0.4573], [-0.288, 0.4594], [-0.303, 0.4595], [-0.31, 0.4609], [-0.296, 0.4633], [-0.254, 0.4573], [-0.19, 0.4581], [-0.164, 0.4541], [-0.204, 0.4526], [-0.213, 0.4506], [-0.208, 0.4475], [-0.17, 0.4441], [-0.162, 0.4419], [-0.19, 0.4427], [-0.21, 0.4458]]},
        {tipo: 'dibujo', puntos: [[0.612, 0.445], [0.53, 0.4465], [0.513, 0.4569], [0.488, 0.4624], [0.491, 0.4648], [0.517, 0.465], [0.533, 0.4628], [0.566, 0.4612], [0.594, 0.4511], [0.61, 0.4493]]},
        {tipo: 'dibujo', puntos: [[-0.362, 0.3405], [-0.379, 0.3413], [-0.357, 0.3431], [-0.327, 0.3502], [-0.265, 0.3525], [-0.246, 0.3517], [-0.252, 0.3476], [-0.234, 0.3469], [-0.22, 0.3436], [-0.223, 0.3412], [-0.252, 0.3406], [-0.255, 0.3421], [-0.241, 0.3436], [-0.254, 0.3455], [-0.281, 0.343]]},
        {tipo: 'dibujo', puntos: [[0.05, 0.47], [0.29, 0.4765], [0.63, 0.4845], [0.63, 0.4833], [0.29, 0.4753], [0.05, 0.4688]]},
        {tipo: 'dibujo', puntos: [[0.485, 0.4645], [0.53, 0.463], [0.59, 0.455], [0.625, 0.443], [0.54, 0.4505]]},
        {tipo: 'dibujo', puntos: [[-0.2, 0.4595], [-0.12, 0.448], [-0.09, 0.43], [-0.09, 0.4288], [-0.12, 0.4468], [-0.2, 0.4583]]},
        {tipo: 'dibujo', puntos: [[0.08, 0.4615], [0.075, 0.447], [0.14, 0.427], [0.14, 0.4258], [0.075, 0.4458], [0.08, 0.4603]]},
        {tipo: 'dibujo', puntos: [[-0.02, 0.385], [-0.07, 0.372], [-0.17, 0.3575], [-0.17, 0.3563], [-0.07, 0.3708], [-0.02, 0.3838]]},
        {tipo: 'dibujo', puntos: [[-0.09, 0.367], [0.02, 0.354], [0.14, 0.353], [0.14, 0.3518], [0.02, 0.3528], [-0.09, 0.3658]]},
        {tipo: 'dibujo', puntos: [[0.28, 0.386], [0.28, 0.37], [0.19, 0.357], [0.19, 0.3558], [0.28, 0.3688], [0.28, 0.3848]]},
        {tipo: 'dibujo', puntos: [[-0.39, 0.449], [-0.399, 0.4515], [-0.42, 0.4525], [-0.441, 0.4515], [-0.45, 0.449], [-0.441, 0.4465], [-0.42, 0.4455], [-0.399, 0.4465]]},
        {tipo: 'dibujo', puntos: [[-0.47, 0.435], [-0.479, 0.4375], [-0.5, 0.4385], [-0.521, 0.4375], [-0.53, 0.435], [-0.521, 0.4325], [-0.5, 0.4315], [-0.479, 0.4325]]},
        {tipo: 'dibujo', puntos: [[-0.3, 0.43], [-0.309, 0.4325], [-0.33, 0.4335], [-0.351, 0.4325], [-0.36, 0.43], [-0.351, 0.4275], [-0.33, 0.4265], [-0.309, 0.4275]]},
        {tipo: 'dibujo', puntos: [[0.03, 0.445], [0.021, 0.4475], [0, 0.4485], [-0.021, 0.4475], [-0.03, 0.445], [-0.021, 0.4425], [0, 0.4415], [0.021, 0.4425]]},
        {tipo: 'dibujo', puntos: [[0.27, 0.455], [0.261, 0.4575], [0.24, 0.4585], [0.219, 0.4575], [0.21, 0.455], [0.219, 0.4525], [0.24, 0.4515], [0.261, 0.4525]]},
        {tipo: 'dibujo', puntos: [[0.38, 0.461], [0.371, 0.4635], [0.35, 0.4645], [0.329, 0.4635], [0.32, 0.461], [0.329, 0.4585], [0.35, 0.4575], [0.371, 0.4585]]},
        {tipo: 'dibujo', puntos: [[0.45, 0.445], [0.441, 0.4475], [0.42, 0.4485], [0.399, 0.4475], [0.39, 0.445], [0.399, 0.4425], [0.42, 0.4415], [0.441, 0.4425]]},
        {tipo: 'dibujo', puntos: [[0.23, 0.44], [0.221, 0.4425], [0.2, 0.4435], [0.179, 0.4425], [0.17, 0.44], [0.179, 0.4375], [0.2, 0.4365], [0.221, 0.4375]]},
        {tipo: 'dibujo', puntos: [[0.35, 0.4365], [0.341, 0.439], [0.32, 0.44], [0.299, 0.439], [0.29, 0.4365], [0.299, 0.434], [0.32, 0.433], [0.341, 0.434]]},
        {tipo: 'dibujo', puntos: [[-0.37, 0.373], [-0.379, 0.3755], [-0.4, 0.3765], [-0.421, 0.3755], [-0.43, 0.373], [-0.421, 0.3705], [-0.4, 0.3695], [-0.379, 0.3705]]},
        {tipo: 'dibujo', puntos: [[-0.27, 0.364], [-0.279, 0.3665], [-0.3, 0.3675], [-0.321, 0.3665], [-0.33, 0.364], [-0.321, 0.3615], [-0.3, 0.3605], [-0.279, 0.3615]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.378], [-0.179, 0.3805], [-0.2, 0.3815], [-0.221, 0.3805], [-0.23, 0.378], [-0.221, 0.3755], [-0.2, 0.3745], [-0.179, 0.3755]]},
        {tipo: 'dibujo', puntos: [[0.15, 0.374], [0.141, 0.3765], [0.12, 0.3775], [0.099, 0.3765], [0.09, 0.374], [0.099, 0.3715], [0.12, 0.3705], [0.141, 0.3715]]},
        {tipo: 'dibujo', puntos: [[0.23, 0.364], [0.221, 0.3665], [0.2, 0.3675], [0.179, 0.3665], [0.17, 0.364], [0.179, 0.3615], [0.2, 0.3605], [0.221, 0.3615]]},
        {tipo: 'dibujo', puntos: [[-0.01, 0.342], [-0.019, 0.3445], [-0.04, 0.3455], [-0.061, 0.3445], [-0.07, 0.342], [-0.061, 0.3395], [-0.04, 0.3385], [-0.019, 0.3395]]},
        {tipo: 'dibujo', puntos: [[0.09, 0.339], [0.081, 0.3415], [0.06, 0.3425], [0.039, 0.3415], [0.03, 0.339], [0.039, 0.3365], [0.06, 0.3355], [0.081, 0.3365]]},
        {tipo: 'dibujo', puntos: [[0.55, 0.363], [0.541, 0.3655], [0.52, 0.3665], [0.499, 0.3655], [0.49, 0.363], [0.499, 0.3605], [0.52, 0.3595], [0.541, 0.3605]]},
        {tipo: 'dibujo', puntos: [[0.65, 0.358], [0.641, 0.3605], [0.62, 0.3615], [0.599, 0.3605], [0.59, 0.358], [0.599, 0.3555], [0.62, 0.3545], [0.641, 0.3555]]},
        {tipo: 'dibujo', puntos: [[0.53, 0.348], [0.521, 0.3505], [0.5, 0.3515], [0.479, 0.3505], [0.47, 0.348], [0.479, 0.3455], [0.5, 0.3445], [0.521, 0.3455]]},
        {tipo: 'dibujo', puntos: [[0.63, 0.342], [0.621, 0.3445], [0.6, 0.3455], [0.579, 0.3445], [0.57, 0.342], [0.579, 0.3395], [0.6, 0.3385], [0.621, 0.3395]]},
        // RASPBERRY a su tamaño y sus dos renglones.
        {tipo: 'texto', y: [0.5019, 0.5091], ancho: 0.709, x: 0.022, renglones: [{g: 0.0072, largo: 1, palabras: [9, 8, 5]}]},
        {tipo: 'texto', y: [0.3977, 0.4232], ancho: 0.718, x: 0.017, renglones: [{g: 0.0255, largo: 1, justo: true, palabras: [9]}]},
        {tipo: 'texto', y: [0.3859, 0.3921], ancho: 0.587, x: 0.025, renglones: [{g: 0.0062, largo: 1, palabras: [4, 4, 7, 7]}]},
        // Stoli manuscrito, calcado, y el renglón del alcohol.
        {tipo: 'dibujo', puntos: [[-0.615, 0.2819], [-0.645, 0.2819], [-0.662, 0.2843], [-0.656, 0.2872], [-0.612, 0.2934], [-0.658, 0.2972], [-0.684, 0.3015], [-0.682, 0.3065], [-0.659, 0.3119], [-0.629, 0.3151], [-0.599, 0.3167], [-0.574, 0.3169], [-0.547, 0.3154], [-0.547, 0.3129], [-0.597, 0.3139], [-0.629, 0.312], [-0.659, 0.307], [-0.662, 0.3039], [-0.638, 0.2996], [-0.583, 0.2962], [-0.548, 0.2999], [-0.548, 0.3023], [-0.564, 0.3036], [-0.539, 0.308], [-0.526, 0.3089], [-0.515, 0.3072], [-0.499, 0.3073], [-0.496, 0.3062], [-0.522, 0.3031], [-0.53, 0.296], [-0.522, 0.2947], [-0.502, 0.3018], [-0.485, 0.3042], [-0.462, 0.3044], [-0.442, 0.3014], [-0.432, 0.302], [-0.417, 0.3158], [-0.396, 0.3198], [-0.375, 0.3205], [-0.364, 0.3192], [-0.363, 0.3143], [-0.342, 0.3143], [-0.336, 0.313], [-0.346, 0.3117], [-0.36, 0.3125], [-0.372, 0.3109], [-0.406, 0.3015], [-0.396, 0.3004], [-0.383, 0.3014], [-0.363, 0.3093], [-0.346, 0.3109], [-0.338, 0.3098], [-0.342, 0.3033], [-0.321, 0.3039], [-0.323, 0.3019], [-0.346, 0.3003], [-0.371, 0.3011], [-0.399, 0.2977], [-0.433, 0.2995], [-0.446, 0.2985], [-0.461, 0.295], [-0.481, 0.2939], [-0.501, 0.2943], [-0.526, 0.2915], [-0.545, 0.2919], [-0.558, 0.2956], [-0.565, 0.2945], [-0.559, 0.2921], [-0.564, 0.2859]]},
        {tipo: 'sello', y: 0.306, x: -0.281, r: 0.0025, renglones: []},
        {tipo: 'texto', y: [0.312, 0.3195], ancho: 0.322, x: 0.406, rot: 12.7, renglones: [{g: 0.0075, largo: 1, palabras: [5, 8, 3, 5, 2]}]},
        // La frambuesa grande que asoma por detrás, abajo.
        {tipo: 'dibujo', puntos: [[-0.243, 0.276], [-0.097, 0.2745], [0, 0.2695], [0.078, 0.26], [0.195, 0.2515], [0.341, 0.2465], [0.487, 0.246], [0.633, 0.2495], [0.779, 0.258], [0.847, 0.27], [0.877, 0.285], [0.891, 0.2995], [0.292, 0.2905], [-0.097, 0.2775]]},
        {tipo: 'dibujo', puntos: [[0.26, 0.264], [0.249, 0.2678], [0.219, 0.2702], [0.181, 0.2702], [0.151, 0.2678], [0.14, 0.264], [0.151, 0.2602], [0.181, 0.2578], [0.219, 0.2578], [0.249, 0.2602]]},
        {tipo: 'dibujo', puntos: [[0.44, 0.258], [0.429, 0.2618], [0.399, 0.2642], [0.361, 0.2642], [0.331, 0.2618], [0.32, 0.258], [0.331, 0.2542], [0.361, 0.2518], [0.399, 0.2518], [0.429, 0.2542]]},
        {tipo: 'dibujo', puntos: [[0.61, 0.259], [0.599, 0.2628], [0.569, 0.2652], [0.531, 0.2652], [0.501, 0.2628], [0.49, 0.259], [0.501, 0.2552], [0.531, 0.2528], [0.569, 0.2528], [0.599, 0.2552]]},
        {tipo: 'dibujo', puntos: [[0.76, 0.267], [0.749, 0.2708], [0.719, 0.2732], [0.681, 0.2732], [0.651, 0.2708], [0.64, 0.267], [0.651, 0.2632], [0.681, 0.2608], [0.719, 0.2608], [0.749, 0.2632]]},
        {tipo: 'dibujo', puntos: [[0.51, 0.274], [0.499, 0.2778], [0.469, 0.2802], [0.431, 0.2802], [0.401, 0.2778], [0.39, 0.274], [0.401, 0.2702], [0.431, 0.2678], [0.469, 0.2678], [0.499, 0.2702]]},
        {tipo: 'dibujo', puntos: [[0.68, 0.281], [0.669, 0.2848], [0.639, 0.2872], [0.601, 0.2872], [0.571, 0.2848], [0.56, 0.281], [0.571, 0.2772], [0.601, 0.2748], [0.639, 0.2748], [0.669, 0.2772]]},
        {tipo: 'dibujo', puntos: [[0.36, 0.278], [0.349, 0.2818], [0.319, 0.2842], [0.281, 0.2842], [0.251, 0.2818], [0.24, 0.278], [0.251, 0.2742], [0.281, 0.2718], [0.319, 0.2718], [0.349, 0.2742]]},
        // Los tres letreros en relieve, que se leen de pie, y los aros del fondo.
        {tipo: 'texto', y: [0.1524, 0.1626], ancho: 0.626, x: -0.762, rot: 90, renglones: [{g: 0.0103, largo: 1, palabras: [2, 7, 5]}]},
        {tipo: 'texto', y: [0.1631, 0.1768], ancho: 0.648, x: -0.148, rot: 90, renglones: [{g: 0.0137, largo: 1, palabras: [3, 8, 6]}]},
        {tipo: 'texto', y: [0.1673, 0.1776], ancho: 0.764, x: 0.777, rot: 90, renglones: [{g: 0.0103, largo: 1, palabras: [4, 7, 7]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.045], [-0.69, 0.0409], [-0.345, 0.0391], [0, 0.0385], [0.345, 0.0391], [0.69, 0.0409], [1.15, 0.045], [1.15, 0.0438], [0.69, 0.0397], [0.345, 0.0379], [0, 0.0373], [-0.345, 0.0379], [-0.69, 0.0397], [-1.15, 0.0438]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.0614], [-0.69, 0.0583], [-0.345, 0.0569], [0, 0.0565], [0.345, 0.0569], [0.69, 0.0583], [1.15, 0.0614], [1.15, 0.0602], [0.69, 0.0571], [0.345, 0.0557], [0, 0.0553], [-0.345, 0.0557], [-0.69, 0.0571], [-1.15, 0.0602]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.0824], [-0.69, 0.0793], [-0.345, 0.0779], [0, 0.0775], [0.345, 0.0779], [0.69, 0.0793], [1.15, 0.0824], [1.15, 0.0812], [0.69, 0.0781], [0.345, 0.0767], [0, 0.0763], [-0.345, 0.0767], [-0.69, 0.0781], [-1.15, 0.0812]]},
        // El escudo en relieve del hombro.
        {tipo: 'dibujo', puntos: [[0.31, 0.7012], [0.297, 0.7084], [0.261, 0.715], [0.203, 0.7205], [0.129, 0.7245], [0.044, 0.7265], [-0.044, 0.7265], [-0.129, 0.7245], [-0.203, 0.7205], [-0.261, 0.715], [-0.297, 0.7084], [-0.31, 0.7012], [-0.297, 0.694], [-0.261, 0.6874], [-0.203, 0.6819], [-0.129, 0.6779], [-0.044, 0.6759], [0.044, 0.6759], [0.129, 0.6779], [0.203, 0.6819], [0.261, 0.6874], [0.297, 0.694]]},
        {tipo: 'dibujo', puntos: [[-0.31, 0.6985], [-0.1, 0.7022], [0, 0.6862], [0.09, 0.7012], [0.25, 0.6995], [0.25, 0.6983], [0.09, 0.7], [0, 0.685], [-0.1, 0.701], [-0.31, 0.6973]]},
        {tipo: 'dibujo', puntos: [[-0.17, 0.7125], [-0.08, 0.7045], [-0.08, 0.7033], [-0.17, 0.7113]]},
        {tipo: 'dibujo', puntos: [[-0.085, 0.718], [-0.045, 0.706], [-0.045, 0.7048], [-0.085, 0.7168]]},
        {tipo: 'dibujo', puntos: [[0, 0.7205], [0, 0.7005], [0, 0.6993], [0, 0.7193]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.718], [0.045, 0.706], [0.045, 0.7048], [0.075, 0.7168]]},
        {tipo: 'dibujo', puntos: [[0.16, 0.7125], [0.08, 0.7045], [0.08, 0.7033], [0.16, 0.7113]]},
        {tipo: 'dibujo', puntos: [[-0.5, 0.7275], [0.48, 0.7275], [0.48, 0.7263], [-0.5, 0.7263]]},
        // La cápsula roja: STOLI de pie, el relieve que se repite e IMPORTED.
        {tipo: 'dibujo', puntos: [[-1.15, 0.8245], [1.15, 0.8245], [1.15, 0.813], [-1.15, 0.813]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8325], [1.15, 0.8325], [1.15, 0.8245], [-1.15, 0.8245]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.849], [1.15, 0.849], [1.15, 0.8325], [-1.15, 0.8325]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9265], [1.15, 0.9265], [1.15, 0.849], [-1.15, 0.849]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.939], [1.15, 0.939], [1.15, 0.9265], [-1.15, 0.9265]]},
        {tipo: 'texto', y: [0.908, 0.919], ancho: 0.103, x: -0.361, renglones: [{g: 0.011, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.8952, 0.9048], ancho: 0.093, x: -0.351, renglones: [{g: 0.0095, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.8828, 0.8932], ancho: 0.103, x: -0.361, renglones: [{g: 0.0105, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.8702, 0.8807], ancho: 0.103, x: -0.36, renglones: [{g: 0.0105, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.857, 0.868], ancho: 0.103, x: -0.36, renglones: [{g: 0.011, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.8849, 0.8901], ancho: 0.733, x: -0.657, rot: 90, renglones: [{g: 0.0051, largo: 1, palabras: [4, 4]}]},
        {tipo: 'texto', y: [0.8851, 0.8909], ancho: 0.744, x: 0.052, rot: 90, renglones: [{g: 0.0057, largo: 1, palabras: [5, 5]}]},
        {tipo: 'texto', y: [0.8854, 0.8957], ancho: 0.688, x: 0.464, rot: 90, renglones: [{g: 0.0103, largo: 1, palabras: [3, 4]}]},
        {tipo: 'texto', y: [0.8846, 0.8903], ancho: 0.733, x: 0.695, rot: 90, renglones: [{g: 0.0057, largo: 1, palabras: [4, 4]}]},
        {tipo: 'texto', y: [0.8368, 0.8448], ancho: 0.283, x: -0.656, renglones: [{g: 0.008, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.8368, 0.8448], ancho: 0.424, x: 0.514, renglones: [{g: 0.008, largo: 1, palabras: [5]}]},
        // La tapa dorada con su estriado.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.939], [-1.15, 0.939]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9435], [1.15, 0.9435], [1.15, 0.9423], [-1.15, 0.9423]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.956], [1.15, 0.956], [1.15, 0.9548], [-1.15, 0.9548]]},
        {tipo: 'dibujo', puntos: [[-0.333, 0.958], [-0.333, 0.995], [-0.327, 0.995], [-0.327, 0.958]]},
        {tipo: 'dibujo', puntos: [[-0.278, 0.958], [-0.278, 0.995], [-0.272, 0.995], [-0.272, 0.958]]},
        {tipo: 'dibujo', puntos: [[-0.223, 0.958], [-0.223, 0.995], [-0.217, 0.995], [-0.217, 0.958]]},
        {tipo: 'dibujo', puntos: [[-0.168, 0.958], [-0.168, 0.995], [-0.162, 0.995], [-0.162, 0.958]]},
        {tipo: 'dibujo', puntos: [[-0.113, 0.958], [-0.113, 0.995], [-0.107, 0.995], [-0.107, 0.958]]},
        {tipo: 'dibujo', puntos: [[-0.058, 0.958], [-0.058, 0.995], [-0.052, 0.995], [-0.052, 0.958]]},
        {tipo: 'dibujo', puntos: [[-0.003, 0.958], [-0.003, 0.995], [0.003, 0.995], [0.003, 0.958]]},
        {tipo: 'dibujo', puntos: [[0.052, 0.958], [0.052, 0.995], [0.058, 0.995], [0.058, 0.958]]},
        {tipo: 'dibujo', puntos: [[0.107, 0.958], [0.107, 0.995], [0.113, 0.995], [0.113, 0.958]]},
        {tipo: 'dibujo', puntos: [[0.162, 0.958], [0.162, 0.995], [0.168, 0.995], [0.168, 0.958]]},
        {tipo: 'dibujo', puntos: [[0.217, 0.958], [0.217, 0.995], [0.223, 0.995], [0.223, 0.958]]},
        {tipo: 'dibujo', puntos: [[0.272, 0.958], [0.272, 0.995], [0.278, 0.995], [0.278, 0.958]]},
        {tipo: 'dibujo', puntos: [[0.327, 0.958], [0.327, 0.995], [0.333, 0.995], [0.333, 0.958]]}
      ],
    },
    monte_alban: {
      name: "Monte Alban Mezcal", asp: 3.649, yFull: 0.766, pourable: true,
      // La de Monte Alban Mezcal de 750 (tanda 20), la que da el código de barras de
      // Crown. El líquido llega a .766, bajo el cuello: yFull, el 95 % del volumen.
      p: [[0,0.7568], [0.0031,0.8579], [0.0092,0.916], [0.0246,0.9684], [0.038,0.9753], [0.307,0.9984], [0.5626,0.9901], [0.5883,0.9599], [0.6211,0.8897], [0.6478,0.7977], [0.7382,0.5408], [0.8029,0.3919], [0.8388,0.3525], [0.8604,0.3663], [0.8706,0.3378], [0.8799,0.3721], [0.8912,0.3819], [0.9682,0.3616], [0.9877,0.3719], [0.9938,0.3218], [1,0.1213]],
      // Las marcas (tanda 20, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta amarilla con su marco doble y sus tres cajas.
        {tipo: 'dibujo', puntos: [[-0.78, 0.51], [0.815, 0.511], [0.78, 0.07], [-0.755, 0.0695]]},
        {tipo: 'dibujo', puntos: [[-0.703, 0.498], [0.713, 0.4988], [0.692, 0.0805], [-0.698, 0.0785]]},
        {tipo: 'dibujo', puntos: [[-0.685, 0.4945], [0.69, 0.4955], [0.67, 0.0845], [-0.675, 0.0825]]},
        {tipo: 'dibujo', puntos: [[-0.685, 0.4253], [0.685, 0.4266], [0.685, 0.425], [-0.685, 0.4237]]},
        {tipo: 'dibujo', puntos: [[-0.68, 0.1443], [0.67, 0.1463], [0.67, 0.1447], [-0.68, 0.1427]]},
        // MEZCAL y CON GUSANO, a su tamaño, y los renglones de arriba.
        {tipo: 'texto', y: [0.4535, 0.4809], ancho: 0.562, renglones: [{g: 0.0275, largo: 1, justo: true, palabras: [6]}]},
        {tipo: 'texto', y: [0.4318, 0.4472], ancho: 0.569, x: -0.008, renglones: [{g: 0.0155, largo: 1, justo: true, palabras: [3, 6]}]},
        {tipo: 'texto', y: [0.4032, 0.4107], ancho: 0.21, x: -0.421, renglones: [{g: 0.0075, largo: 1, palabras: [3, 8]}]},
        {tipo: 'texto', y: [0.3885, 0.3959], ancho: 0.165, x: -0.416, renglones: [{g: 0.0075, largo: 1, palabras: [3, 5]}]},
        {tipo: 'texto', y: [0.4037, 0.4112], ancho: 0.193, x: 0.428, renglones: [{g: 0.0075, largo: 1, palabras: [5, 5]}]},
        // La flor de doce pétalos, calcada.
        {tipo: 'dibujo', puntos: [[-0.072, 0.3901], [-0.168, 0.3932], [-0.18, 0.3978], [-0.171, 0.4007], [-0.141, 0.4018], [-0.118, 0.4009], [-0.064, 0.3927], [-0.061, 0.3917], [-0.069, 0.3917]]},
        {tipo: 'dibujo', puntos: [[-0.051, 0.3944], [-0.061, 0.3948], [-0.112, 0.4014], [-0.121, 0.4037], [-0.112, 0.4084], [-0.094, 0.41], [-0.068, 0.4092], [-0.053, 0.4073], [-0.034, 0.3958], [-0.046, 0.3958]]},
        {tipo: 'dibujo', puntos: [[-0.167, 0.3816], [-0.196, 0.3842], [-0.203, 0.3873], [-0.175, 0.3912], [-0.149, 0.391], [-0.075, 0.3876], [-0.081, 0.3844]]},
        {tipo: 'dibujo', puntos: [[0.076, 0.3908], [0.065, 0.3908], [0.049, 0.3927], [0.108, 0.401], [0.127, 0.4023], [0.161, 0.4009], [0.17, 0.3986], [0.157, 0.3934]]},
        {tipo: 'dibujo', puntos: [[-0.001, 0.3957], [-0.018, 0.3963], [-0.043, 0.4081], [-0.014, 0.4129], [0.011, 0.4123], [0.032, 0.4089], [0.017, 0.4007]]},
        {tipo: 'dibujo', puntos: [[0.039, 0.3944], [0.019, 0.3963], [0.048, 0.4086], [0.08, 0.4098], [0.089, 0.4086], [0.102, 0.4087], [0.109, 0.403]]},
        {tipo: 'dibujo', puntos: [[0.164, 0.3821], [0.072, 0.3852], [0.068, 0.3886], [0.164, 0.3918], [0.193, 0.3873], [0.19, 0.3854]]},
        {tipo: 'dibujo', puntos: [[-0.134, 0.3711], [-0.166, 0.3721], [-0.177, 0.374], [-0.167, 0.3795], [-0.067, 0.3827], [-0.072, 0.3814], [-0.061, 0.38]]},
        {tipo: 'dibujo', puntos: [[0.127, 0.3713], [0.115, 0.3718], [0.057, 0.3801], [0.057, 0.3811], [0.069, 0.3814], [0.063, 0.3833], [0.145, 0.3807], [0.162, 0.3792], [0.17, 0.3755], [0.163, 0.3732]]},
        {tipo: 'dibujo', puntos: [[0.005, 0.3606], [-0.022, 0.3611], [-0.041, 0.3652], [-0.018, 0.376], [-0.01, 0.3768], [-0.003, 0.376], [0.005, 0.3774], [0.032, 0.365]]},
        {tipo: 'dibujo', puntos: [[0.087, 0.3634], [0.046, 0.3652], [0.025, 0.3755], [0.027, 0.3779], [0.042, 0.3758], [0.04, 0.3783], [0.046, 0.3786], [0.11, 0.3699], [0.105, 0.3652]]},
        {tipo: 'dibujo', puntos: [[-0.085, 0.3634], [-0.098, 0.3634], [-0.114, 0.365], [-0.117, 0.3696], [-0.076, 0.3758], [-0.048, 0.3784], [-0.048, 0.3764], [-0.038, 0.3773], [-0.03, 0.3765], [-0.043, 0.3694], [-0.056, 0.365]]},
        // Monte Alban, a su tamaño, con sus dos capitulares.
        {tipo: 'texto', y: [0.3245, 0.3675], ancho: 0.228, x: -0.413, renglones: [{g: 0.043, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.325, 0.356], ancho: 0.388, x: 0.233, renglones: [{g: 0.031, largo: 1, justo: true, palabras: [4]}]},
        {tipo: 'texto', y: [0.2715, 0.3175], ancho: 0.183, x: -0.438, renglones: [{g: 0.046, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.272, 0.318], ancho: 0.173, x: -0.053, renglones: [{g: 0.046, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.272, 0.301], ancho: 0.225, x: 0.376, renglones: [{g: 0.029, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'sello', y: 0.264, x: 0.556, r: 0.0042, renglones: []},
        // 100% AGAVE, Regional de Oaxaca y los dos renglones.
        {tipo: 'texto', y: [0.2447, 0.2602], ancho: 0.473, x: 0.018, renglones: [{g: 0.0155, largo: 1, justo: true, palabras: [4, 5]}]},
        {tipo: 'texto', y: [0.2165, 0.2365], ancho: 0.068, x: -0.343, renglones: [{g: 0.02, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.2188, 0.2283], ancho: 0.351, x: 0.095, renglones: [{g: 0.0095, largo: 1, palabras: [7, 2]}]},
        {tipo: 'texto', y: [0.1932, 0.2137], ancho: 0.065, x: -0.231, renglones: [{g: 0.0205, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.1955, 0.2045], ancho: 0.218, x: 0.078, renglones: [{g: 0.009, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.1742, 0.1847], ancho: 0.55, x: 0.018, renglones: [{g: 0.0105, largo: 1, palabras: [4, 5, 4]}]},
        {tipo: 'texto', y: [0.15, 0.166], ancho: 0.387, x: -0.005, renglones: [{g: 0.016, largo: 1, justo: true, palabras: [5, 2, 6]}]},
        // La letra chica de la caja de abajo.
        {tipo: 'texto', y: [0.131, 0.136], ancho: 0.6, x: 0.005, renglones: [{g: 0.005, largo: 1, palabras: [7, 2, 6, 8, 11, 3]}]},
        {tipo: 'texto', y: [0.1233, 0.1283], ancho: 0.394, renglones: [{g: 0.005, largo: 1, palabras: [6, 7, 7, 3]}]},
        {tipo: 'texto', y: [0.1155, 0.1205], ancho: 0.46, x: -0.005, renglones: [{g: 0.005, largo: 1, palabras: [9, 1, 8, 2, 6, 3]}]},
        {tipo: 'texto', y: [0.1077, 0.1127], ancho: 0.309, x: -0.005, renglones: [{g: 0.005, largo: 1, palabras: [6, 6, 2, 2, 2]}]},
        {tipo: 'texto', y: [0.1, 0.105], ancho: 0.484, renglones: [{g: 0.005, largo: 1, palabras: [1, 6, 2, 8, 6, 6]}]},
        {tipo: 'texto', y: [0.092, 0.097], ancho: 0.246, renglones: [{g: 0.005, largo: 1, palabras: [3, 10]}]},
        // El relieve del vidrio: los cerros y su raya, y la piedra alrededor del sello.
        {tipo: 'dibujo', puntos: [[-0.8, 0.5235], [0.83, 0.5235], [0.83, 0.5223], [-0.8, 0.5223]]},
        {tipo: 'dibujo', puntos: [[-0.71, 0.536], [-0.6, 0.5435], [-0.52, 0.5365], [-0.45, 0.537], [-0.32, 0.547], [-0.2, 0.539], [-0.08, 0.5355], [0.02, 0.541], [0.1, 0.544], [0.25, 0.537], [0.37, 0.533], [0.5, 0.536], [0.56, 0.544], [0.62, 0.55], [0.7, 0.548], [0.81, 0.537], [0.81, 0.5358], [0.7, 0.5468], [0.62, 0.5488], [0.56, 0.5428], [0.5, 0.5348], [0.37, 0.5318], [0.25, 0.5358], [0.1, 0.5428], [0.02, 0.5398], [-0.08, 0.5343], [-0.2, 0.5378], [-0.32, 0.5458], [-0.45, 0.5358], [-0.52, 0.5353], [-0.6, 0.5423], [-0.71, 0.5348]]},
        {tipo: 'dibujo', puntos: [[-0.28, 0.699], [-0.37, 0.692], [-0.42, 0.673], [-0.52, 0.656], [-0.55, 0.637], [-0.51, 0.615], [-0.47, 0.602], [-0.46, 0.58], [-0.4, 0.567], [-0.2, 0.5655], [-0.05, 0.5665], [-0.05, 0.5653], [-0.2, 0.5643], [-0.4, 0.5658], [-0.46, 0.5788], [-0.47, 0.6008], [-0.51, 0.6138], [-0.55, 0.6358], [-0.52, 0.6548], [-0.42, 0.6718], [-0.37, 0.6908], [-0.28, 0.6978]]},
        {tipo: 'dibujo', puntos: [[0.34, 0.699], [0.43, 0.685], [0.5, 0.665], [0.6, 0.65], [0.65, 0.632], [0.6, 0.612], [0.57, 0.602], [0.58, 0.58], [0.5, 0.567], [0.13, 0.565], [0.13, 0.5638], [0.5, 0.5658], [0.58, 0.5788], [0.57, 0.6008], [0.6, 0.6108], [0.65, 0.6308], [0.6, 0.6488], [0.5, 0.6638], [0.43, 0.6838], [0.34, 0.6978]]},
        {tipo: 'dibujo', puntos: [[-0.33, 0.58], [-0.23, 0.585], [-0.05, 0.5845], [-0.05, 0.5833], [-0.23, 0.5838], [-0.33, 0.5788]]},
        {tipo: 'dibujo', puntos: [[0.1, 0.5845], [0.27, 0.5855], [0.42, 0.581], [0.42, 0.5798], [0.27, 0.5843], [0.1, 0.5833]]},
        // El sello del hombro: su contorno, calcado, el círculo y BOTTLED IN MEXICO.
        {tipo: 'dibujo', puntos: [[0.381, 0.5908], [0.218, 0.5936], [-0.269, 0.592], [-0.291, 0.5955], [-0.301, 0.6004], [-0.3, 0.606], [-0.328, 0.6168], [-0.342, 0.6207], [-0.409, 0.6306], [-0.426, 0.6389], [-0.381, 0.6514], [-0.328, 0.6571], [-0.322, 0.6607], [-0.262, 0.6735], [-0.258, 0.6781], [-0.244, 0.6797], [-0.21, 0.6916], [-0.167, 0.6985], [-0.021, 0.71], [0.046, 0.7103], [0.271, 0.6961], [0.301, 0.6928], [0.35, 0.6822], [0.383, 0.6668], [0.412, 0.6602], [0.413, 0.6568], [0.445, 0.6473], [0.47, 0.6432], [0.471, 0.6404], [0.49, 0.6387], [0.502, 0.6348], [0.492, 0.6291], [0.422, 0.617], [0.406, 0.5975]]},
        {tipo: 'dibujo', puntos: [[0.344, 0.643], [0.336, 0.6525], [0.311, 0.6615], [0.272, 0.6694], [0.22, 0.6758], [0.159, 0.6802], [0.092, 0.6825], [0.022, 0.6825], [-0.045, 0.6802], [-0.106, 0.6758], [-0.158, 0.6694], [-0.197, 0.6615], [-0.222, 0.6525], [-0.23, 0.643], [-0.222, 0.6335], [-0.197, 0.6245], [-0.158, 0.6166], [-0.106, 0.6102], [-0.045, 0.6058], [0.022, 0.6035], [0.092, 0.6035], [0.159, 0.6058], [0.22, 0.6102], [0.272, 0.6166], [0.311, 0.6245], [0.336, 0.6335]]},
        {tipo: 'texto', y: [0.6507, 0.6623], ancho: 0.295, x: 0.081, renglones: [{g: 0.0115, largo: 1, justo: true, palabras: [7]}]},
        {tipo: 'texto', y: [0.6387, 0.6482], ancho: 0.068, x: 0.08, renglones: [{g: 0.0095, largo: 1, justo: true, palabras: [2]}]},
        {tipo: 'texto', y: [0.6247, 0.6362], ancho: 0.25, x: 0.058, renglones: [{g: 0.0115, largo: 1, justo: true, palabras: [6]}]},
        {tipo: 'dibujo', puntos: [[-0.18, 0.69], [0.29, 0.69], [0.29, 0.6888], [-0.18, 0.6888]]},
        {tipo: 'dibujo', puntos: [[-0.21, 0.6845], [0.32, 0.6845], [0.32, 0.6833], [-0.21, 0.6833]]},
        {tipo: 'dibujo', puntos: [[-0.245, 0.6735], [-0.15, 0.6735], [-0.15, 0.6723], [-0.245, 0.6723]]},
        {tipo: 'dibujo', puntos: [[-0.28, 0.6625], [-0.205, 0.6625], [-0.205, 0.6613], [-0.28, 0.6613]]},
        {tipo: 'dibujo', puntos: [[-0.35, 0.6515], [-0.235, 0.6515], [-0.235, 0.6503], [-0.35, 0.6503]]},
        {tipo: 'dibujo', puntos: [[-0.385, 0.641], [-0.235, 0.641], [-0.235, 0.6398], [-0.385, 0.6398]]},
        {tipo: 'dibujo', puntos: [[-0.345, 0.63], [-0.215, 0.63], [-0.215, 0.6288], [-0.345, 0.6288]]},
        {tipo: 'dibujo', puntos: [[-0.28, 0.6195], [-0.18, 0.6195], [-0.18, 0.6183], [-0.28, 0.6183]]},
        {tipo: 'dibujo', puntos: [[-0.27, 0.609], [-0.115, 0.609], [-0.115, 0.6078], [-0.27, 0.6078]]},
        {tipo: 'dibujo', puntos: [[0.265, 0.6735], [0.36, 0.6735], [0.36, 0.6723], [0.265, 0.6723]]},
        {tipo: 'dibujo', puntos: [[0.32, 0.6625], [0.385, 0.6625], [0.385, 0.6613], [0.32, 0.6613]]},
        {tipo: 'dibujo', puntos: [[0.35, 0.6515], [0.44, 0.6515], [0.44, 0.6503], [0.35, 0.6503]]},
        {tipo: 'dibujo', puntos: [[0.35, 0.641], [0.485, 0.641], [0.485, 0.6398], [0.35, 0.6398]]},
        {tipo: 'dibujo', puntos: [[0.335, 0.63], [0.44, 0.63], [0.44, 0.6288], [0.335, 0.6288]]},
        {tipo: 'dibujo', puntos: [[0.3, 0.6195], [0.39, 0.6195], [0.39, 0.6183], [0.3, 0.6183]]},
        {tipo: 'dibujo', puntos: [[0.235, 0.609], [0.38, 0.609], [0.38, 0.6078], [0.235, 0.6078]]},
        // El anillo del vidrio y la tapa dorada con sus flores y MEZCAL en diagonal.
        {tipo: 'dibujo', puntos: [[-1.15, 0.869], [1.15, 0.869], [1.15, 0.848], [-1.15, 0.848]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.869], [-1.15, 0.869]]},
        {tipo: 'dibujo', puntos: [[-0.45, 0.8884], [-0.27, 0.8859], [-0.135, 0.8849], [0, 0.8845], [0.135, 0.8849], [0.27, 0.8859], [0.45, 0.8884], [0.45, 0.8872], [0.27, 0.8847], [0.135, 0.8837], [0, 0.8833], [-0.135, 0.8837], [-0.27, 0.8847], [-0.45, 0.8872]]},
        {tipo: 'dibujo', puntos: [[-0.45, 0.8949], [-0.27, 0.8924], [-0.135, 0.8914], [0, 0.891], [0.135, 0.8914], [0.27, 0.8924], [0.45, 0.8949], [0.45, 0.8937], [0.27, 0.8912], [0.135, 0.8902], [0, 0.8898], [-0.135, 0.8902], [-0.27, 0.8912], [-0.45, 0.8937]]},
        {tipo: 'dibujo', puntos: [[-0.45, 0.9614], [-0.27, 0.9589], [-0.135, 0.9579], [0, 0.9575], [0.135, 0.9579], [0.27, 0.9589], [0.45, 0.9614], [0.45, 0.9602], [0.27, 0.9577], [0.135, 0.9567], [0, 0.9563], [-0.135, 0.9567], [-0.27, 0.9577], [-0.45, 0.9602]]},
        {tipo: 'dibujo', puntos: [[-0.45, 0.9714], [-0.27, 0.9689], [-0.135, 0.9679], [0, 0.9675], [0.135, 0.9679], [0.27, 0.9689], [0.45, 0.9714], [0.45, 0.9702], [0.27, 0.9677], [0.135, 0.9667], [0, 0.9663], [-0.135, 0.9667], [-0.27, 0.9677], [-0.45, 0.9702]]},
        {tipo: 'dibujo', puntos: [[-0.45, 0.9785], [-0.27, 0.975], [-0.135, 0.9735], [0, 0.973], [0.135, 0.9735], [0.27, 0.975], [0.45, 0.9785], [0.45, 0.9773], [0.27, 0.9738], [0.135, 0.9723], [0, 0.9718], [-0.135, 0.9723], [-0.27, 0.9738], [-0.45, 0.9773]]},
        {tipo: 'dibujo', puntos: [[-0.45, 0.9875], [-0.27, 0.984], [-0.135, 0.9825], [0, 0.982], [0.135, 0.9825], [0.27, 0.984], [0.45, 0.9875], [0.45, 0.9863], [0.27, 0.9828], [0.135, 0.9813], [0, 0.9808], [-0.135, 0.9813], [-0.27, 0.9828], [-0.45, 0.9863]]},
        {tipo: 'dibujo', puntos: [[0.015, 0.906], [0.007, 0.9115], [-0.014, 0.9163], [-0.047, 0.9194], [-0.085, 0.9205], [-0.123, 0.9194], [-0.156, 0.9163], [-0.177, 0.9115], [-0.185, 0.906], [-0.177, 0.9005], [-0.156, 0.8957], [-0.123, 0.8926], [-0.085, 0.8915], [-0.047, 0.8926], [-0.014, 0.8957], [0.007, 0.9005]]},
        {tipo: 'dibujo', puntos: [[-0.03, 0.906], [-0.037, 0.91], [-0.057, 0.9129], [-0.085, 0.914], [-0.112, 0.9129], [-0.133, 0.91], [-0.14, 0.906], [-0.133, 0.902], [-0.113, 0.8991], [-0.085, 0.898], [-0.057, 0.8991], [-0.037, 0.902]]},
        {tipo: 'dibujo', puntos: [[0.28, 0.946], [0.274, 0.9508], [0.255, 0.9548], [0.228, 0.9575], [0.195, 0.9585], [0.162, 0.9575], [0.135, 0.9548], [0.116, 0.9508], [0.11, 0.946], [0.116, 0.9412], [0.135, 0.9372], [0.162, 0.9345], [0.195, 0.9335], [0.228, 0.9345], [0.255, 0.9372], [0.274, 0.9412]]},
        {tipo: 'dibujo', puntos: [[0.242, 0.946], [0.236, 0.9494], [0.219, 0.952], [0.195, 0.9529], [0.172, 0.952], [0.154, 0.9494], [0.148, 0.946], [0.154, 0.9425], [0.171, 0.94], [0.195, 0.9391], [0.219, 0.94], [0.236, 0.9425]]},
        {tipo: 'dibujo', puntos: [[-0.24, 0.949], [-0.245, 0.9536], [-0.258, 0.9575], [-0.277, 0.9601], [-0.3, 0.961], [-0.323, 0.9601], [-0.342, 0.9575], [-0.355, 0.9536], [-0.36, 0.949], [-0.355, 0.9444], [-0.342, 0.9405], [-0.323, 0.9379], [-0.3, 0.937], [-0.277, 0.9379], [-0.258, 0.9405], [-0.245, 0.9444]]},
        {tipo: 'dibujo', puntos: [[-0.267, 0.949], [-0.271, 0.9523], [-0.283, 0.9547], [-0.3, 0.9556], [-0.317, 0.9547], [-0.329, 0.9523], [-0.333, 0.949], [-0.329, 0.9457], [-0.317, 0.9433], [-0.3, 0.9424], [-0.283, 0.9433], [-0.271, 0.9457]]},
        {tipo: 'dibujo', puntos: [[0.385, 0.908], [0.383, 0.9122], [0.376, 0.9158], [0.366, 0.9182], [0.355, 0.919], [0.344, 0.9182], [0.334, 0.9158], [0.327, 0.9122], [0.325, 0.908], [0.327, 0.9038], [0.334, 0.9002], [0.344, 0.8978], [0.355, 0.897], [0.366, 0.8978], [0.376, 0.9002], [0.383, 0.9038]]},
        {tipo: 'dibujo', puntos: [[0.372, 0.908], [0.37, 0.911], [0.363, 0.9132], [0.355, 0.914], [0.346, 0.9132], [0.34, 0.911], [0.338, 0.908], [0.34, 0.905], [0.346, 0.9028], [0.355, 0.902], [0.363, 0.9028], [0.37, 0.905]]},
        {tipo: 'texto', y: [0.924, 0.9355], ancho: 0.602, x: -0.504, rot: 45.2, renglones: [{g: 0.0115, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.9155, 0.927], ancho: 0.535, x: 0.673, rot: 55.9, renglones: [{g: 0.0115, largo: 1, palabras: [4]}]}
      ],
    },
    remy_vsop: {
      name: "Rémy Martin VSOP", asp: 3.51, yFull: 0.633, pourable: true,
      // La de Rémy Martin V.S.O.P de 750 (tanda 20), la que da el código de barras de
      // Crown, con la etiqueta de hoy. El licor se ve por el cuello hasta .633, y sigue
      // hasta .705, bajo la cápsula: yFull, el 95 % del volumen.
      p: [[0,0.1146], [0.0059,0.5988], [0.0104,0.7811], [0.0134,0.828], [0.0223,0.88], [0.0668,0.9153], [0.1929,0.9628], [0.2997,0.9996], [0.362,0.9997], [0.4243,0.9342], [0.4866,0.8227], [0.543,0.6769], [0.6231,0.4032], [0.6528,0.3364], [0.6751,0.3125], [0.9139,0.3073], [0.9332,0.3278], [0.9525,0.3076], [0.9807,0.3062], [0.9881,0.2944], [0.9926,0.2603], [1,0.0703]],
      // Las marcas (tanda 20, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta negra: su orilla de arriba, la faja roja y la sonrisa dorada del pie.
        {tipo: 'dibujo', puntos: [[-0.93, 0.2635], [-0.4, 0.261], [0, 0.2598], [0.4, 0.261], [0.93, 0.2632], [0.93, 0.262], [0.4, 0.2598], [0, 0.2586], [-0.4, 0.2598], [-0.93, 0.2623]]},
        {tipo: 'dibujo', puntos: [[-0.895, 0.187], [-0.5, 0.1833], [0, 0.1815], [0.5, 0.1833], [0.91, 0.1865], [0.87, 0.1195], [0.45, 0.1143], [0, 0.1125], [-0.45, 0.1145], [-0.865, 0.1205]]},
        {tipo: 'dibujo', puntos: [[-0.86, 0.0805], [-0.5, 0.0738], [0, 0.0718], [0.5, 0.0738], [0.86, 0.08], [0.855, 0.0738], [0.5, 0.0675], [0, 0.0655], [-0.5, 0.0675], [-0.855, 0.0738]]},
        // RÉMY MARTIN, a su tamaño, con la R y la M más altas.
        {tipo: 'texto', y: [0.21, 0.247], ancho: 0.064, x: -0.769, renglones: [{g: 0.037, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.209, 0.24], ancho: 0.236, x: -0.451, renglones: [{g: 0.031, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'texto', y: [0.2075, 0.2445], ancho: 0.125, renglones: [{g: 0.037, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.2085, 0.2395], ancho: 0.343, x: 0.497, renglones: [{g: 0.031, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'sello', y: 0.2368, x: 0.861, r: 0.0024, renglones: []},
        // Los renglones y V.S.O.P, letra por letra a su tamaño.
        {tipo: 'texto', y: [0.1915, 0.201], ancho: 0.778, x: -0.005, arco: -0.01, renglones: [{g: 0.0095, largo: 1, palabras: [6, 4, 9]}]},
        {tipo: 'texto', y: [0.13, 0.166], ancho: 0.114, x: -0.536, renglones: [{g: 0.036, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.13, 0.166], ancho: 0.092, x: -0.198, renglones: [{g: 0.036, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.13, 0.166], ancho: 0.129, x: 0.188, renglones: [{g: 0.036, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.13, 0.166], ancho: 0.085, x: 0.565, renglones: [{g: 0.036, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'sello', y: 0.133, x: -0.398, r: 0.0033, renglones: []},
        {tipo: 'sello', y: 0.133, x: -0.011, r: 0.0033, renglones: []},
        {tipo: 'sello', y: 0.133, x: 0.383, r: 0.0033, renglones: []},
        {tipo: 'texto', y: [0.0928, 0.1016], ancho: 0.518, x: 0.005, renglones: [{g: 0.0088, largo: 1, palabras: [7, 2, 6]}]},
        {tipo: 'texto', y: [0.0805, 0.0888], ancho: 0.778, arco: -0.012, renglones: [{g: 0.0082, largo: 1, palabras: [11, 6, 4, 9, 9]}]},
        {tipo: 'texto', y: [0.084, 0.095], ancho: 0.06, x: -0.876, rot: -7.3, renglones: [{g: 0.011, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.084, 0.095], ancho: 0.06, x: 0.876, rot: 7.3, renglones: [{g: 0.011, largo: 1, palabras: [5]}]},
        // El sello del centauro.
        {tipo: 'dibujo', puntos: [[0.83, 0.124], [0.824, 0.1317], [0.807, 0.1389], [0.78, 0.1448], [0.745, 0.149], [0.706, 0.1512], [0.664, 0.1512], [0.625, 0.149], [0.59, 0.1448], [0.563, 0.1389], [0.546, 0.1317], [0.54, 0.124], [0.546, 0.1163], [0.563, 0.1091], [0.59, 0.1032], [0.625, 0.099], [0.664, 0.0968], [0.706, 0.0968], [0.745, 0.099], [0.78, 0.1032], [0.807, 0.1091], [0.824, 0.1163]]},
        {tipo: 'dibujo', puntos: [[0.793, 0.124], [0.788, 0.1303], [0.772, 0.136], [0.748, 0.1406], [0.718, 0.1435], [0.685, 0.1445], [0.652, 0.1435], [0.622, 0.1406], [0.598, 0.136], [0.582, 0.1303], [0.577, 0.124], [0.582, 0.1177], [0.598, 0.112], [0.622, 0.1074], [0.652, 0.1045], [0.685, 0.1035], [0.718, 0.1045], [0.748, 0.1074], [0.772, 0.112], [0.788, 0.1177]]},
        {tipo: 'dibujo', puntos: [[0.687, 0.105], [0.679, 0.105], [0.666, 0.1074], [0.647, 0.1051], [0.644, 0.1081], [0.62, 0.116], [0.625, 0.1205], [0.652, 0.1277], [0.648, 0.1317], [0.651, 0.1338], [0.661, 0.1345], [0.679, 0.1325], [0.687, 0.1333], [0.698, 0.1321], [0.727, 0.125], [0.754, 0.129], [0.775, 0.1299], [0.759, 0.1259], [0.756, 0.1219], [0.744, 0.1231], [0.73, 0.1184], [0.686, 0.1141], [0.676, 0.1102], [0.681, 0.1079], [0.693, 0.1082], [0.696, 0.1072], [0.69, 0.1069]]},
        {tipo: 'dibujo', puntos: [[0.676, 0.1336], [0.707, 0.141], [0.707, 0.1398], [0.676, 0.1324]]},
        {tipo: 'dibujo', puntos: [[0.698, 0.1339], [0.729, 0.1419], [0.729, 0.1407], [0.698, 0.1327]]},
        {tipo: 'dibujo', puntos: [[0.645, 0.1203], [0.676, 0.1271], [0.701, 0.1268], [0.694, 0.1239], [0.67, 0.1227]]},
        // El medallón dorado con el centauro en relieve.
        {tipo: 'dibujo', puntos: [[-0.342, 0.4], [-0.33, 0.41], [-0.24, 0.4285], [-0.17, 0.437], [-0.1, 0.4415], [0.08, 0.4415], [0.15, 0.4385], [0.22, 0.4315], [0.3, 0.414], [0.325, 0.403], [0.31, 0.383], [0.24, 0.3615], [0.1, 0.3525], [-0.1, 0.3505], [-0.2, 0.355], [-0.26, 0.3645], [-0.32, 0.377], [-0.342, 0.39]]},
        {tipo: 'dibujo', puntos: [[0.29, 0.396], [0.28, 0.4069], [0.25, 0.417], [0.202, 0.4257], [0.14, 0.4324], [0.068, 0.4366], [-0.01, 0.438], [-0.088, 0.4366], [-0.16, 0.4324], [-0.222, 0.4257], [-0.27, 0.417], [-0.3, 0.4069], [-0.31, 0.396], [-0.3, 0.3851], [-0.27, 0.375], [-0.222, 0.3663], [-0.16, 0.3596], [-0.088, 0.3554], [-0.01, 0.354], [0.068, 0.3554], [0.14, 0.3596], [0.202, 0.3663], [0.25, 0.375], [0.28, 0.3851]]},
        {tipo: 'dibujo', puntos: [[0.265, 0.3945], [0.256, 0.4046], [0.228, 0.414], [0.184, 0.4221], [0.128, 0.4283], [0.061, 0.4322], [-0.01, 0.4335], [-0.081, 0.4322], [-0.147, 0.4283], [-0.204, 0.4221], [-0.248, 0.414], [-0.276, 0.4046], [-0.285, 0.3945], [-0.276, 0.3844], [-0.248, 0.375], [-0.204, 0.3669], [-0.148, 0.3607], [-0.081, 0.3568], [-0.01, 0.3555], [0.061, 0.3568], [0.128, 0.3607], [0.184, 0.3669], [0.228, 0.375], [0.256, 0.3844]]},
        {tipo: 'dibujo', puntos: [[-0.02, 0.3605], [-0.039, 0.3605], [-0.068, 0.3643], [-0.113, 0.3606], [-0.119, 0.3654], [-0.175, 0.378], [-0.164, 0.3852], [-0.1, 0.3967], [-0.11, 0.4031], [-0.102, 0.4065], [-0.079, 0.4075], [-0.039, 0.4044], [-0.02, 0.4056], [0.005, 0.4036], [0.074, 0.3924], [0.137, 0.3988], [0.185, 0.4002], [0.147, 0.3939], [0.14, 0.3874], [0.112, 0.3893], [0.08, 0.3818], [-0.022, 0.375], [-0.046, 0.3688], [-0.033, 0.365], [-0.006, 0.3656], [0.002, 0.364], [-0.012, 0.3635]]},
        {tipo: 'dibujo', puntos: [[-0.045, 0.4061], [0.027, 0.4178], [0.027, 0.4166], [-0.045, 0.4049]]},
        {tipo: 'dibujo', puntos: [[0.005, 0.4066], [0.077, 0.4192], [0.077, 0.418], [0.005, 0.4054]]},
        {tipo: 'dibujo', puntos: [[-0.117, 0.3849], [-0.045, 0.3957], [0.012, 0.3953], [-0.002, 0.3906], [-0.06, 0.3887]]},
        // La cápsula negra: el centauro, sus tres renglones y su hilo rojo.
        {tipo: 'dibujo', puntos: [[-1.15, 0.7215], [1.15, 0.7215], [1.15, 0.707], [-1.15, 0.707]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.7215], [-1.15, 0.7215]]},
        {tipo: 'dibujo', puntos: [[-0.005, 0.7777], [-0.018, 0.7777], [-0.039, 0.7806], [-0.071, 0.7778], [-0.075, 0.7815], [-0.115, 0.7912], [-0.107, 0.7967], [-0.062, 0.8056], [-0.069, 0.8105], [-0.063, 0.8131], [-0.047, 0.8139], [-0.018, 0.8115], [-0.005, 0.8124], [0.013, 0.8109], [0.062, 0.8023], [0.107, 0.8072], [0.141, 0.8083], [0.114, 0.8034], [0.109, 0.7984], [0.089, 0.7999], [0.066, 0.7941], [-0.006, 0.7889], [-0.023, 0.7841], [-0.014, 0.7812], [0.005, 0.7816], [0.011, 0.7804], [0.001, 0.78]]},
        {tipo: 'dibujo', puntos: [[-0.023, 0.8128], [0.028, 0.8219], [0.028, 0.8207], [-0.023, 0.8116]]},
        {tipo: 'dibujo', puntos: [[0.013, 0.8132], [0.064, 0.8229], [0.064, 0.8217], [0.013, 0.812]]},
        {tipo: 'dibujo', puntos: [[-0.074, 0.7965], [-0.023, 0.8048], [0.018, 0.8045], [0.008, 0.8009], [-0.033, 0.7994]]},
        {tipo: 'texto', y: [0.7591, 0.7699], ancho: 0.794, x: 0.016, renglones: [{g: 0.0108, largo: 1, justo: true, palabras: [4, 6]}]},
        {tipo: 'texto', y: [0.7455, 0.7515], ancho: 0.752, x: 0.024, renglones: [{g: 0.006, largo: 1, palabras: [6, 6]}]},
        {tipo: 'texto', y: [0.7362, 0.7418], ancho: 0.38, x: 0.024, renglones: [{g: 0.0055, largo: 1, palabras: [2, 4]}]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.859], [1.15, 0.859], [1.15, 0.8578], [-1.15, 0.8578]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8685], [1.15, 0.8685], [1.15, 0.8673], [-1.15, 0.8673]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9265], [1.15, 0.9265], [1.15, 0.9253], [-1.15, 0.9253]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9425], [1.15, 0.9425], [1.15, 0.9413], [-1.15, 0.9413]]}
      ],
    },
    wild_turkey_101: {
      name: "Wild Turkey 101 8 Year", asp: 3.125, yFull: 0.69, base: [0.031, 0.04], pourable: true,
      // La de Wild Turkey 101 de 8 años, de 750 (tanda 20): es la del código de barras y
      // de la factura de octubre de Crown. El líquido llega a .69, en el cuello: yFull,
      // el 95 % del volumen.
      p: [[0,0.6377], [0.0051,0.8145], [0.0111,0.9028], [0.0273,0.9849], [0.0394,0.9997], [0.0737,0.9846], [0.1061,0.9134], [0.1424,0.9123], [0.4636,0.944], [0.5525,1], [0.5758,0.9715], [0.597,0.8824], [0.6101,0.7712], [0.6333,0.4874], [0.6414,0.4364], [0.6515,0.4106], [0.7253,0.4066], [0.8818,0.2876], [0.898,0.2883], [0.9222,0.3187], [1,0.3004]],
      // Las marcas (tanda 20, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta crema y WILD TURKEY a su tamaño, con la W y la T más altas.
        {tipo: 'dibujo', puntos: [[-0.815, 0.2815], [-0.75, 0.283], [0, 0.2802], [0.75, 0.2828], [0.82, 0.283], [0.785, 0.1335], [0.4, 0.1305], [0, 0.129], [-0.4, 0.1305], [-0.78, 0.134]]},
        {tipo: 'texto', y: [0.226, 0.271], ancho: 0.096, x: -0.643, renglones: [{g: 0.045, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.225, 0.261], ancho: 0.186, x: -0.334, renglones: [{g: 0.036, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'texto', y: [0.225, 0.271], ancho: 0.071, x: -0.055, renglones: [{g: 0.046, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.2251, 0.2611], ancho: 0.334, x: 0.378, renglones: [{g: 0.036, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'sello', y: 0.2285, x: 0.728, r: 0.0022, renglones: []},
        // KENTUCKY STRAIGHT BOURBON WHISKEY, con el 101 en medio.
        {tipo: 'texto', y: [0.2098, 0.2168], ancho: 0.233, x: -0.441, renglones: [{g: 0.007, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.2001, 0.2071], ancho: 0.214, x: -0.422, renglones: [{g: 0.007, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.1995, 0.2185], ancho: 0.17, renglones: [{g: 0.019, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'texto', y: [0.2102, 0.2172], ancho: 0.23, x: 0.438, rot: 0.9, renglones: [{g: 0.007, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.2006, 0.2076], ancho: 0.208, x: 0.416, rot: 1, renglones: [{g: 0.007, largo: 1, palabras: [7]}]},
        // La placa de los ocho años, con su 8.
        {tipo: 'dibujo', puntos: [[-0.6, 0.1835], [-0.13, 0.1815], [-0.1, 0.1835], [-0.08, 0.189], [-0.065, 0.191], [0.075, 0.191], [0.085, 0.187], [0.11, 0.1825], [0.14, 0.1815], [0.61, 0.183], [0.64, 0.178], [0.64, 0.164], [0.6, 0.1605], [0.13, 0.158], [0.1, 0.156], [0.08, 0.1505], [0.065, 0.1485], [-0.065, 0.1485], [-0.08, 0.152], [-0.1, 0.156], [-0.13, 0.158], [-0.6, 0.1605], [-0.635, 0.165], [-0.635, 0.178]]},
        {tipo: 'texto', y: [0.1535, 0.1875], ancho: 0.079, renglones: [{g: 0.034, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.1654, 0.1746], ancho: 0.192, x: -0.345, renglones: [{g: 0.0092, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.166, 0.1752], ancho: 0.217, x: 0.364, rot: 1.1, renglones: [{g: 0.0092, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.174, 0.183], ancho: 0.041, x: -0.797, renglones: [{g: 0.009, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.1618, 0.1708], ancho: 0.058, x: -0.781, rot: -1.7, renglones: [{g: 0.009, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.174, 0.183], ancho: 0.044, x: 0.8, renglones: [{g: 0.009, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.1618, 0.1708], ancho: 0.055, x: 0.789, rot: 1.8, renglones: [{g: 0.009, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.1394, 0.1446], ancho: 0.751, x: 0.005, arco: -0.01, renglones: [{g: 0.0052, largo: 1, palabras: [9, 1, 7, 2, 13, 8, 3]}]},
        // BOLD · GENUINE · TRUE, en relieve en el vidrio.
        {tipo: 'texto', y: [0.0999, 0.1174], ancho: 0.194, x: -0.676, rot: -1.7, renglones: [{g: 0.0175, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.0973, 0.1147], ancho: 0.331, renglones: [{g: 0.0175, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.0996, 0.1171], ancho: 0.192, x: 0.673, rot: 1.7, renglones: [{g: 0.0175, largo: 1, palabras: [4]}]},
        {tipo: 'sello', y: 0.1065, x: -0.405, r: 0.0035, renglones: []},
        {tipo: 'sello', y: 0.1065, x: 0.411, r: 0.0035, renglones: []},
        {tipo: 'dibujo', puntos: [[-1.15, 0.0848], [-0.69, 0.0827], [-0.345, 0.0818], [0, 0.0815], [0.345, 0.0818], [0.69, 0.0827], [1.15, 0.0848], [1.15, 0.0836], [0.69, 0.0815], [0.345, 0.0806], [0, 0.0803], [-0.345, 0.0806], [-0.69, 0.0815], [-1.15, 0.0836]]},
        // El pavo en relieve: la cabeza, el pecho y las patas.
        {tipo: 'dibujo', puntos: [[-0.345, 0.47], [-0.3, 0.479], [-0.27, 0.4865], [-0.21, 0.49], [-0.155, 0.4865], [-0.13, 0.48], [-0.145, 0.465], [-0.155, 0.456], [-0.14, 0.449], [-0.2, 0.441], [-0.24, 0.4355], [-0.3, 0.432], [-0.32, 0.436], [-0.31, 0.444], [-0.27, 0.452], [-0.245, 0.457], [-0.27, 0.4645], [-0.285, 0.468], [-0.3, 0.463], [-0.315, 0.468]]},
        {tipo: 'sello', y: 0.479, x: -0.242, r: 0.0024, renglones: []},
        {tipo: 'dibujo', puntos: [[-0.13, 0.447], [-0.07, 0.438], [0.07, 0.4285], [0.2, 0.4215], [0.2, 0.4203], [0.07, 0.4273], [-0.07, 0.4368], [-0.13, 0.4458]]},
        {tipo: 'dibujo', puntos: [[-0.24, 0.4335], [-0.28, 0.429], [-0.295, 0.41], [-0.28, 0.395], [-0.21, 0.3765], [-0.1, 0.363], [0, 0.358], [0, 0.3568], [-0.1, 0.3618], [-0.21, 0.3753], [-0.28, 0.3938], [-0.295, 0.4088], [-0.28, 0.4278], [-0.24, 0.4323]]},
        {tipo: 'dibujo', puntos: [[-0.33, 0.409], [-0.36, 0.4], [-0.365, 0.39], [-0.34, 0.38], [-0.3, 0.374], [-0.29, 0.3675], [-0.275, 0.37], [-0.28, 0.385], [-0.31, 0.4], [-0.305, 0.4095]]},
        {tipo: 'dibujo', puntos: [[-0.315, 0.429], [-0.34, 0.425], [-0.335, 0.416], [-0.315, 0.4145], [-0.3, 0.42]]},
        {tipo: 'dibujo', puntos: [[-0.225, 0.429], [-0.17, 0.405], [-0.12, 0.397], [-0.02, 0.37], [-0.02, 0.3688], [-0.12, 0.3958], [-0.17, 0.4038], [-0.225, 0.4278]]},
        {tipo: 'dibujo', puntos: [[-0.1, 0.358], [-0.075, 0.349], [-0.16, 0.325], [-0.22, 0.3165], [-0.29, 0.308], [-0.285, 0.302], [-0.285, 0.3008], [-0.29, 0.3068], [-0.22, 0.3153], [-0.16, 0.3238], [-0.075, 0.3478], [-0.1, 0.3568]]},
        {tipo: 'dibujo', puntos: [[-0.02, 0.355], [-0.015, 0.345], [-0.09, 0.326], [-0.1, 0.322], [-0.1, 0.3208], [-0.09, 0.3248], [-0.015, 0.3438], [-0.02, 0.3538]]},
        {tipo: 'dibujo', puntos: [[-0.25, 0.31], [-0.24, 0.302], [-0.24, 0.3008], [-0.25, 0.3088]]},
        {tipo: 'dibujo', puntos: [[-0.18, 0.312], [-0.15, 0.309], [-0.15, 0.3078], [-0.18, 0.3108]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.3555], [0.1, 0.3545], [0.085, 0.342], [0.1, 0.332], [0.1, 0.32], [0.07, 0.31], [0, 0.306], [-0.07, 0.304], [-0.06, 0.3015], [0.02, 0.2985], [0.09, 0.302], [0.12, 0.313], [0.175, 0.3145], [0.175, 0.3133], [0.12, 0.3118], [0.09, 0.3008], [0.02, 0.2973], [-0.06, 0.3003], [-0.07, 0.3028], [0, 0.3048], [0.07, 0.3088], [0.1, 0.3188], [0.1, 0.3308], [0.085, 0.3408], [0.1, 0.3533], [0.2, 0.3543]]},
        {tipo: 'dibujo', puntos: [[0.1, 0.327], [0.15, 0.334], [0.15, 0.3328], [0.1, 0.3258]]},
        // Las alas, las plumas y la cola.
        {tipo: 'dibujo', puntos: [[-0.15, 0.445], [-0.2, 0.436], [-0.19, 0.422], [-0.12, 0.4165], [-0.04, 0.4155], [0.04, 0.42], [0.08, 0.428], [0.08, 0.4268], [0.04, 0.4188], [-0.04, 0.4143], [-0.12, 0.4153], [-0.19, 0.4208], [-0.2, 0.4348], [-0.15, 0.4438]]},
        {tipo: 'dibujo', puntos: [[-0.165, 0.413], [-0.11, 0.4065], [-0.02, 0.405], [0.07, 0.4095], [0.12, 0.4165], [0.15, 0.4245], [0.15, 0.4233], [0.12, 0.4153], [0.07, 0.4083], [-0.02, 0.4038], [-0.11, 0.4053], [-0.165, 0.4118]]},
        {tipo: 'dibujo', puntos: [[-0.09, 0.4], [-0.03, 0.392], [0.04, 0.387], [0.1, 0.388], [0.1, 0.3868], [0.04, 0.3858], [-0.03, 0.3908], [-0.09, 0.3988]]},
        {tipo: 'dibujo', puntos: [[-0.035, 0.386], [0.02, 0.3775], [0.13, 0.37], [0.27, 0.3675], [0.27, 0.3663], [0.13, 0.3688], [0.02, 0.3763], [-0.035, 0.3848]]},
        {tipo: 'dibujo', puntos: [[0.03, 0.3705], [0.1, 0.363], [0.2, 0.36], [0.26, 0.362], [0.26, 0.3608], [0.2, 0.3588], [0.1, 0.3618], [0.03, 0.3693]]},
        {tipo: 'dibujo', puntos: [[0.198, 0.4222], [0.253, 0.4157], [0.237, 0.4123], [0.182, 0.4188]]},
        {tipo: 'dibujo', puntos: [[0.21, 0.4139], [0.26, 0.4049], [0.24, 0.4021], [0.19, 0.4111]]},
        {tipo: 'dibujo', puntos: [[0.169, 0.4081], [0.239, 0.3981], [0.221, 0.3949], [0.151, 0.4049]]},
        {tipo: 'dibujo', puntos: [[0.128, 0.4011], [0.193, 0.3926], [0.177, 0.3894], [0.112, 0.3979]]},
        {tipo: 'dibujo', puntos: [[0.046, 0.3968], [0.106, 0.3918], [0.094, 0.3882], [0.034, 0.3932]]},
        {tipo: 'dibujo', puntos: [[0.29, 0.4114], [0.32, 0.4059], [0.3, 0.4031], [0.27, 0.4086]]},
        {tipo: 'dibujo', puntos: [[0.271, 0.4038], [0.351, 0.3968], [0.339, 0.3932], [0.259, 0.4002]]},
        {tipo: 'dibujo', puntos: [[0.223, 0.395], [0.368, 0.389], [0.362, 0.385], [0.217, 0.391]]},
        {tipo: 'dibujo', puntos: [[0.183, 0.3875], [0.313, 0.383], [0.307, 0.379], [0.177, 0.3835]]},
        {tipo: 'dibujo', puntos: [[0.103, 0.3835], [0.223, 0.3785], [0.217, 0.3745], [0.097, 0.3795]]},
        {tipo: 'dibujo', puntos: [[0.348, 0.383], [0.393, 0.381], [0.387, 0.377], [0.342, 0.379]]},
        {tipo: 'dibujo', puntos: [[0.284, 0.3775], [0.369, 0.3735], [0.361, 0.3695], [0.276, 0.3735]]},
        {tipo: 'dibujo', puntos: [[0.309, 0.3646], [0.379, 0.3656], [0.381, 0.3614], [0.311, 0.3604]]},
        {tipo: 'dibujo', puntos: [[0.238, 0.3551], [0.343, 0.3571], [0.347, 0.3529], [0.242, 0.3509]]},
        {tipo: 'dibujo', puntos: [[0.332, 0.35], [0.407, 0.353], [0.413, 0.349], [0.338, 0.346]]},
        {tipo: 'dibujo', puntos: [[0.234, 0.3495], [0.344, 0.3435], [0.336, 0.3395], [0.226, 0.3455]]},
        {tipo: 'dibujo', puntos: [[0.346, 0.3395], [0.436, 0.344], [0.444, 0.34], [0.354, 0.3355]]},
        {tipo: 'dibujo', puntos: [[0.271, 0.3367], [0.341, 0.3212], [0.319, 0.3188], [0.249, 0.3343]]},
        {tipo: 'dibujo', puntos: [[0.321, 0.3361], [0.396, 0.3161], [0.374, 0.3139], [0.299, 0.3339]]},
        {tipo: 'dibujo', puntos: [[0.371, 0.3335], [0.456, 0.31], [0.434, 0.308], [0.349, 0.3315]]},
        {tipo: 'dibujo', puntos: [[0.416, 0.3331], [0.521, 0.3071], [0.499, 0.3049], [0.394, 0.3309]]},
        {tipo: 'dibujo', puntos: [[0.466, 0.3347], [0.581, 0.3082], [0.559, 0.3058], [0.444, 0.3323]]},
        // La tira roja del cuello: la firma, calcada, el 8 y el sello de 1855.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.9605], [-1.15, 0.9605]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9045], [1.15, 0.9045], [1.15, 0.9033], [-1.15, 0.9033]]},
        {tipo: 'dibujo', puntos: [[-0.18, 1], [-0.13, 0.995], [-0.108, 0.988], [-0.112, 0.982], [-0.16, 0.96], [-0.185, 0.93], [-0.185, 0.7185], [-0.155, 0.717], [-0.13, 0.713], [-0.12, 0.709], [0.125, 0.709], [0.14, 0.7145], [0.165, 0.718], [0.195, 0.7185], [0.195, 0.93], [0.17, 0.96], [0.12, 0.982], [0.115, 0.988], [0.135, 0.995], [0.18, 1]]},
        {tipo: 'dibujo', puntos: [[-0.055, 0.972], [-0.055, 0.908], [-0.061, 0.908], [-0.061, 0.972]]},
        {tipo: 'dibujo', puntos: [[0.06, 0.972], [0.06, 0.9], [0.054, 0.9], [0.054, 0.972]]},
        {tipo: 'texto', y: [0.9369, 0.9441], ancho: 0.621, x: 0, rot: 90, renglones: [{g: 0.0072, largo: 1, palabras: [6, 9]}]},
        {tipo: 'dibujo', puntos: [[0.11, 0.8128], [0.065, 0.8156], [0.017, 0.8209], [-0.009, 0.8253], [-0.015, 0.8245], [-0.021, 0.8214], [-0.039, 0.8188], [-0.071, 0.8196], [-0.094, 0.8237], [-0.099, 0.8263], [-0.093, 0.8286], [-0.084, 0.8294], [-0.06, 0.8298], [-0.028, 0.8287], [-0.026, 0.8293], [-0.037, 0.8331], [-0.035, 0.8339], [-0.007, 0.8318], [-0.007, 0.8326], [-0.029, 0.8371], [-0.028, 0.8379], [-0.011, 0.8376], [-0.023, 0.8407], [-0.02, 0.8424], [-0.024, 0.8442], [0, 0.8424], [0.005, 0.8427], [-0.015, 0.8465], [-0.016, 0.8472], [-0.009, 0.8485], [-0.023, 0.8508], [-0.017, 0.8523], [-0.024, 0.8543], [-0.021, 0.8548], [-0.011, 0.8542], [-0.008, 0.8545], [-0.027, 0.8586], [-0.021, 0.8589], [-0.008, 0.8575], [-0.003, 0.8581], [-0.022, 0.8627], [-0.016, 0.8625], [0.025, 0.8558], [0.03, 0.8566], [0.032, 0.8579], [0.036, 0.8582], [0.031, 0.8545], [0.108, 0.8396], [0.119, 0.8359], [0.121, 0.8333], [0.119, 0.8318], [0.111, 0.8303], [0.103, 0.8295], [0.09, 0.8294], [0.065, 0.8315], [0.052, 0.8337], [0.039, 0.8371], [0.023, 0.8442], [0.024, 0.8543], [0.005, 0.8576], [-0.006, 0.8558], [0.007, 0.8528], [0.003, 0.8522], [-0.006, 0.8529], [-0.009, 0.8525], [0.007, 0.85], [0.003, 0.8494], [-0.005, 0.8501], [-0.008, 0.8497], [0.008, 0.847], [0.006, 0.8461], [-0.003, 0.847], [-0.005, 0.8465], [0.008, 0.8439], [0.011, 0.8424], [0.008, 0.8413], [-0.006, 0.8417], [0.005, 0.8391], [-0.013, 0.8406], [-0.015, 0.8402], [0.011, 0.8348], [0.008, 0.8345], [-0.008, 0.8362], [-0.014, 0.8362], [-0.015, 0.8354], [-0.003, 0.8331], [-0.001, 0.8311], [-0.009, 0.8307], [-0.025, 0.8321], [-0.027, 0.8316], [-0.013, 0.828], [0.025, 0.8253], [0.089, 0.8179], [0.113, 0.8139]]},
        {tipo: 'dibujo', puntos: [[0.017, 0.8635], [0, 0.8645], [-0.014, 0.8636], [-0.041, 0.8675], [-0.082, 0.8704], [-0.079, 0.8713], [-0.049, 0.8691], [-0.044, 0.8694], [-0.061, 0.8765], [-0.076, 0.8786], [-0.085, 0.8789], [-0.095, 0.878], [-0.101, 0.877], [-0.105, 0.8747], [-0.101, 0.8717], [-0.085, 0.8683], [-0.092, 0.8682], [-0.109, 0.8715], [-0.113, 0.8747], [-0.108, 0.8778], [-0.099, 0.8791], [-0.082, 0.8799], [-0.073, 0.8796], [-0.06, 0.878], [-0.04, 0.8697], [-0.03, 0.8676], [-0.013, 0.8663], [-0.007, 0.8667], [-0.007, 0.8682], [-0.015, 0.871], [-0.035, 0.8737], [-0.035, 0.8748], [-0.005, 0.8714], [0.001, 0.872], [-0.005, 0.8739], [-0.035, 0.8778], [-0.03, 0.8781], [-0.011, 0.8759], [-0.003, 0.8758], [-0.011, 0.8788], [-0.036, 0.8836], [-0.033, 0.8842], [0.002, 0.8803], [-0.035, 0.8871], [-0.03, 0.8877], [-0.005, 0.8851], [-0.003, 0.8862], [-0.027, 0.8891], [-0.033, 0.8907], [-0.024, 0.8915], [-0.005, 0.8886], [-0.003, 0.8896], [-0.016, 0.8928], [-0.069, 0.8982], [-0.095, 0.9022], [-0.095, 0.9033], [-0.09, 0.9039], [-0.073, 0.9035], [-0.095, 0.9073], [-0.095, 0.9081], [-0.088, 0.9089], [-0.071, 0.9082], [-0.051, 0.9061], [-0.009, 0.8997], [0.011, 0.8992], [-0.002, 0.898], [0.013, 0.8942], [0.013, 0.8927], [0.005, 0.8916], [-0.002, 0.8918], [-0.002, 0.8912], [0.01, 0.8869], [0.004, 0.8821], [0.012, 0.8801], [0.012, 0.878], [0.004, 0.877], [0.005, 0.8755], [0.001, 0.8742], [0.005, 0.8712], [-0.007, 0.8702], [-0.002, 0.8659], [0.016, 0.8641]]},
        {tipo: 'dibujo', puntos: [[0.058, 0.8515], [0.051, 0.8523], [0.051, 0.9096], [0.055, 0.911], [0.059, 0.9104]]},
        {tipo: 'dibujo', puntos: [[-0.058, 0.8302], [-0.064, 0.8313], [-0.064, 0.8674], [-0.06, 0.868], [-0.056, 0.8672]]},
        {tipo: 'dibujo', puntos: [[-0.057, 0.879], [-0.06, 0.879], [-0.064, 0.8808], [-0.064, 0.8949], [-0.058, 0.8962]]},
        {tipo: 'dibujo', puntos: [[0.058, 0.8234], [0.051, 0.8245], [0.051, 0.8298], [0.055, 0.8317], [0.059, 0.8313]]},
        {tipo: 'dibujo', puntos: [[0.013, 0.9095], [-0.019, 0.9095], [-0.023, 0.9101], [-0.017, 0.9109], [0, 0.911], [0.016, 0.9101]]},
        {tipo: 'texto', y: [0.803, 0.808], ancho: 0.283, x: 0.007, arco: 0.112, renglones: [{g: 0.005, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.7642, 0.7982], ancho: 0.212, x: 0.018, renglones: [{g: 0.034, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.7555, 0.7605], ancho: 0.268, x: 0.013, arco: -0.104, renglones: [{g: 0.005, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.7314, 0.7389], ancho: 0.068, x: -0.266, renglones: [{g: 0.0075, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.7314, 0.7389], ancho: 0.074, x: 0.284, renglones: [{g: 0.0075, largo: 1, palabras: [2]}]},
        {tipo: 'sello', y: 0.7355, x: 0, r: 0.0108, renglones: []},
        {tipo: 'texto', y: [0.7365, 0.7415], ancho: 0.032, x: -0.062, renglones: [{g: 0.005, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.7295, 0.7345], ancho: 0.039, x: 0.047, renglones: [{g: 0.005, largo: 1, justo: true, palabras: [1]}]}
      ],
    },
    writers_tears: {
      name: "Writers Tears Copper Pot", asp: 4.766, yFull: 0.706, base: [0.064, 0.081], pourable: true,
      // La de Writers’ Tears Copper Pot de 750 (tanda 20). El líquido llega a .706, al
      // pie del cuello: yFull, el 95 % del volumen. El fondo es de vidrio grueso.
      p: [[0,0.2024], [0.003,0.5205], [0.0081,0.7614], [0.0142,0.8867], [0.0212,0.9566], [0.0293,0.9904], [0.0566,0.9985], [0.6057,0.9946], [0.7199,0.4668], [0.8615,0.458], [0.9858,0.4817], [0.9919,0.4713], [1,0.4248]],
      // Las marcas (tanda 20, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta, que da la vuelta, y la gota en relieve del hombro.
        {tipo: 'dibujo', puntos: [[-1.15, 0.5545], [-0.5, 0.5475], [0, 0.5463], [0.5, 0.5475], [1.15, 0.5545], [1.15, 0.144], [0.5, 0.129], [0, 0.1265], [-0.5, 0.129], [-1.15, 0.144]]},
        {tipo: 'dibujo', puntos: [[0, 0.6755], [-0.04, 0.666], [-0.08, 0.655], [-0.15, 0.641], [-0.19, 0.6315], [-0.2, 0.624], [-0.17, 0.612], [-0.1, 0.604], [0, 0.6015], [0.1, 0.604], [0.17, 0.612], [0.2, 0.624], [0.19, 0.6315], [0.15, 0.641], [0.08, 0.655], [0.04, 0.666]]},
        // WRITERS' TEARS a su tamaño y lo de arriba.
        {tipo: 'texto', y: [0.5357, 0.5493], ancho: 0.11, x: -0.693, renglones: [{g: 0.0135, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.5202, 0.5247], ancho: 0.038, x: -0.038, renglones: [{g: 0.0045, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.5092, 0.5137], ancho: 0.309, x: -0.033, renglones: [{g: 0.0045, largo: 1, palabras: [5, 7]}]},
        {tipo: 'texto', y: [0.4595, 0.4915], ancho: 0.727, x: -0.08, renglones: [{g: 0.032, largo: 1, justo: true, palabras: [6]}]},
        {tipo: 'texto', y: [0.4672, 0.4917], ancho: 0.06, x: 0.727, renglones: [{g: 0.0245, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'sello', y: 0.4625, x: 0.727, r: 0.0022, renglones: []},
        {tipo: 'sello', y: 0.491, x: 0.823, r: 0.0016, renglones: []},
        {tipo: 'texto', y: [0.4042, 0.4507], ancho: 0.805, x: -0.008, renglones: [{g: 0.0465, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'texto', y: [0.3764, 0.3866], ancho: 0.606, x: -0.01, renglones: [{g: 0.0102, largo: 1, palabras: [6, 3]}]},
        // El texto a máquina, tenue, y la gota de cobre encima.
        {tipo: 'texto', y: [0.3528, 0.3582], ancho: 0.541, x: -0.03, renglones: [{g: 0.0055, largo: 1, palabras: [3, 5, 6]}]},
        {tipo: 'texto', y: [0.3408, 0.3463], ancho: 0.541, x: -0.01, renglones: [{g: 0.0055, largo: 1, palabras: [4, 3, 9]}]},
        {tipo: 'texto', y: [0.3288, 0.3342], ancho: 0.511, x: -0.01, renglones: [{g: 0.0055, largo: 1, palabras: [4, 1, 4, 4]}]},
        {tipo: 'texto', y: [0.3168, 0.3222], ancho: 0.225, x: -0.346, renglones: [{g: 0.0055, largo: 1, palabras: [1, 5]}]},
        {tipo: 'texto', y: [0.3168, 0.3222], ancho: 0.16, x: 0.291, renglones: [{g: 0.0055, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.3058, 0.3112], ancho: 0.21, x: -0.351, renglones: [{g: 0.0055, largo: 1, palabras: [4, 3]}]},
        {tipo: 'texto', y: [0.3058, 0.3112], ancho: 0.21, x: 0.341, renglones: [{g: 0.0055, largo: 1, palabras: [3, 4]}]},
        {tipo: 'texto', y: [0.2938, 0.2992], ancho: 0.215, x: -0.356, renglones: [{g: 0.0055, largo: 1, palabras: [2, 3]}]},
        {tipo: 'texto', y: [0.2938, 0.2992], ancho: 0.2, x: 0.331, renglones: [{g: 0.0055, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.2823, 0.2877], ancho: 0.195, x: -0.366, renglones: [{g: 0.0055, largo: 1, palabras: [5, 2]}]},
        {tipo: 'texto', y: [0.2823, 0.2877], ancho: 0.2, x: 0.371, renglones: [{g: 0.0055, largo: 1, palabras: [2, 4]}]},
        {tipo: 'texto', y: [0.2708, 0.2762], ancho: 0.21, x: -0.381, renglones: [{g: 0.0055, largo: 1, palabras: [4, 2]}]},
        {tipo: 'texto', y: [0.2708, 0.2762], ancho: 0.155, x: 0.326, renglones: [{g: 0.0055, largo: 1, palabras: [1, 4]}]},
        {tipo: 'texto', y: [0.2585, 0.2639], ancho: 0.185, x: -0.366, renglones: [{g: 0.0055, largo: 1, palabras: [5, 2]}]},
        {tipo: 'texto', y: [0.2585, 0.2639], ancho: 0.21, x: 0.331, renglones: [{g: 0.0055, largo: 1, palabras: [4, 2]}]},
        {tipo: 'texto', y: [0.2457, 0.2512], ancho: 0.556, x: -0.025, renglones: [{g: 0.0055, largo: 1, palabras: [4, 2, 7, 2]}]},
        {tipo: 'texto', y: [0.2332, 0.2387], ancho: 0.486, x: -0.065, renglones: [{g: 0.0055, largo: 1, palabras: [3, 5, 5]}]},
        {tipo: 'texto', y: [0.2218, 0.2273], ancho: 0.371, renglones: [{g: 0.0055, largo: 1, palabras: [4, 7]}]},
        {tipo: 'dibujo', puntos: [[0, 0.322], [-0.05, 0.309], [-0.11, 0.291], [-0.142, 0.277], [-0.12, 0.265], [-0.07, 0.259], [0, 0.2575], [0.07, 0.259], [0.12, 0.265], [0.142, 0.277], [0.11, 0.291], [0.05, 0.309]]},
        // Los renglones de abajo.
        {tipo: 'texto', y: [0.193, 0.2026], ancho: 0.586, x: -0.015, arco: -0.012, renglones: [{g: 0.0095, largo: 1, palabras: [5, 7]}]},
        {tipo: 'texto', y: [0.1808, 0.1876], ancho: 0.481, x: -0.02, renglones: [{g: 0.0068, largo: 1, palabras: [6, 9]}]},
        {tipo: 'sello', y: 0.1735, x: -0.09, r: 0.0012, renglones: []},
        {tipo: 'sello', y: 0.1735, x: -0.028, r: 0.0012, renglones: []},
        {tipo: 'sello', y: 0.1735, x: 0.035, r: 0.0012, renglones: []},
        {tipo: 'texto', y: [0.1628, 0.1676], ancho: 0.438, x: -0.018, renglones: [{g: 0.0048, largo: 1, palabras: [8, 3, 5, 7]}]},
        {tipo: 'texto', y: [0.1551, 0.1599], ancho: 0.253, x: -0.018, renglones: [{g: 0.0048, largo: 1, palabras: [7, 8]}]},
        {tipo: 'dibujo', puntos: [[-0.21, 0.1522], [0.15, 0.1522], [0.15, 0.151], [-0.21, 0.151]]},
        {tipo: 'texto', y: [0.1347, 0.1409], ancho: 0.401, x: -0.03, renglones: [{g: 0.0062, largo: 1, palabras: [7, 2, 7]}]},
        {tipo: 'texto', y: [0.1442, 0.1542], ancho: 0.091, x: -0.876, rot: -20, renglones: [{g: 0.01, largo: 1, palabras: [2, 7]}]},
        {tipo: 'texto', y: [0.1435, 0.1545], ancho: 0.065, x: 0.869, rot: 17, renglones: [{g: 0.011, largo: 1, palabras: [5]}]},
        // WRITERS TEARS, en relieve en el fondo de vidrio.
        {tipo: 'texto', y: [0.0265, 0.0455], ancho: 0.889, x: 0.015, arco: -0.043, renglones: [{g: 0.019, largo: 1, palabras: [7, 5]}]},
        // El papel del cuello, con lo escrito a mano.
        {tipo: 'dibujo', puntos: [[-1.15, 0.846], [1.15, 0.846], [1.15, 0.728], [-1.15, 0.728]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.837], [1.15, 0.837], [1.15, 0.8358], [-1.15, 0.8358]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.8345], [1.15, 0.8345], [1.15, 0.8333], [-1.15, 0.8333]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.809], [1.15, 0.809], [1.15, 0.8078], [-1.15, 0.8078]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7798], [1.15, 0.7798], [1.15, 0.7786], [-1.15, 0.7786]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7565], [1.15, 0.7565], [1.15, 0.7553], [-1.15, 0.7553]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7358], [1.15, 0.7358], [1.15, 0.7346], [-1.15, 0.7346]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.7335], [1.15, 0.7335], [1.15, 0.7323], [-1.15, 0.7323]]},
        {tipo: 'texto', y: [0.825, 0.829], ancho: 0.513, x: -0.36, renglones: [{g: 0.004, largo: 1, palabras: [7, 2, 4]}]},
        {tipo: 'dibujo', puntos: [[0.258, 0.8114], [0.253, 0.813], [0.227, 0.8113], [0.214, 0.8114], [0.202, 0.813], [0.19, 0.8114], [0.171, 0.8114], [0.166, 0.8147], [0.152, 0.8114], [0.125, 0.8114], [0.119, 0.8124], [0.128, 0.8167], [0.123, 0.8171], [0.104, 0.8163], [0.102, 0.8132], [0.08, 0.8113], [0.065, 0.8122], [0.055, 0.8155], [0.021, 0.8145], [0.005, 0.8113], [-0.031, 0.8114], [-0.046, 0.8126], [-0.065, 0.8116], [-0.075, 0.8122], [-0.076, 0.8134], [-0.07, 0.8167], [-0.063, 0.8173], [-0.052, 0.817], [-0.051, 0.8149], [-0.031, 0.8168], [-0.023, 0.8165], [-0.025, 0.8134], [-0.019, 0.8128], [-0.004, 0.8142], [0.002, 0.817], [0.01, 0.8176], [0.058, 0.8164], [0.093, 0.8253], [0.104, 0.8257], [0.111, 0.8241], [0.089, 0.819], [0.094, 0.8181], [0.178, 0.8174], [0.2, 0.8183], [0.229, 0.8167], [0.234, 0.8146], [0.255, 0.8146]]},
        {tipo: 'dibujo', puntos: [[-0.176, 0.8114], [-0.195, 0.8117], [-0.158, 0.8142], [-0.153, 0.8152], [-0.159, 0.8161], [-0.193, 0.815], [-0.2, 0.8129], [-0.205, 0.8132], [-0.181, 0.8242], [-0.149, 0.8213], [-0.146, 0.8195], [-0.153, 0.818], [-0.143, 0.8157], [-0.149, 0.8133]]},
        {tipo: 'dibujo', puntos: [[-0.108, 0.8114], [-0.123, 0.8114], [-0.128, 0.8127], [-0.124, 0.8152], [-0.106, 0.8174], [-0.093, 0.8162], [-0.096, 0.8129]]},
        {tipo: 'texto', y: [0.8, 0.804], ancho: 0.24, x: -0.589, renglones: [{g: 0.004, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.7935, 0.7975], ancho: 0.044, x: -0.784, renglones: [{g: 0.004, largo: 1, palabras: [2]}]},
        {tipo: 'dibujo', puntos: [[-0.09, 0.8], [-0.14, 0.806], [-0.15, 0.8088], [-0.08, 0.81], [0, 0.8075], [0.015, 0.803], [0, 0.799], [-0.045, 0.7965], [-0.065, 0.7925], [-0.055, 0.788], [-0.01, 0.782], [0.025, 0.776], [0.035, 0.771], [0.01, 0.7675], [-0.04, 0.7655], [-0.08, 0.7665], [-0.08, 0.7653], [-0.04, 0.7643], [0.01, 0.7663], [0.035, 0.7698], [0.025, 0.7748], [-0.01, 0.7808], [-0.055, 0.7868], [-0.065, 0.7913], [-0.045, 0.7953], [0, 0.7978], [0.015, 0.8018], [0, 0.8063], [-0.08, 0.8088], [-0.15, 0.8076], [-0.14, 0.8048], [-0.09, 0.7988]]},
        {tipo: 'dibujo', puntos: [[0.03, 0.7995], [0.05, 0.785], [0.18, 0.7845], [0.2, 0.7865], [0.17, 0.79], [0.17, 0.7888], [0.2, 0.7853], [0.18, 0.7833], [0.05, 0.7838], [0.03, 0.7983]]},
        {tipo: 'dibujo', puntos: [[0.2, 0.7845], [0.25, 0.7865], [0.24, 0.7895], [0.21, 0.787], [0.21, 0.7858], [0.24, 0.7883], [0.25, 0.7853], [0.2, 0.7833]]},
        {tipo: 'dibujo', puntos: [[0.27, 0.785], [0.3, 0.789], [0.29, 0.785], [0.33, 0.787], [0.33, 0.7858], [0.29, 0.7838], [0.3, 0.7878], [0.27, 0.7838]]},
        {tipo: 'dibujo', puntos: [[0.31, 0.7855], [0.2, 0.801], [0.43, 0.777], [0.45, 0.7768], [0.45, 0.7756], [0.43, 0.7758], [0.2, 0.7998], [0.31, 0.7843]]},
        {tipo: 'texto', y: [0.7705, 0.7745], ancho: 0.293, x: -0.511, renglones: [{g: 0.004, largo: 1, palabras: [5, 4]}]},
        {tipo: 'texto', y: [0.7705, 0.7745], ancho: 0.424, x: 0.554, renglones: [{g: 0.004, largo: 1, palabras: [5, 9]}]},
        {tipo: 'dibujo', puntos: [[-0.345, 0.7695], [-0.365, 0.7588], [-0.365, 0.7576], [-0.345, 0.7683]]},
        {tipo: 'dibujo', puntos: [[-0.345, 0.7695], [-0.31, 0.767], [-0.345, 0.764], [-0.32, 0.761], [-0.362, 0.7588], [-0.362, 0.7576], [-0.32, 0.7598], [-0.345, 0.7628], [-0.31, 0.7658], [-0.345, 0.7683]]},
        {tipo: 'dibujo', puntos: [[-0.25, 0.7632], [-0.28, 0.761], [-0.275, 0.7588], [-0.25, 0.7625], [-0.24, 0.759], [-0.22, 0.7632], [-0.19, 0.763], [-0.19, 0.7618], [-0.22, 0.762], [-0.24, 0.7578], [-0.25, 0.7613], [-0.275, 0.7576], [-0.28, 0.7598], [-0.25, 0.762]]},
        {tipo: 'dibujo', puntos: [[-0.155, 0.7695], [-0.185, 0.759], [-0.185, 0.7578], [-0.155, 0.7683]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.761], [-0.125, 0.7635], [-0.15, 0.7615], [-0.125, 0.759], [-0.125, 0.7578], [-0.15, 0.7603], [-0.125, 0.7623], [-0.14, 0.7598]]},
        {tipo: 'dibujo', puntos: [[-0.1, 0.763], [-0.095, 0.76], [-0.065, 0.763], [-0.075, 0.7555], [-0.11, 0.7542], [-0.11, 0.753], [-0.075, 0.7543], [-0.065, 0.7618], [-0.095, 0.7588], [-0.1, 0.7618]]},
        {tipo: 'dibujo', puntos: [[0.01, 0.776], [0.012, 0.7588], [0.012, 0.7576], [0.01, 0.7748]]},
        {tipo: 'dibujo', puntos: [[0.265, 0.766], [0.31, 0.7665], [0.28, 0.763], [0.305, 0.7605], [0.265, 0.7588], [0.265, 0.7576], [0.305, 0.7593], [0.28, 0.7618], [0.31, 0.7653], [0.265, 0.7648]]},
        {tipo: 'texto', y: [0.7465, 0.7505], ancho: 0.811, x: 0.011, renglones: [{g: 0.004, largo: 1, palabras: [8, 3, 1, 7, 4]}]},
        {tipo: 'texto', y: [0.7402, 0.7442], ancho: 0.842, x: 0.022, renglones: [{g: 0.004, largo: 1, palabras: [5, 8, 7, 7]}]},
        // La cápsula verde con su círculo: la gota y WRITERS TEARS IRISH WHISKEY alrededor.
        {tipo: 'dibujo', puntos: [[-1.15, 0.9865], [1.15, 0.9865], [1.15, 0.86], [-1.15, 0.86]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.9865], [-1.15, 0.9865]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.907], [1.15, 0.907], [1.15, 0.9058], [-1.15, 0.9058]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9205], [1.15, 0.9205], [1.15, 0.9193], [-1.15, 0.9193]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9465], [1.15, 0.9465], [1.15, 0.9453], [-1.15, 0.9453]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9555], [1.15, 0.9555], [1.15, 0.9543], [-1.15, 0.9543]]},
        {tipo: 'dibujo', puntos: [[0.43, 0.9225], [0.421, 0.9342], [0.395, 0.9455], [0.352, 0.9557], [0.294, 0.9645], [0.225, 0.9714], [0.147, 0.9762], [0.063, 0.9787], [-0.023, 0.9787], [-0.107, 0.9762], [-0.185, 0.9714], [-0.254, 0.9645], [-0.312, 0.9557], [-0.355, 0.9455], [-0.381, 0.9342], [-0.39, 0.9225], [-0.381, 0.9108], [-0.355, 0.8995], [-0.312, 0.8893], [-0.254, 0.8805], [-0.185, 0.8736], [-0.107, 0.8688], [-0.023, 0.8663], [0.063, 0.8663], [0.147, 0.8688], [0.225, 0.8736], [0.294, 0.8805], [0.352, 0.8893], [0.395, 0.8995], [0.421, 0.9108]]},
        {tipo: 'dibujo', puntos: [[0.27, 0.9205], [0.261, 0.9287], [0.237, 0.9363], [0.197, 0.9428], [0.145, 0.9478], [0.085, 0.9509], [0.02, 0.952], [-0.045, 0.9509], [-0.105, 0.9478], [-0.157, 0.9428], [-0.197, 0.9363], [-0.221, 0.9287], [-0.23, 0.9205], [-0.221, 0.9123], [-0.197, 0.9047], [-0.157, 0.8982], [-0.105, 0.8932], [-0.045, 0.8901], [0.02, 0.889], [0.085, 0.8901], [0.145, 0.8932], [0.197, 0.8982], [0.237, 0.9047], [0.261, 0.9123]]},
        {tipo: 'dibujo', puntos: [[0.03, 0.9535], [-0.03, 0.942], [-0.08, 0.929], [-0.12, 0.9165], [-0.128, 0.909], [-0.1, 0.901], [-0.03, 0.8955], [0.03, 0.894], [0.09, 0.8955], [0.16, 0.901], [0.18, 0.909], [0.175, 0.9165], [0.13, 0.929], [0.09, 0.942]]},
        {tipo: 'dibujo', puntos: [[-0.05, 0.924], [0.13, 0.924], [0.13, 0.9228], [-0.05, 0.9228]]},
        {tipo: 'dibujo', puntos: [[-0.06, 0.9175], [0.14, 0.9175], [0.14, 0.9163], [-0.06, 0.9163]]},
        {tipo: 'dibujo', puntos: [[0.03, 0.924], [0.03, 0.901], [0.03, 0.8998], [0.03, 0.9228]]},
        {tipo: 'texto', y: [0.9245, 0.932], ancho: 0.235, x: -0.674, rot: 75.6, renglones: [{g: 0.0075, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.9525, 0.96], ancho: 0.278, x: -0.366, rot: 50.3, renglones: [{g: 0.0075, largo: 1, palabras: [3]}]},
        {tipo: 'texto', y: [0.9647, 0.9722], ancho: 0.156, x: 0.01, rot: 3.6, renglones: [{g: 0.0075, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.9487, 0.9562], ancho: 0.361, x: 0.513, rot: -48.2, renglones: [{g: 0.0075, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.8868, 0.8928], ancho: 0.243, x: -0.412, rot: -44.5, renglones: [{g: 0.006, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.881, 0.887], ancho: 0.365, x: 0.201, rot: 14.8, renglones: [{g: 0.006, largo: 1, palabras: [7]}]},
        {tipo: 'sello', y: 0.9045, x: -0.635, r: 0.0018, renglones: []},
        {tipo: 'sello', y: 0.9045, x: 0.721, r: 0.0018, renglones: []}
      ],
    },
    luxardo_cherry_gin: {
      name: "Luxardo Sour Cherry Gin", asp: 4.141, yFull: 0.76, base: [0.039, 0.053], pourable: true,
      // La de Luxardo Sour Cherry Gin de 750 (tanda 20), la que da el código de barras
      // de Crown. El líquido llega a .76, al pie del cuello: yFull, el 95 % del volumen.
      p: [[0,0.1823], [0.0038,0.4583], [0.0101,0.7083], [0.0176,0.8385], [0.0252,0.8932], [0.044,0.9507], [0.3132,0.9532], [0.4629,0.9946], [0.5673,1], [0.595,0.9634], [0.6176,0.901], [0.7057,0.5503], [0.7547,0.4191], [0.7648,0.3527], [0.7723,0.3309], [0.7937,0.3079], [0.8075,0.3159], [0.8189,0.3692], [0.9057,0.3438], [0.9233,0.3794], [0.9862,0.384], [0.9937,0.3493], [1,0.1542]],
      // Las marcas (tanda 20, 2026-12-31), medidas en la misma foto.
      marcas: [
        // La etiqueta, que da la vuelta, con su pestaña de arriba y LUXARDO a su tamaño.
        {tipo: 'dibujo', puntos: [[-1.15, 0.504], [-0.72, 0.5], [-0.72, 0.5262], [0, 0.5278], [0.72, 0.5265], [0.72, 0.501], [1.15, 0.505], [1.15, 0.1245], [0.6, 0.111], [0, 0.106], [-0.6, 0.111], [-1.15, 0.1245]]},
        {tipo: 'dibujo', puntos: [[-0.665, 0.5175], [0, 0.5205], [0.68, 0.52], [0.68, 0.48], [0, 0.4755], [-0.665, 0.481]]},
        {tipo: 'texto', y: [0.4868, 0.5102], ancho: 0.601, renglones: [{g: 0.0235, largo: 1, justo: true, palabras: [7]}]},
        // Las dos fajas, una con sus cuentas, y PREMIUM ITALIAN.
        {tipo: 'dibujo', puntos: [[-0.685, 0.4738], [0, 0.47], [0.685, 0.475], [0.685, 0.469], [0, 0.4662], [-0.68, 0.4678]]},
        {tipo: 'dibujo', puntos: [[-0.7, 0.4655], [0, 0.4618], [0.7, 0.4655], [0.7, 0.46], [0, 0.4562], [-0.7, 0.459]]},
        {tipo: 'sello', y: 0.4618, x: -0.654, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4611, x: -0.577, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4606, x: -0.5, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4602, x: -0.423, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4598, x: -0.346, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4595, x: -0.27, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4592, x: -0.192, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4591, x: -0.116, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.459, x: -0.038, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.459, x: 0.038, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4591, x: 0.116, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4592, x: 0.193, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4595, x: 0.27, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4598, x: 0.346, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4602, x: 0.423, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4606, x: 0.5, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4612, x: 0.577, r: 0.0011, renglones: []},
        {tipo: 'sello', y: 0.4618, x: 0.654, r: 0.0011, renglones: []},
        {tipo: 'texto', y: [0.4391, 0.4459], ancho: 0.23, x: 0.008, renglones: [{g: 0.0068, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.4236, 0.4344], ancho: 0.335, x: 0.005, renglones: [{g: 0.0108, largo: 1, justo: true, palabras: [7]}]},
        // Los adornos de las esquinas, con sus volutas.
        {tipo: 'dibujo', puntos: [[-0.67, 0.4508], [-0.38, 0.4498], [-0.5, 0.436], [-0.6, 0.426], [-0.75, 0.4215], [-0.85, 0.4258], [-0.83, 0.434], [-0.79, 0.441], [-0.72, 0.4508]]},
        {tipo: 'dibujo', puntos: [[0.736, 0.4508], [0.806, 0.441], [0.846, 0.434], [0.866, 0.4258], [0.766, 0.4215], [0.616, 0.426], [0.516, 0.436], [0.396, 0.4498], [0.686, 0.4508]]},
        {tipo: 'dibujo', puntos: [[-0.38, 0.4498], [-0.335, 0.4525], [-0.285, 0.4485], [-0.278, 0.4425], [-0.31, 0.441], [-0.322, 0.445], [-0.322, 0.4438], [-0.31, 0.4398], [-0.278, 0.4413], [-0.285, 0.4473], [-0.335, 0.4513], [-0.38, 0.4486]]},
        {tipo: 'dibujo', puntos: [[0.338, 0.445], [0.326, 0.441], [0.294, 0.4425], [0.301, 0.4485], [0.351, 0.4525], [0.396, 0.4498], [0.396, 0.4486], [0.351, 0.4513], [0.301, 0.4473], [0.294, 0.4413], [0.326, 0.4398], [0.338, 0.4438]]},
        {tipo: 'dibujo', puntos: [[-0.595, 0.4362], [-0.603, 0.4399], [-0.625, 0.4427], [-0.655, 0.4437], [-0.685, 0.4427], [-0.707, 0.4399], [-0.715, 0.4362], [-0.707, 0.4325], [-0.685, 0.4297], [-0.655, 0.4287], [-0.625, 0.4297], [-0.603, 0.4325]]},
        {tipo: 'dibujo', puntos: [[0.619, 0.4325], [0.641, 0.4297], [0.671, 0.4287], [0.701, 0.4297], [0.723, 0.4325], [0.731, 0.4362], [0.723, 0.4399], [0.701, 0.4427], [0.671, 0.4437], [0.641, 0.4427], [0.619, 0.4399], [0.611, 0.4362]]},
        {tipo: 'dibujo', puntos: [[-0.68, 0.4455], [-0.687, 0.4484], [-0.704, 0.4503], [-0.726, 0.4503], [-0.743, 0.4484], [-0.75, 0.4455], [-0.743, 0.4426], [-0.726, 0.4407], [-0.704, 0.4407], [-0.687, 0.4426]]},
        {tipo: 'dibujo', puntos: [[0.703, 0.4426], [0.72, 0.4407], [0.742, 0.4407], [0.759, 0.4426], [0.766, 0.4455], [0.759, 0.4484], [0.742, 0.4503], [0.72, 0.4503], [0.703, 0.4484], [0.696, 0.4455]]},
        {tipo: 'dibujo', puntos: [[-0.52, 0.449], [-0.48, 0.4425], [-0.56, 0.436], [-0.56, 0.4348], [-0.48, 0.4413], [-0.52, 0.4478]]},
        {tipo: 'dibujo', puntos: [[0.576, 0.436], [0.496, 0.4425], [0.536, 0.449], [0.536, 0.4478], [0.496, 0.4413], [0.576, 0.4348]]},
        {tipo: 'dibujo', puntos: [[-0.84, 0.4748], [-0.745, 0.475], [-0.77, 0.465], [-0.855, 0.4485]]},
        {tipo: 'dibujo', puntos: [[0.871, 0.4485], [0.786, 0.465], [0.761, 0.475], [0.856, 0.4748]]},
        {tipo: 'dibujo', puntos: [[-0.72, 0.4765], [-0.735, 0.463], [-0.79, 0.45], [-0.86, 0.4405], [-0.86, 0.4393], [-0.79, 0.4488], [-0.735, 0.4618], [-0.72, 0.4753]]},
        {tipo: 'dibujo', puntos: [[0.876, 0.4405], [0.806, 0.45], [0.751, 0.463], [0.736, 0.4765], [0.736, 0.4753], [0.751, 0.4618], [0.806, 0.4488], [0.876, 0.4393]]},
        {tipo: 'sello', y: 0.4105, x: -0.776, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.418, x: 0.56, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.4117, x: -0.738, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.4168, x: 0.597, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.4129, x: -0.7, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.4156, x: 0.634, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.4141, x: -0.662, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.4144, x: 0.671, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.4153, x: -0.624, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.4132, x: 0.708, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.4165, x: -0.586, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.412, x: 0.745, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.4177, x: -0.548, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.4108, x: 0.782, r: 0.001, renglones: []},
        {tipo: 'dibujo', puntos: [[-0.475, 0.4185], [-0.43, 0.421], [-0.385, 0.421], [-0.42, 0.4175]]},
        {tipo: 'dibujo', puntos: [[0.436, 0.4175], [0.401, 0.421], [0.446, 0.421], [0.491, 0.4185]]},
        // SOUR CHERRY FLAVORED GIN, a su tamaño y en su arco.
        {tipo: 'texto', y: [0.386, 0.406], ancho: 0.309, x: -0.544, rot: 5.5, arco: 0.035, renglones: [{g: 0.02, largo: 1, justo: true, palabras: [4]}]},
        {tipo: 'texto', y: [0.388, 0.415], ancho: 0.108, x: -0.087, renglones: [{g: 0.027, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.384, 0.404], ancho: 0.414, x: 0.462, rot: -6.5, arco: 0.026, renglones: [{g: 0.02, largo: 1, justo: true, palabras: [5]}]},
        {tipo: 'texto', y: [0.3503, 0.3717], ancho: 0.052, x: -0.686, renglones: [{g: 0.0215, largo: 1, justo: true, palabras: [1]}]},
        {tipo: 'texto', y: [0.3476, 0.366], ancho: 0.489, x: -0.125, renglones: [{g: 0.0185, largo: 1, justo: true, palabras: [7]}]},
        {tipo: 'texto', y: [0.3503, 0.3707], ancho: 0.161, x: 0.593, renglones: [{g: 0.0205, largo: 1, justo: true, palabras: [3]}]},
        {tipo: 'dibujo', puntos: [[-0.61, 0.3685], [-0.5, 0.3695], [-0.35, 0.3705], [-0.35, 0.3693], [-0.5, 0.3683], [-0.61, 0.3673]]},
        {tipo: 'dibujo', puntos: [[0.366, 0.3705], [0.516, 0.3695], [0.626, 0.3685], [0.626, 0.3673], [0.516, 0.3683], [0.366, 0.3693]]},
        {tipo: 'dibujo', puntos: [[-0.72, 0.3655], [-0.77, 0.361], [-0.775, 0.355], [-0.775, 0.3538], [-0.77, 0.3598], [-0.72, 0.3643]]},
        {tipo: 'dibujo', puntos: [[0.791, 0.355], [0.786, 0.361], [0.736, 0.3655], [0.736, 0.3643], [0.786, 0.3598], [0.791, 0.3538]]},
        // Las cintas de los lados, las volutas y el marco.
        {tipo: 'dibujo', puntos: [[-0.845, 0.344], [-0.44, 0.34], [-0.43, 0.333], [-0.36, 0.3248], [-0.6, 0.3265], [-0.845, 0.3305]]},
        {tipo: 'dibujo', puntos: [[0.861, 0.3305], [0.616, 0.3265], [0.376, 0.3248], [0.446, 0.333], [0.456, 0.34], [0.861, 0.344]]},
        {tipo: 'dibujo', puntos: [[-0.845, 0.325], [-0.385, 0.3205], [-0.4, 0.312], [-0.46, 0.305], [-0.53, 0.301], [-0.6, 0.2965], [-0.845, 0.3005]]},
        {tipo: 'dibujo', puntos: [[0.861, 0.3005], [0.616, 0.2965], [0.546, 0.301], [0.476, 0.305], [0.416, 0.312], [0.401, 0.3205], [0.861, 0.325]]},
        {tipo: 'dibujo', puntos: [[-0.44, 0.34], [-0.42, 0.343], [-0.38, 0.343], [-0.33, 0.338], [-0.315, 0.328], [-0.34, 0.315], [-0.41, 0.303], [-0.5, 0.2965], [-0.58, 0.297], [-0.63, 0.304], [-0.64, 0.31], [-0.6, 0.3145], [-0.57, 0.311], [-0.57, 0.3098], [-0.6, 0.3133], [-0.64, 0.3088], [-0.63, 0.3028], [-0.58, 0.2958], [-0.5, 0.2953], [-0.41, 0.3018], [-0.34, 0.3138], [-0.315, 0.3268], [-0.33, 0.3368], [-0.38, 0.3418], [-0.42, 0.3418], [-0.44, 0.3388]]},
        {tipo: 'dibujo', puntos: [[0.586, 0.311], [0.616, 0.3145], [0.656, 0.31], [0.646, 0.304], [0.596, 0.297], [0.516, 0.2965], [0.426, 0.303], [0.356, 0.315], [0.331, 0.328], [0.346, 0.338], [0.396, 0.343], [0.436, 0.343], [0.456, 0.34], [0.456, 0.3388], [0.436, 0.3418], [0.396, 0.3418], [0.346, 0.3368], [0.331, 0.3268], [0.356, 0.3138], [0.426, 0.3018], [0.516, 0.2953], [0.596, 0.2958], [0.646, 0.3028], [0.656, 0.3088], [0.616, 0.3133], [0.586, 0.3098]]},
        {tipo: 'dibujo', puntos: [[-0.62, 0.274], [-0.64, 0.28], [-0.61, 0.2885], [-0.56, 0.291], [-0.47, 0.286], [-0.38, 0.273], [-0.32, 0.26], [-0.31, 0.25], [-0.34, 0.241], [-0.39, 0.2385], [-0.43, 0.2435], [-0.4, 0.2475], [-0.4, 0.2463], [-0.43, 0.2423], [-0.39, 0.2373], [-0.34, 0.2398], [-0.31, 0.2488], [-0.32, 0.2588], [-0.38, 0.2718], [-0.47, 0.2848], [-0.56, 0.2898], [-0.61, 0.2873], [-0.64, 0.2788], [-0.62, 0.2728]]},
        {tipo: 'dibujo', puntos: [[0.416, 0.2475], [0.446, 0.2435], [0.406, 0.2385], [0.356, 0.241], [0.326, 0.25], [0.336, 0.26], [0.396, 0.273], [0.486, 0.286], [0.576, 0.291], [0.626, 0.2885], [0.656, 0.28], [0.636, 0.274], [0.636, 0.2728], [0.656, 0.2788], [0.626, 0.2873], [0.576, 0.2898], [0.486, 0.2848], [0.396, 0.2718], [0.336, 0.2588], [0.326, 0.2488], [0.356, 0.2398], [0.406, 0.2373], [0.446, 0.2423], [0.416, 0.2463]]},
        {tipo: 'dibujo', puntos: [[-0.845, 0.2975], [-0.6, 0.293], [-0.45, 0.2912], [-0.45, 0.29], [-0.6, 0.2918], [-0.845, 0.2963]]},
        {tipo: 'dibujo', puntos: [[0.466, 0.2912], [0.616, 0.293], [0.861, 0.2975], [0.861, 0.2963], [0.616, 0.2918], [0.466, 0.29]]},
        {tipo: 'dibujo', puntos: [[-0.39, 0.298], [-0.43, 0.297], [-0.45, 0.2905], [-0.43, 0.2845], [-0.395, 0.2835], [-0.42, 0.2905]]},
        {tipo: 'dibujo', puntos: [[0.436, 0.2905], [0.411, 0.2835], [0.446, 0.2845], [0.466, 0.2905], [0.446, 0.297], [0.406, 0.298]]},
        {tipo: 'sello', y: 0.2905, x: -0.369, r: 0.0017, renglones: []},
        {tipo: 'sello', y: 0.2905, x: 0.388, r: 0.0017, renglones: []},
        {tipo: 'dibujo', puntos: [[-0.822, 0.2965], [-0.808, 0.2965], [-0.808, 0.2225], [-0.822, 0.2235]]},
        {tipo: 'dibujo', puntos: [[0.838, 0.2235], [0.824, 0.2225], [0.824, 0.2965], [0.838, 0.2965]]},
        // El medallón del cerezo, con el árbol calcado.
        {tipo: 'dibujo', puntos: [[0.347, 0.29], [0.339, 0.299], [0.314, 0.3076], [0.273, 0.3153], [0.22, 0.3217], [0.156, 0.3265], [0.085, 0.3295], [0.01, 0.3305], [-0.065, 0.3295], [-0.136, 0.3265], [-0.2, 0.3217], [-0.253, 0.3153], [-0.294, 0.3076], [-0.319, 0.299], [-0.327, 0.29], [-0.319, 0.281], [-0.294, 0.2724], [-0.253, 0.2647], [-0.2, 0.2583], [-0.136, 0.2535], [-0.065, 0.2505], [0.01, 0.2495], [0.085, 0.2505], [0.156, 0.2535], [0.22, 0.2583], [0.273, 0.2647], [0.314, 0.2724], [0.339, 0.281]]},
        {tipo: 'dibujo', puntos: [[0.316, 0.29], [0.308, 0.2982], [0.286, 0.3061], [0.249, 0.3131], [0.201, 0.3189], [0.143, 0.3233], [0.078, 0.3261], [0.01, 0.327], [-0.058, 0.3261], [-0.123, 0.3233], [-0.181, 0.3189], [-0.229, 0.3131], [-0.266, 0.3061], [-0.288, 0.2982], [-0.296, 0.29], [-0.288, 0.2818], [-0.266, 0.2739], [-0.229, 0.2669], [-0.181, 0.2611], [-0.123, 0.2567], [-0.058, 0.2539], [0.01, 0.253], [0.078, 0.2539], [0.143, 0.2567], [0.201, 0.2611], [0.249, 0.2669], [0.286, 0.2739], [0.308, 0.2818]]},
        {tipo: 'dibujo', puntos: [[-0.01, 0.2735], [-0.027, 0.2752], [-0.062, 0.2846], [-0.087, 0.2877], [-0.127, 0.2833], [-0.115, 0.2871], [-0.133, 0.2887], [-0.123, 0.2937], [-0.143, 0.2937], [-0.151, 0.295], [-0.117, 0.2973], [-0.111, 0.2962], [-0.122, 0.2934], [-0.109, 0.2923], [-0.089, 0.293], [-0.077, 0.2959], [-0.044, 0.2981], [-0.049, 0.3004], [-0.018, 0.3007], [0.003, 0.2972], [0.01, 0.2936], [0.042, 0.2915], [0.03, 0.2874], [0.036, 0.2827], [0.049, 0.282], [0.067, 0.2858], [0.118, 0.2918], [0.099, 0.2944], [0.076, 0.289], [0.06, 0.2884], [0.059, 0.2899], [0.09, 0.295], [0.089, 0.3025], [0.068, 0.3027], [0.064, 0.3038], [0.081, 0.3057], [0.083, 0.3079], [0.109, 0.3081], [0.128, 0.3096], [0.143, 0.3182], [0.154, 0.3183], [0.155, 0.3132], [0.146, 0.3115], [0.164, 0.3099], [0.201, 0.312], [0.204, 0.3104], [0.156, 0.304], [0.145, 0.3053], [0.16, 0.3082], [0.122, 0.3083], [0.106, 0.3053], [0.111, 0.3035], [0.099, 0.3022], [0.111, 0.2994], [0.13, 0.2984], [0.131, 0.2947], [0.122, 0.2931], [0.146, 0.2939], [0.14, 0.2912], [0.16, 0.2881], [0.138, 0.2907], [0.113, 0.2906], [0.068, 0.2807], [0.03, 0.2792], [0.016, 0.276], [0.011, 0.2824], [-0.009, 0.2871], [-0.009, 0.2915], [0.001, 0.2931], [-0.012, 0.2972], [-0.031, 0.2979], [-0.049, 0.2946], [-0.068, 0.2937], [-0.044, 0.2921], [-0.044, 0.2902], [-0.07, 0.2898], [-0.081, 0.2932], [-0.102, 0.2903], [-0.041, 0.2836]]},
        {tipo: 'dibujo', puntos: [[0.047, 0.2543], [-0.018, 0.2549], [-0.034, 0.258], [-0.072, 0.2566], [-0.049, 0.2598], [-0.026, 0.2605], [-0.01, 0.2591], [-0.011, 0.256], [0.01, 0.2562], [-0.001, 0.2667], [0.026, 0.2718], [0.073, 0.2756], [0.083, 0.2742], [0.033, 0.2682], [0.027, 0.261], [0.036, 0.2588], [0.024, 0.2563], [0.076, 0.2565], [0.073, 0.2583], [0.049, 0.2584], [0.049, 0.2595], [0.086, 0.2592], [0.103, 0.2575], [0.078, 0.2549]]},
        {tipo: 'dibujo', puntos: [[0.263, 0.2852], [0.258, 0.2872], [0.234, 0.289], [0.24, 0.2928], [0.226, 0.2937], [0.207, 0.2981], [0.208, 0.2997], [0.224, 0.2991], [0.242, 0.2951], [0.267, 0.2972], [0.231, 0.2997], [0.242, 0.3035], [0.272, 0.3006], [0.27, 0.2981], [0.285, 0.2972], [0.275, 0.2947], [0.29, 0.2921], [0.29, 0.289], [0.267, 0.2877]]},
        {tipo: 'dibujo', puntos: [[0.057, 0.2927], [0.049, 0.2928], [0.035, 0.2965], [0.015, 0.2965], [0.022, 0.3], [0, 0.3031], [0, 0.3055], [-0.026, 0.3049], [-0.04, 0.306], [-0.036, 0.3073], [-0.018, 0.3071], [-0.001, 0.3088], [-0.01, 0.3123], [0.003, 0.3121], [0.01, 0.3098], [0.057, 0.3091], [0.022, 0.3041], [0.042, 0.3009], [0.061, 0.3016], [0.049, 0.2974], [0.076, 0.2975]]},
        {tipo: 'dibujo', puntos: [[-0.227, 0.2829], [-0.238, 0.283], [-0.242, 0.2846], [-0.227, 0.2875], [-0.271, 0.2896], [-0.245, 0.2892], [-0.237, 0.292], [-0.21, 0.2915], [-0.198, 0.2884]]},
        {tipo: 'dibujo', puntos: [[0.188, 0.2914], [0.168, 0.2921], [0.189, 0.295], [0.174, 0.2991], [0.211, 0.3039], [0.214, 0.3022], [0.191, 0.2987], [0.216, 0.2928]]},
        {tipo: 'dibujo', puntos: [[0.031, 0.3115], [0.005, 0.3128], [0.002, 0.316], [0.023, 0.3146], [0.055, 0.3162]]},
        {tipo: 'dibujo', puntos: [[0.258, 0.2807], [0.232, 0.2827], [0.219, 0.2817], [0.191, 0.2846], [0.221, 0.2858], [0.256, 0.2827]]},
        {tipo: 'dibujo', puntos: [[-0.169, 0.2838], [-0.186, 0.2852], [-0.185, 0.2912], [-0.158, 0.289]]},
        {tipo: 'dibujo', puntos: [[0.083, 0.3147], [0.072, 0.3182], [0.078, 0.3209], [0.091, 0.3215], [0.099, 0.3204], [0.087, 0.3176], [0.097, 0.3157]]},
        {tipo: 'dibujo', puntos: [[0.18, 0.2757], [0.155, 0.2777], [0.18, 0.2803], [0.193, 0.2783]]},
        {tipo: 'dibujo', puntos: [[0.031, 0.3188], [0.003, 0.3191], [-0.001, 0.3204], [0.021, 0.3203], [0.039, 0.3239], [0.046, 0.3211]]},
        {tipo: 'dibujo', puntos: [[0.201, 0.2741], [0.205, 0.278], [0.224, 0.2787], [0.225, 0.2748]]},
        {tipo: 'dibujo', puntos: [[0.138, 0.2764], [0.119, 0.2808], [0.133, 0.2825], [0.142, 0.2818]]},
        // El óvalo rosa de MARASCA CHERRY y las letras de los lados.
        {tipo: 'dibujo', puntos: [[0.317, 0.234], [0.307, 0.2383], [0.276, 0.2424], [0.228, 0.2459], [0.165, 0.2485], [0.091, 0.2502], [0.012, 0.2508], [-0.067, 0.2502], [-0.14, 0.2485], [-0.204, 0.2459], [-0.252, 0.2424], [-0.283, 0.2383], [-0.293, 0.234], [-0.283, 0.2297], [-0.252, 0.2256], [-0.204, 0.2221], [-0.141, 0.2195], [-0.067, 0.2178], [0.012, 0.2172], [0.091, 0.2178], [0.165, 0.2195], [0.228, 0.2221], [0.276, 0.2256], [0.307, 0.2297]]},
        {tipo: 'texto', y: [0.2396, 0.2434], ancho: 0.223, x: 0.013, renglones: [{g: 0.0038, largo: 1, palabras: [3, 7, 3]}]},
        {tipo: 'texto', y: [0.2299, 0.2371], ancho: 0.265, x: 0.013, renglones: [{g: 0.0072, largo: 1, justo: true, palabras: [7]}]},
        {tipo: 'texto', y: [0.2215, 0.2275], ancho: 0.184, x: 0.021, renglones: [{g: 0.006, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.2667, 0.2709], ancho: 0.175, x: -0.651, rot: -7.9, renglones: [{g: 0.0042, largo: 1, palabras: [4, 2, 8]}]},
        {tipo: 'texto', y: [0.2593, 0.2635], ancho: 0.1, x: -0.656, rot: -7, renglones: [{g: 0.0042, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.2509, 0.2551], ancho: 0.14, x: -0.653, rot: -7.1, renglones: [{g: 0.0042, largo: 1, palabras: [6, 6]}]},
        {tipo: 'texto', y: [0.2247, 0.2329], ancho: 0.145, x: -0.648, rot: -4.3, renglones: [{g: 0.0082, largo: 1, palabras: [4, 4]}]},
        {tipo: 'texto', y: [0.2674, 0.2716], ancho: 0.169, x: 0.661, rot: 7.4, renglones: [{g: 0.0042, largo: 1, palabras: [7, 4, 3]}]},
        {tipo: 'texto', y: [0.2589, 0.2631], ancho: 0.187, x: 0.658, rot: 6.7, renglones: [{g: 0.0042, largo: 1, palabras: [7, 8]}]},
        {tipo: 'texto', y: [0.2511, 0.2553], ancho: 0.156, x: 0.669, rot: 7.2, renglones: [{g: 0.0042, largo: 1, palabras: [4, 3, 7]}]},
        {tipo: 'texto', y: [0.2259, 0.2341], ancho: 0.198, x: 0.632, rot: 6.3, renglones: [{g: 0.0082, largo: 1, palabras: [8, 4]}]},
        {tipo: 'sello', y: 0.245, x: -0.713, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.245, x: -0.677, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.245, x: -0.64, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.245, x: -0.603, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.245, x: 0.63, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.245, x: 0.666, r: 0.001, renglones: []},
        {tipo: 'sello', y: 0.245, x: 0.703, r: 0.001, renglones: []},
        // La hilera de cuentas entre sus dos rayas.
        {tipo: 'dibujo', puntos: [[-0.845, 0.2225], [-0.4, 0.2162], [0, 0.2138], [0.4, 0.2165], [0.86, 0.2245], [0.86, 0.2233], [0.4, 0.2153], [0, 0.2126], [-0.4, 0.215], [-0.845, 0.2213]]},
        {tipo: 'dibujo', puntos: [[-0.845, 0.2125], [-0.4, 0.206], [0, 0.2035], [0.4, 0.206], [0.86, 0.2135], [0.86, 0.2123], [0.4, 0.2048], [0, 0.2023], [-0.4, 0.2048], [-0.845, 0.2113]]},
        {tipo: 'sello', y: 0.218, x: -0.871, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2163, x: -0.788, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2147, x: -0.705, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2133, x: -0.622, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2121, x: -0.539, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2111, x: -0.456, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2102, x: -0.374, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2096, x: -0.291, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.209, x: -0.208, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2087, x: -0.125, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2085, x: -0.042, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2085, x: 0.041, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2087, x: 0.124, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.209, x: 0.207, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2096, x: 0.29, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2102, x: 0.373, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2111, x: 0.455, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2121, x: 0.538, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2133, x: 0.621, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2147, x: 0.704, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.2163, x: 0.787, r: 0.0014, renglones: []},
        {tipo: 'sello', y: 0.218, x: 0.87, r: 0.0014, renglones: []},
        // La faja rosa: PRODUCT OF ITALY, la firma, calcada, y sus números.
        {tipo: 'dibujo', puntos: [[-0.845, 0.21], [-0.4, 0.2035], [0, 0.2008], [0.4, 0.2035], [0.86, 0.211], [0.865, 0.158], [0.4, 0.1505], [0, 0.148], [-0.4, 0.15], [-0.84, 0.156]]},
        {tipo: 'texto', y: [0.1957, 0.2016], ancho: 0.285, x: -0.525, rot: -5.5, renglones: [{g: 0.0058, largo: 1, palabras: [7, 2, 5]}]},
        {tipo: 'texto', y: [0.197, 0.2027], ancho: 0.255, x: 0.567, rot: 8.5, renglones: [{g: 0.0058, largo: 1, palabras: [7, 7]}]},
        {tipo: 'dibujo', puntos: [[0.305, 0.1622], [0.211, 0.1621], [0.19, 0.1631], [0.177, 0.1621], [0.013, 0.1621], [0.007, 0.1635], [0.026, 0.1653], [0.026, 0.1667], [0.06, 0.1699], [0.104, 0.1703], [0.115, 0.1715], [0.125, 0.1701], [0.104, 0.17], [0.097, 0.1676], [0.073, 0.1662], [0.066, 0.1648], [0.07, 0.1634], [0.096, 0.1649], [0.12, 0.164], [0.268, 0.1668], [0.297, 0.1687], [0.328, 0.1683], [0.334, 0.1676], [0.268, 0.165], [0.224, 0.1646], [0.215, 0.1635], [0.224, 0.1627], [0.276, 0.1631], [0.333, 0.1647], [0.363, 0.166], [0.359, 0.1679], [0.37, 0.1687], [0.394, 0.167], [0.392, 0.1657], [0.375, 0.1647]]},
        {tipo: 'dibujo', puntos: [[0.531, 0.1785], [0.51, 0.1796], [0.515, 0.1818], [0.57, 0.1866], [0.607, 0.1925], [0.61, 0.1915], [0.597, 0.1884], [0.567, 0.183], [0.563, 0.1792]]},
        {tipo: 'dibujo', puntos: [[-0.203, 0.1726], [-0.212, 0.1733], [-0.212, 0.1752], [-0.185, 0.1781], [-0.178, 0.1777], [-0.183, 0.1755], [-0.177, 0.175], [-0.154, 0.1771], [-0.143, 0.1752], [-0.122, 0.1771], [-0.114, 0.1767], [-0.128, 0.1729], [-0.151, 0.1739], [-0.169, 0.1728], [-0.185, 0.174]]},
        {tipo: 'dibujo', puntos: [[0.417, 0.1763], [0.396, 0.1775], [0.395, 0.1789], [0.421, 0.1824], [0.445, 0.1834], [0.457, 0.1821], [0.445, 0.1792], [0.446, 0.1774]]},
        {tipo: 'dibujo', puntos: [[0.146, 0.1763], [0.139, 0.1767], [0.186, 0.1843], [0.236, 0.1899], [0.257, 0.1912], [0.217, 0.1846]]},
        {tipo: 'dibujo', puntos: [[-0.336, 0.1729], [-0.35, 0.1739], [-0.35, 0.1767], [-0.324, 0.1814], [-0.286, 0.1849], [-0.312, 0.1789], [-0.334, 0.1758], [-0.327, 0.1739]]},
        {tipo: 'dibujo', puntos: [[-0.612, 0.1651], [-0.613, 0.166], [-0.58, 0.172], [-0.562, 0.1784], [-0.554, 0.1774], [-0.553, 0.1758], [-0.57, 0.1704]]},
        {tipo: 'dibujo', puntos: [[0.365, 0.176], [0.333, 0.178], [0.355, 0.1808], [0.353, 0.183], [0.359, 0.1836], [0.381, 0.1818], [0.364, 0.1783], [0.374, 0.1767]]},
        {tipo: 'dibujo', puntos: [[0.49, 0.1776], [0.476, 0.178], [0.47, 0.1808], [0.484, 0.1855], [0.492, 0.1862], [0.498, 0.1858], [0.494, 0.1846], [0.501, 0.1821]]},
        {tipo: 'dibujo', puntos: [[0.596, 0.1794], [0.578, 0.1802], [0.577, 0.1821], [0.603, 0.1855], [0.62, 0.1862], [0.621, 0.1849], [0.603, 0.1827]]},
        {tipo: 'dibujo', puntos: [[-0.596, 0.1767], [-0.607, 0.1767], [-0.602, 0.1805], [-0.576, 0.1858], [-0.572, 0.1827]]},
        {tipo: 'dibujo', puntos: [[0.273, 0.1861], [0.308, 0.1918], [0.305, 0.1937], [0.327, 0.1937], [0.329, 0.1921], [0.312, 0.1895]]},
        {tipo: 'dibujo', puntos: [[0.279, 0.1763], [0.265, 0.1764], [0.26, 0.178], [0.297, 0.1827], [0.3, 0.1814]]},
        {tipo: 'dibujo', puntos: [[0.237, 0.176], [0.226, 0.1764], [0.228, 0.1783], [0.249, 0.1818], [0.26, 0.1822], [0.246, 0.1767]]},
        {tipo: 'dibujo', puntos: [[-0.24, 0.1729], [-0.25, 0.1729], [-0.264, 0.1742], [-0.237, 0.1784], [-0.23, 0.178], [-0.231, 0.1767], [-0.243, 0.1755]]},
        {tipo: 'dibujo', puntos: [[0.141, 0.1726], [0.109, 0.1729], [0.106, 0.1742], [0.128, 0.1756], [0.141, 0.1738], [0.162, 0.1733]]},
        {tipo: 'dibujo', puntos: [[-0.448, 0.1738], [-0.457, 0.1745], [-0.451, 0.1793], [-0.427, 0.178]]},
        {tipo: 'dibujo', puntos: [[-0.286, 0.1732], [-0.302, 0.1755], [-0.268, 0.1779], [-0.268, 0.1767]]},
        {tipo: 'dibujo', puntos: [[0.607, 0.1716], [0.598, 0.1723], [0.598, 0.1742], [0.62, 0.1754], [0.62, 0.1726]]},
        {tipo: 'dibujo', puntos: [[-0.068, 0.1729], [-0.081, 0.173], [-0.081, 0.1748], [-0.069, 0.1767], [-0.057, 0.1771]]},
        {tipo: 'dibujo', puntos: [[-0.51, 0.1754], [-0.516, 0.1755], [-0.516, 0.1767], [-0.492, 0.179], [-0.491, 0.1777]]},
        {tipo: 'texto', y: [0.1635, 0.1745], ancho: 0.064, x: -0.745, rot: -11.7, renglones: [{g: 0.011, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.1638, 0.1748], ancho: 0.135, x: 0.69, rot: 8.3, renglones: [{g: 0.011, largo: 1, palabras: [3, 5]}]},
        {tipo: 'dibujo', puntos: [[-0.12, 0.1695], [-0.24, 0.1665], [-0.2, 0.1635], [-0.05, 0.162], [-0.05, 0.1608], [-0.2, 0.1623], [-0.24, 0.1653], [-0.12, 0.1683]]},
        // El encaje de los bordes.
        {tipo: 'dibujo', puntos: [[-1.15, 0.1656], [-0.69, 0.1525], [-0.345, 0.147], [0, 0.1452], [0.345, 0.147], [0.69, 0.1525], [1.15, 0.1656], [1.15, 0.1644], [0.69, 0.1513], [0.345, 0.1458], [0, 0.144], [-0.345, 0.1458], [-0.69, 0.1513], [-1.15, 0.1644]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.1522], [-0.69, 0.1391], [-0.345, 0.1336], [0, 0.1318], [0.345, 0.1336], [0.69, 0.1391], [1.15, 0.1522], [1.15, 0.151], [0.69, 0.1379], [0.345, 0.1324], [0, 0.1306], [-0.345, 0.1324], [-0.69, 0.1379], [-1.15, 0.151]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.1449], [-0.69, 0.1318], [-0.345, 0.1263], [0, 0.1245], [0.345, 0.1263], [0.69, 0.1318], [1.15, 0.1449], [1.15, 0.1437], [0.69, 0.1306], [0.345, 0.1251], [0, 0.1233], [-0.345, 0.1251], [-0.69, 0.1306], [-1.15, 0.1437]]},
        {tipo: 'dibujo', puntos: [[-0.86, 0.1497], [-0.868, 0.1518], [-0.888, 0.153], [-0.912, 0.153], [-0.932, 0.1518], [-0.94, 0.1497], [-0.932, 0.1476], [-0.912, 0.1464], [-0.888, 0.1464], [-0.868, 0.1476]]},
        {tipo: 'dibujo', puntos: [[-0.86, 0.1303], [-0.868, 0.1324], [-0.888, 0.1336], [-0.912, 0.1336], [-0.932, 0.1324], [-0.94, 0.1303], [-0.932, 0.1282], [-0.912, 0.127], [-0.888, 0.127], [-0.868, 0.1282]]},
        {tipo: 'dibujo', puntos: [[-0.73, 0.1466], [-0.738, 0.1487], [-0.758, 0.1499], [-0.782, 0.1499], [-0.802, 0.1487], [-0.81, 0.1466], [-0.802, 0.1445], [-0.782, 0.1433], [-0.758, 0.1433], [-0.738, 0.1445]]},
        {tipo: 'dibujo', puntos: [[-0.73, 0.1272], [-0.738, 0.1293], [-0.758, 0.1305], [-0.782, 0.1305], [-0.802, 0.1293], [-0.81, 0.1272], [-0.802, 0.1251], [-0.782, 0.1239], [-0.758, 0.1239], [-0.738, 0.1251]]},
        {tipo: 'dibujo', puntos: [[-0.6, 0.144], [-0.608, 0.1461], [-0.628, 0.1473], [-0.652, 0.1473], [-0.672, 0.1461], [-0.68, 0.144], [-0.672, 0.1419], [-0.652, 0.1407], [-0.628, 0.1407], [-0.608, 0.1419]]},
        {tipo: 'dibujo', puntos: [[-0.6, 0.1246], [-0.608, 0.1267], [-0.628, 0.1279], [-0.652, 0.1279], [-0.672, 0.1267], [-0.68, 0.1246], [-0.672, 0.1225], [-0.652, 0.1213], [-0.628, 0.1213], [-0.608, 0.1225]]},
        {tipo: 'dibujo', puntos: [[-0.47, 0.1419], [-0.478, 0.144], [-0.498, 0.1452], [-0.522, 0.1452], [-0.542, 0.144], [-0.55, 0.1419], [-0.542, 0.1398], [-0.522, 0.1386], [-0.498, 0.1386], [-0.478, 0.1398]]},
        {tipo: 'dibujo', puntos: [[-0.47, 0.1225], [-0.478, 0.1246], [-0.498, 0.1258], [-0.522, 0.1258], [-0.542, 0.1246], [-0.55, 0.1225], [-0.542, 0.1204], [-0.522, 0.1192], [-0.498, 0.1192], [-0.478, 0.1204]]},
        {tipo: 'dibujo', puntos: [[-0.34, 0.1403], [-0.348, 0.1424], [-0.368, 0.1436], [-0.392, 0.1436], [-0.412, 0.1424], [-0.42, 0.1403], [-0.412, 0.1382], [-0.392, 0.137], [-0.368, 0.137], [-0.348, 0.1382]]},
        {tipo: 'dibujo', puntos: [[-0.34, 0.1209], [-0.348, 0.123], [-0.368, 0.1242], [-0.392, 0.1242], [-0.412, 0.123], [-0.42, 0.1209], [-0.412, 0.1188], [-0.392, 0.1176], [-0.368, 0.1176], [-0.348, 0.1188]]},
        {tipo: 'dibujo', puntos: [[-0.21, 0.1391], [-0.218, 0.1412], [-0.238, 0.1424], [-0.262, 0.1424], [-0.282, 0.1412], [-0.29, 0.1391], [-0.282, 0.137], [-0.262, 0.1358], [-0.238, 0.1358], [-0.218, 0.137]]},
        {tipo: 'dibujo', puntos: [[-0.21, 0.1197], [-0.218, 0.1218], [-0.238, 0.123], [-0.262, 0.123], [-0.282, 0.1218], [-0.29, 0.1197], [-0.282, 0.1176], [-0.262, 0.1164], [-0.238, 0.1164], [-0.218, 0.1176]]},
        {tipo: 'dibujo', puntos: [[-0.08, 0.1384], [-0.088, 0.1405], [-0.108, 0.1417], [-0.132, 0.1417], [-0.152, 0.1405], [-0.16, 0.1384], [-0.152, 0.1363], [-0.132, 0.1351], [-0.108, 0.1351], [-0.088, 0.1363]]},
        {tipo: 'dibujo', puntos: [[-0.08, 0.119], [-0.088, 0.1211], [-0.108, 0.1223], [-0.132, 0.1223], [-0.152, 0.1211], [-0.16, 0.119], [-0.152, 0.1169], [-0.132, 0.1157], [-0.108, 0.1157], [-0.088, 0.1169]]},
        {tipo: 'dibujo', puntos: [[0.05, 0.1382], [0.042, 0.1403], [0.022, 0.1415], [-0.002, 0.1415], [-0.022, 0.1403], [-0.03, 0.1382], [-0.022, 0.1361], [-0.002, 0.1349], [0.022, 0.1349], [0.042, 0.1361]]},
        {tipo: 'dibujo', puntos: [[0.05, 0.1188], [0.042, 0.1209], [0.022, 0.1221], [-0.002, 0.1221], [-0.022, 0.1209], [-0.03, 0.1188], [-0.022, 0.1167], [-0.002, 0.1155], [0.022, 0.1155], [0.042, 0.1167]]},
        {tipo: 'dibujo', puntos: [[0.18, 0.1385], [0.172, 0.1406], [0.152, 0.1418], [0.128, 0.1418], [0.108, 0.1406], [0.1, 0.1385], [0.108, 0.1364], [0.128, 0.1352], [0.152, 0.1352], [0.172, 0.1364]]},
        {tipo: 'dibujo', puntos: [[0.18, 0.1191], [0.172, 0.1212], [0.152, 0.1224], [0.128, 0.1224], [0.108, 0.1212], [0.1, 0.1191], [0.108, 0.117], [0.128, 0.1158], [0.152, 0.1158], [0.172, 0.117]]},
        {tipo: 'dibujo', puntos: [[0.31, 0.1392], [0.302, 0.1413], [0.282, 0.1425], [0.258, 0.1425], [0.238, 0.1413], [0.23, 0.1392], [0.238, 0.1371], [0.258, 0.1359], [0.282, 0.1359], [0.302, 0.1371]]},
        {tipo: 'dibujo', puntos: [[0.31, 0.1198], [0.302, 0.1219], [0.282, 0.1231], [0.258, 0.1231], [0.238, 0.1219], [0.23, 0.1198], [0.238, 0.1177], [0.258, 0.1165], [0.282, 0.1165], [0.302, 0.1177]]},
        {tipo: 'dibujo', puntos: [[0.44, 0.1405], [0.432, 0.1426], [0.412, 0.1438], [0.388, 0.1438], [0.368, 0.1426], [0.36, 0.1405], [0.368, 0.1384], [0.388, 0.1372], [0.412, 0.1372], [0.432, 0.1384]]},
        {tipo: 'dibujo', puntos: [[0.44, 0.1211], [0.432, 0.1232], [0.412, 0.1244], [0.388, 0.1244], [0.368, 0.1232], [0.36, 0.1211], [0.368, 0.119], [0.388, 0.1178], [0.412, 0.1178], [0.432, 0.119]]},
        {tipo: 'dibujo', puntos: [[0.57, 0.1422], [0.562, 0.1443], [0.542, 0.1455], [0.518, 0.1455], [0.498, 0.1443], [0.49, 0.1422], [0.498, 0.1401], [0.518, 0.1389], [0.542, 0.1389], [0.562, 0.1401]]},
        {tipo: 'dibujo', puntos: [[0.57, 0.1228], [0.562, 0.1249], [0.542, 0.1261], [0.518, 0.1261], [0.498, 0.1249], [0.49, 0.1228], [0.498, 0.1207], [0.518, 0.1195], [0.542, 0.1195], [0.562, 0.1207]]},
        {tipo: 'dibujo', puntos: [[0.7, 0.1444], [0.692, 0.1465], [0.672, 0.1477], [0.648, 0.1477], [0.628, 0.1465], [0.62, 0.1444], [0.628, 0.1423], [0.648, 0.1411], [0.672, 0.1411], [0.692, 0.1423]]},
        {tipo: 'dibujo', puntos: [[0.7, 0.125], [0.692, 0.1271], [0.672, 0.1283], [0.648, 0.1283], [0.628, 0.1271], [0.62, 0.125], [0.628, 0.1229], [0.648, 0.1217], [0.672, 0.1217], [0.692, 0.1229]]},
        {tipo: 'dibujo', puntos: [[0.83, 0.1471], [0.822, 0.1492], [0.802, 0.1504], [0.778, 0.1504], [0.758, 0.1492], [0.75, 0.1471], [0.758, 0.145], [0.778, 0.1438], [0.802, 0.1438], [0.822, 0.145]]},
        {tipo: 'dibujo', puntos: [[0.83, 0.1277], [0.822, 0.1298], [0.802, 0.131], [0.778, 0.131], [0.758, 0.1298], [0.75, 0.1277], [0.758, 0.1256], [0.778, 0.1244], [0.802, 0.1244], [0.822, 0.1256]]},
        {tipo: 'dibujo', puntos: [[0.96, 0.1502], [0.952, 0.1523], [0.932, 0.1535], [0.908, 0.1535], [0.888, 0.1523], [0.88, 0.1502], [0.888, 0.1481], [0.908, 0.1469], [0.932, 0.1469], [0.952, 0.1481]]},
        {tipo: 'dibujo', puntos: [[0.96, 0.1308], [0.952, 0.1329], [0.932, 0.1341], [0.908, 0.1341], [0.888, 0.1329], [0.88, 0.1308], [0.888, 0.1287], [0.908, 0.1275], [0.932, 0.1275], [0.952, 0.1287]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.485], [-0.885, 0.485], [-0.875, 0.16], [-0.905, 0.16]]},
        {tipo: 'dibujo', puntos: [[0.921, 0.16], [0.891, 0.16], [0.901, 0.485], [0.936, 0.485]]},
        {tipo: 'dibujo', puntos: [[-0.985, 0.487], [-0.72, 0.484], [-0.72, 0.4828], [-0.985, 0.4858]]},
        {tipo: 'dibujo', puntos: [[0.736, 0.484], [1.001, 0.487], [1.001, 0.4858], [0.736, 0.4828]]},
        {tipo: 'dibujo', puntos: [[-0.92, 0.4795], [-0.72, 0.477], [-0.72, 0.4758], [-0.92, 0.4783]]},
        {tipo: 'dibujo', puntos: [[0.736, 0.477], [0.936, 0.4795], [0.936, 0.4783], [0.736, 0.4758]]},
        {tipo: 'dibujo', puntos: [[-0.9, 0.4935], [-0.906, 0.496], [-0.92, 0.497], [-0.934, 0.496], [-0.94, 0.4935], [-0.934, 0.491], [-0.92, 0.49], [-0.906, 0.491]]},
        {tipo: 'dibujo', puntos: [[-0.84, 0.4935], [-0.846, 0.496], [-0.86, 0.497], [-0.874, 0.496], [-0.88, 0.4935], [-0.874, 0.491], [-0.86, 0.49], [-0.846, 0.491]]},
        {tipo: 'dibujo', puntos: [[-0.78, 0.4935], [-0.786, 0.496], [-0.8, 0.497], [-0.814, 0.496], [-0.82, 0.4935], [-0.814, 0.491], [-0.8, 0.49], [-0.786, 0.491]]},
        {tipo: 'dibujo', puntos: [[0.81, 0.4935], [0.804, 0.496], [0.79, 0.497], [0.776, 0.496], [0.77, 0.4935], [0.776, 0.491], [0.79, 0.49], [0.804, 0.491]]},
        {tipo: 'dibujo', puntos: [[0.87, 0.4935], [0.864, 0.496], [0.85, 0.497], [0.836, 0.496], [0.83, 0.4935], [0.836, 0.491], [0.85, 0.49], [0.864, 0.491]]},
        {tipo: 'dibujo', puntos: [[0.93, 0.4935], [0.924, 0.496], [0.91, 0.497], [0.896, 0.496], [0.89, 0.4935], [0.896, 0.491], [0.91, 0.49], [0.924, 0.491]]},
        // La cápsula negra con la tira de papel: sus cenefas y el cerezo.
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.8145], [-1.15, 0.8145]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.9615], [1.15, 0.9615], [1.15, 0.9603], [-1.15, 0.9603]]},
        {tipo: 'dibujo', puntos: [[-0.265, 1], [0.21, 1], [0.2, 0.785], [-0.262, 0.785]]},
        {tipo: 'dibujo', puntos: [[-0.238, 1], [0.183, 1], [0.18, 0.7905], [-0.238, 0.7905]]},
        {tipo: 'dibujo', puntos: [[-0.19, 1], [-0.165, 1], [-0.165, 0.87], [-0.19, 0.858]]},
        {tipo: 'dibujo', puntos: [[0.108, 1], [0.133, 1], [0.133, 0.858], [0.108, 0.87]]},
        {tipo: 'dibujo', puntos: [[-0.19, 0.866], [-0.165, 0.8705], [-0.1, 0.866], [-0.03, 0.859], [0.05, 0.866], [0.108, 0.8705], [0.133, 0.866], [0.133, 0.852], [-0.19, 0.852]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.886], [-0.115, 0.889], [-0.09, 0.886], [-0.115, 0.883]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.886], [0.068, 0.8881], [0.05, 0.889], [0.032, 0.8881], [0.025, 0.886], [0.032, 0.8839], [0.05, 0.883], [0.068, 0.8839]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.8942], [-0.115, 0.8972], [-0.09, 0.8942], [-0.115, 0.8912]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.8942], [0.068, 0.8963], [0.05, 0.8972], [0.032, 0.8963], [0.025, 0.8942], [0.032, 0.8921], [0.05, 0.8912], [0.068, 0.8921]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.9024], [-0.115, 0.9054], [-0.09, 0.9024], [-0.115, 0.8994]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.9024], [0.068, 0.9045], [0.05, 0.9054], [0.032, 0.9045], [0.025, 0.9024], [0.032, 0.9003], [0.05, 0.8994], [0.068, 0.9003]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.9106], [-0.115, 0.9136], [-0.09, 0.9106], [-0.115, 0.9076]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.9106], [0.068, 0.9127], [0.05, 0.9136], [0.032, 0.9127], [0.025, 0.9106], [0.032, 0.9085], [0.05, 0.9076], [0.068, 0.9085]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.9188], [-0.115, 0.9218], [-0.09, 0.9188], [-0.115, 0.9158]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.9188], [0.068, 0.9209], [0.05, 0.9218], [0.032, 0.9209], [0.025, 0.9188], [0.032, 0.9167], [0.05, 0.9158], [0.068, 0.9167]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.927], [-0.115, 0.93], [-0.09, 0.927], [-0.115, 0.924]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.927], [0.068, 0.9291], [0.05, 0.93], [0.032, 0.9291], [0.025, 0.927], [0.032, 0.9249], [0.05, 0.924], [0.068, 0.9249]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.9352], [-0.115, 0.9382], [-0.09, 0.9352], [-0.115, 0.9322]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.9352], [0.068, 0.9373], [0.05, 0.9382], [0.032, 0.9373], [0.025, 0.9352], [0.032, 0.9331], [0.05, 0.9322], [0.068, 0.9331]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.9434], [-0.115, 0.9464], [-0.09, 0.9434], [-0.115, 0.9404]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.9434], [0.068, 0.9455], [0.05, 0.9464], [0.032, 0.9455], [0.025, 0.9434], [0.032, 0.9413], [0.05, 0.9404], [0.068, 0.9413]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.9516], [-0.115, 0.9546], [-0.09, 0.9516], [-0.115, 0.9486]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.9516], [0.068, 0.9537], [0.05, 0.9546], [0.032, 0.9537], [0.025, 0.9516], [0.032, 0.9495], [0.05, 0.9486], [0.068, 0.9495]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.9598], [-0.115, 0.9628], [-0.09, 0.9598], [-0.115, 0.9568]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.9598], [0.068, 0.9619], [0.05, 0.9628], [0.032, 0.9619], [0.025, 0.9598], [0.032, 0.9577], [0.05, 0.9568], [0.068, 0.9577]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.968], [-0.115, 0.971], [-0.09, 0.968], [-0.115, 0.965]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.968], [0.068, 0.9701], [0.05, 0.971], [0.032, 0.9701], [0.025, 0.968], [0.032, 0.9659], [0.05, 0.965], [0.068, 0.9659]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.9762], [-0.115, 0.9792], [-0.09, 0.9762], [-0.115, 0.9732]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.9762], [0.068, 0.9783], [0.05, 0.9792], [0.032, 0.9783], [0.025, 0.9762], [0.032, 0.9741], [0.05, 0.9732], [0.068, 0.9741]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.9844], [-0.115, 0.9874], [-0.09, 0.9844], [-0.115, 0.9814]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.9844], [0.068, 0.9865], [0.05, 0.9874], [0.032, 0.9865], [0.025, 0.9844], [0.032, 0.9823], [0.05, 0.9814], [0.068, 0.9823]]},
        {tipo: 'dibujo', puntos: [[-0.14, 0.9926], [-0.115, 0.9956], [-0.09, 0.9926], [-0.115, 0.9896]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.9926], [0.068, 0.9947], [0.05, 0.9956], [0.032, 0.9947], [0.025, 0.9926], [0.032, 0.9905], [0.05, 0.9896], [0.068, 0.9905]]},
        {tipo: 'texto', y: [0.9674, 0.9716], ancho: 0.636, x: -0.065, rot: 90, renglones: [{g: 0.0042, largo: 1, palabras: [8]}]},
        {tipo: 'dibujo', puntos: [[0.03, 0.8738], [0.023, 0.8768], [0.003, 0.879], [-0.025, 0.8798], [-0.052, 0.879], [-0.073, 0.8768], [-0.08, 0.8738], [-0.073, 0.8708], [-0.053, 0.8686], [-0.025, 0.8678], [0.003, 0.8686], [0.023, 0.8708]]},
        {tipo: 'dibujo', puntos: [[-0.185, 0.8485], [0.13, 0.8485], [0.13, 0.8473], [-0.185, 0.8473]]},
        {tipo: 'dibujo', puntos: [[-0.185, 0.798], [0.13, 0.798], [0.13, 0.7968], [-0.185, 0.7968]]},
        {tipo: 'dibujo', puntos: [[0.13, 0.8205], [0.125, 0.8258], [0.109, 0.8307], [0.085, 0.835], [0.053, 0.8383], [0.015, 0.8403], [-0.025, 0.841], [-0.065, 0.8403], [-0.102, 0.8383], [-0.135, 0.835], [-0.159, 0.8307], [-0.175, 0.8258], [-0.18, 0.8205], [-0.175, 0.8152], [-0.159, 0.8103], [-0.135, 0.806], [-0.103, 0.8027], [-0.065, 0.8007], [-0.025, 0.8], [0.015, 0.8007], [0.053, 0.8027], [0.085, 0.806], [0.109, 0.8103], [0.125, 0.8152]]},
        {tipo: 'dibujo', puntos: [[0.075, 0.8245], [0.065, 0.8295], [0.037, 0.8335], [-0.003, 0.8357], [-0.047, 0.8357], [-0.087, 0.8335], [-0.115, 0.8295], [-0.125, 0.8245], [-0.115, 0.8195], [-0.087, 0.8155], [-0.047, 0.8133], [-0.003, 0.8133], [0.037, 0.8155], [0.065, 0.8195]]},
        {tipo: 'dibujo', puntos: [[-0.015, 0.815], [-0.015, 0.805], [-0.035, 0.805], [-0.035, 0.815]]},
        {tipo: 'dibujo', puntos: [[-0.08, 0.8045], [0.03, 0.8045], [0.03, 0.8033], [-0.08, 0.8033]]},
        // Las letras en relieve al pie de la tira.
        {tipo: 'texto', y: [0.7795, 0.7855], ancho: 0.532, x: -0.008, renglones: [{g: 0.006, largo: 1, palabras: [7]}]}
      ],
    },
    // </tanda20>
    frangelico: {
      name: 'Frangelico', asp: 3.38, yFull: 0.83, pourable: true,
      // La de Frangelico, el monje. El cordon cuelga por la derecha y se
      // midio el lado izquierdo, reflejado sobre el eje del cuello. 554 px
      // de alto, desajuste de area 1.41 %. La base se abre como el habito,
      // la cintura donde va el cordon es angosta y la capucha, encima, es
      // mas ancha: ese escalon es de la botella. yFull .83 medida viendo el
      // liquido, ya en el cuello.
      p: [[0,0.3577], [0.0156,0.7825], [0.0469,0.9785], [0.0781,0.9634], [0.1094,0.9465], [0.1406,0.9247], [0.1719,0.9082], [0.2031,0.8852], [0.2344,0.8659], [0.2656,0.8465], [0.2969,0.8286], [0.3281,0.8035], [0.3594,0.7862], [0.3906,0.7712], [0.4219,0.7554], [0.4531,0.7188], [0.4844,0.7647], [0.5156,0.9448], [0.5469,0.9925], [0.5781,0.9498], [0.6094,0.9053], [0.6406,0.8594], [0.6719,0.8137], [0.7031,0.7661], [0.7344,0.7217], [0.7656,0.6755], [0.7969,0.5674], [0.8281,0.3357], [0.8594,0.33], [0.8906,0.3449], [0.9219,0.3544], [0.9531,0.3644], [0.9844,0.3293], [1,0.1423]],
      // Las marcas (tanda 5, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la etiqueta de abajo, que ENVUELVE la botella (de borde a borde, la silueta la
      // recorta), con Frangelico, LIQUEUR, la tira de WITH HAZELNUT DISTILLATE y el
      // sello de la derecha; el cordón blanco de la cintura, que da la vuelta; el panel
      // de la F (calcado de la mitad izquierda y reflejado: la sombra mordía la
      // derecha) y su F, y la cápsula negra del cuello, que también envuelve. No van: el párrafo de la leyenda y las líneas de 20% / 750 ML
      // (letra chica), el texto de la cápsula del cuello (oscuro y chico) ni el
      // relieve del vidrio alrededor del panel.
      marcas: [
        // La etiqueta de abajo, calcada, ENVUELVE la botella (de 0.07 a 0.457).
        {tipo: 'dibujo', puntos: [[-1.15, 0.4575], [-0.632, 0.4575], [0.632, 0.4575], [1.15, 0.4575], [1.15, 0.0714], [0.865, 0.0714], [0.755, 0.0741], [0.718, 0.0705], [0.656, 0.0705], [0.607, 0.0651], [0.362, 0.0615], [0.178, 0.0615], [0.092, 0.0669], [-0.031, 0.0669], [-0.08, 0.0615], [-0.448, 0.0615], [-0.632, 0.0651], [-0.681, 0.0705], [-0.779, 0.0723], [-0.865, 0.072], [-1.15, 0.072]]},
        // El cordón de la cintura, blanco, da la vuelta: va de borde a borde.
        {tipo: 'dibujo', puntos: [[-1.15, 0.474], [1.15, 0.474], [1.15, 0.487], [-1.15, 0.487]]},
        // El panel de la F, calcado (la mitad izquierda reflejada).
        {tipo: 'dibujo', puntos: [[-0.166, 0.5995], [-0.264, 0.6049], [-0.344, 0.6166], [-0.368, 0.7179], [-0.356, 0.7342], [-0.313, 0.7405], [-0.19, 0.7441], [-0.043, 0.7369], [0.043, 0.7369], [0.19, 0.7441], [0.313, 0.7405], [0.356, 0.7342], [0.368, 0.7179], [0.344, 0.6166], [0.264, 0.6049], [0.166, 0.5995]]},
        // La F, medida en la foto: de −0.10 a 0.24 del radio máximo y de 0.621
        // a 0.712 (ancho 0.34 / (2 × 0.753) = 0.226, centro 0.07 / 0.822 =
        // 0.085). `justo`: alta y angosta, como barra normal se salía del panel.
        {tipo: 'texto', y: [0.621, 0.712], ancho: 0.226, x: 0.085, renglones: [{g: 0.091, largo: 1, palabras: [1], justo: true}]},
        {tipo: 'texto', y: [0.328, 0.392], ancho: 0.91, renglones: [{g: 0.064, largo: 1, palabras: [10]}]},
        {tipo: 'texto', y: [0.297, 0.31], ancho: 0.375, x: 0.6, renglones: [{g: 0.013, largo: 1, palabras: [7]}]},
        {tipo: 'etiqueta', y: [0.108, 0.134], ancho: 0.715, x: -0.14, renglones: []},
        {tipo: 'texto', y: [0.116, 0.125], ancho: 0.67, x: -0.145, renglones: [{g: 0.009, largo: 1, palabras: [4, 8, 10]}]},
        {tipo: 'sello', y: 0.12, r: 0.027, x: 0.75, renglones: []},
        // La cápsula negra del cuello ENVUELVE, de 0.843 (encima, licor) a la boca.
        {tipo: 'dibujo', puntos: [[-1.15, 0.843], [1.15, 0.843], [1.15, 0.995], [-1.15, 0.995]]}
      ],
    },
    st_elder: {
      name: 'St. Elder', asp: 3.79, yFull: 0.78, pourable: true,
      // La de St. Elder. 424 px de alto, desajuste de area 0.93 %. Recta,
      // hombro corto del 70 % al 77 %. yFull .78 medida viendo el liquido,
      // que llega al cuello debajo de la capsula verde.
      p: [[0,0.3929], [0.0156,0.8036], [0.0469,0.9835], [0.0781,0.9725], [0.1094,0.9176], [0.1406,0.8897], [0.1719,0.897], [0.2031,0.9011], [0.2344,0.9018], [0.2656,0.9107], [0.2969,0.9196], [0.3281,0.921], [0.3594,0.9272], [0.3906,0.9334], [0.4219,0.9375], [0.4531,0.9444], [0.4844,0.9554], [0.5156,0.9554], [0.5469,0.9615], [0.5781,0.9649], [0.6094,0.9725], [0.6406,0.9746], [0.6719,0.9815], [0.7031,0.9483], [0.7344,0.671], [0.7656,0.4258], [0.7969,0.3819], [0.8281,0.3757], [0.8594,0.375], [0.8906,0.375], [0.9219,0.3709], [0.9531,0.3777], [0.9844,0.3626], [1,0.3274]],
      // Las marcas (tanda 7, 2026-11-25, de la foto del FRENTE de Total Wine
      // que mandó Axel, 220 × 220 con la botella de 57 px de ancho; la de
      // antes era la contraetiqueta). La etiqueta, CALCADA (Axel, 2026-11-25:
      // "la etiqueta de st elder no es como la estás dibujando, dijimos
      // calcar"; la primera versión era un rectángulo con muescas): un
      // cartucho con corona arriba y abajo y los lados ondulados, de 0.139 a
      // 0.655. No tiene un color propio (dorado, marrón y gris verdoso) pero
      // el licor crema sí: se calcó por EXCLUSIÓN, lo que no es licor, con
      // 4 px de los cantos fuera (la sombra del vidrio se pegaba a ella) y la
      // mitad DERECHA reflejada (por la izquierda la sombra la mordía). Dentro,
      // el panel verde, calcado por su tono; la franja crema de ST. ELDER lo
      // cruza y lo partía en dos, así que va su envolvente convexa (de 0.222
      // a 0.569). No envuelve: es más angosta que la botella. La cápsula verde
      // del cuello sí ENVUELVE, de 0.805 a la punta (recta: el calco salía con
      // un diente por la franja clara de su letrero); lo blanco de debajo
      // (0.77 a 0.80) es el aire del cuello, no una etiqueta. Los renglones,
      // leídos en la rejilla del 1 % (la tinta crema sobre verde engañaba a
      // renglones.py): ST. ELDER, NATURAL, ELDERFLOWER y LIQUEUR, con el
      // grueso aproximado por el tamaño de la foto. No van: la letra chica de
      // debajo de LIQUEUR ni el árbol (chico).
      marcas: [
        {tipo: 'dibujo', puntos: [[0.321, 0.1393], [0.071, 0.1393], [0.036, 0.1438], [-0.036, 0.1438], [-0.071, 0.1393], [-0.321, 0.1393], [-0.554, 0.1781], [-0.589, 0.1918], [-0.768, 0.21], [-0.768, 0.2283], [-0.732, 0.2329], [-0.768, 0.274], [-0.732, 0.2785], [-0.732, 0.2877], [-0.768, 0.2922], [-0.768, 0.3333], [-0.804, 0.3379], [-0.804, 0.4384], [-0.768, 0.4429], [-0.804, 0.4475], [-0.804, 0.4612], [-0.732, 0.4703], [-0.732, 0.484], [-0.768, 0.4886], [-0.732, 0.516], [-0.768, 0.5251], [-0.696, 0.5342], [-0.839, 0.5479], [-0.804, 0.5571], [-0.839, 0.5616], [-0.839, 0.5753], [-0.589, 0.6027], [-0.554, 0.621], [-0.446, 0.6347], [-0.357, 0.6553], [-0.071, 0.6553], [-0.036, 0.6507], [0.036, 0.6507], [0.071, 0.6553], [0.357, 0.6553], [0.446, 0.6347], [0.554, 0.621], [0.589, 0.6027], [0.839, 0.5753], [0.839, 0.5616], [0.804, 0.5571], [0.839, 0.5479], [0.696, 0.5342], [0.768, 0.5251], [0.732, 0.516], [0.732, 0.5068], [0.768, 0.5023], [0.732, 0.4703], [0.804, 0.4612], [0.804, 0.4475], [0.768, 0.4429], [0.804, 0.4384], [0.804, 0.3379], [0.768, 0.3333], [0.768, 0.2922], [0.732, 0.2877], [0.732, 0.2785], [0.768, 0.274], [0.768, 0.2603], [0.732, 0.2557], [0.768, 0.21], [0.589, 0.1918], [0.554, 0.1781]]},
        {tipo: 'dibujo', puntos: [[-0.768, 0.3425], [-0.625, 0.2785], [-0.071, 0.2215], [0.071, 0.2215], [0.625, 0.2785], [0.768, 0.3425], [0.661, 0.5023], [0.464, 0.532], [0.071, 0.5685], [-0.071, 0.5685], [-0.464, 0.532], [-0.661, 0.5023]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.805], [1.15, 0.805], [1.15, 0.998], [-1.15, 0.998]]},
        {tipo: 'texto', y: [0.365, 0.425], ancho: 0.8, renglones: [{g: 0.055, largo: 1, palabras: [2, 5]}]},
        {tipo: 'texto', y: [0.333, 0.343], ancho: 0.345, renglones: [{g: 0.01, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.305, 0.33], ancho: 0.73, renglones: [{g: 0.022, largo: 1, palabras: [11]}]},
        {tipo: 'texto', y: [0.283, 0.298], ancho: 0.38, renglones: [{g: 0.014, largo: 1, palabras: [7]}]}
      ],
    },
    st_germain: {
      name: 'St-Germain', asp: 3.78, yFull: 0.84, base: [0.069, 0.08], pourable: true,
      // La de St-Germain. 552 px de alto. Primero se hizo con los 34 puntos
      // parejos de siempre y Axel la quiso con "mas detalles": esos puntos
      // se comian el filo del hombro y el pellizco del cuello. Esta lleva
      // 57 puntos puestos donde la forma cambia (Douglas-Peucker sobre la
      // medida fila por fila, mediana de 5 filas, tolerancia .008), y el
      // desajuste baja de 1.13 % a 0.59 %. El pie un poco mas ancho, la
      // cintura larga, el hombro en corona casi en punta al 75 %, el
      // pellizco del cuello al 88 % y la tapa mas ancha que el cuello. Las
      // facetas del vidrio no salen: no cambian el contorno.
      // yFull .84 medida viendo el liquido, casi hasta la tapa.
      p: [[0,0.411], [0.0018,0.5137], [0.0036,0.5137], [0.0054,0.6712], [0.0073,0.7877], [0.0091,0.8151], [0.02,0.8425], [0.1089,0.8014], [0.2432,0.774], [0.265,0.7808], [0.274,0.7671], [0.4301,0.774], [0.4319,0.7877], [0.4755,0.7877], [0.5336,0.8151], [0.5535,0.8356], [0.5789,0.8356], [0.5826,0.8493], [0.5953,0.8493], [0.6007,0.863], [0.6171,0.863], [0.6207,0.8767], [0.6534,0.8904], [0.6588,0.911], [0.6951,0.9315], [0.7078,0.9589], [0.726,0.9658], [0.7405,0.9932], [0.755,1], [0.7804,0.9658], [0.7822,0.9521], [0.8004,0.9178], [0.8076,0.8836], [0.8149,0.8767], [0.8221,0.8288], [0.8276,0.8288], [0.8312,0.7877], [0.8385,0.7603], [0.8439,0.7055], [0.8566,0.6096], [0.8639,0.5274], [0.8657,0.4932], [0.8675,0.4932], [0.8693,0.4726], [0.8711,0.4041], [0.8748,0.3493], [0.8784,0.3493], [0.882,0.3973], [0.8857,0.4178], [0.9583,0.4452], [0.9619,0.4589], [0.9691,0.4589], [0.9855,0.5], [0.9927,0.5], [0.9946,0.4795], [0.9964,0.4315], [1,0.4247]],
      // Las marcas (tanda 5, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la tira azul del frente (con su punta abajo y la cresta arriba), los dos
      // paneles de los lados (el derecho calcado y el izquierdo su reflejo: calcado,
      // se pegaba a la tira), la tira del cuello, la de la cápsula y la placa de
      // abajo (ATELIER No.), y ST-GERMAIN, que se lee de arriba abajo (girado 90°).
      // No van: el texto chico vertical del cuello, el de los paneles y el de la
      // placa (letra chica), ni los arcos y columnas en relieve del vidrio.
      marcas: [
        // La tira azul del frente, calcada (de 0.255 en su punta a 0.652).
        {tipo: 'dibujo', puntos: [[0.014, 0.2568], [-0.055, 0.2604], [-0.11, 0.2731], [-0.151, 0.2713], [-0.199, 0.2777], [-0.158, 0.2886], [-0.158, 0.6225], [-0.199, 0.6298], [-0.137, 0.6379], [-0.096, 0.6343], [0.0, 0.6525], [0.075, 0.6443], [0.075, 0.6388], [0.11, 0.6343], [0.151, 0.6379], [0.212, 0.6298], [0.171, 0.6225], [0.158, 0.5644], [0.158, 0.2868], [0.199, 0.2759], [0.151, 0.2713], [0.11, 0.2731]]},
        // Los dos paneles de los lados: el derecho calcado; el izquierdo, su
        // reflejo (calcado, se pegaba a la tira).
        {tipo: 'dibujo', puntos: [[0.384, 0.3929], [0.233, 0.3947], [0.212, 0.3993], [0.226, 0.4374], [0.253, 0.4465], [0.226, 0.4737], [0.233, 0.5145], [0.384, 0.5145], [0.452, 0.5036], [0.548, 0.5073], [0.596, 0.5009], [0.582, 0.4864], [0.61, 0.4719], [0.61, 0.4428], [0.582, 0.412], [0.548, 0.4074], [0.452, 0.4074]]},
        {tipo: 'dibujo', puntos: [[-0.452, 0.4074], [-0.548, 0.4074], [-0.582, 0.412], [-0.61, 0.4428], [-0.61, 0.4719], [-0.582, 0.4864], [-0.596, 0.5009], [-0.548, 0.5073], [-0.452, 0.5036], [-0.384, 0.5145], [-0.233, 0.5145], [-0.226, 0.4737], [-0.253, 0.4465], [-0.226, 0.4374], [-0.212, 0.3993], [-0.233, 0.3947], [-0.384, 0.3929]]},
        // La tira del cuello y la de la cápsula.
        {tipo: 'dibujo', puntos: [[-0.014, 0.6742], [-0.103, 0.6824], [-0.089, 0.6951], [-0.144, 0.7005], [-0.158, 0.8603], [-0.103, 0.8657], [-0.123, 0.8721], [0.0, 0.8811], [0.075, 0.873], [0.062, 0.8639], [0.13, 0.853], [0.13, 0.8457], [0.103, 0.8421], [0.089, 0.8294], [0.089, 0.7005], [0.048, 0.6933], [0.062, 0.6824]]},
        {tipo: 'dibujo', puntos: [[-0.014, 0.8866], [-0.199, 0.9002], [-0.158, 0.9111], [-0.158, 0.9419], [-0.212, 0.9474], [-0.137, 0.961], [0.123, 0.961], [0.171, 0.9492], [0.089, 0.9383], [0.116, 0.9347], [0.116, 0.9147], [0.171, 0.9038], [0.137, 0.8975]]},
        // La placa de abajo (ATELIER No.), calcada.
        {tipo: 'dibujo', puntos: [[0.479, 0.1497], [0.356, 0.1552], [-0.411, 0.1552], [-0.479, 0.1515], [-0.568, 0.1815], [-0.479, 0.2078], [-0.37, 0.2024], [0.219, 0.2024], [0.274, 0.2096], [0.301, 0.2042], [0.384, 0.2024], [0.493, 0.2078], [0.582, 0.1851], [0.582, 0.176]]},
        // ST-GERMAIN, de arriba abajo por la tira: girado 90°.
        {tipo: 'texto', y: [0.478, 0.507], ancho: 1.272, rot: -90, renglones: [{g: 0.029, largo: 1, palabras: [2, 7]}]}
      ],
    },
    mozart: {
      name: 'Mozart', asp: 1.45, yFull: 0.66, pourable: true,
      // La de los licores Mozart (foto del White Chocolate): la bola con el
      // cuello largo. 554 px de alto, desajuste de area 0.67 %. El papel
      // dorado no deja ver el liquido: yFull .66 por el criterio de
      // botanist, donde la bola se cierra en el cuello.
      p: [[0,0.2663], [0.0156,0.5762], [0.0469,0.697], [0.0781,0.7073], [0.1094,0.78], [0.1406,0.8444], [0.1719,0.8956], [0.2031,0.934], [0.2344,0.9629], [0.2656,0.9848], [0.2969,0.9966], [0.3281,1], [0.3594,0.9977], [0.3906,0.9862], [0.4219,0.969], [0.4531,0.943], [0.4844,0.9118], [0.5156,0.8678], [0.5469,0.804], [0.5781,0.7255], [0.6094,0.6337], [0.6406,0.515], [0.6719,0.3738], [0.7031,0.3211], [0.7344,0.3211], [0.7656,0.3211], [0.7969,0.3179], [0.8281,0.3185], [0.8594,0.3182], [0.8906,0.3159], [0.9219,0.3139], [0.9531,0.3133], [0.9844,0.3], [1,0.2037]],
      // Las marcas (tanda 5, 2026-11-24, medidas sobre la foto con tools/marcas):
      // las dos fundas de papel del cuello, que ENVUELVEN (de borde a borde; la
      // silueta las recorta), con MOZART, chocolate y LIQUEUR; la medalla redonda
      // del frente, medida en la rejilla (calcada por color, se la comía el papel de
      // aluminio, que tiene su mismo tono), con MOZART, chocolate, WHITE, ALL
      // NATURAL INGREDIENTS en arco y Gluten free. No van: el texto en arco de abajo
      // de la medalla (letra chica), la silueta de Mozart y las hojas de cacao
      // (dibujos chicos) ni las arrugas del aluminio.
      marcas: [
        // Las dos fundas de papel del cuello ENVUELVEN: de borde a borde.
        {tipo: 'dibujo', puntos: [[-1.15, 0.688], [1.15, 0.688], [1.15, 0.787], [-1.15, 0.787]]},
        {tipo: 'dibujo', puntos: [[-1.15, 0.797], [1.15, 0.797], [1.15, 0.985], [-1.15, 0.985]]},
        // La medalla redonda del frente, medida en la rejilla (el calco por
        // color se la comía con el papel de aluminio, del mismo tono).
        {tipo: 'etiqueta', y: [0.205, 0.62], ancho: 1.023, forma: 'ovalo', renglones: []},
        {tipo: 'texto', y: [0.398, 0.448], ancho: 0.427, renglones: [{g: 0.05, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.357, 0.392], ancho: 0.36, renglones: [{g: 0.035, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.333, 0.348], ancho: 0.177, renglones: [{g: 0.015, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.556, 0.572], ancho: 0.502, arco: 0.156, renglones: [{g: 0.016, largo: 1, palabras: [3, 7, 11]}]},
        {tipo: 'texto', y: [0.573, 0.588], ancho: 0.195, renglones: [{g: 0.015, largo: 1, palabras: [6, 4]}]},
        {tipo: 'texto', y: [0.875, 0.895], ancho: 0.754, renglones: [{g: 0.02, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.855, 0.872], ancho: 0.613, renglones: [{g: 0.017, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.828, 0.838], ancho: 0.311, renglones: [{g: 0.01, largo: 1, palabras: [7]}]}
      ],
    },
    two_gingers: {
      name: '2 Gingers', asp: 3.79, yFull: 0.79, pourable: true,
      // La de 2 Gingers (foto de la de 1 L). WEBP con fondo blanco: la
      // mascara va fila por fila, del primer al ultimo pixel que no es
      // fondo. 917 px de alto, desajuste de area 0.61 %. Recta, hombro
      // corto del 58 % al 68 %, cuello largo. yFull .79 medida viendo el
      // liquido, que sube hasta el cuello.
      p: [[0,0.9105], [0.0156,0.9144], [0.0469,0.9823], [0.0781,0.9929], [0.1094,0.9833], [0.1406,0.9803], [0.1719,0.9787], [0.2031,0.9805], [0.2344,0.9798], [0.2656,0.9793], [0.2969,0.9812], [0.3281,0.9836], [0.3594,0.9835], [0.3906,0.9835], [0.4219,0.9835], [0.4531,0.9843], [0.4844,0.9836], [0.5156,0.9882], [0.5469,0.9944], [0.5781,0.9612], [0.6094,0.8618], [0.6406,0.675], [0.6719,0.4727], [0.7031,0.4544], [0.7344,0.4613], [0.7656,0.4456], [0.7969,0.4184], [0.8281,0.374], [0.8594,0.315], [0.8906,0.3319], [0.9219,0.3498], [0.9531,0.3482], [0.9844,0.3377], [1,0.2245]],
      // Las marcas (tanda 4, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la etiqueta oscura vertical y el sello redondo de arriba, con su contorno;
      // la banda de IRISH WHISKEY, un rectángulo (lo es). 2GINGERS va de arriba
      // abajo: un renglón girado 90°. No van: la tira de tres colores de debajo de
      // la banda (letra chica) ni lo de dentro del sello.
      marcas: [
        {tipo: 'dibujo', puntos: [[0.095, 0.1403], [-0.004, 0.1403], [0.025, 0.1463], [-0.004, 0.1512], [-0.053, 0.1534], [-0.086, 0.149], [-0.119, 0.1534], [-0.449, 0.1545], [-0.502, 0.1583], [-0.486, 0.4563], [-0.465, 0.4602], [-0.35, 0.4591], [-0.288, 0.4421], [-0.218, 0.4307], [-0.185, 0.4296], [-0.152, 0.434], [-0.123, 0.4323], [-0.156, 0.4279], [-0.119, 0.423], [-0.091, 0.4258], [-0.086, 0.4307], [0.004, 0.4285], [0.053, 0.4307], [0.074, 0.4345], [0.049, 0.44], [0.136, 0.4449], [0.152, 0.4481], [0.202, 0.4471], [0.235, 0.4569], [0.276, 0.4547], [0.317, 0.4591], [0.424, 0.4591], [0.453, 0.4552], [0.444, 0.1539], [0.185, 0.1534], [0.156, 0.1507], [0.152, 0.1468], [0.103, 0.1512], [0.066, 0.1463]]},
        {tipo: 'dibujo', puntos: [[0.012, 0.4252], [-0.086, 0.4274], [-0.152, 0.4252], [-0.193, 0.4285], [-0.28, 0.441], [-0.329, 0.4607], [-0.329, 0.4662], [-0.305, 0.4683], [-0.296, 0.4749], [-0.222, 0.4902], [-0.177, 0.4951], [-0.078, 0.5005], [0.045, 0.5005], [0.16, 0.494], [0.222, 0.4858], [0.263, 0.4749], [0.263, 0.4596], [0.296, 0.4541], [0.23, 0.4432], [0.247, 0.44], [0.235, 0.4372], [0.21, 0.4383], [0.136, 0.4307]]},
        {tipo: 'etiqueta', y: [0.128, 0.157], ancho: 0.485, x: -0.025, renglones: []},
        {tipo: 'texto', y: [0.269, 0.305], ancho: 1.04, x: -0.02, rot: 90, renglones: [{g: 0.037, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.142, 0.152], ancho: 0.449, renglones: [{g: 0.01, largo: 1, palabras: [5, 7]}]}
      ],
    },
    averna: {
      name: 'Averna', asp: 4.5, yFull: 0.76, pourable: true,
      // La de Averna. JPG con fondo blanco, 554 px de alto, desajuste de
      // area 0.91 %. Alta y delgada, con un pie un poco mas ancho en la base
      // (es de la botella), hombro del 70 % al 77 %. yFull .76 medida viendo
      // el liquido oscuro, debajo de la franja clara bajo la tapa.
      p: [[0,0.5149], [0.0156,0.8284], [0.0469,0.9923], [0.0781,0.9756], [0.1094,0.9264], [0.1406,0.9024], [0.1719,0.9024], [0.2031,0.9115], [0.2344,0.9164], [0.2656,0.9225], [0.2969,0.9268], [0.3281,0.9268], [0.3594,0.9297], [0.3906,0.9378], [0.4219,0.9536], [0.4531,0.9557], [0.4844,0.9598], [0.5156,0.9675], [0.5469,0.9675], [0.5781,0.9708], [0.6094,0.9794], [0.6406,0.9837], [0.6719,0.9887], [0.7031,0.9837], [0.7344,0.7054], [0.7656,0.4679], [0.7969,0.4314], [0.8281,0.4409], [0.8594,0.4371], [0.8906,0.4309], [0.9219,0.4333], [0.9531,0.4261], [0.9844,0.4237], [1,0.3279]],
      // Las marcas (tanda 5, 2026-11-24, medidas sobre la foto con tools/marcas):
      // el rombo dorado con su banda blanca, que ENVUELVE la botella (la banda y los
      // picos llegan al borde; la silueta lo recorta), armado con sus vértices
      // medidos sobre el calco: sus bordes son rectos, y calcado salía dentado por
      // el filo cobrizo contra el vidrio oscuro. La placa gris de abajo, medida en
      // la rejilla (oscuro sobre oscuro). Los renglones: 1868, AMARO, AVERNA,
      // SICILIANO, el LIQUEUR de la placa y el AVERNA de la cápsula dorada del
      // cuello, que también envuelve. No van: la letra chica del rombo, de la placa
      // y de la cápsula, la firma ni la trinacria.
      marcas: [
        // El rombo con su banda blanca, de vértice a vértice (0.292 a 0.622).
        // Sus bordes son rectos y se armó con sus vértices, medidos sobre el
        // calco: calcado, el filo cobrizo se confundía con el vidrio oscuro
        // y salía dentado. La banda y los picos del rombo llegan al borde de
        // la botella (de −0.92 a +0.95, su ancho a esa altura): ENVUELVE, así
        // que sus lados van más allá del borde y la silueta la recorta.
        {tipo: 'dibujo', puntos: [[0.024, 0.622], [0.952, 0.531], [1.15, 0.531], [1.15, 0.388], [0.952, 0.388], [-0.016, 0.292], [-0.923, 0.398], [-1.15, 0.398], [-1.15, 0.527], [-0.843, 0.527]]},
        // La placa gris de abajo, medida en la rejilla: oscuro sobre oscuro,
        // el calco se comía los brillos del vidrio.
        {tipo: 'etiqueta', y: [0.148, 0.219], ancho: 0.759, renglones: []},
        {tipo: 'texto', y: [0.536, 0.553], ancho: 0.204, renglones: [{g: 0.017, largo: 1, palabras: [4]}]},
        {tipo: 'texto', y: [0.485, 0.505], ancho: 0.473, renglones: [{g: 0.02, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.426, 0.478], ancho: 0.921, renglones: [{g: 0.052, largo: 1, palabras: [6]}]},
        {tipo: 'texto', y: [0.401, 0.42], ancho: 0.656, x: 0.032, renglones: [{g: 0.019, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.157, 0.166], ancho: 0.266, x: -0.066, renglones: [{g: 0.009, largo: 1, palabras: [7]}]},
        // La cápsula dorada del cuello, impresa, ENVUELVE (de 0.812 a 0.99),
        // con su AVERNA.
        {tipo: 'dibujo', puntos: [[-1.15, 0.812], [1.15, 0.812], [1.15, 0.99], [-1.15, 0.99]]},
        {tipo: 'texto', y: [0.845, 0.858], ancho: 0.615, x: 0.123, renglones: [{g: 0.013, largo: 1, palabras: [6]}]}
      ],
    },
    baileys: {
      name: 'Baileys', asp: 3.28, yFull: 0.7, pourable: true,
      // La de Baileys (foto de la de 1 L). WEBP con fondo blanco, 1036 px de
      // alto, desajuste de area 0.67-0.70 %. Se abre desde la base hasta un
      // hombro largo y caido, del 52 % al 72 %, cuello largo. Vidrio negro:
      // yFull .70 por el criterio de botanist.
      p: [[0,0.2447], [0.0156,0.6995], [0.0469,0.8752], [0.0781,0.8835], [0.1094,0.8909], [0.1406,0.9007], [0.1719,0.9079], [0.2031,0.9186], [0.2344,0.9255], [0.2656,0.9327], [0.2969,0.9434], [0.3281,0.9508], [0.3594,0.961], [0.3906,0.9686], [0.4219,0.9762], [0.4531,0.987], [0.4844,0.9938], [0.5156,0.9967], [0.5469,0.9601], [0.5781,0.8594], [0.6094,0.7265], [0.6406,0.5863], [0.6719,0.4551], [0.7031,0.3674], [0.7344,0.3312], [0.7656,0.3214], [0.7969,0.3167], [0.8281,0.3228], [0.8594,0.3228], [0.8906,0.3228], [0.9219,0.3196], [0.9531,0.3146], [0.9844,0.3005], [1,0.1688]],
      // Las marcas (Axel, 2026-11-22, tanda 1, estilo A2·7): el monograma, el escudo (la banda en arco ∩ y la punta de abajo ∪, del 35 al 46.4 % en las esquinas), el nombre en arco, la ilustración, "The Original Irish Cream" y lo de abajo.
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'sello', y: 0.61, r: 0.035, renglones: [{g: 0.015, largo: 1.0, palabras: [2]}]},
        {tipo: 'etiqueta', y: [0.35, 0.464], ancho: 0.82, arco: [0.13, -0.15], renglones: []},
        {tipo: 'texto', y: [0.365, 0.465], ancho: 0.9, arco: 0.14, renglones: [{g: 0.055, largo: 0.9, palabras: [7]}]},
        {tipo: 'etiqueta', y: [0.32, 0.4], ancho: 0.7, forma: 'ovalo', renglones: []},
        {tipo: 'texto', y: [0.215, 0.3], ancho: 0.6, renglones: [{g: 0.015, largo: 0.3, palabras: [3]}, {g: 0.022, largo: 0.8, palabras: [8]}, {g: 0.018, largo: 0.75, palabras: [5, 5]}]},
        {tipo: 'texto', y: [0.14, 0.19], ancho: 0.8, renglones: [{g: 0.012, largo: 0.6, palabras: [7, 2, 7]}, {g: 0.012, largo: 0.8, palabras: [7, 3, 3]}]}
      ]
    },
    blade_and_bow: {
      name: 'Blade and Bow', asp: 2.33, yFull: 0.63, base: [0.046, 0.055], pourable: true,
      // La de Blade and Bow. JPG con fondo blanco. La llave cuelga a la
      // derecha (del 63 % al 71 %) y se midio el lado izquierdo, reflejado
      // sobre el eje del cuello. 541 px de alto, desajuste de area 0.96 %.
      // Cuadrada (tratada como redonda, como Red Label), ancha y baja, base
      // biselada, hombro corto del 58 % al 66 %. yFull .63 medida viendo el
      // liquido, que llega al final del hombro: el cuello va vacio.
      p: [[0,0.3966], [0.0156,0.6009], [0.0469,0.7541], [0.0781,0.82], [0.1094,0.8859], [0.1406,0.8889], [0.1719,0.8991], [0.2031,0.9077], [0.2344,0.9138], [0.2656,0.9224], [0.2969,0.9295], [0.3281,0.9371], [0.3594,0.9437], [0.3906,0.9523], [0.4219,0.9604], [0.4531,0.967], [0.4844,0.9758], [0.5156,0.9828], [0.5469,0.9904], [0.5781,0.9706], [0.6094,0.6947], [0.6406,0.4579], [0.6719,0.36], [0.7031,0.3342], [0.7344,0.3222], [0.7656,0.3256], [0.7969,0.3235], [0.8281,0.319], [0.8594,0.3124], [0.8906,0.3256], [0.9219,0.3311], [0.9531,0.3362], [0.9844,0.2996], [1,0.1322]],
      // Las marcas (tanda 5, 2026-11-24, calcadas de la foto con tools/marcas/calcar.py):
      // la medalla azul del frente, calcada, con BLADE en arco (∩) arriba y AND BOW
      // en arco (∪) abajo; la cápsula azul del cuello, que ENVUELVE (la silueta la
      // recorta); y lo impreso en blanco sobre el vidrio abajo: KENTUCKY STRAIGHT,
      // BOURBON WHISKEY, STITZEL-WELLER DISTILLING CO., LOUISVILLE, KENTUCKY. No
      // van: el monograma y el anillo de texto chico del centro de la medalla, la
      // línea de 45.5% / 750 ml (letra chica), la firma de la cápsula, la llave
      // colgada (un objeto, no está impresa) ni el texto en relieve de los cantos.
      marcas: [
        // La medalla azul, calcada.
        {tipo: 'dibujo', puntos: [[0.091, 0.2769], [-0.082, 0.2769], [-0.177, 0.2806], [-0.351, 0.2991], [-0.511, 0.3407], [-0.563, 0.3648], [-0.589, 0.3944], [-0.58, 0.4463], [-0.528, 0.4593], [-0.519, 0.4685], [-0.459, 0.487], [-0.307, 0.5157], [-0.169, 0.5287], [-0.152, 0.5269], [-0.082, 0.5324], [-0.048, 0.5306], [-0.004, 0.5361], [0.056, 0.5306], [0.221, 0.525], [0.359, 0.5083], [0.459, 0.487], [0.537, 0.4556], [0.58, 0.4463], [0.563, 0.437], [0.58, 0.4259], [0.589, 0.3926], [0.554, 0.3611], [0.511, 0.3389], [0.351, 0.2972]]},
        // La cápsula azul del cuello ENVUELVE, de 0.763 a la boca.
        {tipo: 'dibujo', puntos: [[-1.15, 0.763], [1.15, 0.763], [1.15, 0.995], [-1.15, 0.995]]},
        // BLADE en arco por arriba de la medalla y AND BOW por abajo,
        // colocados por la altura de sus puntas; y lo impreso en blanco abajo.
        {tipo: 'texto', y: [0.439, 0.47], ancho: 0.434, arco: 0.223, renglones: [{g: 0.031, largo: 1, palabras: [5]}]},
        {tipo: 'texto', y: [0.34, 0.371], ancho: 0.46, arco: -0.207, renglones: [{g: 0.031, largo: 1, palabras: [3, 3]}]},
        {tipo: 'texto', y: [0.183, 0.193], ancho: 0.452, renglones: [{g: 0.01, largo: 1, palabras: [8, 8]}]},
        {tipo: 'texto', y: [0.163, 0.178], ancho: 0.447, renglones: [{g: 0.015, largo: 1, palabras: [7, 7]}]},
        {tipo: 'texto', y: [0.145, 0.155], ancho: 0.45, renglones: [{g: 0.01, largo: 1, palabras: [14, 10, 2]}]},
        {tipo: 'texto', y: [0.124, 0.141], ancho: 0.45, renglones: [{g: 0.017, largo: 1, palabras: [10, 8]}]}
      ],
    },
    don_julio: {
      name: "Don Julio", asp: 1.73, yFull: 0.66, pourable: true,
      // La de Don Julio Blanco y Reposado de 750 ml (foto del Reposado).
      // JPG con fondo blanco, 554 px de alto, desajuste de area 0.56 %.
      // Primero se midio el Blanco de una foto de 1.75 L y se asumio que el
      // 750 era la misma botella; no lo es: el de 750 tiene la base plana y
      // ancha (1.73) y el de 1.75 L es casi una esfera (1.56). La de 1.75 L
      // sigue en `don_julio_blanco` y BY_SIZE elige entre las dos por el
      // tamano, como con las magnums de vino. El nivel lo tapa la etiqueta
      // del cuello: yFull .66 por el hombro, como la de 1.75 L.
      p: [[0,0.7917], [0.0156,0.8875], [0.0469,0.9807], [0.0781,0.9996], [0.1094,0.9993], [0.1406,0.9938], [0.1719,0.9893], [0.2031,0.9857], [0.2344,0.9804], [0.2656,0.975], [0.2969,0.9697], [0.3281,0.9632], [0.3594,0.9568], [0.3906,0.9531], [0.4219,0.9437], [0.4531,0.9259], [0.4844,0.8945], [0.5156,0.8485], [0.5469,0.7866], [0.5781,0.7072], [0.6094,0.5971], [0.6406,0.4312], [0.6719,0.3142], [0.7031,0.2993], [0.7344,0.3024], [0.7656,0.3031], [0.7969,0.3015], [0.8281,0.3498], [0.8594,0.4232], [0.8906,0.3976], [0.9219,0.4184], [0.9531,0.3925], [0.9844,0.2792], [1,0.1354]],
      marcas: [
        // Las marcas (tanda 9, 2026-12-02), de una foto del Reposado de Axel en
        // la que la silueta calza (1.731). La etiqueta crema se MIDE fila por
        // fila por su color (el calco salía deforme: se comía brillos del vidrio
        // por la derecha, y Axel: "muy mal hechas"): ±0.59, de 0.115 a 0.534,
        // simétrica. Por fuera la rodea el marco ámbar del vidrio, que no es papel.
        {tipo: 'dibujo', puntos: [[0, 0.115], [0.17, 0.12], [0.29, 0.13], [0.37, 0.14], [0.42, 0.15], [0.45, 0.16], [0.48, 0.17], [0.51, 0.18], [0.53, 0.19], [0.55, 0.2], [0.575, 0.215], [0.585, 0.24], [0.588, 0.3], [0.594, 0.39], [0.587, 0.41], [0.57, 0.425], [0.56, 0.44], [0.553, 0.45], [0.53, 0.46], [0.5, 0.47], [0.48, 0.48], [0.45, 0.49], [0.4, 0.5], [0.35, 0.51], [0.28, 0.52], [0.15, 0.53], [0, 0.534], [-0.15, 0.53], [-0.28, 0.52], [-0.35, 0.51], [-0.4, 0.5], [-0.45, 0.49], [-0.48, 0.48], [-0.5, 0.47], [-0.53, 0.46], [-0.553, 0.45], [-0.56, 0.44], [-0.57, 0.425], [-0.587, 0.41], [-0.594, 0.39], [-0.588, 0.3], [-0.585, 0.24], [-0.575, 0.215], [-0.55, 0.2], [-0.53, 0.19], [-0.51, 0.18], [-0.48, 0.17], [-0.45, 0.16], [-0.42, 0.15], [-0.37, 0.14], [-0.29, 0.13], [-0.17, 0.12]]},
        // TEQUILA DON JULIO del vidrio, en arco sobre la etiqueta (relieve, pero
        // GRANDE: es referencia), por la altura de sus puntas.
        {tipo: 'texto', y: [0.474, 0.504], ancho: 0.84, arco: 0.23, renglones: [{g: 0.03, largo: 1, palabras: [7, 3, 5]}]},
        // Lo de dentro, leído en la rejilla ampliada (cada renglón su banda).
        {tipo: 'texto', y: [0.445, 0.465], ancho: 0.05, x: -0.203, renglones: [{g: 0.02, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.445, 0.465], ancho: 0.056, x: 0.219, renglones: [{g: 0.02, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.422, 0.431], ancho: 0.27, x: 0.005, renglones: [{g: 0.009, largo: 1, palabras: [7, 7, 2]}]},
        {tipo: 'texto', y: [0.355, 0.414], ancho: 0.545, renglones: [{g: 0.059, largo: 1, palabras: [3, 5]}]},
        {tipo: 'texto', y: [0.32, 0.34], ancho: 0.132, x: 0.334, renglones: [{g: 0.006, largo: 1, palabras: [4]}, {g: 0.006, largo: 1, palabras: [2, 6]}]},
        {tipo: 'texto', y: [0.275, 0.295], ancho: 0.197, x: 0.399, renglones: [{g: 0.02, largo: 1, palabras: [3, 8, 3, 2]}]},
        {tipo: 'dibujo', puntos: [[-0.219, 0.232], [-0.2293, 0.2469], [-0.2585, 0.2596], [-0.3023, 0.268], [-0.354, 0.271], [-0.4057, 0.268], [-0.4495, 0.2596], [-0.4787, 0.2469], [-0.489, 0.232], [-0.4787, 0.2171], [-0.4495, 0.2044], [-0.4057, 0.196], [-0.354, 0.193], [-0.3023, 0.196], [-0.2585, 0.2044], [-0.2293, 0.2171]]},
        {tipo: 'texto', y: [0.243, 0.256], ancho: 0.194, x: 0.07, renglones: [{g: 0.013, largo: 1, palabras: [7]}]},
        {tipo: 'texto', y: [0.209, 0.235], ancho: 0.315, x: 0.191, renglones: [{g: 0.026, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.178, 0.185], ancho: 0.334, renglones: [{g: 0.007, largo: 1, palabras: [10, 2, 5, 7]}]},
        // La banda de cobre del cuello y el tapón (madera y aro negro).
        {tipo: 'dibujo', puntos: [[-1.15, 0.816], [1.15, 0.816], [1.15, 0.698], [-1.15, 0.698]]},
        {tipo: 'dibujo', puntos: [[-1.15, 1], [1.15, 1], [1.15, 0.837], [-1.15, 0.837]]}
      ],
    },
    buchanans: {
      name: "Buchanan's", asp: 2.04, yFull: 0.66, pourable: true,
      // La de Buchanan's 12 (Deluxe). JPG con fondo blanco, 416 px de alto,
      // desajuste de area 0.64 %. Ancha y de esquinas redondas. Los dos
      // sellos rojos de los costados (del 27 % al 43 %) no son vidrio y
      // dejaban un bulto: en esas filas el borde va en linea recta entre el
      // de debajo y el de encima. Vidrio verde: yFull .66 por el hombro.
      p: [[0,0.4837], [0.0156,0.6735], [0.0469,0.8646], [0.0781,0.9329], [0.1094,0.9657], [0.1406,0.9804], [0.1719,0.9891], [0.2031,0.9936], [0.2344,0.9996], [0.2656,1], [0.2969,0.9996], [0.3281,0.9951], [0.3594,0.991], [0.3906,0.9876], [0.4219,0.9853], [0.4531,0.9853], [0.4844,0.9815], [0.5156,0.9695], [0.5469,0.948], [0.5781,0.911], [0.6094,0.845], [0.6406,0.7025], [0.6719,0.4529], [0.7031,0.3273], [0.7344,0.2998], [0.7656,0.3186], [0.7969,0.3092], [0.8281,0.3088], [0.8594,0.3088], [0.8906,0.3296], [0.9219,0.3164], [0.9531,0.3096], [0.9844,0.306], [1,0.219]],
      // Las marcas (tanda 3, 2026-11-23, medidas sobre la foto con tools/marcas):
      // la cápsula roja del cuello con su sello (hasta donde la tapa empieza a
      // redondearse); BUCHANAN'S y DeLUXE impresos en el vidrio; la etiqueta
      // crema con EST 1884, Blended Scotch Whisky, AGED 12 YEARS y sus cuatro
      // renglones chicos; la banda oscura de debajo. No van: el escudo (un
      // dibujo), la firma, la letra chica de la banda oscura (ilegible), y
      // JAMES BUCHANAN & CO. / SCOTLAND de abajo y las asas de los lados (en
      // relieve).
      marcas: [
        {tipo: 'etiqueta', y: [0.795, 0.98], ancho: 1, renglones: []},
        {tipo: 'sello', y: 0.873, r: 0.022, renglones: []},
        {tipo: 'texto', y: [0.495, 0.528], ancho: 0.65, renglones: [{g: 0.033, largo: 1, palabras: [9]}]},
        {tipo: 'texto', y: [0.443, 0.478], ancho: 0.37, renglones: [{g: 0.035, largo: 1, palabras: [6]}]},
        {tipo: 'etiqueta', y: [0.138, 0.401], ancho: 0.71, renglones: []},
        {tipo: 'texto', y: [0.358, 0.365], ancho: 0.3, renglones: [{g: 0.007, largo: 1, palabras: [3, 4]}]},
        {tipo: 'texto', y: [0.295, 0.321], ancho: 0.61, renglones: [{g: 0.026, largo: 1, palabras: [7, 6, 6]}]},
        {tipo: 'texto', y: [0.247, 0.286], ancho: 0.095, renglones: [{g: 0.039, largo: 1, palabras: [2]}]},
        {tipo: 'texto', y: [0.258, 0.267], ancho: 0.115, renglones: [{g: 0.009, largo: 1, palabras: [4]}], x: -0.24},
        {tipo: 'texto', y: [0.258, 0.267], ancho: 0.125, renglones: [{g: 0.009, largo: 1, palabras: [5]}], x: 0.265},
        {tipo: 'texto', y: [0.218, 0.226], ancho: 0.37, renglones: [{g: 0.008, largo: 1, palabras: [3, 6, 5, 2, 7]}]},
        {tipo: 'texto', y: [0.199, 0.206], ancho: 0.59, renglones: [{g: 0.007, largo: 1, palabras: [2, 3, 7, 7, 3, 1, 7, 9]}]},
        {tipo: 'texto', y: [0.181, 0.188], ancho: 0.44, renglones: [{g: 0.007, largo: 1, palabras: [6, 4, 7, 1, 10]}]},
        {tipo: 'texto', y: [0.163, 0.172], ancho: 0.21, renglones: [{g: 0.009, largo: 1, palabras: [3, 7, 2]}], x: -0.27},
        {tipo: 'etiqueta', y: [0.113, 0.137], ancho: 0.71, renglones: []}
      ]
    },
    campari: {
      name: "Campari", asp: 4.04, yFull: 0.76, pourable: true,
      // La de Campari (foto del litro). WEBP con fondo blanco, 1047 px de
      // alto, desajuste de area 0.92 %. Recta, con un pie un poco mas ancho,
      // hombro del 64 % al 77 %. yFull .76 medida viendo el rojo, debajo de
      // la franja clara bajo la tapa.
      p: [[0,0.3346], [0.0156,0.8652], [0.0469,0.9961], [0.0781,0.9726], [0.1094,0.9653], [0.1406,0.9617], [0.1719,0.9624], [0.2031,0.9654], [0.2344,0.9634], [0.2656,0.9651], [0.2969,0.9643], [0.3281,0.9663], [0.3594,0.9665], [0.3906,0.9663], [0.4219,0.9691], [0.4531,0.9736], [0.4844,0.9767], [0.5156,0.9743], [0.5469,0.9764], [0.5781,0.9798], [0.6094,0.9827], [0.6406,0.9868], [0.6719,0.9415], [0.7031,0.7891], [0.7344,0.5023], [0.7656,0.4068], [0.7969,0.3855], [0.8281,0.3757], [0.8594,0.373], [0.8906,0.3708], [0.9219,0.3763], [0.9531,0.3676], [0.9844,0.3542], [1,0.1236]],
      // Las marcas (Axel, 2026-11-22, tanda 1, estilo A2·7): el nombre en la cápsula, la etiqueta con el nombre y "Milano".
      // Alturas de la foto con que se midio la silueta; de cada renglon,
      // el grueso de sus letras y cuantas letras tiene cada palabra.
      marcas: [
        {tipo: 'texto', y: [0.905, 0.935], ancho: 0.55, renglones: [{g: 0.015, largo: 0.55, palabras: [7]}]},
        {tipo: 'etiqueta', y: [0.4, 0.6], ancho: 1.0, renglones: []},
        {tipo: 'texto', y: [0.485, 0.565], ancho: 0.95, renglones: [{g: 0.065, largo: 0.95, palabras: [7]}]},
        {tipo: 'texto', y: [0.43, 0.455], ancho: 0.45, renglones: [{g: 0.015, largo: 0.45, palabras: [6]}]}
      ]
    },
    captain_morgan: {
      name: "Captain Morgan", asp: 4.06, yFull: 0.74, pourable: true,
      // La de Captain Morgan Spiced. JPG con fondo blanco, 548 px de alto,
      // desajuste de area 0.81 %. Recta y alta, hombro corto del 61 % al
      // 73 %. yFull .74 medida viendo el liquido, debajo del cuello vacio.
      p: [[0,0.4123], [0.0156,0.7745], [0.0469,0.9769], [0.0781,0.9991], [0.1094,0.9839], [0.1406,0.9708], [0.1719,0.9699], [0.2031,0.9704], [0.2344,0.9704], [0.2656,0.9708], [0.2969,0.9704], [0.3281,0.9704], [0.3594,0.9704], [0.3906,0.9704], [0.4219,0.9704], [0.4531,0.9704], [0.4844,0.9704], [0.5156,0.9704], [0.5469,0.9621], [0.5781,0.963], [0.6094,0.98], [0.6406,0.8532], [0.6719,0.6436], [0.7031,0.4654], [0.7344,0.4222], [0.7656,0.4022], [0.7969,0.3922], [0.8281,0.3926], [0.8594,0.3926], [0.8906,0.3983], [0.9219,0.4052], [0.9531,0.4], [0.9844,0.3782], [1,0.2864]],
      // Las marcas (tanda 2, 2026-11-22, medidas sobre la foto con tools/marcas):
      // la banda roja del cuello con el nombre; la etiqueta grande del borde
      // dorado de arriba al borde de abajo, el nombre, ORIGINAL en arco,
      // Spiced Rum, la pincelada dorada (rasgada) con sus tres renglones y
      // PRODUCED BY. El capitán y las espadas no tienen una forma que dibujar
      // sin inventarla: no van, ni lo grabado en el hombro.
      marcas: [
        {tipo: 'etiqueta', y: [0.808, 0.844], ancho: 1, arco: [0.04, 0.03], renglones: []},
        {tipo: 'texto', y: [0.813, 0.838], ancho: 0.9, renglones: [{g: 0.022, largo: 1, palabras: [7, 6]}]},
        {tipo: 'etiqueta', y: [0.127, 0.518], ancho: 1, renglones: []},
        {tipo: 'texto', y: [0.445, 0.497], ancho: 0.96, renglones: [{g: 0.045, largo: 1, palabras: [7, 6]}]},
        {tipo: 'texto', y: [0.279, 0.295], ancho: 0.48, arco: 0.08, renglones: [{g: 0.012, largo: 1, palabras: [8]}]},
        {tipo: 'texto', y: [0.236, 0.272], ancho: 0.9, renglones: [{g: 0.033, largo: 1, palabras: [6, 3]}]},
        {tipo: 'etiqueta', y: [0.17, 0.234], ancho: 0.93, forma: 'roto', renglones: []},
        {tipo: 'texto', y: [0.205, 0.216], ancho: 0.85, renglones: [{g: 0.01, largo: 1, palabras: [6, 1, 6, 6]}]},
        {tipo: 'texto', y: [0.188, 0.197], ancho: 0.88, renglones: [{g: 0.008, largo: 1, palabras: [9, 3, 4, 4, 8]}]},
        {tipo: 'texto', y: [0.175, 0.184], ancho: 0.88, renglones: [{g: 0.008, largo: 1, palabras: [5, 3, 5, 7, 7]}]},
        {tipo: 'texto', y: [0.148, 0.157], ancho: 0.65, renglones: [{g: 0.008, largo: 1, palabras: [8, 2, 7, 6, 3, 3]}]}
      ]
    },
    // El respaldo cuando un artículo todavía no tiene forma asignada.
    // Es la geometría de `vodka`, que es la botella más neutra del
    // catálogo. No aparece en el selector — a
    // nadie se le ofrece elegir "genérica" cuando puede elegir la suya.
    generic: {
      name: 'Generic bottle', asp: 3.555, yFull: 0.754, pourable: true, hidden: true,
      p: null                                   // se copia de vodka más abajo
    },

    // No todo se cuenta por nivel. Una cerveza, una lata o un refresco se
    // cuentan enteros, y enseñarles un deslizador sería pedirle a alguien
    // que estime la fracción de algo que nunca está a medias. La pantalla
    // de conteo mira este campo para enseñar solo los +/−.
    none: {
      name: 'Counted whole · no slider', asp: 3, yFull: 1, pourable: false,
      p: [[0,1],[1,1]]
    }
  };

  PROFILES.generic.p = PROFILES.vodka.p;

  // ── Claves antiguas ─────────────────────────────────────────────────
  //
  // Antes de la tanda de mediciones había siete formas con otros nombres,
  // y hay filas en la base de datos que todavía los llevan. Se traducen
  // aquí en vez de migrarlas: una fila vieja sigue dibujándose bien sin
  // tocar la base de datos, y el día que se reasigne se queda con la
  // clave nueva sola.
  const ALIAS = {
    burgundy:  'wine_burgundy',
    champagne: 'sparkling',
    tequila:   'vodka',          // el usuario pidió que tequila use esta
    liqueur:   'liqueur_slim',
    cylinder:  'apothecary_tall' // el cilindro era la forma de control del
                                 // banco de pruebas, no una botella
  };

  // ── Interpolación entre los puntos del perfil ────────────────────────
  //
  // Spline cúbico MONÓTONO (Fritsch–Carlson). Se eligió ese y no un
  // Catmull-Rom normal por un motivo concreto: un spline corriente se
  // pasa de largo en los cambios bruscos, y en un hombro eso inventaría
  // una panza que la botella no tiene. Monótono garantiza que entre dos
  // puntos la curva no se sale del rango de esos dos puntos: donde el
  // perfil es plano, sale plano; donde baja, solo baja.
  //
  // Y como el dibujo y la integral comparten esta función, la silueta
  // que se ve sigue siendo exactamente la que se calcula.

  // ── Arquetipo o perfil propio ───────────────────────────────────────
  //
  // Todo lo de abajo acepta indistintamente la clave de un arquetipo
  // ('whiskey') o un objeto { asp, yFull, p }. Así el panel de conteo, el
  // selector de siluetas y la integral comparten un solo motor y no puede
  // haber dos geometrías distintas conviviendo.
  function profOf(x) {
    if (x && typeof x === 'object' && Array.isArray(x.p) && x.p.length >= 2) return x;
    if (typeof x === 'string' && ALIAS[x] && PROFILES[ALIAS[x]]) return PROFILES[ALIAS[x]];
    return PROFILES[x] || PROFILES.generic;
  }

  // La clave real detrás de una clave posiblemente antigua. El selector la
  // usa para marcar cuál está puesta cuando la fila trae 'burgundy'.
  function resolveKey(k) {
    if (PROFILES[k]) return k;
    if (ALIAS[k] && PROFILES[ALIAS[k]]) return ALIAS[k];
    return 'generic';
  }

  // ── Forma según el tamaño del envase ────────────────────────────────
  //
  // No hay fórmula. Se midió una magnum de verdad y salió que no es una
  // 750 escalada, así que esto es una TABLA, no un cálculo: solo cambia
  // de perfil cuando existe uno medido para ese formato. Si no existe, se
  // devuelve la forma tal cual, que es lo honesto.
  const BY_SIZE = {
    bordeaux:      [[1500, 'wine_magnum']],
    wine_burgundy: [[1500, 'wine_magnum']],
    // Don Julio: la de 750 y la grande son botellas distintas, así que
    // un Don Julio de 1.5 L o más se dibuja con la redonda.
    //
    // Al revés ya NO: hubo una regla que dibujaba la redonda
    // (`don_julio_blanco`) como la de 750 cuando el producto era de 750,
    // y el selector decía "Current: la redonda" mientras el conteo
    // enseñaba otra botella. Lo que se asigna a mano se respeta (Axel,
    // 2026-11-09).
    don_julio:        [[1500, 'don_julio_blanco']]
  };

  function forSize(key, sizeMl) {
    const k = resolveKey(key);
    const rules = BY_SIZE[k];
    if (!rules || !sizeMl) return k;
    let out = k;
    for (const [min, alt] of rules) if (Number(sizeMl) >= min) out = alt;
    return out;
  }

  // Las tangentes se calculan una vez por perfil y se guardan. Recalcular
  // en cada consulta serían miles de veces por arrastre. Los arquetipos
  // se cachean por clave; los perfiles propios, por objeto, para que el
  // caché se libere solo cuando el perfil deja de usarse.
  const _tangents = {};
  const _tangentsObj = new WeakMap();

  function tangentsFor(key, p) {
    const isObj = (typeof key === 'object' && key !== null);
    if (isObj && _tangentsObj.has(key)) return _tangentsObj.get(key);
    if (!isObj && _tangents[key]) return _tangents[key];
    const n = p.length;
    const d = new Array(n - 1);      // pendientes de cada tramo
    for (let i = 0; i < n - 1; i++) {
      const dy = p[i + 1][0] - p[i][0];
      d[i] = dy === 0 ? 0 : (p[i + 1][1] - p[i][1]) / dy;
    }
    const m = new Array(n);
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      // Un cambio de signo es un pico: la tangente va a cero para que la
      // curva no se pase de largo.
      m[i] = (d[i - 1] * d[i] <= 0) ? 0 : (d[i - 1] + d[i]) / 2;
    }
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i];
      const h = Math.hypot(a, b);
      if (h > 3) { m[i] = (3 / h) * a * d[i]; m[i + 1] = (3 / h) * b * d[i]; }
    }
    if (isObj) _tangentsObj.set(key, m); else _tangents[key] = m;
    return m;
  }

  function radiusAt(key, y) {
    const prof = profOf(key);
    const p = prof.p;
    if (p.length < 3) {
      // Dos puntos son una recta y no hay nada que suavizar.
      if (y <= p[0][0]) return p[0][1];
      if (y >= p[p.length - 1][0]) return p[p.length - 1][1];
      const t = (y - p[0][0]) / (p[1][0] - p[0][0]);
      return p[0][1] + (p[1][1] - p[0][1]) * t;
    }
    if (y <= p[0][0]) return p[0][1];
    if (y >= p[p.length - 1][0]) return p[p.length - 1][1];

    // El caché de tangentes va por CLAVE, y una clave antigua y su clave
    // real apuntan al mismo array de puntos. Se normaliza aquí para no
    // guardar dos copias del mismo cálculo.
    const ck = (typeof key === 'object' && key !== null) ? key : resolveKey(key);
    const m = tangentsFor(ck, p);
    for (let i = 1; i < p.length; i++) {
      if (y <= p[i][0]) {
        const [y0, r0] = p[i - 1], [y1, r1] = p[i];
        const h = y1 - y0;
        if (h === 0) return r1;
        const t = (y - y0) / h;
        const t2 = t * t, t3 = t2 * t;
        return (2*t3 - 3*t2 + 1) * r0
             + (t3 - 2*t2 + t) * h * m[i - 1]
             + (-2*t3 + 3*t2) * r1
             + (t3 - t2) * h * m[i];
      }
    }
    return p[p.length - 1][1];
  }

  // ── El vidrio grueso de la base ──────────────────────────────────────
  //
  // Axel, 2026-12-30, con Eagle Rare: "the bottom part of the bottle is
  // glass, so there's not even liquid on that bottom part… it should start
  // above that line". Y: "there's math behind that… our 30 % full now, it's
  // not going to be the same". Dad's Hat y E.H. Taylor también.
  //
  // `base: [centro, orilla]` en el perfil: la altura donde el vidrio macizo
  // acaba y empieza el licor, en el eje y en la pared. El fondo por dentro
  // es redondeado (en la foto, una sonrisa: Eagle Rare) o abombado (un
  // arco, con el centro más alto que las orillas: Dad's Hat), así que son
  // dos números; entre ellos, una parábola. Se mide en la foto. Sin `base`
  // (casi todas: el vidrio no llega al 3 % del alto, menos que un paso del
  // conteo), el piso es la base misma y todo sale como siempre.
  //
  // El CERO de la botella es ese piso, y de él salen la integral, el
  // arrastre y los tres dibujos (conteo, producto, Home).
  function pisoDe(prof) {
    const b = prof && prof.base;
    if (!Array.isArray(b) || b.length !== 2) return null;
    const c = Number(b[0]), o = Number(b[1]);
    return c > 0 && o > 0 && Math.max(c, o) < prof.yFull ? [c, o] : null;
  }

  // La altura a la que empieza el licor (0 si el fondo es delgado).
  function floorOf(key) {
    const p = pisoDe(profOf(key));
    return p ? Math.min(p[0], p[1]) : 0;
  }

  // Volumen acumulado del fondo hasta y, por Simpson. Se integra r² sin
  // el π porque cualquier constante se cancela al dividir. Con vidrio en
  // la base se empieza en lo más bajo de su piso, y mientras la altura no
  // pasa de lo más alto el licor sólo ocupa el centro (o, en un arco, sólo
  // la orilla): de una parábola, a la altura y le toca la parte
  // (y − bajo) / (alto − bajo) del círculo, en los dos casos.
  function volumeTo(key, y, N) {
    const p = pisoDe(profOf(key)), y0 = floorOf(key), y1 = p ? Math.max(p[0], p[1]) : 0;
    if (y <= y0) return 0;
    N = N || 400;
    const h = (y - y0) / N;
    const area = y1 > y0
      ? (v) => radiusAt(key, v) ** 2 * Math.min(1, (v - y0) / (y1 - y0))
      : (v) => radiusAt(key, v) ** 2;
    let s = 0;
    for (let i = 0; i < N; i++) {
      const a = y0 + i * h, b = a + h, m = (a + b) / 2;
      s += (h / 6) * (area(a) + 4 * area(m) + area(b));
    }
    return s;
  }

  // Fracción de botella para una altura dada. Es lo único que consume la
  // pantalla de conteo: devuelve 0 donde empieza el licor (la base, o encima
  // de su vidrio) y 1 en la línea de lleno.
  function fractionAt(key, y) {
    const prof = profOf(key);
    const full = volumeTo(key, prof.yFull);
    if (!full) return 0;
    return Math.max(0, Math.min(1, volumeTo(key, Math.min(y, prof.yFull)) / full));
  }

  // Camino inverso: dada una fracción, a qué altura hay que poner la
  // línea. Se busca por bisección sobre la misma integral, así el dibujo
  // y el número nunca pueden discrepar.
  function heightFor(key, fraction) {
    const prof = profOf(key);
    const target = Math.max(0, Math.min(1, fraction));
    let lo = floorOf(key), hi = prof.yFull;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (fractionAt(key, mid) < target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  // ── El trazado ───────────────────────────────────────────────────────
  //
  // Vive AQUÍ y no en el panel, para que la silueta que se elige y la que
  // se cuenta salgan de la misma línea de código.
  //
  // Lo que se fija es la ALTURA. El ancho sale de la esbeltez del propio
  // perfil, que es lo que hace que una Crown Royal se vea rechoncha al
  // lado de un Cointreau sin que ninguna de las dos sea más grande. Antes
  // el ancho era `w * 0.30` fijo y todas las botellas salían igual de
  // anchas: la esbeltez medida no llegaba a la pantalla.
  //
  // El clamp es necesario: con la altura fija, una botella de esbeltez
  // 1.77 pide más ancho del que a veces hay. Si no cabe se reduce la
  // altura en vez de recortar los lados, porque una botella recortada por
  // los costados deja de parecer una botella.
  // El encuadre, en un solo sitio. Lo usan el trazado, la línea de lleno
  // y el arrastre del deslizador. Si cada uno lo calculara por su cuenta,
  // bastaría cambiar el `pad` para que el dedo y el dibujo dejaran de
  // coincidir sin que nada diera error.
  function boxFor(x, w, h, pad) {
    pad = pad == null ? 12 : pad;
    const prof = profOf(x);
    const asp = Number(prof.asp) || 3.4;
    let usable = h - pad * 2;
    let maxR = usable / asp / 2;
    const maxAllowed = w / 2 - pad;
    if (maxR > maxAllowed) { maxR = maxAllowed; usable = maxR * 2 * asp; }
    return { maxR, usable, cx: w / 2, base: h - pad - (h - pad * 2 - usable) / 2 };
  }

  function pathFor(x, w, h, pad) {
    const { maxR, usable, cx, base } = boxFor(x, w, h, pad);
    const X = (r) => cx + r * maxR;
    const Y = (y) => base - y * usable;
    const pts = [];
    for (let i = 0; i <= 120; i++) pts.push([i / 120, radiusAt(x, i / 120)]);
    let d = `M ${X(pts[0][1]).toFixed(2)} ${Y(pts[0][0]).toFixed(2)}`;
    for (const [y, r] of pts) d += ` L ${X(r).toFixed(2)} ${Y(y).toFixed(2)}`;
    for (let i = pts.length - 1; i >= 0; i--) {
      d += ` L ${(cx - pts[i][1] * maxR).toFixed(2)} ${Y(pts[i][0]).toFixed(2)}`;
    }
    return d + ' Z';
  }

  // Dónde cae la línea de lleno en la misma caja que `pathFor`. El panel
  // la pintaba por su cuenta con su propia fórmula, y al cambiar el
  // encuadre se habrían separado.
  function yToPx(x, y, w, h, pad) {
    const b = boxFor(x, w, h, pad);
    return b.base - y * b.usable;
  }

  // El licor hasta la altura y, en la misma caja que `pathFor`: de lado a
  // lado (quien dibuja lo recorta con la silueta) y con el fondo de
  // `base`. Sin `base`, el rectángulo de siempre hasta abajo. Los tres
  // dibujos del nivel usan ESTE trazo: con uno propio, el conteo contaría
  // el vidrio y el producto no.
  function liquidFor(x, y, w, h, pad) {
    const f = (n) => n.toFixed(2);
    const Y = (v) => yToPx(x, v, w, h, pad);
    const p = pisoDe(profOf(x));
    if (!p) return 'M0 ' + f(Y(y)) + ' H' + f(w) + ' V' + f(h) + ' H0 Z';
    const [c, o] = p;
    if (y <= Math.min(c, o)) return '';
    const { maxR, cx } = boxFor(x, w, h, pad), R = radiusAt(x, o) * maxR;
    // Un tramo del piso, de s = a hasta s = b (−1 y 1 son las paredes).
    const X = (s) => f(cx + R * s), piso = (s) => f(Y(c + (o - c) * s));
    const tramo = (a, b) => 'L' + X(a) + ' ' + piso(a * a) + ' Q' + X((a + b) / 2) + ' ' + piso(a * b) + ' ' + X(b) + ' ' + piso(b * b);
    if (y >= Math.max(c, o)) return 'M0 ' + f(Y(y)) + ' H' + f(w) + ' V' + f(Y(o)) + ' ' + tramo(1, -1) + ' H0 Z';
    const t = Math.sqrt((y - c) / (o - c));
    // Por debajo de lo más alto: el charco del centro o, en un arco, los
    // dos rincones.
    return o > c ? 'M' + X(-t) + ' ' + f(Y(y)) + ' ' + tramo(t, -t) + ' Z'
      : 'M0 ' + f(Y(y)) + ' ' + tramo(-t, -1) + ' H0 Z M' + f(w) + ' ' + f(Y(y)) + ' ' + tramo(t, 1) + ' H' + f(w) + ' Z';
  }

  // El vidrio de la base (su orilla de arriba y el fondo), para pintarlo
  // claro. Cadena vacía si no lo tiene.
  function baseFor(x, w, h, pad) {
    const p = pisoDe(profOf(x));
    if (!p) return '';
    const f = (n) => n.toFixed(2);
    const [c, o] = p, Y = (v) => f(yToPx(x, v, w, h, pad));
    const { maxR, cx } = boxFor(x, w, h, pad), R = radiusAt(x, o) * maxR;
    return 'M' + f(cx - R) + ' ' + Y(o) + ' Q' + f(cx) + ' ' + Y(2 * c - o) + ' ' + f(cx + R) + ' ' + Y(o);
  }

  // ── El asa ───────────────────────────────────────────────────────────
  //
  // Un adorno que se DIBUJA y no CUENTA: va aparte de `p`, así que ni
  // radiusAt ni el volumen la ven. Nace del cuerpo y vuelve a él —el
  // contorno empieza y acaba en el borde de la silueta— y el hueco queda
  // entre el asa y el cuello. El primer intento la cerraba sin tocar el
  // cuello y salía suelta. Misma caja que `pathFor`, siempre a la
  // derecha. Sin asa, cadena vacía: quien dibuja no tiene que preguntar.
  function asaFor(x, w, h, pad) {
    const prof = profOf(x);
    const A = prof && prof.asa;
    if (!A || !Array.isArray(A.borde) || A.borde.length < 2) return '';
    const { maxR, usable, cx, base } = boxFor(x, w, h, pad);
    const P = ([y, r]) => (cx + r * maxR).toFixed(2) + ' ' + (base - y * usable).toFixed(2);
    const bo = A.borde, it = Array.isArray(A.interior) ? A.interior : [];
    const yT = bo[0][0], yB = bo[bo.length - 1][0];
    let seq = [[yT, radiusAt(x, yT)]].concat(bo, [[yB, radiusAt(x, yB)]]);
    if (it.length >= 2) {
      const hT = it[0][0], hB = it[it.length - 1][0];
      seq = seq.concat([[hB, radiusAt(x, hB)]], it.slice().reverse(), [[hT, radiusAt(x, hT)]]);
    }
    return 'M ' + seq.map(P).join(' L ') + ' Z';
  }

  // ── La silueta de un producto ────────────────────────────────────────
  //
  // La forma que tiene asignada (o la genérica si no tiene, o la que tiene
  // ya no existe), ajustada a su tamaño (forSize: una magnum, el Don Julio
  // de 1.75 L). Una sola regla: la usan el panel de conteo y las botellas
  // de Running out del Home, y si cada uno la escribiera, un día el Home
  // dibujaría una botella y el conteo otra. `ml`, si se pasa, gana sobre
  // el tamaño del producto (el conteo cuenta a veces otro formato).
  function formaDe(row, ml) {
    const k = row && row.bottleShape;
    const clave = (k && PROFILES[resolveKey(k)] && resolveKey(k) !== 'generic') ? resolveKey(k) : 'generic';
    const tam = Number(ml) || Number(row && row.bottleSizeMl) || 750;
    return forSize ? forSize(clave, tam) : clave;
  }

  // ── Las marcas de la botella ─────────────────────────────────────────
  //
  // Axel, 2026-11-21 (lámina A2·7): dónde van las etiquetas, el sello y
  // los renglones de texto, para contar con "llega al nombre" en vez de
  // adivinar un porcentaje. Como el asa, se DIBUJAN y no CUENTAN: viven
  // aparte de `p`, y ni radiusAt ni el volumen las ven.
  //
  // Ninguna palabra real (Axel: "no dejes eso como palabra real"): cada
  // renglón, el nombre incluido, es una barra por palabra, del grueso de
  // sus letras (`g`, de la altura útil) y tan larga como letras tiene. Las
  // etiquetas y el sello, un contorno; el texto suelto, sin contorno. El
  // color y el punteado los pone el CSS (cp-marca / cp-barra), para que
  // el modo claro los alcance. Misma caja que `pathFor`. Sin marcas,
  // cadena vacía.
  // ── Inclinadas, curvas y con su forma (Axel, 2026-11-22) ────────────
  //
  // La tanda 1 salió toda plana y "hay botellas con etiquetas diagonales o
  // textos curvos". Cada marca puede llevar, además:
  //   · `rot`: grados, positivo sube hacia la derecha (la banda de Red
  //     Label, la etiqueta de Aperol). Gira la marca entera, con sus
  //     renglones, sobre su centro.
  //   · `arco`: en un texto, la flecha del arco de sus renglones como
  //     parte de su largo (BAILEYS, BULLEIT; positivo es ∩, negativo ∪).
  //     En una etiqueta, [arriba, abajo]: cuánto se curva cada borde.
  //   · `forma`: 'ovalo' (la ilustración de Baileys) o 'roto' (el papel
  //     rasgado de Buffalo Trace, el borde quemado de Fireball).
  //   · en una etiqueta, `pend`: [arriba, abajo], la inclinación de cada
  //     borde por separado (la de Bulleit; una cuña si son opuestas).
  //   · `x`: corrida del eje, como parte del radio a su altura (el
  //     medallón de Aperol; desde la tanda 2 también un texto o una
  //     etiqueta: TEQUILA / BLANCO de Don Julio, a la derecha del sello).
  //   · en un texto, `circulo`: { x, y, r, de, a }, sus palabras siguen
  //     un arco de círculo (el texto que rodea el mapa de Paddy's).
  //   · `tipo: 'dibujo'`, con `puntos`: el contorno de un dibujo grande
  //     (el venado de Glenfiddich, 2026-11-24), sacado de la foto.
  //   · en una etiqueta con `arco`, sus renglones siguen su línea media
  //     (el texto de las cintas de Chivas).
  // Sin ninguna, lo de antes: rectángulo y renglones rectos.
  function marcasFor(x, w, h, pad) {
    const prof = profOf(x);
    const ms = prof && prof.marcas;
    if (!Array.isArray(ms) || !ms.length) return '';
    const { maxR, usable, cx, base } = boxFor(x, w, h, pad);
    const Y = (y) => base - y * usable;
    const f = (n) => n.toFixed(2);
    let out = '';
    // Los renglones, repartidos a partes iguales en el alto de su marca;
    // cada palabra, en proporción a sus letras, con un hueco de 1.2. Con
    // arco, cada palabra es un trazo que sigue la parábola del renglón
    // (del grueso de sus letras); sin él, la barra de siempre.
    // `curva`: en una etiqueta con `arco`, sus renglones siguen la línea
    // media de la etiqueta (la mitad de sus dos bordes) en vez de su arco
    // propio: el texto de una cinta tiene que ir centrado en ella.
    const renglones = (rs, top, alto, ancho, arco, mcx, curva) => {
      const paso = alto / rs.length;
      rs.forEach((r, i) => {
        const g = r.g * usable;
        const largo = ancho * r.largo;
        const tot = r.palabras.reduce((s, n) => s + n, 0) + (r.palabras.length - 1) * 1.2;
        const yc = top + paso * (i + 0.5);
        const flecha = (arco || 0) * largo;
        const yEn = curva
          ? (xx) => { const t = (xx - mcx) / curva.medio; return yc - curva.flecha * (1 - t * t); }
          : (xx) => { const t = (xx - mcx) / (largo / 2); return yc - flecha * (1 - t * t); };
        let x0 = mcx - largo / 2;
        for (const n of r.palabras) {
          const lw = largo * n / tot;
          if (flecha || curva) {
            const a = x0 + g / 2, b = x0 + Math.max(lw, g) - g / 2;
            let d = '';
            for (let k = 0; k <= 6; k++) { const xx = a + (b - a) * k / 6; d += (k ? ' L' : 'M') + f(xx) + ' ' + f(yEn(xx)); }
            out += '<path class="cp-barra-arco" d="' + d + '" stroke-width="' + f(g) + '"/>';
          } else {
            // Una barra no es más angosta que alta (una palabra corta sale
            // como pastilla), salvo un renglón `justo`: una letra alta y
            // angosta, la F del panel de Frangelico, salía el triple de ancha
            // y se le escapaba al panel. `justo` lleva el ancho medido.
            const bw = r.justo ? lw : Math.max(lw, g);
            out += '<rect class="cp-barra" x="' + f(x0) + '" y="' + f(yc - g / 2) + '" width="' + f(bw) +
                   '" height="' + f(g) + '" rx="' + f(Math.min(g / 2.5, bw / 2)) + '"/>';
          }
          x0 += lw + largo * 1.2 / tot;
        }
      });
    };
    // El contorno de una etiqueta según su forma.
    const contorno = (m, l, top, ancho, alto) => {
      const r = l + ancho, bot = top + alto, ccx = l + ancho / 2;
      // `pend`: [arriba, abajo], la inclinación de cada borde en grados
      // (positivo sube a la derecha), sobre el eje; los lados siguen
      // verticales. Para lo que no es un rectángulo girado: los bordes de
      // la etiqueta de Bulleit suben distinto y la tira oscura de encima
      // es una cuña (su borde de arriba baja a la derecha).
      const [pa, pb] = Array.isArray(m.pend) ? m.pend : [0, 0];
      const ya = (xx) => top - Math.tan(pa * Math.PI / 180) * (xx - ccx);
      const yb = (xx) => bot - Math.tan(pb * Math.PI / 180) * (xx - ccx);
      if (m.forma === 'ovalo') {
        return '<ellipse class="cp-marca" cx="' + f(ccx) + '" cy="' + f(top + alto / 2) + '" rx="' + f(ancho / 2) + '" ry="' + f(alto / 2) + '"/>';
      }
      if (m.forma === 'roto') {
        // Bordes de arriba y abajo en dientes irregulares (siempre los
        // mismos: el dibujo no puede cambiar de un pintado a otro).
        const amp = Math.min(alto * 0.08, ancho * 0.05), n = 9;
        const diente = (k) => [0.2, 0.9, 0.4, 1, 0.1, 0.7, 0.5, 0.95, 0.3, 0.6][k % 10];
        let d = 'M' + f(l) + ' ' + f(ya(l));
        for (let k = 1; k <= n; k++) { const xx = l + ancho * k / n; d += ' L' + f(xx) + ' ' + f(ya(xx) + amp * diente(k)); }
        d += ' L' + f(r) + ' ' + f(yb(r));
        for (let k = n - 1; k >= 0; k--) { const xx = l + ancho * k / n; d += ' L' + f(xx) + ' ' + f(yb(xx) - amp * diente(k + 3)); }
        return '<path class="cp-marca" d="' + d + ' Z"/>';
      }
      const [sa, sb] = Array.isArray(m.arco) ? m.arco : [0, 0];
      if (!sa && !sb && !pa && !pb) {
        return '<rect class="cp-marca" x="' + f(l) + '" y="' + f(top) + '" width="' + f(ancho) + '" height="' + f(alto) + '" rx="3"/>';
      }
      // Bordes curvos y/o inclinados: una cuadrática por borde, con la
      // flecha como parte del ancho (el punto de control va al doble de
      // la flecha, sobre la recta inclinada del borde). Negativa es ∪ (el
      // borde de arriba de la etiqueta de Dewar's).
      return '<path class="cp-marca" d="M' + f(l) + ' ' + f(ya(l)) + ' Q' + f(ccx) + ' ' + f(ya(ccx) - 2 * sa * ancho) + ' ' + f(r) + ' ' + f(ya(r)) +
             ' L' + f(r) + ' ' + f(yb(r)) + ' Q' + f(ccx) + ' ' + f(yb(ccx) - 2 * sb * ancho) + ' ' + f(l) + ' ' + f(yb(l)) + ' Z"/>';
    };
    for (const m of ms) {
      if (m.tipo === 'dibujo') {
        // Un dibujo que domina la botella (el venado de Glenfiddich): su
        // contorno, `puntos` [x, y] con x como parte del radio máximo
        // (desde el eje) e y como altura. Cada vértice se redondea en sus
        // 3 px más cercanos (una curva con el vértice de control), y entre
        // vértices la recta: así no sale en escalones de píxel y una
        // etiqueta recta conserva sus esquinas. Redondear entre los puntos
        // MEDIOS de cada lado (la primera versión) le comía a un rectángulo
        // de cuatro puntos la mitad de cada lado: la etiqueta de Skrewball
        // salía con la parte de arriba en arco.
        const P = (m.puntos || []).map(([px, py]) => [cx + px * maxR, Y(py)]);
        if (P.length < 3) continue;
        const R = 3;
        const hacia = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(R, l / 2) / l; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
        const n = P.length;
        const ent = P.map((q, i) => hacia(q, P[(i - 1 + n) % n])), sal = P.map((q, i) => hacia(q, P[(i + 1) % n]));
        let d = 'M' + f(sal[0][0]) + ' ' + f(sal[0][1]);
        for (let i = 1; i <= n; i++) {
          const q = P[i % n], e = ent[i % n], s2 = sal[i % n];
          d += ' L' + f(e[0]) + ' ' + f(e[1]) + ' Q' + f(q[0]) + ' ' + f(q[1]) + ' ' + f(s2[0]) + ' ' + f(s2[1]);
        }
        out += '<path class="cp-marca cp-dibujo" d="' + d + ' Z"/>';
        continue;
      }
      if (m.tipo === 'sello') {
        // `x`: corrido del eje, como parte del radio de la botella a su
        // altura (el medallón de Aperol va a la derecha; positivo es
        // derecha). Sin él, al centro.
        const rr = m.r * usable, cy = Y(m.y);
        const sx = cx + (Number(m.x) || 0) * radiusAt(x, m.y) * maxR;
        out += '<circle class="cp-marca" cx="' + f(sx) + '" cy="' + f(cy) + '" r="' + f(rr) + '"/>';
        // Las iniciales: una barra corta en el centro.
        for (const r of m.renglones || []) {
          const g = r.g * usable;
          out += '<rect class="cp-barra" x="' + f(sx - rr / 2) + '" y="' + f(cy - g / 2) + '" width="' + f(rr) +
                 '" height="' + f(g) + '" rx="' + f(g / 2.5) + '"/>';
        }
        continue;
      }
      if (m.tipo === 'texto' && m.circulo) {
        // Un texto que da la vuelta a un círculo (tanda 12: OLD IRISH
        // WHISKEY y CORK DISTILLERIES CO. rodean el mapa de Paddy's). Con
        // una inclinación por palabra, cada una seguía recta y no la curva
        // (Axel: "no seguía la orientación como en la etiqueta real").
        // `circulo`: { x, y, r, de, a }: el centro (x como parte del radio
        // máximo, como en un dibujo; y, la altura), el radio como parte del
        // radio máximo y de qué ángulo a qué ángulo va la línea media de
        // sus letras (grados, 0 a la derecha y 90 arriba; de `de` a `a` en
        // el sentido de lectura). La foto y el dibujo tienen la misma
        // proporción, así que el círculo de la foto es un círculo aquí.
        // `y` y `ancho` sólo dicen dónde cae; no se usan para dibujar.
        const C = m.circulo, ccx = cx + C.x * maxR, ccy = Y(C.y), rr = C.r * maxR;
        const span = C.a - C.de;
        for (const r of m.renglones || []) {
          const g = r.g * usable;
          const tot = r.palabras.reduce((s, n) => s + n, 0) + (r.palabras.length - 1) * 1.2;
          let t0 = C.de;
          for (const n of r.palabras) {
            const dw = span * n / tot;
            // A medio grueso de cada punta, como las palabras en arco: el
            // trazo redondo las alarga eso.
            const borde = Math.min(Math.abs(dw) / 2, (g / 2) / rr * 180 / Math.PI) * Math.sign(dw);
            const ta = t0 + borde, tb = t0 + dw - borde;
            let d = '';
            for (let k = 0; k <= 8; k++) {
              const t = (ta + (tb - ta) * k / 8) * Math.PI / 180;
              d += (k ? ' L' : 'M') + f(ccx + rr * Math.cos(t)) + ' ' + f(ccy - rr * Math.sin(t));
            }
            out += '<path class="cp-barra-arco" d="' + d + '" stroke-width="' + f(g) + '"/>';
            t0 += dw + span * 1.2 / tot;
          }
        }
        continue;
      }
      const [y0, y1] = m.y;
      const ancho = Math.min(radiusAt(x, y0), radiusAt(x, y1)) * 2 * maxR * m.ancho;
      const top = Y(y1), alto = Y(y0) - top;
      const rot = Number(m.rot) || 0;
      // `x`, como en el sello: corrida del eje, como parte del radio de la
      // botella a media altura de la marca (tanda 2: TEQUILA / BLANCO de
      // Don Julio van a la derecha de su sello; en el eje lo tapaban).
      const mcx = cx + (Number(m.x) || 0) * radiusAt(x, (y0 + y1) / 2) * maxR;
      if (rot) out += '<g transform="rotate(' + f(-rot) + ' ' + f(mcx) + ' ' + f(top + alto / 2) + ')">';
      if (m.tipo !== 'texto') out += contorno(m, mcx - ancho / 2, top, ancho, alto);
      if (Array.isArray(m.renglones) && m.renglones.length) {
        const [sa, sb] = m.tipo !== 'texto' && Array.isArray(m.arco) ? m.arco : [0, 0];
        renglones(m.renglones, top, alto, ancho, m.tipo === 'texto' && typeof m.arco === 'number' ? m.arco : 0, mcx,
          sa || sb ? { flecha: (sa + sb) / 2 * ancho, medio: ancho / 2 } : null);
      }
      if (rot) out += '</g>';
    }
    return out;
  }

  // Un perfil que no venga de este archivo entra al cálculo igual, así que
  // se valida antes de creérselo. Un perfil mal formado no da error: da un
  // número plausible y equivocado.
  function isValidProfile(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.p)) return false;
    if (o.p.length < 4 || o.p.length > 120) return false;
    const yf = Number(o.yFull);
    if (!(yf > 0.4 && yf < 0.97)) return false;
    // El vidrio de la base, si lo trae: [centro, orilla], abajo del todo.
    if (o.base != null) {
      if (!pisoDe({ base: o.base, yFull: yf }) || Math.max(...o.base) > 0.25) return false;
    }
    let lastY = -1;
    for (const q of o.p) {
      if (!Array.isArray(q) || q.length !== 2) return false;
      const [y, r] = q.map(Number);
      if (!isFinite(y) || !isFinite(r)) return false;
      if (y < 0 || y > 1 || r <= 0 || r > 1) return false;
      if (y < lastY) return false;          // los puntos van de base a boca
      lastY = y;
    }
    if (Number(o.p[0][0]) !== 0) return false;
    if (Number(o.p[o.p.length - 1][0]) !== 1) return false;
    if (!o.p.some(q => Number(q[1]) >= 0.98)) return false;   // algo tiene que ser el ancho máximo
    return true;
  }

  function keys() { return Object.keys(PROFILES); }

  // Las que se le ofrecen a una persona: todas menos la genérica, que es
  // un respaldo y no una elección.
  function pickable() {
    return Object.keys(PROFILES).filter(k => !PROFILES[k].hidden);
  }

  function get(key) { return PROFILES[resolveKey(key)] || null; }

  window.BarStockBottleProfiles = {
    PROFILES, ALIAS, keys, pickable, get, profOf, resolveKey, forSize,
    pathFor, asaFor, marcasFor, formaDe, yToPx, boxFor, isValidProfile,
    liquidFor, baseFor, floorOf, radiusAt, volumeTo, fractionAt, heightFor
  };
})();
