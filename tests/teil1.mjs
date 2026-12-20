import { server, browser, seite, lade, protokoll, warte, SP } from './lib.mjs'; import fs from 'node:fs';
import { execSync } from 'node:child_process';
const PORT = 4501, srv = server(PORT), b = await browser();
const { check, speichern } = protokoll('teil1.json');
let { p, fehler } = await seite(b, PORT);
const nav = async v => { await p.click(`#nav button[data-view="${v}"]`); await p.waitForTimeout(350); };
const ohneFehler = () => { const f = fehler.splice(0); return f.length ? { ok:false, befund:f.join(' | ').slice(0, 300), schwere:'Hoch' } : true; };

// ===== A Start & Navigation =====
await check({ nr:'A01', bereich:'Start', funktion:'App starten', schritt:'CRM-Adresse im Browser öffnen', erwartet:'Übersicht erscheint ohne Fehlermeldung' }, async () => {
  const t = await p.textContent('h1'); if(!/Übersicht/.test(t)) return { ok:false, befund:'Startseite: ' + t };
  return ohneFehler(); });
await check({ nr:'A02', bereich:'Start', funktion:'Alle Menüpunkte (leere Datenbank)', schritt:'Jeden Menüpunkt links einmal anklicken, ohne Kunden', erwartet:'Jede Seite öffnet; wo nötig Hinweis «Bitte zuerst einen Kunden erfassen»' }, async () => {
  const views = ['dashboard','clients','dossier','vergleich','converter','invoices','mail','settings'], leer = [];
  for(const v of views){ await nav(v); const txt = await p.textContent('#main'); if(txt.trim().length < 20) leer.push(v); }
  const r = ohneFehler(); if(r !== true) return r;
  return leer.length ? { ok:false, befund:'Leere Seite bei: ' + leer.join(', ') } : 'alle 8 Seiten öffnen';
});
await check({ nr:'A03', bereich:'Start', funktion:'E-Mail-Vorlagen ohne Kunden', schritt:'Menü «E-Mail-Vorlagen» ohne Kunden', erwartet:'Hinweis und Knopf «Neuer Kunde» wie auf den anderen Seiten' }, async () => {
  await nav('mail'); const btn = await p.locator('#main button').count();
  return btn ? true : { ok:false, schwere:'Niedrig', befund:'Nur Text «Bitte zuerst einen Kunden erfassen», kein Knopf zum Anlegen (anders als Dossier/Konverter/Vergleich).' }; });
await check({ nr:'A04', bereich:'Start', funktion:'Demo-Daten laden', schritt:'Einstellungen → «Demo-Daten laden»', erwartet:'3 Demo-Kunden, Übersicht zeigt sie' }, async () => {
  await nav('settings'); await p.click('#demoOn'); await p.waitForTimeout(1800);
  const n = await p.evaluate(() => S.clients.length); const r = ohneFehler(); if(r !== true) return r;
  return n === 3 ? '3 Kunden geladen' : { ok:false, befund:`${n} Kunden statt 3` }; });
await check({ nr:'A05', bereich:'Übersicht', funktion:'Kennzahlen', schritt:'Übersicht ansehen', erwartet:'Kunden total 3, offene Forderungen = Summe offener Rechnungen' }, async () => {
  await nav('dashboard');
  const k = await p.$$eval('.kpi b', els => els.map(e => e.textContent.trim()));
  const offen = await p.evaluate(() => chf(S.invoices.filter(i => ["offen","gemahnt"].includes(i.status)).reduce((a,i)=>a+invSum(i).total,0)));
  return k[0] === '3' && k[4] === offen ? `Kunden ${k[0]}, offene Forderungen ${k[4]}` : { ok:false, befund:'KPI: ' + k.join(' / ') }; });
await check({ nr:'A06', bereich:'Übersicht', funktion:'Steuerjahr wechseln', schritt:'Oben «Steuerjahr» auf ein anderes Jahr stellen', erwartet:'Übersicht zeigt das Jahr, Standardjahr wird gespeichert' }, async () => {
  const alt = await p.evaluate(() => S.settings.jahr);
  await p.selectOption('#dashYear', String(alt - 1)); await p.waitForTimeout(300);
  const neu = await p.evaluate(() => S.settings.jahr); const h = await p.textContent('h1');
  await p.selectOption('#dashYear', String(alt)); await p.waitForTimeout(200);
  return neu === alt - 1 && h.includes(String(alt - 1)) ? true : { ok:false, befund:`Jahr ${neu}, Titel ${h}` }; });
