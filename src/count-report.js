(() => {
  if (window.BarStockCountReport) return;

  // ── El reporte de un conteo (Reports › Counts) ───────────────────────
  //
  // Axel, 2026-11-27, sobre cinco láminas: "un registro de los counts,
  // como cuántas botellas se contaron en éste y cuáles hay de más o de
  // menos con respecto al count anterior […] en modo reporte, fácil de
  // entender pero mostrando información útil". La forma elegida: arriba
  // el resumen con a dónde se fue el dinero; la tabla de todos los
  // productos con su propio scroll, la diferencia en una píldora, el
  // dinero aparte, la verificación de media semana en su columna y, bajo
  // el producto, una franja con lo que PODRÍA ser; después lo que parece
  // un error al contar, lo corto y lo de más, lo que se repite y semana
  // tras semana.
  //
  // Aquí sólo las cuentas y la lectura: lo pintan el escritorio
  // (desk-counts.js) y, después, el teléfono. Sólo escribe arreglar()
  // (abajo), el lápiz de lo contado.
  //
  // De dónde sale cada cosa (todo ya se guarda; sin migraciones):
  //   · cada conteo: count_sessions (cuándo, tiempo activo, productos);
  //   · lo contado de cada producto, semana a semana:
  //     inventory_snapshots.on_hand_start (lo escribe runCycle al cerrar
  //     el primer conteo de la semana, como lee live-expected.antes);
  //   · Live vs count: live_expected_cycles y live_expected, que guarda
  //     el cierre desde el 2026-11-15: lo que había, lo que llegó, lo
  //     vendido, lo esperado, lo contado y la verificación de la semana;
  //   · el porqué: las causas de live-diagnostico.js (las del correo del
  //     lunes, una sola cuenta) más cuatro nuevas que salen de comparar
  //     con el conteo de antes. Siempre "podría": la app señala, Axel
  //     decide. Lo vendido sin receta no se le cuelga a un producto: el
  //     ciclo no guarda de qué tragos salió cada botella.

  const D = () => window.BarStockLiveDiag;
  const cfg = () => window.BARSTOCK_CONFIG || {};
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const r1 = (n) => Math.round(n * 10) / 10;
  const r2 = (n) => Math.round(n * 100) / 100;
  const n1 = (n) => { const x = r1(Number(n) || 0); return Number.isInteger(x) ? String(x) : x.toFixed(1); };

  // Un ciclo de Live vs count es de un conteo si cerró a la vez: guardar()
  // usa como cycle_end la hora del cierre, y count_sessions.finished_at es
  // la misma hora (unos segundos de diferencia). Seis horas de margen por
  // si el cierre tardó o se guardó la sesión después.
  const MARGEN_CICLO = 6 * 3600e3;
  // Cuántos conteos de historia se miran (lo que se repite y las barras).
  const SEMANAS = 8;
  // Lo que se repite: el mismo lado, fuera de la regla, tantos conteos.
  const SEGUIDAS = 3;
  // Un salto que no explica nada de lo que llegó: tantas botellas, y más
  // de esa parte del par.
  const SALTO_MIN = 3, SALTO_PAR = 0.5;

  const fechaCorta = (iso) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' });
  };
  const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));

  // ── Los conteos: uno por semana ──────────────────────────────────────
  // Un reconteo del jueves escribe otra fila en la misma semana y no abre
  // ciclo (live-expected.antes lo explica): la semana es UN conteo, el
  // primero que se cerró, y los demás se cuentan como reconteos.
  function semanas(sesiones) {
    const porSemana = new Map();
    for (const s of sesiones || []) {
      if (!s || !s.week_key || !s.finished_at) continue;
      if (!porSemana.has(s.week_key)) porSemana.set(s.week_key, []);
      porSemana.get(s.week_key).push(s);
    }
    const out = [];
    for (const [semana, ss] of porSemana) {
      ss.sort((a, b) => String(a.finished_at).localeCompare(String(b.finished_at)));
      out.push({ semana, sesion: ss[0], reconteos: ss.length - 1 });
    }
    return out.sort((a, b) => String(b.sesion.finished_at).localeCompare(String(a.sesion.finished_at)));
  }

  function cicloDe(sesion, ciclos) {
    const t = Date.parse(sesion && sesion.finished_at);
    if (!Number.isFinite(t)) return null;
    let mejor = null, dmin = Infinity;
    for (const c of ciclos || []) {
      const d = Math.abs(Date.parse(c.cycle_end) - t);
      if (d <= MARGEN_CICLO && d < dmin) { mejor = c; dmin = d; }
    }
    return mejor;
  }

  // El tiempo contra el conteo de antes: la frase de Finish count.
  function vsTiempo(s, antes) {
    const F = window.BarStockCountFinish || {};
    const min = Number(F.MINIMO_PARA_COMPARAR) || 0;
    if (!s || !antes || typeof F.comparar !== 'function') return null;
    const a = num(s.active_ms), b = num(antes.active_ms);
    if (a < min || b < min) return null;
    return { txt: F.comparar(a, b, ''), rapido: a < b, lento: a > b };
  }

  // Lo de un ciclo en dinero, sólo de lo que Toast vende (lo demás no
  // tiene Live). corto / sobra: lo de los productos que se alejan, la
  // MISMA cifra que "Live vs count" del Home y del correo
  // (live-diagnostico.diagnosticar suma lo mismo). neto: la diferencia de
  // todos, la que cuadra con la cascada (antes + entró − vendido).
  // dentro: qué parte quedó dentro de la regla.
  function resumenCiclo(filas) {
    const G = D();
    let neto = 0, corto = 0, sobra = 0, conToast = 0, dentro = 0, lejos = 0;
    // Las mismas en botellas (cortoB, sobraB, netoB), para quien no tiene
    // "Money": es la misma diferencia sin multiplicar por el precio.
    let netoB = 0, cortoB = 0, sobraB = 0;
    for (const f of filas || []) {
      if (!f.in_toast) continue;
      conToast++;
      const dif = num(f.difference), p = num(f.unit_price);
      const dinero = p > 0 ? dif * p : 0;
      neto += dinero; netoB += dif;
      if (G.seAleja(dif, num(f.sold))) {
        lejos++;
        if (dif < 0) { corto += Math.abs(dinero); cortoB += Math.abs(dif); } else { sobra += dinero; sobraB += dif; }
      } else dentro++;
    }
    return { neto: r2(neto), corto: r2(corto), sobra: r2(sobra), netoB: r2(netoB), cortoB: r2(cortoB), sobraB: r2(sobraB), dentro: conToast ? Math.round(dentro / conToast * 100) : null, lejos };
  }

  // ── La lista (Counts, opción B) ──────────────────────────────────────
  // filas: las de live_expected de los ciclos que se pasan.
  // fotos: inventory_snapshots (week_start, on_hand_start) de esas
  // semanas: las botellas que se contaron en cada conteo (Axel,
  // 2026-11-28: "debería mostrar la cantidad de botellas, no de items").
  function armarLista(sesiones, ciclos, filas, fotos) {
    const G = D();
    const botellasDe = new Map();
    for (const f of fotos || []) {
      if (!f || !f.week_start) continue;
      botellasDe.set(f.week_start, (botellasDe.get(f.week_start) || 0) + num(f.on_hand_start));
    }
    const porCiclo = new Map();
    for (const f of filas || []) {
      if (!porCiclo.has(f.cycle_id)) porCiclo.set(f.cycle_id, []);
      porCiclo.get(f.cycle_id).push(f);
    }
    const ss = semanas(sesiones);
    return ss.map((x, i) => {
      const s = x.sesion, antes = ss[i + 1] && ss[i + 1].sesion;
      const c = cicloDe(s, ciclos);
      const items = num(s.items);
      const live = c && !G.corto(c) && porCiclo.has(c.id) ? resumenCiclo(porCiclo.get(c.id)) : null;
      return {
        semana: x.semana, fecha: s.finished_at, reconteos: x.reconteos,
        activo: num(s.active_ms), items, porProducto: items > 0 ? num(s.active_ms) / items : null,
        // Sin lo contado de esa semana, null: un 0 diría que no había nada.
        botellas: botellasDe.has(x.semana) ? r1(botellasDe.get(x.semana)) : null,
        vs: vsTiempo(s, antes), primero: !antes, live
      };
    });
  }

  // ── El porqué de un producto ─────────────────────────────────────────
  // tono: 'ro' parece un error al contar · 'a' faltó · 'v' sobró ·
  // 'gx' sólo información. El orden importa: lo que apunta a un error al
  // contar va primero, porque recontar cambia todo lo demás.
  function mensaje(x, ctx) {
    const G = D();
    const corto = x.dif != null && x.dif < 0;
    const lado = corto ? 'short' : 'more';
    const tono = corto ? 'a' : 'v';
    if (x.estado === 'sinContar') {
      // Ya arreglado con el lápiz (Axel, 2026-12-12): deja de pedir que se
      // mire; queda dicho cuánto había de verdad.
      if (x.arreglo) return { tono: 'gx', txt: `Not counted this time: fixed after the count to ${n1(x.arreglo.ahora)}.` };
      return { tono: 'ro', txt: `Not counted this time: it had ${n1(x.tenia)} on ${ctx.fechaPrevia}. A bottle or a shelf skipped?` };
    }
    if (x.esperado != null && x.contado === 0 && x.esperado >= 1 && x.vendido > 0) {
      return { tono: 'ro', txt: `Counted 0, but Toast sold ${n1(x.vendido)} this week and Live expected ${n1(x.esperado)}: probably not all of it was counted` };
    }
    const caja = x.dif != null ? G.CAJAS.find(c => Math.abs(Math.abs(x.dif) - c) <= G.CERCA_CAJA) : null;
    const par = num(x.par);
    if (x.dif != null && x.dif >= SALTO_MIN && x.dif >= SALTO_PAR * Math.max(par, 1) && !caja && x.tenia != null) {
      const entro = num(x.entro);
      return { tono: 'ro', txt: `${n1(x.tenia)} → ${n1(x.contado)} with ${entro > 0 ? 'only ' + n1(entro) : 'nothing'} that came in: something the app doesn't know about came in, or it was counted twice` };
    }
    if (caja && corto && num(x.entro) >= caja) {
      return { tono: 'a', txt: `Exactly ${caja === 6 ? 'half a case' : 'a case'} short, and an order with it came this week: did the delivery come short without the invoice saying so?` };
    }
    if (x.causa) {
      const c = x.causa;
      if (c.causa === 'receta') {
        if (c.semanas >= 3) return { tono, txt: corto
          ? `${ordinal(c.semanas)} week short in a row: very likely a recipe or a pour (about ${c.desvio} % more is really used)`
          : `${ordinal(c.semanas)} week in a row with more: very likely the recipe or pour takes too much (about ${c.desvio} % less is really used)` };
        return { tono, txt: `${ordinal(c.semanas)} week ${lado} by a similar share of what it sold: a recipe or a pour may be off` };
      }
      if (c.causa === 'caja') return { tono: 'v', txt: `Exactly ${c.caja === 6 ? 'half a case' : 'one case'} more: a case that arrived without an order or invoice?` };
      if (c.causa === 'conteo') return { tono, txt: `Undoes last week's ${n1(Math.abs(c.antes))} ${c.antes < 0 ? 'short' : 'more'}: a counting slip, nothing is missing` };
      if (c.causa === 'merma') return { tono: 'a', txt: `It matched the ${c.cuadro} weeks before and now it's short: a bottle that went missing, or one that wasn't counted` };
      return { tono: 'gx', txt: corto
        ? 'First week short: too early to tell (a recipe, a counting slip or a missing bottle look the same in one week)'
        : "First week with more: too early to tell (a recipe that takes too much, a counting slip or a delivery that wasn't logged look the same in one week)" };
    }
    if (x.nuevo) return { tono: 'gx', txt: "New: first time it's counted, nothing to compare yet" };
    return null;
  }

  // ── El reporte de un conteo ──────────────────────────────────────────
  //
  // d = { semana, previa, sesion, sesionPrevia, fotos (inventory_snapshots
  //   de la semana y la de antes), ciclo (el de este conteo o null),
  //   ciclos (del de este conteo hacia atrás), filas (live_expected de
  //   esos ciclos), master }
  function armarReporte(d) {
    const G = D();
    const precio = new Map(), par = new Map(), prov = new Map();
    for (const r of d.master || []) if (r && r.item) { precio.set(r.item, num(r.value)); par.set(r.item, num(r.suggested)); prov.set(r.item, r.vendor || ''); }
    const foto = (sem) => new Map((d.fotos || []).filter(f => f.week_start === sem && f.item_name).map(f => [f.item_name, f]));
    const ahora = foto(d.semana), antes = d.previa ? foto(d.previa) : new Map();
    const ciclo = d.ciclo && !G.corto(d.ciclo) ? d.ciclo : null;
    const H = ciclo ? G.historia([ciclo].concat((d.ciclos || []).filter(c => c.id !== ciclo.id)), d.filas) : null;
    const fila = new Map();
    if (H) for (const [item, fs] of H.porItem) if (H.orden.get(fs[0].cycle_id) === 0) fila.set(item, fs);
    const fechaPrevia = d.sesionPrevia ? fechaCorta(d.sesionPrevia.finished_at) : 'the count before';

    const arreglos = new Map((d.arreglos || []).filter(z => z && z.item_name).map(z => [z.item_name, z]));
    const nombres = new Set([...ahora.keys(), ...fila.keys()]);
    // Lo que se contó la vez pasada y no esta: sólo se sabe con el ciclo,
    // que guarda una fila por producto CONTADO (live-expected.armar).
    if (H) for (const [item, f] of antes) if (num(f.on_hand_start) > 0.5 && !fila.has(item) && precio.has(item)) nombres.add(item);

    const filas = [];
    for (const item of nombres) {
      const fs = fila.get(item), f = fs && fs[0];
      const a = antes.get(item), w = ahora.get(item);
      const x = { item, par: par.get(item) || 0, nuevo: !a && !!(w && num(w.on_hand_start) > 0) };
      // Lo PEDIDO en la semana del ciclo: la fila de Pour·IQ abierta por el
      // conteo de antes (filaDelPedido la llena). Va al lado de lo que
      // llegó en el archivo exportado (Axel, 2026-12-07, decisión 1: "las
      // dos columnas"): lo que llegó es lo que el Live sabía al cerrar, y
      // si no cuadran se ve. null sin la fila: un 0 diría "no se pidió".
      x.pedido = a && a.ordered != null ? num(a.ordered) : null;
      x.vendor = prov.get(item) || '';
      x.tenia = f ? num(f.start_count) : (a ? num(a.on_hand_start) : null);
      if (f) {
        x.entro = num(f.arrived); x.vendido = num(f.sold); x.contado = num(f.counted);
        x.check = f.checked && f.checked.n != null ? f.checked : null;
        if (f.in_toast) {
          x.esperado = num(f.expected); x.dif = r2(num(f.difference));
          const p = num(f.unit_price) > 0 ? num(f.unit_price) : (precio.get(item) || 0);
          x.dinero = p > 0 ? r2(x.dif * p) : null;
          if (G.seAleja(x.dif, x.vendido)) { x.estado = x.dif < 0 ? 'corto' : 'mas'; x.causa = G.causa(x.dif, x.vendido, H.prevDe(fs)); }
          else x.estado = 'even';
        } else { x.esperado = null; x.dif = null; x.dinero = null; x.estado = 'sinLive'; }
      } else if (H && a && num(a.on_hand_start) > 0.5) {
        x.estado = 'sinContar'; x.contado = null; x.entro = null; x.vendido = null; x.esperado = null; x.dif = null; x.dinero = null;
      } else {
        // Sin el ciclo (los conteos de antes del 2026-11-15): lo contado y
        // lo que se contó la vez anterior, sin esperado.
        x.entro = a && a.ordered != null ? num(a.ordered) : null; x.vendido = null; x.esperado = null;
        x.contado = w ? num(w.on_hand_start) : 0; x.dif = null; x.dinero = null; x.estado = 'sinLive';
      }
      // Arreglar lo contado (Axel, 2026-12-12): se puede si la semana de
      // antes tiene su fila, que es la que este conteo cerró (on_hand_end).
      // También lo NO contado ("los not counted son en especial los que
      // deberían tener la opción"): se cerró en 0 y el lápiz dice cuánto
      // había. enCiclo: tiene fila en Live vs count que arreglar.
      x.corregible = !!(d.previa && a && (x.contado != null || x.estado === 'sinContar'));
      x.enCiclo = !!f;
      const z = arreglos.get(item);
      if (z) x.arreglo = { antes: z.counted != null ? num(z.counted) : null, ahora: num(z.actual), motivo: z.reason || '', cuando: z.updated_at || null, por: z.created_by || '' };
      x.msg = mensaje(x, { fechaPrevia });
      filas.push(x);
    }
    // Lo que pide mirarse primero, luego lo que más pesa en dinero.
    const peso = (x) => (x.msg && x.msg.tono === 'ro' ? 1e9 : 0) + Math.abs(x.dinero || 0) + (x.dif != null && x.estado !== 'even' ? Math.abs(x.dif) / 1e3 : 0);
    filas.sort((p, q) => peso(q) - peso(p) || p.item.localeCompare(q.item));

    // El precio de un producto: el guardado en su fila del ciclo (el de ese
    // conteo) y, sin ella, el del maestro. UNO para el resumen y la
    // cascada: con dos, "on the shelf" y "Counted" no sumaban lo mismo.
    const pDe = new Map();
    for (const f of (ciclo ? (d.filas || []).filter(f => f.cycle_id === ciclo.id) : [])) if (num(f.unit_price) > 0) pDe.set(f.item_name, num(f.unit_price));
    const precioDe = (item) => pDe.get(item) || precio.get(item) || 0;
    // El precio de cada fila, el MISMO de su dinero y del resumen: lo pide
    // el Excel exportado (count-export.js) para su columna "Unit $".
    for (const x of filas) x.precio = precioDe(x.item) || null;
    const valor = (m) => { let t = 0; for (const [item, f] of m) t += num(f.on_hand_start) * precioDe(item); return r2(t); };
    const botellas = (m) => { let t = 0; for (const f of m.values()) t += num(f.on_hand_start); return r1(t); };
    const ciclar = ciclo ? (d.filas || []).filter(f => f.cycle_id === ciclo.id) : [];
    // A dónde se fue el dinero (Axel, 2026-11-29, lámina A: "counted
    // 5873? nunca he tenido un conteo de 5 mil"). Contaba SÓLO lo que
    // Toast vende y sus barras decían "Last count" y "Counted" a secas: se
    // leían como el conteo entero, que anda arriba de nueve mil. Ahora
    // lleva el conteo ENTERO (antesTodo y contadoTodo, los mismos de
    // "on the shelf"), y dentro de cada barra lo que Toast vende (lo que
    // tiene esperado) y el resto, sin Live, aparte (…Resto). Vendido y
    // esperado sólo existen para lo de Toast: no se inventan para el resto.
    let cascada = null;
    if (ciclo) {
      cascada = { antes: 0, entro: 0, vendido: 0, esperado: 0, contado: 0, entroResto: 0 };
      for (const f of ciclar) {
        const p = precioDe(f.item_name);
        if (!(p > 0)) continue;
        if (!f.in_toast) { cascada.entroResto += num(f.arrived) * p; continue; }
        cascada.antes += num(f.start_count) * p; cascada.entro += num(f.arrived) * p;
        cascada.vendido += num(f.sold) * p; cascada.esperado += num(f.expected) * p; cascada.contado += num(f.counted) * p;
      }
      for (const k in cascada) cascada[k] = r2(cascada[k]);
      cascada.antesTodo = d.previa ? valor(antes) : null;
      cascada.contadoTodo = valor(ahora);
      cascada.antesResto = cascada.antesTodo == null ? null : r2(Math.max(0, cascada.antesTodo - cascada.antes));
      cascada.contadoResto = r2(Math.max(0, cascada.contadoTodo - cascada.contado));
    }
    // La misma cascada en BOTELLAS, para quien no tiene "Money" (Axel,
    // 2026-12-03, lámina A). Aquí cuenta también lo que no tiene precio:
    // una botella sin precio sigue siendo una botella, y así lo contado
    // entero son las botellas del conteo, las mismas del resumen.
    let cascadaB = null;
    if (ciclo) {
      cascadaB = { antes: 0, entro: 0, vendido: 0, esperado: 0, contado: 0, entroResto: 0 };
      for (const f of ciclar) {
        if (!f.in_toast) { cascadaB.entroResto += num(f.arrived); continue; }
        cascadaB.antes += num(f.start_count); cascadaB.entro += num(f.arrived);
        cascadaB.vendido += num(f.sold); cascadaB.esperado += num(f.expected); cascadaB.contado += num(f.counted);
      }
      for (const k in cascadaB) cascadaB[k] = r1(cascadaB[k]);
      cascadaB.antesTodo = d.previa ? botellas(antes) : null;
      cascadaB.contadoTodo = botellas(ahora);
      cascadaB.antesResto = cascadaB.antesTodo == null ? null : r1(Math.max(0, cascadaB.antesTodo - cascadaB.antes));
      cascadaB.contadoResto = r1(Math.max(0, cascadaB.contadoTodo - cascadaB.contado));
    }
    const live = ciclo ? resumenCiclo(ciclar.map(f => Object.assign({}, f, { unit_price: precioDe(f.item_name) }))) : null;
    const cortos = filas.filter(x => x.estado === 'corto').sort((p, q) => (p.dinero || 0) - (q.dinero || 0));
    const mas = filas.filter(x => x.estado === 'mas').sort((p, q) => (q.dinero || 0) - (p.dinero || 0));
    const sum = (xs) => r2(xs.reduce((t, x) => t + (x.dinero || 0), 0));
    const sumB = (xs) => r2(xs.reduce((t, x) => t + Math.abs(x.dif || 0), 0));

    // Lo que se repite: fuera de la regla, del mismo lado, SEGUIDAS
    // conteos o más, empezando por éste.
    const reincidentes = [];
    if (H) for (const [item, fs] of fila) {
      const f = fs[0];
      if (!f.in_toast) continue;
      const difs = [];
      for (let i = 0; i < fs.length; i++) {
        if (H.orden.get(fs[i].cycle_id) !== i || !fs[i].in_toast) break;
        const dd = num(fs[i].difference);
        if (!G.seAleja(dd, num(fs[i].sold)) || (difs.length && Math.sign(dd) !== Math.sign(difs[0]))) break;
        difs.push(r1(dd));
      }
      if (difs.length >= SEGUIDAS) reincidentes.push({ item, difs: difs.slice().reverse(), lado: difs[0] < 0 ? 'corto' : 'mas' });
    }
    reincidentes.sort((p, q) => q.difs.length - p.difs.length || p.item.localeCompare(q.item));

    const s = d.sesion || {};
    return {
      semana: d.semana, fecha: s.finished_at || null, sinCiclo: !ciclo, cicloCorto: !!(d.ciclo && !ciclo),
      ciclo: d.ciclo ? d.ciclo.id : null,
      resumen: {
        botellas: botellas(ahora), botellasAntes: d.previa ? botellas(antes) : null,
        valor: valor(ahora), valorAntes: d.previa ? valor(antes) : null,
        productos: num(s.items), activo: num(s.active_ms),
        porProducto: num(s.items) > 0 ? num(s.active_ms) / num(s.items) : null,
        vs: vsTiempo(s, d.sesionPrevia),
        nuevos: filas.filter(x => x.nuevo).length, sinContar: filas.filter(x => x.estado === 'sinContar').length,
        live, cortos: cortos.length, mas: mas.length, revisar: filas.filter(x => x.msg && x.msg.tono === 'ro').length
      },
      cascada, cascadaB, filas,
      revisar: filas.filter(x => x.msg && x.msg.tono === 'ro'),
      cortos, mas, dineroCorto: sum(cortos), dineroMas: sum(mas), botCorto: sumB(cortos), botMas: sumB(mas),
      reincidentes
    };
  }

  // Semana tras semana: Live vs count de cada ciclo, del más viejo al
  // de este conteo, y los tragos que Toast vendió sin receta (del ciclo
  // entero: no se le cuelgan a un producto).
  function armarSemanas(ciclos, filas, hasta) {
    const G = D();
    const lista = (ciclos || []).filter(c => !G.corto(c) && (!hasta || String(c.cycle_end) <= String(hasta.cycle_end)))
      .sort((a, b) => String(b.cycle_end).localeCompare(String(a.cycle_end))).slice(0, SEMANAS).reverse();
    return lista.map(c => {
      const fs = (filas || []).filter(f => f.cycle_id === c.id);
      // Los tragos de Toast cuya receta EXISTE pero está vacía ("Recipe
      // missing" de toast-usage), con cuántos se vendieron: son TRAGOS, no
      // recetas (Axel: "ahí sólo hay como 4 items sin receta, ¿de dónde
      // saca 82?"), así que se dice cuáles. Del más vendido al menos; el
      // mismo trago con dos motivos se junta.
      const porNombre = new Map();
      for (const x of (Array.isArray(c.unconverted) ? c.unconverted : [])) {
        if (!x || !x.nombre || !/recipe missing/i.test(String(x.motivo || ''))) continue;
        porNombre.set(String(x.nombre), (porNombre.get(String(x.nombre)) || 0) + num(x.unidades));
      }
      const sinRecetaLista = [...porNombre].map(([nombre, u]) => ({ nombre, unidades: Math.round(u) }))
        .filter(x => x.unidades > 0).sort((a, b) => b.unidades - a.unidades || a.nombre.localeCompare(b.nombre));
      const sinReceta = sinRecetaLista.reduce((t, x) => t + x.unidades, 0);
      return Object.assign({ id: c.id, fin: c.cycle_end, este: !!(hasta && c.id === hasta.id), sinReceta, sinRecetaLista }, resumenCiclo(fs));
    });
  }

  // ── Leer ──────────────────────────────────────────────────
  const R = () => window.BarStockRest;
  const loc = () => window.BarStockInventoryCloud && window.BarStockInventoryCloud.fetchLocationId
    ? window.BarStockInventoryCloud.fetchLocationId() : Promise.resolve(null);

  async function leerSesiones() {
    return R().leerTodo('count_sessions?location_name=eq.' + encodeURIComponent(cfg().LOCATION_NAME || '') +
      '&select=id,week_key,started_at,finished_at,active_ms,items&order=finished_at.desc,id.desc');
  }
  async function leerCiclos(l) {
    return R().leerTodo('live_expected_cycles?location_id=eq.' + encodeURIComponent(l) +
      '&select=id,cycle_start,cycle_end,end_day,status,unconverted&order=cycle_end.desc');
  }
  async function leerFilas(ids) {
    if (!ids.length) return [];
    return R().leerTodo('live_expected?cycle_id=in.(' + ids.join(',') + ')' +
      '&select=cycle_id,item_name,start_count,arrived,sold,counted,expected,difference,unit_price,in_toast,checked&order=id.asc');
  }

  // La lista de Counts.
  async function lista() {
    if (!R() || !R().leerTodo) throw new Error('The reader module did not load. Reload the app.');
    const l = await loc();
    const [sesiones, ciclos] = await Promise.all([leerSesiones(), l ? leerCiclos(l) : []]);
    const filas = await leerFilas(ciclos.map(c => c.id));
    const sems = [...new Set((sesiones || []).map(x => x.week_key).filter(Boolean))];
    const fotos = l && sems.length ? await R().leerTodo('inventory_snapshots?location_id=eq.' + encodeURIComponent(l) +
      '&week_start=in.(' + sems.join(',') + ')&select=week_start,on_hand_start&order=id.asc') : [];
    return { conteos: armarLista(sesiones, ciclos, filas, fotos), sesiones, ciclos, filas };
  }

  // El reporte de un conteo (por su semana). base: lo que devolvió
  // lista(), para no volver a leerlo.
  async function reporte(semana, base) {
    const l = await loc();
    if (!l) throw new Error('No location is open.');
    const b = base || await lista();
    const ss = semanas(b.sesiones);
    const i = ss.findIndex(x => x.semana === semana);
    if (i < 0) throw new Error('That count was not found.');
    const previa = ss[i + 1] || null;
    const semanasLeer = [semana].concat(previa ? [previa.semana] : []);
    const fotos = await R().leerTodo('inventory_snapshots?location_id=eq.' + encodeURIComponent(l) +
      '&week_start=in.(' + semanasLeer.join(',') + ')&select=week_start,item_name,on_hand_start,ordered&order=id.asc');
    // Lo que ya se arregló de este conteo: count_corrections guarda la
    // semana que el conteo CERRÓ, la de antes (savePourFix).
    const arreglos = previa ? await R().leerTodo('count_corrections?location_id=eq.' + encodeURIComponent(l) +
      '&week_start=eq.' + previa.semana + '&select=item_name,counted,actual,reason,updated_at,created_by&order=item_name.asc') : [];
    const ciclo = cicloDe(ss[i].sesion, b.ciclos);
    const ciclos = ciclo ? b.ciclos.filter(c => String(c.cycle_end) <= String(ciclo.cycle_end)).slice(0, SEMANAS + 1) : [];
    const master = (window.state && Array.isArray(window.state.master)) ? window.state.master : [];
    const rep = armarReporte({ semana, previa: previa && previa.semana, sesion: ss[i].sesion, sesionPrevia: previa && previa.sesion,
      fotos, ciclo, ciclos, filas: b.filas, master, arreglos });
    rep.semanas = armarSemanas(b.ciclos, b.filas, rep.sinCiclo ? null : ciclo);
    rep.anterior = previa ? previa.semana : null;
    // La fecha del conteo de antes: el archivo exportado dice "Since the
    // count of Sun Nov 22" (count-export.js).
    rep.fechaAnterior = previa ? previa.sesion.finished_at : null;
    rep.siguiente = i > 0 ? ss[i - 1].semana : null;
    rep.reconteos = ss[i].reconteos;
    return rep;
  }

  // ── Arreglar lo contado (Axel, 2026-12-12, lámina "Fix the count") ──
  //
  // Lo ÚNICO de Counts que escribe. Es el "Fix the count" de Variance
  // (theoretical-usage.savePourFix, el mismo, sin copia): guarda el número
  // real en la semana que el conteo cerró (on_hand_end_adjusted y su
  // poured; on_hand_end se queda con lo contado), lo pone de inicio de la
  // semana siguiente, sube el on-hand de hoy si esa semana es la abierta
  // y lo apunta en count_corrections con el motivo y quién. Aquí, además,
  // lo contado de la fila de Live vs count de ESTE conteo, para que su
  // diferencia (la calcula Postgres) diga la verdad.
  const MOTIVOS = ['Missed it', 'Other shelf', 'Other'];
  const quien = () => { const g = window.BarStockGuest; return (g && g.nombre && g.nombre()) || ''; };

  async function leerFila(ruta) {
    const c = cfg();
    const r = await fetch(c.SUPABASE_URL + '/rest/v1/' + ruta, { headers: { apikey: c.SUPABASE_KEY, Authorization: 'Bearer ' + c.SUPABASE_KEY } });
    if (!r.ok) throw new Error((await r.text()) || ('HTTP ' + r.status));
    return r.json();
  }

  // Lo que pinta la hoja antes de guardar: la semana que se arregla.
  async function antesDeArreglar(rep, item) {
    const TU = window.BarStockTheoreticalUsage;
    if (!TU || !TU.previewPourFix) throw new Error('The fix module did not load. Reload the app.');
    if (!rep || !rep.anterior) throw new Error('This count has no week before it.');
    const p = await TU.previewPourFix(rep.anterior, item, 0);
    const x = (rep.filas || []).find(f => f.item === item);
    const sinContar = !!(x && x.estado === 'sinContar');
    if (!p || (p.counted == null && !sinContar)) throw new Error('This count has no closing row for ' + item + '.');
    // Lo no contado se cerró en 0: la hoja lo dice así.
    if (p.counted == null) p.counted = 0;
    p.sinContar = sinContar;
    return p;
  }

  async function arreglar(rep, item, val, motivo) {
    const TU = window.BarStockTheoreticalUsage;
    if (!TU || !TU.savePourFix) throw new Error('The fix module did not load. Reload the app.');
    const x = rep && (rep.filas || []).find(f => f.item === item);
    if (!x || !x.corregible) throw new Error('This product cannot be fixed from this count.');
    if (MOTIVOS.indexOf(motivo) < 0) throw new Error('Pick a reason.');
    const v = r2(Number(val));
    if (!(v >= 0)) throw new Error('That number is not valid.');
    const master = (window.state && Array.isArray(window.state.master)) ? window.state.master : [];
    const m = master.find(r => r && r.item === item);
    const out = await TU.savePourFix(rep.anterior, item, m ? m.code : '', v, motivo, quien());
    // savePourFix no mira las respuestas: se lee de vuelta lo guardado.
    const l = await loc();
    const vuelta = await leerFila('inventory_snapshots?location_id=eq.' + encodeURIComponent(l) + '&week_start=eq.' + rep.anterior +
      '&item_name=eq.' + encodeURIComponent(item) + '&select=on_hand_end_adjusted');
    if (!vuelta.length || Math.abs(num(vuelta[0].on_hand_end_adjusted) - v) > 0.001) throw new Error('The fix did not save. Try again.');
    if (rep.ciclo && x.enCiclo) {
      const c = cfg();
      const r = await fetch(c.SUPABASE_URL + '/rest/v1/live_expected?cycle_id=eq.' + encodeURIComponent(rep.ciclo) +
        '&item_name=eq.' + encodeURIComponent(item), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', apikey: c.SUPABASE_KEY, Authorization: 'Bearer ' + c.SUPABASE_KEY, Prefer: 'return=minimal' },
        body: JSON.stringify({ counted: v })
      });
      if (!r.ok) throw new Error('Saved the count, but not Live vs count: ' + ((await r.text()) || r.status));
    }
    if (out && out.live && window.BarStockLiveCache && window.BarStockLiveCache.caducar) window.BarStockLiveCache.caducar();
    if (TU.invalidateWeeks) TU.invalidateWeeks();
    return out;
  }

  // ── Las frases (el escritorio y el teléfono dicen lo mismo) ───────────
  // De plantillas que eligen los números: nunca dicen algo que los datos
  // no digan. Llevan <b> y nada que venga del usuario: sólo números.
  const fmtUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const usd = (v) => fmtUsd.format(Math.abs(Number(v) || 0));
  // Sin el permiso "Money" (Axel, 2026-12-03, lámina A: botellas en vez de
  // dólares), Counts va en botellas en el escritorio y en el teléfono: las
  // dos pantallas preguntan aquí. Sin el candado cargado, sí ve dinero.
  function veDinero() {
    const g = window.BarStockGuest;
    return !g || !g.puede || g.puede('ver_dinero');
  }
  const btl = (v) => { const x = Math.round(Math.abs(Number(v) || 0) * 10) / 10; return x.toLocaleString('en-US') + ' btl'; };
  // Una cifra de Live vs count: dólares con Money, botellas sin él. o[k]
  // es el dinero y o[k + 'B'] su gemela en botellas.
  const val = (o, k) => (o ? (veDinero() ? o[k] : o[k + 'B']) : 0) || 0;
  const cant = (v) => (veDinero() ? usd(v) : btl(v));
  function frase(r) {
    const R = r.resumen, L0 = R.live;
    const L = L0 && { corto: val(L0, 'corto'), sobra: val(L0, 'sobra'), dentro: L0.dentro };
    if (r.cicloCorto) return 'This count closed less than three days after the one before, so Live vs count can\'t be compared for it.';
    if (!L) return 'Live vs count was not saved for this count: it started with the counts of Nov 15. Below, what was counted against the count before.';
    const partes = [];
    if (L.corto > 0) partes.push(`The products that were off came up <b>${cant(L.corto)} short</b> of what Live expected` + (L.sobra > 0 ? `, and ${cant(L.sobra)} more on others` : ''));
    else if (L.sobra > 0) partes.push(`The products that were off had <b>${cant(L.sobra)} more</b> than Live expected`);
    else partes.push('Every product Toast sells came out <b>close to what Live expected</b>');
    if (L.dentro != null) partes.push(`<b>${L.dentro} %</b> of them within the rule`);
    let t = partes.join('; ') + '.';
    if (R.revisar) t += ` <b>${R.revisar} look like counting mistakes</b>: check those first.`;
    return t;
  }
  // c: la cascada en dinero (r.cascada) o en botellas (r.cascadaB): la
  // que pase quien pinta, y las cifras con la misma regla de Money.
  function fraseCascada(c) {
    if (!c) return '';
    const u = cant;
    return `${c.antesTodo != null ? `The whole count: ${u(c.antesTodo)} last time, ${u(c.contadoTodo)} now. ` : ''}Of what Toast sells: ${u(c.antes)} at the last count, ${u(c.entro)} came in, Toast sold ${u(c.vendido)} → Live expected ${u(c.esperado)}; counted ${u(c.contado)}, ${u(c.contado - c.esperado)} ${c.contado - c.esperado < 0 ? 'less' : 'more'} than expected (short and more together).${(c.contadoResto || 0) > 0 ? ` The other ${u(c.contadoResto)} has no Live to compare.` : ''}`;
  }

  window.BarStockCountReport = { arreglar, antesDeArreglar, MOTIVOS, frase, fraseCascada, usd, veDinero, btl, val, cant, semanas, cicloDe, armarLista, armarReporte, armarSemanas, mensaje, lista, reporte, fechaCorta, SEMANAS, SEGUIDAS };
})();
