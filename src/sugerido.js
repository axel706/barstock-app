(() => {
  if (window.BarStockSugerido) return;

  // ── El número sugerido, entero, y si lo que se pide lo sigue ────────
  //
  // Un solo sitio para las dos preguntas (Axel, 2026-12-26: "está todo
  // mezclado, que en algunas pantallas muestra una cosa, en otras otro").
  // Aquí no se calcula nada nuevo: se SUMA lo que ya calculan
  // sugerencia.js, eventos-pedido.js, ritmo.js y tendencias.js, para que
  // quien enseñe la sugerencia diga el mismo total con las mismas partes.
  // Hoy lo usa la línea de la orden (mobile-orders, teléfono y
  // escritorio); cuando otra pantalla la enseñe, que pregunte aquí.
  const num = (x) => Number(x) || 0;

  // sg: lo de sugerencia.para(). p: { eventos, fiestas, colchon, sube },
  // botellas de más de cada cosa. → { total, base, eventos, … }
  function total(sg, p) {
    const o = p || {};
    const x = { base: num(sg && sg.pedir), eventos: num(o.eventos), fiestas: num(o.fiestas), colchon: num(o.colchon), sube: num(o.sube) };
    x.total = x.base + x.eventos + x.fiestas + x.colchon + x.sube;
    return x;
  }

  // "La aplicación me está sugiriendo 10, yo pedí 11 o 12, creo que debe
  // contarlo como que estoy pidiendo lo sugerido. Si pido 15, ya debería
  // decirme: te estás excediendo." Antes sólo valía el número exacto: con
  // 11 volvía a salir "Use 10", como si estuviera mal.
  //   'falta'  menos de lo sugerido
  //   'bien'   lo sugerido o algo más
  //   'mucho'  la mitad más o por encima (15 si sugiere 10), y al menos 3
  //            botellas de más: con sugerencias chicas, pedir 3 en vez de 2
  //            ya es la mitad más y no es pasarse.
  // Sólo informa: ni bloquea ni cambia la cantidad.
  const DE_MAS = 0.5, DE_MAS_MIN = 3;
  function juzgar(pide, sugiere) {
    const s = Math.max(0, num(sugiere)), mas = num(pide) - s;
    if (mas < -1e-6) return 'falta';
    return mas >= DE_MAS_MIN - 1e-6 && mas >= s * DE_MAS - 1e-6 ? 'mucho' : 'bien';
  }

  window.BarStockSugerido = { total, juzgar };
})();