await check({ nr:'A07', bereich:'Übersicht', funktion:'Mandat öffnen', schritt:'In der Mandatsliste auf eine Zeile klicken', erwartet:'Dossier dieses Kunden öffnet' }, async () => {
  await p.click('#main tbody tr[data-client]'); await p.waitForTimeout(300);
  return /Dossier/.test(await p.textContent('h1')) ? true : { ok:false, befund:'kein Dossier geöffnet' }; });

// ===== B Kunden =====
await check({ nr:'B01', bereich:'Kunden', funktion:'Neuer Kunde', schritt:'Kunden → «+ Neuer Kunde», Name/Vorname/Adresse eintragen, Speichern, Seite neu laden', erwartet:'Kunde bleibt nach Neuladen erhalten' }, async () => {
  await nav('clients'); await p.click('#btnNew'); await p.waitForTimeout(300);
  await p.fill('[name=name]', 'Münzner'); await p.fill('[name=vorname]', 'Mike'); await p.fill('[name=strasse]', 'Seestrasse 5');
  await p.fill('[name=plz]', '8002'); await p.fill('[name=ort]', 'Zürich'); await p.fill('[name=email]', 'mike@example.ch');
  await p.click('#cform button[type=submit]'); await p.waitForTimeout(400);
  await p.reload(); await p.waitForTimeout(800);
  const c = await p.evaluate(() => S.clients.find(c => c.name === 'Münzner'));
  return c && c.ort === 'Zürich' ? 'gespeichert' : { ok:false, schwere:'Hoch', befund:'Kunde nach Neuladen nicht vorhanden' }; });
await check({ nr:'B02', bereich:'Kunden', funktion:'Neuer Kunde abbrechen', schritt:'«+ Neuer Kunde» klicken und ohne Speichern «Zurück zur Liste»', erwartet:'Es entsteht kein leerer Kunde' }, async () => {
  await nav('clients'); const vor = await p.evaluate(() => S.clients.length);
  await p.click('#btnNew'); await p.waitForTimeout(300); await p.click('#cancel'); await p.waitForTimeout(300);
  const nach = await p.evaluate(() => S.clients.length);
  return nach === vor ? true : { ok:false, schwere:'Mittel', befund:`Leerer Kunde «(ohne Namen)» bleibt in der Liste (${vor} → ${nach}). Er wird schon beim Klick angelegt.` }; });
await check({ nr:'B03', bereich:'Kunden', funktion:'Kind hinzufügen ohne Datenverlust', schritt:'Kunde bearbeiten, Beruf eintippen (nicht speichern), dann «+ Kind hinzufügen»', erwartet:'Eingetippter Beruf bleibt stehen' }, async () => {
  await p.evaluate(() => go('client', { clientId:S.clients.find(c => c.name === 'Münzner').id })); await p.waitForTimeout(300);
  await p.fill('[name=beruf]', 'Pflegefachmann'); await p.click('#addKid'); await p.waitForTimeout(300);
  const v = await p.inputValue('[name=beruf]');
  return v === 'Pflegefachmann' ? true : { ok:false, schwere:'Mittel', befund:'Ungespeicherte Eingaben gehen verloren, wenn ein Kind hinzugefügt oder entfernt wird (Seite wird neu gezeichnet).' }; });
await check({ nr:'B04', bereich:'Kunden', funktion:'Suche', schritt:'Kunden → im Suchfeld «Münz» tippen', erwartet:'Nur passende Kunden, Cursor bleibt im Feld' }, async () => {
  await nav('clients'); await p.click('#search'); await p.keyboard.type('Münz'); await p.waitForTimeout(200);
  const rows = await p.locator('#main tbody tr').count(); const fokus = await p.evaluate(() => document.activeElement?.id);
  await p.fill('#search', ''); await p.locator('#search').dispatchEvent('input');
  return rows === 1 && fokus === 'search' ? true : { ok:false, befund:`${rows} Treffer, Fokus ${fokus}` }; });
