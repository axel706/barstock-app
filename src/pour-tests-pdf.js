(() => {
  if (window.BarStockPourTestsPdf) return;

  // ── El PDF de todas las pruebas de pour (Counts › Export) ───────────
  //
  // Axel, 2026-12-28: "necesito poder exportar un archivo pdf sobre las
  // pruebas, tipo qué decía la receta original, con cuánto estábamos
  // cortos, a qué se cambió para probar y el resultado de esa prueba,
  // fechas también […] para todas las pruebas, incluso las que no tienen
  // resultado aún". Va en el menú de Export que ya había (opción 1) y sale
  // con la cabecera de los demás PDF (pdf-cabecera.js).
  //
  // La primera muestra, con tablas, la devolvió: "se siente como un excel
  // impreso con algo de formato". Eligió la mezcla de dos láminas: cada
  // producto es un BLOQUE con su barra oscura; cada prueba se cuenta en
  // tres pasos (el conteo, el cambio, el siguiente conteo), con sus
  // fechas; y el bloque entero lleva el color del resultado, o la orilla
  // punteada si todavía no lo hay.
  //
  // De dónde sale cada cosa:
  //   · las pruebas, de recipe_tries (pour-tries.leerPruebas): TODAS las
  //     del restaurante, abiertas y decididas;
  //   · el resultado de una abierta no está guardado: la tarjeta lo saca
  //     al pintarse (cicloQueJuzga y veredicto) y aquí se usan LAS MISMAS
  //     funciones, o el papel y la pantalla dirían cosas distintas. El de
  //     una decidida es el que se guardó al decidir;
  //   · las fechas de los conteos, de sus ciclos (count-report.lista);
  //   · los demás ingredientes son los de HOY: la prueba sólo guarda la
  //     línea que cambió. El pie de cada página lo dice.
  // Sólo lee: nada escribe en la base.

  const PT = () => window.BarStockPourTries;
  const CR = () => window.BarStockCountReport;
  const TR = () => window.BarStockToastRecipes;
  const TZ = 'America/New_York';
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const n1 = (v) => { const x = Math.round(Math.abs(num(v)) * 10) / 10; return Number.isInteger(x) ? String(x) : x.toFixed(1); };
  const oz = (v) => Math.round(num(v) * 100) / 100 + ' oz';
  const dia = (iso, conAno) => {
    const d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return '';
    const p = (o) => d.toLocaleDateString('en-US', Object.assign({ timeZone: TZ }, o));
    return p({ weekday: 'short' }) + ' ' + p({ month: 'short', day: 'numeric' }) + (conAno ? ', ' + p({ year: 'numeric' }) : '');
  };
  const diaHora = (iso) => (dia(iso) ? dia(iso) + ', ' + new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ }) : '');
  const locacion = () => String((window.BARSTOCK_CONFIG || {}).LOCATION_NAME || '');
  // La letra del PDF sólo dibuja lo de Windows-1252 (count-export.pdfTxt,
  // la misma limpieza). toLocaleTimeString mete además un espacio
  // estrecho (U+202F) antes de AM/PM, que pdfTxt se comería entero.
  const txt = (s) => window.BarStockCountExport.pdfTxt(String(s == null ? '' : s).replace(/[\u202f\u00a0\u2009]/g, ' '));

  // Un ingrediente como se lee en papel: el inventario guarda algunos en
  // mayúsculas o con espacios de más ("St  Elder  Natural").
  function ingrediente(l) {
    let s = String(l.producto || l.etiqueta || '').replace(/\s+/g, ' ').trim();
    if (s && s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
    return s;
  }

  // ── Lo que dice cada prueba ─────────────────────────────────────────
  const DECIDIDA = { kept: 'Kept', stepped: 'Took a next step', undone: 'Went back', overpour: 'Overpour or waste' };

  // Una prueba, con lo que la tarjeta enseña y sus fechas. base: la de
  // count-report.lista() (ciclos y filas); recetas: las de hoy.
  function leerPrueba(p, base, recetas) {
    const P = PT(), ciclos = (base && base.ciclos) || [], filas = (base && base.filas) || [];
    const conteo = (c, v) => {
      const r = c && P.rangoDe ? P.rangoDe(c) : null;
      return { fecha: c ? dia(c.cycle_end) : '', semana: r ? r.corto : '', dif: num(v), fin: c ? String(c.cycle_end) : '' };
    };
    let res = null, despues = null;
    if (p.status === 'trying') {
      const c = P.cicloQueJuzga(p, ciclos);
      const f = c ? filas.find(x => x.cycle_id === c.id && x.item_name === p.item_name) : null;
      if (f) { res = P.veredicto(p, f); despues = conteo(c, f.difference); }
    } else if (p.verdict) {
      res = p.verdict; despues = conteo(ciclos.find(c => c.id === p.judged_cycle_id), p.gap_after);
    }
    const cs = Array.isArray(p.changes) ? p.changes : [];
    const cambios = cs.map(c => {
      let resto = '';
      if (c.kind === 'line') {
        const R = (recetas || []).find(r => (r.lineas || []).some(l => String(l.id) === String(c.id)));
        const otros = R ? R.lineas.filter(l => !cs.some(x => x.kind === 'line' && String(x.id) === String(l.id))) : [];
        // Uno que sólo va según lo que pida el cliente lo dice, con las
        // palabras de Recipes (toast-recipes.condicion): el Baileys del
        // Espresso Martini va "only with Creamy".
        const cuando = (l) => (TR() && TR().condicion ? TR().condicion(l) : '');
        resto = otros.map(l => (ingrediente(l) ? ingrediente(l) + ' ' + oz(l.oz) + (cuando(l) ? ' (' + cuando(l) + ')' : '') : '')).filter(Boolean);
      }
      return { receta: c.recipe || '', copa: c.kind === 'glass', antes: num(c.before), despues: num(c.after), resto: resto || [] };
    });
    return {
      id: p.id, item: p.item_name, empezada: String(p.started_at || ''), inicio: diaHora(p.started_at), cambios, res,
      antes: conteo(ciclos.find(c => c.id === p.cycle_id), p.gap_before), despues,
      // Deshecha antes de que ningún conteo la juzgara: ni resultado ni
      // espera, y decir "next count" sería mentira.
      cortada: !res && p.status !== 'trying',
      decision: p.status === 'trying' ? (res ? 'Not decided yet' : '') : (DECIDIDA[p.status] || '')
    };
  }

  // Por producto, sus pruebas de la más nueva a la más vieja. Primero los
  // que ya tienen algo que decir (lo último que se supo, arriba) y luego
  // los que esperan, el que lleva más tiempo esperando primero.
  function agrupar(pruebas) {
    const m = new Map();
    for (const p of pruebas) { if (!m.has(p.item)) m.set(p.item, []); m.get(p.item).push(p); }
    const gs = [...m].map(([item, ps]) => ({ item, pruebas: ps.sort((a, b) => b.empezada.localeCompare(a.empezada)) }));
    const espera = (g) => !g.pruebas[0].res && !g.pruebas[0].cortada;
    const cuando = (g) => (g.pruebas[0].despues && g.pruebas[0].despues.fin) || '';
    return gs.sort((a, b) => (espera(a) - espera(b))
      || (espera(a) ? a.pruebas[0].empezada.localeCompare(b.pruebas[0].empezada)
        : cuando(b).localeCompare(cuando(a)) || b.pruebas[0].empezada.localeCompare(a.pruebas[0].empezada)));
  }

  async function leer(base) {
    if (!PT() || !CR()) throw new Error('A piece of the app did not load. Reload the app and try again.');
    // Las recetas ya leídas valen (quien cambia una las vuelve a leer);
    // cargar() otra vez dejaría la pantalla de recetas en "Loading".
    const lista = () => { const d = TR() && TR().datos ? TR().datos() : null; return d ? d.estado : ''; };
    const [ps, b] = await Promise.all([PT().leerPruebas(), base || CR().lista(),
      TR() && TR().cargar && lista() !== 'listo' ? TR().cargar() : null]);
    if (PT().sinTabla && PT().sinTabla()) throw new Error('Could not read the pour tests. Check the connection and try again.');
    // Sin las recetas el PDF saldría sin los demás ingredientes y sin
    // decirlo: mejor que no salga.
    if ((ps || []).length && lista() !== 'listo') throw new Error('Could not read the recipes. Check the connection and try again.');
    const recetas = TR() && TR().recetas ? TR().recetas() : [];
    return agrupar((ps || []).map(p => leerPrueba(p, b, recetas)));
  }

  // ── El dibujo ───────────────────────────────────────────────────────
  const TINTA = [15, 23, 42], GRIS = [71, 85, 105], GRIS2 = [100, 116, 139], CLARO = [148, 163, 184], AMBAR = [180, 83, 9], BLANCO = [255, 255, 255];
  // t: como lo dice la app (pour-tries.VEREDICTO); n: en la cuenta de
  // arriba; c: el color; f: el fondo del bloque; p: el de su pastilla.
  const RES = {
    worked: { t: 'Worked', n: 'worked', c: [21, 128, 61], f: [233, 250, 240], p: [220, 252, 231] },
    better: { t: 'Better, not there', n: 'better', c: [3, 105, 161], f: [235, 246, 254], p: [224, 242, 254] },
    same: { t: 'Didn\'t help', n: 'didn\'t help', c: [161, 98, 7], f: [254, 249, 231], p: [254, 243, 199] },
    past: { t: 'Went past', n: 'went past', c: [185, 28, 28], f: [254, 238, 238], p: [254, 226, 226] },
    espera: { t: '', n: 'waiting', c: CLARO, f: [246, 248, 251], p: [241, 245, 249] },
    cortada: { t: 'Undone', n: 'undone', c: CLARO, f: [246, 248, 251], p: [241, 245, 249] }
  };
  const claseDe = (p) => p.res || (p.cortada ? 'cortada' : 'espera');
  const lado = (v) => { const x = Math.round(num(v) * 10) / 10; return (Math.abs(x) === 1 ? 'bottle' : 'bottles') + (x < 0 ? ' short' : x > 0 ? ' over' : ' off'); };

  function pdf(grupos, hoy) {
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('The PDF library did not load. Reload the app and try again.');
    if (!window.BarStockPdfCabecera || !window.BarStockCountExport) throw new Error('A piece of the app did not load. Reload the app and try again.');
    if (!grupos || !grupos.length) throw new Error('There are no pour tests yet.');
    const ahora = hoy || new Date().toISOString();
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter' });
    const M = 40, W = doc.internal.pageSize.getWidth() - M * 2, altoPag = doc.internal.pageSize.getHeight(), FIN = altoPag - 44;
    // Las columnas: el conteo, el cambio (la tarjeta blanca) y el siguiente.
    const X1 = M + 16, X2 = M + 126, C2 = 268, X3 = X2 + C2 + 18, DENTRO = 12, AW = C2 - DENTRO * 2, BARRA = 32;

    const letra = (tam, estilo) => { doc.setFont('helvetica', estilo || 'normal'); doc.setFontSize(tam); };
    const ancho = (s, tam, estilo) => { letra(tam, estilo); return doc.getTextWidth(txt(s)); };
    const t = (s, x, y, tam, estilo, color, al) => { if (!s) return; letra(tam, estilo); doc.setTextColor.apply(doc, color || TINTA); doc.text(txt(s), x, y, { align: al || 'left' }); };
    const caja = (x, y, w, h, r, color) => { doc.setFillColor.apply(doc, color); doc.roundedRect(x, y, w, h, r, r, 'F'); };
    const raya = (x1, y1, x2, y2, color, g, punteada) => {
      doc.setDrawColor.apply(doc, color); doc.setLineWidth(g); doc.setLineDashPattern(punteada ? [3, 3] : [], 0);
      doc.line(x1, y1, x2, y2); doc.setLineDashPattern([], 0);
    };
    // Lo que no cabe en un renglón, cortado con puntos: un nombre largo no
    // puede montarse sobre las onzas de al lado.
    const corta = (s, w, tam, estilo) => {
      let r = txt(s);
      if (ancho(r, tam, estilo) <= w) return r;
      while (r.length > 1 && ancho(r + '...', tam, estilo) > w) r = r.slice(0, -1);
      return r.trimEnd() + '...';
    };
    // Los ingredientes en renglones, sin partir "0.75 oz" de su botella.
    const renglones = (c) => {
      if (c.copa) return ['by the glass'];
      if (!c.resto.length) return [];
      const L = []; let l = 'with ';
      c.resto.forEach((x, i) => {
        const y = x + (i < c.resto.length - 1 ? ', ' : '');
        if (l && l !== 'with ' && ancho(l + y.trimEnd(), 9) > AW) { L.push(l.trimEnd()); l = y; } else l += y;
      });
      L.push(l.trimEnd());
      return L.map(x => corta(x, AW, 9));
    };
    const altoCambios = (p) => p.cambios.reduce((s, c) => s + 21 + renglones(c).length * 11, 0) + 5;
    const altoDe = (p) => 36 + Math.max(altoCambios(p) + 4, p.res ? 95 : 68) + 11;
    // Una prueba de un licor que va en muchas recetas puede pasar de una
    // hoja: se dibuja en trozos, cada uno con los tres pasos otra vez.
    const HUECO = FIN - M - BARRA;
    const trozos = (p) => {
      if (altoDe(p) <= HUECO) return [p];
      const L = [];
      for (const c of p.cambios) {
        const u = L[L.length - 1];
        if (u && altoDe(Object.assign({}, p, { cambios: u.concat([c]) })) <= HUECO) u.push(c); else L.push([c]);
      }
      return L.map((cambios, i) => Object.assign({}, p, { cambios, parte: i }));
    };

    const barra = (nombre, sub, y) => {
      caja(M, y, W, BARRA, 12, TINTA);
      doc.setFillColor.apply(doc, TINTA); doc.rect(M, y + 14, W, BARRA - 14, 'F');
      const ws = sub ? ancho(sub, 9.5) + 16 : 0;
      t(corta(nombre, W - 32 - ws, 14, 'bold'), M + 16, y + 21, 14, 'bold', BLANCO);
      if (sub) t(sub, M + W - 16, y + 20.5, 9.5, 'normal', [186, 230, 253], 'right');
    };
    const onzas = (c, xDer, y) => {
      const b = oz(c.despues), a = oz(c.antes), wb = ancho(b, 13.5, 'bold'), x = xDer - wb - 24, m = y - 4.5;
      t(b, xDer - wb, y, 13.5, 'bold');
      // La flecha, dibujada: la letra del PDF no la tiene.
      raya(x, m, x + 14, m, CLARO, 1.2);
      doc.setFillColor.apply(doc, CLARO); doc.triangle(x + 12, m - 3.2, x + 12, m + 3.2, x + 17, m, 'F');
      const wa = ancho(a, 11.5);
      t(a, x - 6 - wa, y, 11.5, 'normal', GRIS2);
      return x - 6 - wa;
    };

    // Una prueba, desde z (bajo la barra o bajo la prueba de antes).
    const prueba = (p, z) => {
      const R = RES[claseDe(p)], abierta = !p.res;
      const ly = z + 18;
      raya(X1 + 9, ly, X2, ly, R.c, 1.6);
      raya(X2 + 9, ly, X3, ly, R.c, 1.6, abierta);
      const paso = (x, n, titulo, sub, vacio, color) => {
        caja(x - 2, ly - 13, Math.max(ancho(titulo, 10, 'bold'), ancho(sub, 9)) + 27, 27, 0, R.f);
        if (vacio) { doc.setDrawColor.apply(doc, CLARO); doc.setLineWidth(1.2); doc.setFillColor.apply(doc, BLANCO); doc.circle(x + 8, ly, 8.5, 'FD'); }
        else { doc.setFillColor.apply(doc, color || TINTA); doc.circle(x + 8, ly, 8.5, 'F'); }
        t(String(n), x + 8, ly + 3.5, 10, 'bold', vacio ? GRIS : BLANCO, 'center');
        t(titulo, x + 21, ly - 1.5, 10, 'bold');
        if (sub) t(sub, x + 21, ly + 9.5, 9, 'normal', GRIS);
      };
      paso(X1, 1, 'The count', p.antes.fecha);
      paso(X2, 2, p.parte ? 'The change, continued' : 'The change', p.inicio);
      paso(X3, 3, p.res ? 'The next count' : 'Next count', p.res ? p.despues.fecha : p.cortada ? 'not reached' : 'not yet', abierta, R.c);

      const ny = z + 36;
      const cifra = (x, c, color) => {
        t(n1(c.dif), x, ny + 27, 33, 'bold', color);
        t(lado(c.dif), x, ny + 41, 10.5, 'bold', color);
        if (c.semana) t('week of ' + c.semana, x, ny + 53, 9, 'normal', GRIS);
      };
      cifra(X1, p.antes, AMBAR);
      if (p.res) {
        cifra(X3, p.despues, R.c);
        caja(X3, ny + 60, ancho(R.t, 10, 'bold') + 18, 18, 9, R.c);
        t(R.t, X3 + 9, ny + 72.5, 10, 'bold', BLANCO);
        t(p.decision, X3, ny + 90, 9, 'normal', GRIS);
      } else {
        t(p.cortada ? 'Undone' : 'No result yet', X3, ny + 20, 12, 'bold', GRIS);
        t(p.cortada ? 'Before the' : 'Waiting for', X3, ny + 36, 9.5, 'normal', GRIS);
        t(p.cortada ? 'next count' : 'the next count', X3, ny + 48, 9.5, 'normal', GRIS);
      }

      caja(X2, ny, C2, altoCambios(p), 9, BLANCO);
      let cy = ny + 19;
      p.cambios.forEach((c, i) => {
        if (i) raya(X2 + DENTRO, cy - 15.5, X2 + C2 - DENTRO, cy - 15.5, [226, 232, 240], .7);
        const x = onzas(c, X2 + C2 - DENTRO, cy);
        t(corta(c.receta, x - X2 - DENTRO - 6, 10.5, 'bold'), X2 + DENTRO, cy - .5, 10.5, 'bold');
        const L = renglones(c);
        L.forEach((l, j) => t(l, X2 + DENTRO, cy + 11.5 + j * 11, 9, 'normal', GRIS));
        cy += 21 + L.length * 11;
      });
    };

    // La cabecera, el título y la cuenta de todas.
    let y = window.BarStockPdfCabecera.dibujar(doc, { location: locacion(), titulo: 'POUR TESTS', pastilla: txt(dia(ahora, true)), margin: M, y: M + 10 }) + 2;
    t('Pour tests', M, y + 4, 20, 'bold');
    const cuenta = {};
    grupos.forEach(g => g.pruebas.forEach(p => { const k = claseDe(p); cuenta[k] = (cuenta[k] || 0) + 1; }));
    let xp = M + W;
    ['cortada', 'espera', 'past', 'same', 'better', 'worked'].forEach(k => {
      if (!cuenta[k]) return;
      const s = cuenta[k] + ' ' + RES[k].n, w = ancho(s, 9, 'bold') + 18;
      xp -= w; caja(xp, y - 10, w, 19, 9.5, RES[k].p);
      t(s, xp + 9, y + 3, 9, 'bold', k === 'espera' || k === 'cortada' ? GRIS : RES[k].c);
      xp -= 6;
    });
    y += 24;

    // Un producto no se parte entre dos hojas: si no cabe, empieza en la
    // siguiente. Sólo el que tiene más pruebas que una hoja sigue en la
    // otra, entre prueba y prueba, con su barra otra vez.
    for (const g of grupos) {
      const ps = g.pruebas.reduce((l, p) => l.concat(trozos(p)), []);
      const alto = BARRA + ps.reduce((s, p) => s + altoDe(p) + 6, -6);
      // El que no cabe ni en una hoja entera empieza donde esté, si su
      // primera prueba cabe ahí: saltar dejaría una hoja casi en blanco.
      const entera = alto <= FIN - M;
      if (y > M && y + (entera ? alto : BARRA + altoDe(ps[0])) > FIN) { doc.addPage(); y = M; }
      const sub = g.pruebas.length > 1 ? g.pruebas.length + ' tests, newest first' : '';
      let z = y + BARRA, yBarra = y, sigue = false;
      for (const p of ps) {
        const a = altoDe(p), R = RES[claseDe(p)];
        if (yBarra < 0 && z + a > FIN) { doc.addPage(); yBarra = M; z = M + BARRA; sigue = true; }
        const by = yBarra >= 0 ? yBarra : z, bh = yBarra >= 0 ? a + BARRA : a;
        caja(M, by, W, bh, 12, R.f);
        doc.setDrawColor.apply(doc, R.c); doc.setLineWidth(1.2);
        doc.setLineDashPattern(p.res ? [] : [4, 3], 0);
        doc.roundedRect(M + .6, by + .6, W - 1.2, bh - 1.2, 12, 12, 'S');
        doc.setLineDashPattern([], 0);
        if (yBarra >= 0) barra(g.item + (sigue ? ', continued' : ''), sub, yBarra);
        prueba(p, z);
        z += a + 6; yBarra = -1;
      }
      y = z - 6 + 13;
    }

    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      doc.setPage(i);
      t(locacion() + ' · Pour tests · Other ingredients as they are today', M, altoPag - 20, 8, 'normal', CLARO);
      t(`Page ${i} of ${total}`, M + W, altoPag - 20, 8, 'normal', CLARO, 'right');
    }
    const slug = locacion().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'barstock';
    const hoyIso = new Date(ahora).toLocaleDateString('en-CA', { timeZone: TZ });
    return { nombre: `pour-tests_${slug}_${hoyIso}.pdf`, blob: doc.output('blob'), paginas: total };
  }

  // ── El renglón del menú de Export ───────────────────────────────────
  //
  // Cuántas hay: sin ninguna, el renglón no sale (una opción que no hace
  // nada sería una afordancia que miente; y sin Toast no hay recetas ni
  // pruebas). cuantas() dice lo que ya se sabe; mirar() lo lee.
  let _datos = null;
  const cuantas = () => { const ps = PT() && PT().pruebas ? PT().pruebas() : null; return ps ? ps.length : null; };
  async function mirar() {
    if (!PT() || !PT().leerPruebas) return 0;
    try { return ((await PT().leerPruebas()) || []).length; } catch (e) { return 0; }
  }
  const opcion = (n) => ({ icon: 'ti-file-type-pdf', label: n > 1 ? 'Pour tests · all ' + n : 'Pour tests' });
  const TITULO = 'Every count';

  // Al abrir el menú: la librería y los datos se empiezan a pedir. La hoja
  // de compartir del iPhone sólo se abre con el toque fresco, y leer
  // después del toque lo gastaría (librerias.js cuenta lo mismo).
  function preparar(base) {
    if (window.BarStockLibs) window.BarStockLibs.preparar('pdf');
    const d = leer(base);
    d.catch(() => {});
    _datos = d;
    return d;
  }
  async function exportar(base) {
    const d = _datos || leer(base);
    _datos = null;
    if (window.BarStockLibs) await window.BarStockLibs.cargar('pdf');
    return window.BarStockCountExport.entregar([pdf(await d)]);
  }

  window.BarStockPourTestsPdf = { leer, leerPrueba, agrupar, pdf, cuantas, mirar, opcion, TITULO, preparar, exportar };
})();
