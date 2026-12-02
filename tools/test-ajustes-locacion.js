#!/usr/bin/env node
/*
 * ── Guardar los ajustes de la locación no borra lo que no se toca ─────
 *
 * saveSettings hace un upsert de la fila de location_settings, y ponía a
 * vacío lo que no le llegaba: reply_to_email a null y report_recipients
 * a ''. La bienvenida de antes (onboarding.js) guarda SÓLO el reply-to,
 * así que borraba los destinatarios de los reportes de la locación. Los
 * demás sitios tenían que acordarse de mandarlo todo (y dos lo decían en
 * un comentario). Ahora cada columna va sólo si quien guarda la trae,
 * como ya iba morning_recipients: con merge-duplicates, una columna que
 * no está en el cuerpo no se toca.
 */
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const leer = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let ok = 0, mal = 0;
function prueba(n, c, d) {
  if (c) { ok++; console.log('  ok   ' + n); }
  else { mal++; console.log('  MAL  ' + n + (d ? '   → ' + d : '')); }
}
const grupo = t => console.log('\n' + t);

function montar() {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://x.test/', runScripts: 'outside-only' });
  const w = dom.window;
  w.BARSTOCK_CONFIG = { SUPABASE_URL: 'https://sb', SUPABASE_KEY: 'k', ACCOUNT_ID: 'wjm', LOCATION_NAME: 'The Jockey Tavern' };
  const cuerpos = [];
  w.fetch = async (u, op) => {
    if (/\/locations\?/.test(u)) return { ok: true, json: async () => [{ id: 'loc-j' }] };
    if (op && op.method === 'POST' && /location_settings/.test(u)) { cuerpos.push(JSON.parse(op.body)[0]); return { ok: true, text: async () => '' }; }
    return { ok: true, json: async () => [], text: async () => '' };
  };
  w.eval(leer('src/location-settings.js'));
  return { w, cuerpos };
}

(async () => {
  grupo('1. Sólo lo que se trae');
  {
    const { w, cuerpos } = montar();
    await w.BarStockLocationSettings.saveSettings({ reply_to_email: 'gm@jockey.test' });
    const c = cuerpos[0] || {};
    prueba('el reply-to se guarda', c.reply_to_email === 'gm@jockey.test' && c.location_id === 'loc-j', JSON.stringify(c));
    prueba('sin report_recipients en el cuerpo: no se borran', !('report_recipients' in c), JSON.stringify(c));
    prueba('ni morning_recipients', !('morning_recipients' in c));
    await w.BarStockLocationSettings.saveSettings({ report_recipients: 'a@x.test' });
    prueba('y al revés: guardar sólo los destinatarios no borra el reply-to', !('reply_to_email' in cuerpos[1]) && cuerpos[1].report_recipients === 'a@x.test', JSON.stringify(cuerpos[1]));
  }
  grupo('2. Lo que se trae vacío SÍ se vacía (borrar a propósito)');
  {
    const { w, cuerpos } = montar();
    await w.BarStockLocationSettings.saveSettings({ reply_to_email: '', report_recipients: '', morning_recipients: '' });
    const c = cuerpos[0];
    prueba('reply-to a null, las listas a vacío', c.reply_to_email === null && c.report_recipients === '' && c.morning_recipients === '', JSON.stringify(c));
  }
  grupo('3. Los comentarios ya no mandan a "guardar todo para no borrar"');
  {
    prueba('morning-report y alta-locacion no dicen que saveSettings vacía lo que no le llega',
      !/saveSettings pone a vac[ií]o lo que no le\s*\/\/\s*llega|saveSettings pone a vac[ií]o lo que no le llega/.test(leer('src/morning-report.js') + leer('src/alta-locacion.js')));
  }
  console.log(`\n${ok} ok, ${mal} mal`);
  process.exit(mal ? 1 : 0);
})();