await check({ nr:'B05', bereich:'Kunden', funktion:'Steuerprofil steuert Checkliste', schritt:'Kunde bearbeiten → «Säule 3a einbezahlt» ankreuzen → Speichern → Dossier', erwartet:'Checkliste enthält «Bescheinigung Säule 3a»' }, async () => {
  const id = await p.evaluate(() => S.clients.find(c => c.name === 'Münzner').id);
  await p.evaluate(id => go('client', { clientId:id }), id); await p.waitForTimeout(300);
  await p.check('[name=pf_saeule3a]'); await p.click('#cform button[type=submit]'); await p.waitForTimeout(300);
  await p.evaluate(id => go('dossier', { clientId:id, jahr:'2025' }), id); await p.waitForTimeout(300);
  return /Säule 3a/.test(await p.textContent('#main')) ? true : { ok:false, befund:'Punkt fehlt' }; });
await check({ nr:'B06', bereich:'Kunden', funktion:'Kunde mit Sonderzeichen', schritt:'Name «<b>Test</b> & Co» eintragen und speichern', erwartet:'Wird als Text angezeigt, nichts wird ausgeführt' }, async () => {
  await nav('clients'); await p.click('#btnNew'); await p.waitForTimeout(300);
  await p.fill('[name=name]', '<img src=x onerror="window.__xss=1"><b>Test</b> & Co'); await p.click('#cform button[type=submit]'); await p.waitForTimeout(300);
  await nav('clients'); await nav('dashboard'); await nav('dossier');
  const xss = await p.evaluate(() => window.__xss);
  return xss ? { ok:false, schwere:'Hoch', befund:'HTML im Namen wird ausgeführt' } : 'korrekt als Text dargestellt'; });
await check({ nr:'B07', bereich:'Kunden', funktion:'Kunde löschen', schritt:'Kunde bearbeiten → «Kunde löschen» → bestätigen', erwartet:'Kunde samt Dossiers, Dokumenten, Rechnungen und Vergleichen weg' }, async () => {
  const id = await p.evaluate(() => S.clients.find(c => /Test/.test(c.name)).id);
  await p.evaluate(id => go('client', { clientId:id }), id); await p.waitForTimeout(300);
  await p.click('#del'); await p.waitForTimeout(500);
  const rest = await p.evaluate(id => [S.clients, S.dossiers, S.docs, S.invoices].some(l => l.some(x => x.id === id || x.clientId === id)), id);
  await p.reload(); await p.waitForTimeout(800);
  const nachReload = await p.evaluate(id => S.clients.some(c => c.id === id), id);
  return !rest && !nachReload ? true : { ok:false, schwere:'Hoch', befund:'Reste bleiben' }; });

// ===== C Dossier & Checkliste =====
const demo = await p.evaluate(() => S.clients.find(c => c.mandat === 'D-101').id);
const jahr = String(await p.evaluate(() => S.settings.jahr));
const oeffne = async () => { await p.evaluate(([id,j]) => go('dossier', { clientId:id, jahr:j }), [demo, jahr]); await p.waitForTimeout(350); };
await check({ nr:'C01', bereich:'Dossier', funktion:'Status, Frist, Eingereicht', schritt:'Dossier → Status «In Bearbeitung», Frist und Eingereicht-Datum setzen, neu laden', erwartet:'Werte bleiben erhalten, Übersicht zeigt Status' }, async () => {
  await oeffne(); await p.selectOption('#dosStatus', 'bearbeitung'); await p.waitForTimeout(250);
  await p.fill('#dosFrist', `${+jahr + 1}-09-30`); await p.locator('#dosFrist').dispatchEvent('change'); await p.waitForTimeout(250);
  await p.reload(); await p.waitForTimeout(800); await oeffne();
  const d = await p.evaluate(([id,j]) => dossierOf(id, j), [demo, jahr]);
  return d.status === 'bearbeitung' && d.frist ? true : { ok:false, befund:JSON.stringify(d).slice(0,120) }; });
