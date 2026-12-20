/* Gemeinsame Bausteine für die Systemtests des Steuer-CRM. */
import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import os from 'node:os';
/* Arbeitsordner für Testbelege und Downloads (ausserhalb des Projekts) */
export const SP = process.env.CRM_TEST_DIR || path.join(os.tmpdir(), 'crm-systemtest');
for(const d of ['fx', 'out']) fs.mkdirSync(path.join(SP, d), { recursive:true });
export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const CHROME = process.env.CRM_CHROME || undefined;   // leer = Chromium von Playwright
const MIME = { '.js':'application/javascript', '.mjs':'application/javascript', '.wasm':'application/wasm', '.gz':'application/gzip',
  '.json':'application/json', '.html':'text/html; charset=utf-8', '.png':'image/png', '.pdf':'application/pdf' };
export function server(port){
  const s = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if(fs.existsSync(f) && fs.statSync(f).isFile()){ r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }
    else { r.writeHead(404); r.end(); }
  });
  s.listen(port); return s;
}
export async function browser(){ return chromium.launch(CHROME ? { executablePath: CHROME } : {}); }
/* Neue Seite mit abgefangenen Browser-Funktionen (Drucken, Fenster, Dialoge). */
export async function seite(b, port, opt = {}){
  const ctx = await b.newContext({ acceptDownloads:true, permissions:['clipboard-read','clipboard-write'], viewport:{ width:1400, height:1000 } });
  const p = await ctx.newPage();
  const fehler = [];
  p.on('pageerror', e => fehler.push('JS-Fehler: ' + e.message));
  p.on('console', m => { if(m.type() === 'error' && !/favicon|ERR_|404|net::/.test(m.text())) fehler.push('Konsole: ' + m.text()); });
  p.__dialoge = [];          // Antworten für prompt()/confirm(): Werte nacheinander
  p.__dialogLog = [];
  p.on('dialog', async d => {
    p.__dialogLog.push(d.type() + ': ' + d.message());
    const a = p.__dialoge.length ? p.__dialoge.shift() : (d.type() === 'prompt' ? '' : true);
    if(a === false) await d.dismiss(); else await d.accept(typeof a === 'string' ? a : undefined);
  });
  await p.addInitScript(() => {
    window.__prints = 0; window.print = () => { window.__prints++; };
    window.__opened = [];
    window.open = (url) => { window.__opened.push(url || ''); const doc = { written:'', write(t){ this.written += t; }, close(){} };
      const w = { document:doc, print(){ window.__prints++; }, close(){} }; window.__lastWin = w; return w; };
  });
  await p.goto(`http://localhost:${port}/crm/index.html`);
  await p.waitForTimeout(700);
  return { ctx, p, fehler };
}
/* Download abfangen und speichern */
export async function lade(p, klick, name){
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout:20000 }), klick()]);
  const ziel = path.join(SP, 'out', name || dl.suggestedFilename());
  await dl.saveAs(ziel);
  return { pfad:ziel, name:dl.suggestedFilename(), groesse:fs.statSync(ziel).size };
}
/* Ergebnisprotokoll */
export function protokoll(datei){
  const liste = [];
  const check = async (o, fn) => {
    const e = { nr:o.nr, bereich:o.bereich, funktion:o.funktion, schritt:o.schritt, erwartet:o.erwartet,
                ist:'', ergebnis:'OK', schwere:'', befund:'', pruefung:o.pruefung || o.schritt };
    try{
      const r = await fn();
      if(r === true || r === undefined) e.ist = 'wie erwartet';
      else if(typeof r === 'string') e.ist = r;
      else { e.ist = r.ist || ''; if(r.ok === false){ e.ergebnis = 'FEHLER'; e.schwere = r.schwere || 'Mittel'; e.befund = r.befund || ''; }
             if(r.hinweis){ e.ergebnis = e.ergebnis === 'OK' ? 'HINWEIS' : e.ergebnis; e.befund = (e.befund ? e.befund + ' ' : '') + r.hinweis; e.schwere = e.schwere || r.schwere || 'Niedrig'; } }
    }catch(err){ e.ergebnis = 'FEHLER'; e.schwere = 'Hoch'; e.ist = 'Abbruch'; e.befund = String(err.message || err).split('\n')[0].slice(0, 300); }
    liste.push(e);
    console.log(`${e.ergebnis.padEnd(7)} ${e.nr} ${e.funktion}${e.befund ? ' – ' + e.befund : ''}`);
  };
  const speichern = () => fs.writeFileSync(path.join(SP, 'out', datei), JSON.stringify(liste, null, 1));
  return { check, speichern, liste };
}
export const warte = ms => new Promise(r => setTimeout(r, ms));
