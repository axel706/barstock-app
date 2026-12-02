#!/usr/bin/env node
/*
 * ── El alta de una locación, paso 3: quién firma y los correos ────────
 *
 * Lo que se protege (Axel, 2026-12-02):
 *   1. Lee y guarda lo mismo que Settings › Sender y Recipients
 *      (sender_profile y location_settings).
 *   2. Al guardar los ajustes de la locación manda TODO lo que tenía:
 *      saveSettings pone a vacío lo que no le llega, y borraría los
 *      destinatarios de los reportes y del correo de la mañana.
 *   3. Un correo mal escrito no se guarda y se dice.
 *   4. Listo = quién firma y a dónde van las respuestas.
 *   5. La bienvenida vieja (onboarding.js, que pide lo mismo) no sale
 *      encima del asistente cuando él se encarga; en el teléfono, sí.
 *
 *   node tools/test-alta-correos.js
 */
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const leer = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');

let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);
const espera = (ms) => new Promise(r => setTimeout(r, ms || 0));
const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

function montar(o) {
  o = o || {};
  const dom = new JSDOM(`<!doctype html><html><body class="dk"><nav id="dkLado"><div class="dk-lista"></div></nav></body></html>`,
    { url: 'https://x.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  if (o.telefono) w.matchMedia = (q) => ({ matches: !/min-width: 641px/.test(q) });
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Jockey Tavern' };
  const ll = { perfil: [], ajustes: [] };
  w.fetch = async (u) => /count_sessions/.test(u) ? { ok: true, json: async () => o.conConteo ? [{ id: 1 }] : [] } : { ok: true, json: async () => [] };
  w.BarStockVendorMappingCloud = { listMappings: async () => [{ vendor: 'LOOP', is_numeric: true }], replaceMappings: async r => r };
  w.BarStockVendorDefaults = { getAllDefaults: async () => [{ vendor: 'LOOP', vendor_email: '' }, { vendor: 'SOUTHERN', vendor_email: 'o@s.com' }], saveDelivery: async () => ({ ok: true }), saveEmail: async () => ({ ok: true }), removeVendor: async () => ({ ok: true }) };
  w.BarStockLocationSettings = {
    getSettings: async () => ({ reply_to_email: null, report_recipients: 'costs@wjm.com', morning_recipients: 'gm@wjm.com' }),
    saveSettings: async (x) => { ll.ajustes.push(x); return true; }
  };
  w.BarStockSenderProfile = {
    getProfile: async () => ({ name: '', title: 'Bar manager', email: '', phone: '' }),
    saveProfile: async (x) => { ll.perfil.push(x); return !o.perfilFalla; }
  };
  w.localStorage.setItem('bs-alta-paso:The Jockey Tavern', '3');
  w.eval(leer('src/alta-locacion.js'));
  // La bienvenida, ya vista: aquí se prueban los pasos (test-alta-bienvenida la suya).
  w.localStorage.setItem('bs-alta-bienvenida:' + w.BARSTOCK_CONFIG.LOCATION_NAME, '1');
  w.eval(leer('src/desk-alta.js'));
  return { w, D: w.document, ll };
}
const listo = async (w) => { await espera(40); await w.BarStockDeskAlta._cola(); await espera(5); };

(async () => {
  grupo('1. Lo que lee');
  const { w, D, ll } = montar();
  await listo(w);
  const Z = () => D.getElementById('alWz');
  const campo = (k) => Z().querySelector(`input[data-k="${k}"]`);
  prueba('paso 3 de 7: Emails', /STEP 3 OF 7 · EMAILS/.test(txt(Z())), txt(Z()).slice(0, 80));
  prueba('el remitente de sender_profile (el título que ya había)', campo('title').value === 'Bar manager');
  prueba('los correos de la mañana que ya había', campo('morning_recipients').value === 'gm@wjm.com');
  prueba('lo que falta, en ámbar: quién firma y a dónde van las respuestas', campo('name').classList.contains('alz-vac') && campo('reply_to_email').classList.contains('alz-vac'));
  prueba('el pie lo dice', /who signs and where replies go missing/.test(txt(Z().querySelector('.alz-pie'))), txt(Z().querySelector('.alz-pie')));
  prueba('y cuántos vendors tienen su correo (del paso 1)', /1 of 2 have one/.test(txt(Z())));

  grupo('2. Lo que guarda');
  campo('name').value = 'Axel'; campo('name').dispatchEvent(new w.Event('change'));
  await listo(w);
  prueba('el remitente, sus cuatro campos (lo que manda saveProfile)', JSON.stringify(ll.perfil[0]) === JSON.stringify({ name: 'Axel', title: 'Bar manager', email: '', phone: '' }), JSON.stringify(ll.perfil));
  campo('reply_to_email').value = 'axel@wjm'; campo('reply_to_email').dispatchEvent(new w.Event('change'));
  await listo(w);
  prueba('un correo mal escrito no se guarda y se dice', ll.ajustes.length === 0 && /"axel@wjm" is not an email/.test(txt(Z())));
  campo('reply_to_email').value = ' axel@wjm.com '; campo('reply_to_email').dispatchEvent(new w.Event('change'));
  await listo(w);
  const a = ll.ajustes[0] || {};
  prueba('el reply-to se guarda', a.reply_to_email === 'axel@wjm.com');
  prueba('…CON lo que ya tenía la locación (saveSettings borra lo que no le llega)', a.report_recipients === 'costs@wjm.com' && a.morning_recipients === 'gm@wjm.com', JSON.stringify(a));
  prueba('listo: quién firma y a dónde van las respuestas', /Ready/.test(txt(Z().querySelector('.alz-pie'))));
  campo('morning_recipients').value = 'gm@wjm.com, bar'; campo('morning_recipients').dispatchEvent(new w.Event('change'));
  await listo(w);
  prueba('en la lista de la mañana, uno mal escrito tampoco', ll.ajustes.length === 1 && /"bar" is not an email/.test(txt(Z())));
  Z().querySelector('[data-ir="uno"]').click();
  prueba('"Edit in step 1" lleva al paso 1', /STEP 1 OF 7/.test(txt(Z())));
  {
    const m = montar({ perfilFalla: true });
    await listo(m.w);
    const i = m.D.querySelector('#alWz input[data-k="name"]');
    i.value = 'Axel'; i.dispatchEvent(new m.w.Event('change'));
    await listo(m.w);
    prueba('si el remitente no se guarda, se dice', /Could not save who signs the orders/.test(txt(m.D.getElementById('alWz'))));
  }

  grupo('3. La bienvenida vieja no sale encima');
  {
    const ON = leer('src/onboarding.js');
    prueba('onboarding.js espera a que el asistente diga si se encarga', /BarStockDeskAlta[\s\S]{0,80}decidido[\s\S]{0,40}return;/.test(ON));
    const a1 = montar();
    await espera(40);
    prueba('locación nueva en el escritorio: el asistente se encarga', (await a1.w.BarStockDeskAlta.decidido) === true);
    const a2 = montar({ conConteo: true });
    await espera(40);
    prueba('con un conteo cerrado: no (la bienvenida decide como siempre)', (await a2.w.BarStockDeskAlta.decidido) === false);
    const a3 = montar({ telefono: true });
    await espera(40);
    prueba('en el teléfono el asistente no se abre y contesta al momento', !a3.D.getElementById('alWz') && (await a3.w.BarStockDeskAlta.decidido) === false);
  }

  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