await check({ nr:'C02', bereich:'Dossier', funktion:'Checklistenpunkt abhaken', schritt:'Häkchen bei einem offenen Punkt setzen', erwartet:'Fortschritt steigt, bleibt nach Neuladen' }, async () => {
  await oeffne(); const vor = await p.evaluate(([id,j]) => checklistStats(buildChecklist(clientById(id), j)).done, [demo, jahr]);
  await p.locator('.chk:not(:checked):not(:disabled)').first().check(); await p.waitForTimeout(300);
  await p.reload(); await p.waitForTimeout(800);
  const nach = await p.evaluate(([id,j]) => checklistStats(buildChecklist(clientById(id), j)).done, [demo, jahr]);
  return nach === vor + 1 ? `${vor} → ${nach} erledigt` : { ok:false, befund:`${vor} → ${nach}` }; });
await check({ nr:'C03', bereich:'Dossier', funktion:'«nicht nötig»', schritt:'Bei einem Punkt «nicht nötig» klicken', erwartet:'Punkt durchgestrichen, zählt nicht mehr zum Total' }, async () => {
  await oeffne(); const vor = await p.evaluate(([id,j]) => checklistStats(buildChecklist(clientById(id), j)).total, [demo, jahr]);
  await p.locator('[data-na]').first().click(); await p.waitForTimeout(300);
  const nach = await p.evaluate(([id,j]) => checklistStats(buildChecklist(clientById(id), j)).total, [demo, jahr]);
  await p.locator('[data-na]').first().click(); await p.waitForTimeout(300);
  return nach === vor - 1 ? true : { ok:false, befund:`Total ${vor} → ${nach}` }; });
await check({ nr:'C04', bereich:'Dossier', funktion:'Notiz zu Punkt', schritt:'«Notiz» klicken, Text eingeben', erwartet:'Notiz erscheint beim Punkt' }, async () => {
  await oeffne(); p.__dialoge.push('Kommt per Post');
  await p.locator('[data-note]').first().click(); await p.waitForTimeout(300);
  return /Kommt per Post/.test(await p.textContent('#main')) ? true : { ok:false, befund:'Notiz nicht sichtbar' }; });
await check({ nr:'C05', bereich:'Dossier', funktion:'Eigener Punkt', schritt:'«+ Eigener Punkt» → Bezeichnung eingeben', erwartet:'Neuer Punkt in der Checkliste' }, async () => {
  await oeffne(); p.__dialoge.push('Bestätigung Arbeitgeber Homeoffice');
  await p.click('#addItem'); await p.waitForTimeout(300);
  return /Homeoffice/.test(await p.textContent('#main')) ? true : { ok:false, befund:'Punkt fehlt' }; });
await check({ nr:'C06', bereich:'Dossier', funktion:'Eigenen Punkt entfernen', schritt:'Einen eigenen Punkt wieder löschen', erwartet:'Es gibt eine Möglichkeit zum Entfernen' }, async () => {
  const n = await p.locator('[data-xdel]').count();
  if(n){ await p.locator('[data-xdel]').first().click(); await p.waitForTimeout(300); if(/Homeoffice/.test(await p.textContent('#main'))) return { ok:false, befund:'Löschen wirkt nicht' }; }
  return n ? 'gelöscht' : { ok:false, schwere:'Niedrig', befund:'Eigene Punkte lassen sich nicht löschen, nur auf «nicht nötig» setzen.' }; });
await check({ nr:'C07', bereich:'Dossier', funktion:'Ansicht umschalten', schritt:'«Ansicht: Kundensicht / Register» klicken', erwartet:'Gliederung wechselt zwischen Kategorien 0–6 und Registern' }, async () => {
  await oeffne(); const a = await p.textContent('#clView'); await p.click('#clView'); await p.waitForTimeout(200);
  const b2 = await p.textContent('#clView'); await p.click('#clView'); await p.waitForTimeout(200);
  return a !== b2 ? `${a.trim()} ↔ ${b2.trim()}` : { ok:false, befund:'kein Wechsel' }; });
await check({ nr:'C08', bereich:'Dossier', funktion:'Checkliste als Word', schritt:'«nur Word»', erwartet:'.docx lässt sich öffnen und enthält Kundenname und Punkte' }, async () => {
  await oeffne(); const d = await lade(p, () => p.click('#clWord'));
  const xml = execSync(`unzip -p "${d.pfad}" word/document.xml`).toString();
  return xml.includes('Beispiel') && xml.includes('Checkliste') ? `${d.name} (${d.groesse} Bytes)` : { ok:false, befund:'Inhalt fehlt' }; });
