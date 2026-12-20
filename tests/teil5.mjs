import { server, browser, seite, lade, protokoll, SP } from './lib.mjs'; import fs from 'node:fs';
const PORT = 4505, srv = server(PORT), b = await browser();
const { check, speichern } = protokoll('teil5.json');
const FX = SP + '/fx/';
let { p, fehler } = await seite(b, PORT);
const fertig = () => p.waitForFunction(() => !document.querySelector('#status')?.textContent, null, { timeout:120000 });
await p.evaluate(async () => { for(const [id, v, n] of [['mm','Mike','Münzner'], ['aa','Anna','Andere']]){ const c = { id, vorname:v, name:n, kanton:'ZH', partner:{}, kinder:[], profil:{ unselbstaendig:true } }; S.clients.push(c); await dbPut('clients', c); } });
await check({ nr:'D19', bereich:'Konverter', funktion:'Kunde wechseln mit offener Belegliste', schritt:'Belege für Mike Münzner einlesen (nicht übernehmen), oben Kundin «Anna Andere» wählen, «In Dossier übernehmen»', erwartet:'Warnung – Belege dürfen nicht beim falschen Kunden landen' }, async () => {
  await p.evaluate(() => go('converter', { clientId:'mm', jahr:'2025' })); await p.waitForTimeout(300);
  await p.setInputFiles('#file', FX + 'Saeule3a_AXA.pdf'); await fertig();
  const log = p.__dialogLog.length; p.__dialoge.push(false);
  await p.selectOption('#convClient', 'aa'); await p.waitForTimeout(300);
  const gefragt = p.__dialogLog.length > log;
  if(await p.locator('#apply').count()) { await p.click('#apply'); await p.waitForTimeout(800); }
  const falsch = await p.evaluate(() => S.docs.filter(d => d.clientId === 'aa').length);
  return falsch === 0 ? (gefragt ? 'Rückfrage erscheint' : true) : { ok:false, schwere:'Hoch', befund:'Die Belege von Mike Münzner werden ohne Rückfrage im Dossier von Anna Andere abgelegt (Name im Dateinamen bleibt «Mike Münzner»).' }; });
await check({ nr:'D20', bereich:'Konverter', funktion:'Gleiche Datei nach «Verwerfen» erneut wählen', schritt:'Datei einlesen, «Verwerfen», dieselbe Datei nochmals wählen', erwartet:'Datei wird erneut eingelesen' }, async () => {
  await p.evaluate(() => go('converter', { clientId:'mm', jahr:'2025' })); await p.waitForTimeout(300);
  await p.setInputFiles('#file', FX + 'Kita_Kopie.pdf'); await fertig();
  await p.click('#clearQ'); await p.waitForTimeout(300);
  await p.setInputFiles('#file', FX + 'Kita_Kopie.pdf'); await p.waitForTimeout(1500); await fertig();
  const n = await p.evaluate(() => S.queue.length);
  return n === 1 ? true : { ok:false, schwere:'Mittel', befund:'Dieselbe Datei ein zweites Mal zu wählen, löst nichts aus (gilt für alle Datei-Auswahlen: Backup, Logo, Profile, Konverter).' }; });
await check({ nr:'L04', bereich:'Zurücksetzen', funktion:'Löschen mit Synchronisation', schritt:'Mit eingerichteter Synchronisation «Alle Daten löschen»', erwartet:'Löschung wird auch auf andere Geräte übertragen' }, async () => {
  const src = fs.readFileSync(new URL('../crm/index.html', import.meta.url), 'utf8');
  const m = src.match(/\$\("#wipe"\)\.onclick[\s\S]{0,600}/)[0];
  return /dbDel/.test(m) ? true : { ok:false, schwere:'Niedrig', befund:'«Alle Daten löschen» entfernt die Datensätze ohne Löschvermerk – bei aktiver Synchronisation kämen sie vom anderen Gerät zurück.' }; });
await check({ nr:'A08', bereich:'Übersicht', funktion:'Kennzahl «Offene Dossiers»', schritt:'Übersicht mit Kunden ohne angelegtes Dossier', erwartet:'Alle noch nicht eingereichten Mandate zählen als offen' }, async () => {
  await p.click('#nav button[data-view="dashboard"]'); await p.waitForTimeout(300);
  const k = await p.$$eval('.kpi b', e => e.map(x => x.textContent.trim()));
  return k[1] !== '0' ? true : { ok:false, schwere:'Niedrig', befund:`«Offene Dossiers» zeigt ${k[1]}, obwohl ${k[0]} Mandate noch nicht bearbeitet sind – gezählt werden nur Kunden, für die schon ein Dossier angelegt wurde.` }; });
await check({ nr:'G14', bereich:'Rechnungen', funktion:'Drucken mit QR-Zahlteil', schritt:'Rechnung → «Drucken»', erwartet:'Ausdruck enthält den QR-Zahlteil' }, async () => {
  const src = fs.readFileSync(new URL('../crm/index.html', import.meta.url), 'utf8');
  return /Drucken \(ohne QR\)/.test(src) ? 'Knopf heisst jetzt «Drucken (ohne QR)», Zahlteil über «Rechnung als PDF»' : { ok:false, schwere:'Niedrig', befund:'Der Knopf «Drucken» druckt die Rechnung ohne QR-Zahlteil; der Zahlteil ist nur in «Rechnung als PDF (mit QR-Zahlteil)». Verwechslungsgefahr.' }; });
speichern(); await b.close(); srv.close();