await check({ nr:'C09', bereich:'Dossier', funktion:'Checkliste als PDF', schritt:'«nur PDF»', erwartet:'PDF öffnet, Kopf mit Marke, alle Gruppen' }, async () => {
  const d = await lade(p, () => p.click('#clPdf'));
  const head = fs.readFileSync(d.pfad).slice(0, 5).toString();
  return head === '%PDF-' && d.groesse > 2000 ? `${d.name} (${d.groesse} Bytes)` : { ok:false, befund:'keine gültige PDF' }; });
await check({ nr:'C10', bereich:'Dossier', funktion:'Checkliste Word + PDF zusammen', schritt:'«Checkliste (Word + PDF)»', erwartet:'Zwei Dateien werden gespeichert' }, async () => {
  const dls = []; p.on('download', d => dls.push(d.suggestedFilename()));
  await p.click('#clBeide'); await p.waitForTimeout(2500); p.removeAllListeners('download');
  return dls.length === 2 ? dls.join(' + ') : { ok:false, befund:`${dls.length} Dateien` }; });
await check({ nr:'C11', bereich:'Dossier', funktion:'Checkliste Text und CSV', schritt:'«Text (.txt)» und «Excel (.csv)»', erwartet:'Beide Dateien, CSV mit Umlauten korrekt (BOM)' }, async () => {
  const t = await lade(p, () => p.click('#clTxt')); const c = await lade(p, () => p.click('#clCsv'));
  const csv = fs.readFileSync(c.pfad); const bom = csv[0] === 0xEF && csv[1] === 0xBB;
  return bom && fs.readFileSync(t.pfad, 'utf8').includes('CHECKLISTE') ? true : { ok:false, befund:'BOM oder Inhalt fehlt' }; });
await check({ nr:'C12', bereich:'Dossier', funktion:'Drucken', schritt:'«Drucken» oben und bei der Checkliste', erwartet:'Druckdialog öffnet, gedruckt wird nur der Checklistenbogen' }, async () => {
  const vor = await p.evaluate(() => window.__prints);
  await p.click('#printCl'); await p.click('#clPrint');
  await p.emulateMedia({ media:'print' }); const sichtbar = await p.isVisible('.print-sheet'); await p.emulateMedia({ media:'screen' });
  const n = await p.evaluate(() => window.__prints) - vor;
  return n === 2 && sichtbar ? true : { ok:false, befund:`Druck ${n}×, Bogen sichtbar ${sichtbar}` }; });
await check({ nr:'C13', bereich:'Dossier', funktion:'Offene Punkte kopieren', schritt:'«Offene Punkte kopieren»', erwartet:'Liste in der Zwischenablage' }, async () => {
  await p.click('#copyOpen'); await p.waitForTimeout(200);
  const t = await p.evaluate(() => navigator.clipboard.readText());
  return t.startsWith('- ') ? `${t.split('\n').length} Zeilen` : { ok:false, befund:'leer' }; });
await check({ nr:'C14', bereich:'Dossier', funktion:'Unterlagen anfordern', schritt:'«✉ Unterlagen anfordern»', erwartet:'E-Mail-Vorlage mit offenen Punkten' }, async () => {
  await oeffne(); await p.click('#mailReq'); await p.waitForTimeout(300);
  const body = await p.inputValue('#mBody'); return /Unterlagen/.test(body) && body.includes('- ') ? true : { ok:false, befund:'Vorlage leer' }; });
await check({ nr:'C15', bereich:'Dossier', funktion:'Jahr wechseln', schritt:'Jahr-Auswahl im Dossier ändern', erwartet:'Dossier des anderen Jahres, ohne Fehler' }, async () => {
  await oeffne(); await p.selectOption('#dosYear', String(+jahr - 1)); await p.waitForTimeout(300);
  const h = await p.textContent('h1'); return h.includes(String(+jahr - 1)) ? ohneFehler() : { ok:false, befund:h }; });
await check({ nr:'C16', bereich:'Dossier', funktion:'Dossier ohne Kunde gewählt', schritt:'Menü «Dossier» direkt öffnen', erwartet:'Erster Kunde wird angezeigt' }, async () => {
  await p.evaluate(() => { S.clientId = null; }); await nav('dossier'); return /Dossier/.test(await p.textContent('h1')) ? true : { ok:false, befund:'kein Dossier' }; });

speichern(); await b.close(); srv.close();
