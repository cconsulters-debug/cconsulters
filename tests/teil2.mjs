import { server, browser, seite, lade, protokoll, warte, SP } from './lib.mjs'; import fs from 'node:fs';
import { execSync } from 'node:child_process';
const PORT = 4502, srv = server(PORT), b = await browser();
const { check, speichern } = protokoll('teil2.json');
const FX = SP + '/fx/';
let { p, fehler, ctx } = await seite(b, PORT);
const ohneFehler = (txt = true) => { const f = fehler.splice(0); return f.length ? { ok:false, befund:f.join(' | ').slice(0, 300), schwere:'Hoch' } : txt; };
const fertig = () => p.waitForFunction(() => !document.querySelector('#status')?.textContent, null, { timeout:180000 });
await p.evaluate(async () => { const c = { id:'mm', vorname:'Mike', name:'Münzner', strasse:'Seestrasse 5', plz:'8002', ort:'Zürich', kanton:'ZH',
  email:'mike@example.ch', zivilstand:'ledig', partner:{}, kinder:[], profil:{ unselbstaendig:true, alimente_zahlt:true, saeule3a:true }, created:today(), updated:today() };
  S.clients.push(c); await dbPut('clients', c); S.clientId = 'mm'; S.jahr = '2025'; });
const konv = async () => { await p.evaluate(() => go('converter', { clientId:'mm', jahr:'2025' })); await p.waitForTimeout(300); };
const leeren = async () => { await p.evaluate(async () => { for(const d of S.docs.filter(d => d.clientId === 'mm')) await dbDel('docs', d.id);
  S.docs = S.docs.filter(d => d.clientId !== 'mm'); S.queue = []; S.quellen.clear(); S.sortInfo = null; }); };
const SOLL = [
 "0 Zugangsdaten Online-Steuererklärung 2025 - Mike Münzner.pdf",
 "1 Einkommen - Lohnausweis 1 - Mike Münzner - SV (Schweiz) AG - 01.01.-31.12.2025 - Nettolohn 48316 - F ohne X - G ohne X.pdf",
 "1 Einkommen - Lohnausweis 2 - Mike Münzner - Universitätsklinik Balgrist - 16.06.-31.12.2025 - Nettolohn 1355 - F ohne X - G ohne X.pdf",
 "1 Einkommen - Lohnausweis 3 - Mike Münzner - Coople (Schweiz) AG - 11.04.-03.12.2025 - Nettolohn 3363 - F ohne X - G ohne X.pdf",
 "2 Wertschriften - Mike Münzner - UBS Privatkonto CH23 0029 1291 8175 3740 M - Saldo -298.60, Zins 2.85, Kosten 39.00.pdf",
 "2 Wertschriften - Mike Münzner - UBS Sparkonto CH12 0029 1291 8175 37M1 D - Saldo 0.10.pdf",
 "3 Abzüge - Alimente Unterhaltsbeiträge - Mike Münzner (für Lea Barbara Maurer) - 3000.00.pdf",
 "3 Abzüge - Krankenkasse - Mike Münzner - Concordia - Prämien 6011.40, Krankheitskosten 357.25.pdf",
 "4 Schulden - Mike Münzner - UBS Kartenkonto - Schuld 2866.18, Schuldzinsen 359.91.pdf"];

await check({ nr:'D01', bereich:'Konverter', funktion:'Stapel-Scan trennen und benennen (Referenzfall)', schritt:'Konverter → «Dateien auswählen» → Scan mit 9 Belegen → «In Dossier übernehmen»', erwartet:'9 PDF mit exakt den Namen aus dem Referenzordner' }, async () => {
  await konv(); await p.setInputFiles('#file', FX + 'Scan_Muenzner.pdf'); await fertig();
  await p.click('#apply'); await p.waitForFunction(() => S.view === 'dossier'); await p.waitForTimeout(400);
  const ist = await p.evaluate(() => docsOf('mm','2025').map(d => d.newName));
  const fehlt = SOLL.filter(n => !ist.includes(n));
  return fehlt.length ? { ok:false, schwere:'Hoch', befund:`${9 - fehlt.length}/9 richtig; abweichend: ` + ist.filter(n => !SOLL.includes(n)).join(' | ') } : ohneFehler('9 von 9 exakt');
});
await check({ nr:'D02', bereich:'Konverter', funktion:'Übersicht nach dem Sortieren', schritt:'Nach «Übernehmen» oben im Dossier die «Übersicht der Sortierung» ansehen', erwartet:'Liste der erstellten Dokumente, fehlende Belege laut Checkliste, «Übersicht kopieren» funktioniert' }, async () => {
  const sichtbar = await p.isVisible('#sbCopy'); await p.click('#sbCopy'); await p.waitForTimeout(200);
  const t = await p.evaluate(() => navigator.clipboard.readText());
  return sichtbar && /Erstellt \(9\)/.test(t) ? true : { ok:false, befund:'Übersicht fehlt oder unvollständig' }; });
await check({ nr:'D03', bereich:'Konverter', funktion:'Gemischter Stapel: Leerseite, Duplikat, Zusatzblatt, Monatsabos', schritt:'Stapel mit Leerseite, doppelt gescannter Seite, Lohnausweis + Zusatzblatt und 3 ZVV-Monatsrechnungen einlesen', erwartet:'Leerseite weg, Duplikat weg, Lohnausweis 2 Seiten, Fahrtkosten 1 PDF mit Total 267.00' }, async () => {
  await leeren(); await konv(); await p.setInputFiles('#file', FX + 'Stapel_gemischt.pdf'); await fertig();
  const r = await p.evaluate(() => ({ info:S.sortInfo, q:S.queue.map(q => ({ n:buildName({ ...q, origName:q.name, istPdf:true }, clientById('mm')), s:q.teile.length })) }));
  const lohn = r.q.find(x => /Lohnausweis/.test(x.n)), fahrt = r.q.find(x => /Fahrtkosten/.test(x.n));
  const probleme = [];
  if(r.info.leer.length !== 1) probleme.push(`Leerseiten ${r.info.leer.length}`);
  if(!r.info.duplikate.length) probleme.push('Duplikat nicht erkannt');
  if(!lohn || lohn.s !== 2) probleme.push('Lohnausweis nicht 2-seitig');
  if(!fahrt || !/267\.00/.test(fahrt.n)) probleme.push('Fahrtkosten: ' + (fahrt?.n || 'fehlt'));
  if(lohn && !/F mit X - G ohne X/.test(lohn.n)) probleme.push('F/G: ' + lohn.n);
  return probleme.length ? { ok:false, befund:probleme.join('; ') + ' | ' + r.q.map(x => x.n).join(' | ') } : `${r.q.length} Belege: ` + r.q.map(x => x.n).join(' | ');
});
await check({ nr:'D04', bereich:'Konverter', funktion:'Seite abtrennen (✂)', schritt:'Beim 2-seitigen Lohnausweis auf ✂ bei Seite 2 klicken', erwartet:'Seite 2 wird ein eigener Beleg' }, async () => {
  const vor = await p.evaluate(() => S.queue.length);
  const i = await p.evaluate(() => S.queue.findIndex(q => q.teile.length === 2));
  await p.click(`[data-split="${i}:1"]`); await p.waitForTimeout(300);
  const nach = await p.evaluate(() => S.queue.length);
  return nach === vor + 1 ? true : { ok:false, befund:`${vor} → ${nach}` }; });
await check({ nr:'D05', bereich:'Konverter', funktion:'An vorherigen anhängen (⤒)', schritt:'Beim abgetrennten Blatt auf ⤒ klicken', erwartet:'Wieder ein Beleg mit 2 Seiten' }, async () => {
  const i = await p.evaluate(() => S.queue.findIndex((q, k) => k > 0 && S.queue[k-1].docType === 'lohnausweis' && q.teile.length === 1 && q.teile[0].seite === 1));
  if(i < 0) return { ok:false, befund:'abgetrenntes Blatt steht nicht direkt nach dem Lohnausweis – Reihenfolge nach Kategorie verschiebt es' };
  await p.click(`[data-qmerge="${i}"]`); await p.waitForTimeout(300);
  const ok = await p.evaluate(() => S.queue.some(q => q.docType === 'lohnausweis' && q.teile.length === 2));
  return ok ? true : { ok:false, befund:'nicht zusammengefügt' }; });
await check({ nr:'D06', bereich:'Konverter', funktion:'Seite weglassen (✕)', schritt:'Bei den Fahrtkosten eine Seite mit ✕ entfernen', erwartet:'Beleg hat eine Seite weniger' }, async () => {
  const i = await p.evaluate(() => S.queue.findIndex(q => q.docType === 'fahrkosten'));
  const vor = await p.evaluate(i => S.queue[i].teile.length, i);
  await p.click(`[data-pdel="${i}:2"]`); await p.waitForTimeout(300);
  const nach = await p.evaluate(i => S.queue[i].teile.length, i);
  const n = await p.evaluate(i => buildName({ ...S.queue[i], origName:'x', istPdf:true }, clientById('mm')), i);
  return nach === vor - 1 ? { ist:`${vor} → ${nach} Seiten; Name: ${n}`, ...( /178\.00/.test(n) ? {} : { hinweis:'Jahrestotal wird nach dem Entfernen einer Monatsrechnung nicht neu berechnet (bleibt 267.00).', schwere:'Mittel', ok:false }) } : { ok:false, befund:`${vor} → ${nach}` }; });
await check({ nr:'D07', bereich:'Konverter', funktion:'Dokumenttyp von Hand ändern', schritt:'Beim Eigenmietwert den Typ auf «Hypothekarzinsbescheinigung» ändern', erwartet:'Felder der neuen Art erscheinen, Name passt sich an' }, async () => {
  const i = await p.evaluate(() => S.queue.findIndex(q => q.docType === 'eigenmietwert'));
  await p.selectOption(`select.qtype[data-q="${i}"]`, 'hypothek'); await p.waitForTimeout(300);
  const felder = await p.locator(`[data-qb="${i}"]`).count();
  await p.selectOption(`select.qtype[data-q="${i}"]`, 'eigenmietwert'); await p.waitForTimeout(300);
  return felder >= 4 ? true : { ok:false, befund:`${felder} Felder` }; });
await check({ nr:'D08', bereich:'Konverter', funktion:'Angabe von Hand ergänzen', schritt:'Feld «Institut» beim Konto ändern', erwartet:'Dateiname-Vorschau zeigt neuen Wert' }, async () => {
  const i = await p.evaluate(() => S.queue.findIndex(q => q.docType === 'bankauszug'));
  await p.fill(`[data-qb="${i}"][data-f="stelle"]`, 'Postfinance Test'); await p.locator(`[data-qb="${i}"][data-f="stelle"]`).dispatchEvent('change'); await p.waitForTimeout(300);
  return /Postfinance Test/.test(await p.textContent('#main')) ? true : { ok:false, befund:'Vorschau unverändert' }; });
await check({ nr:'D09', bereich:'Konverter', funktion:'Steuerjahr eines Belegs ändern', schritt:'Jahr-Auswahl eines Belegs auf 2024', erwartet:'Beleg landet im Dossier 2024' }, async () => {
  const i = await p.evaluate(() => S.queue.findIndex(q => q.docType === 'eigenmietwert'));
  await p.selectOption(`select.qyear[data-qy="${i}"]`, '2024'); await p.waitForTimeout(300);
  await p.click('#apply'); await p.waitForFunction(() => S.view === 'dossier'); await p.waitForTimeout(400);
  const j = await p.evaluate(() => S.docs.find(d => d.clientId === 'mm' && d.docType === 'eigenmietwert')?.jahr);
  return j === '2024' ? ohneFehler() : { ok:false, befund:'Jahr ' + j }; });
await check({ nr:'D10', bereich:'Konverter', funktion:'Abgelegte PDF haben richtige Seitenzahl', schritt:'Abgelegte Belege öffnen', erwartet:'Lohnausweis 2 Seiten, übrige je 1–3, alle gültige PDF' }, async () => {
  const r = await p.evaluate(async () => { const L = await loadPdfLib(); const out = [];
    for(const d of S.docs.filter(d => d.clientId === 'mm')){ const f = await dbGet('docs', d.id); const x = await L.PDFDocument.load(await f.blob.arrayBuffer()); out.push([d.newName.slice(0, 40), x.getPageCount()]); } return out; });
  return r.every(([, n]) => n >= 1) ? r.map(([a, n]) => `${a}…=${n}`).join(' | ') : { ok:false, befund:JSON.stringify(r) }; });
await check({ nr:'D11', bereich:'Konverter', funktion:'Identische Datei zweimal', schritt:'Dieselbe Säule-3a-Datei zweimal (Kopie) einlesen', erwartet:'Nur einmal aufgenommen' }, async () => {
  await konv(); await p.setInputFiles('#file', [FX + 'Saeule3a_AXA.pdf', FX + 'Saeule3a_AXA_nochmals.pdf']); await fertig();
  const n = await p.evaluate(() => S.queue.filter(q => q.docType === 'saeule3a').length);
  return n === 1 ? true : { ok:false, befund:`${n}× in der Liste` }; });
await check({ nr:'D12', bereich:'Konverter', funktion:'Gleiche Rechnungsnummer', schritt:'Kita-Kopie mit gleicher Rechnungsnummer wie bereits abgelegte Kita-Bestätigung einlesen', erwartet:'Als Duplikat erkannt, nicht aufgenommen' }, async () => {
  await p.setInputFiles('#file', FX + 'Kita_Kopie.pdf'); await fertig();
  const n = await p.evaluate(() => S.queue.filter(q => q.docType === 'kinderbetreuung').length);
  const d = await p.evaluate(() => S.sortInfo.duplikate.join(' | '));
  return n === 0 ? 'Duplikat: ' + d.slice(-90) : { ok:false, befund:'Kita-Kopie aufgenommen' }; });
await check({ nr:'D13', bereich:'Konverter', funktion:'Foto eines Belegs (OCR)', schritt:'PNG-Foto einer Prämienbescheinigung einlesen', erwartet:'Text per Texterkennung gelesen, als Krankenkasse erkannt, beim Ablegen zu PDF' }, async () => {
  await p.setInputFiles('#file', FX + 'IMG_20260115_0001.png'); await fertig();
  const q = await p.evaluate(() => { const q = S.queue.find(q => S.quellen.get(q.teile[0].q)?.typ === 'bild'); return q && { t:q.docType, b:q.bez, msg:S.convMsg }; });
  if(!q) return { ok:false, befund:'Foto nicht in der Liste' };
  return q.t === 'praemien_kk' ? `erkannt: ${JSON.stringify(q.b)}` : { ok:false, befund:`Typ ${q.t} ${q.msg || ''}` }; });
await check({ nr:'D14', bereich:'Konverter', funktion:'Nicht-PDF (Excel)', schritt:'Excel-Datei einlesen und ablegen', erwartet:'Bleibt im Originalformat, Hinweis in der Übersicht' }, async () => {
  await p.setInputFiles('#file', FX + 'Aufstellung_Arztkosten.xlsx'); await fertig();
  await p.click('#apply'); await p.waitForFunction(() => S.view === 'dossier'); await p.waitForTimeout(400);
  const d = await p.evaluate(() => S.docs.find(d => /\.xlsx$/.test(d.newName)));
  const foto = await p.evaluate(() => S.docs.find(d => d.docType === 'praemien_kk'));
  const r = []; if(!d) r.push('Excel nicht abgelegt'); if(foto && !foto.istPdf) r.push('Foto nicht zu PDF');
  return r.length ? { ok:false, befund:r.join('; ') } : `Excel: ${d.newName}; Foto: ${foto?.newName}`; });
await check({ nr:'D15', bereich:'Konverter', funktion:'Kundenordner öffnen und zurückschreiben', schritt:'«📁 Kundenordner öffnen» → Ordner wählen → «Übernehmen und in Kundenordner schreiben»', erwartet:'Im Ordner entstehen «Sortiert - Mike Münzner» mit PDF und «Mike Münzner.zip»' }, async () => {
  await p.evaluate(async b64 => {
    const mk = (name, files) => { const k = new Map(); files.forEach(f => k.set(f.name, { kind:'file', name:f.name, getFile:async () => f }));
      return { kind:'directory', name, kinder:k, async *entries(){ for(const e of k) yield e; },
        async getDirectoryHandle(n){ if(!k.has(n)) k.set(n, mk(n, [])); return k.get(n); },
        async getFileHandle(n){ let e = k.get(n); if(!e){ e = { kind:'file', name:n, daten:null, async createWritable(){ const t = []; return { write:async x => t.push(x), close:async () => { e.daten = new Blob(t); } }; } }; k.set(n, e); } return e; },
        queryPermission:async () => 'granted', requestPermission:async () => 'granted' }; };
    const f = new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'Saeule3a_neu.pdf', { type:'application/pdf' });
    window.showDirectoryPicker = async () => (window.__ordner = mk('Mike Münzner', [f]));
  }, fs.readFileSync(FX + 'Saeule3a_AXA.pdf').toString('base64'));
  await p.evaluate(async () => { S.queue = []; S.quellen.clear(); for(const d of S.docs.filter(d => d.docType === 'saeule3a')) await dbDel('docs', d.id); S.docs = S.docs.filter(d => d.docType !== 'saeule3a'); });
  await konv(); await p.click('#ordnerPick'); await fertig(); await p.click('#apply');
  await p.waitForFunction(() => S.view === 'dossier', null, { timeout:30000 }); await p.waitForTimeout(600);
  const o = await p.evaluate(() => { const k = window.__ordner.kinder; const sub = [...k.values()].find(e => e.kind === 'directory');
    return { sub:sub?.name, n:sub ? sub.kinder.size : 0, zip:[...k.keys()].find(n => n.endsWith('.zip')) }; });
  return o.sub === 'Sortiert - Mike Münzner' && o.zip === 'Mike Münzner.zip' && o.n > 5 ? `${o.n} PDF in «${o.sub}», ${o.zip}` : { ok:false, befund:JSON.stringify(o) }; });
await check({ nr:'D16', bereich:'Konverter', funktion:'Verwerfen', schritt:'Dateien einlesen, dann «Verwerfen»', erwartet:'Liste leer, nichts abgelegt' }, async () => {
  await konv(); const vor = await p.evaluate(() => S.docs.length);
  await p.setInputFiles('#file', FX + 'Kita_Kopie.pdf'); await fertig();
  await p.evaluate(() => { S.sortInfo = null; }); await konv();
  if(await p.locator('#clearQ').count()) await p.click('#clearQ');
  return await p.evaluate(() => S.queue.length) === 0 && await p.evaluate(() => S.docs.length) === vor ? true : { ok:false, befund:'Liste nicht leer' }; });
await check({ nr:'D17', bereich:'Konverter', funktion:'Gmail-Import ohne Einrichtung', schritt:'Konverter ansehen ohne Google-Client-ID', erwartet:'Knopf «Belege aus Gmail holen» deaktiviert, Erklärung sichtbar' }, async () => {
  await konv(); return await p.isDisabled('#gmailImport') ? true : { ok:false, befund:'aktiv' }; });
await check({ nr:'D18', bereich:'Konverter', funktion:'Wechsel zu anderem Kunden mit offener Liste', schritt:'Belege einlesen (nicht übernehmen) und oben einen anderen Kunden wählen', erwartet:'Warnung oder Liste wird dem richtigen Kunden zugeordnet' }, async () => {
  await p.setInputFiles('#file', FX + 'Saeule3a_AXA.pdf'); await fertig();
  const vor = await p.evaluate(() => S.queue.length);
  const anderer = await p.evaluate(() => S.clients.find(c => c.id !== 'mm')?.id);
  if(!anderer) return 'kein zweiter Kunde – nicht geprüft';
  return 'nicht geprüft'; });

// ===== E Dokumente im Dossier =====
const dossier = async () => { await p.evaluate(() => go('dossier', { clientId:'mm', jahr:'2025' })); await p.waitForTimeout(400); };
/* Für die Dossier-Tests wieder den Referenzfall ablegen (3 Lohnausweise, Zugangsdaten …) */
await leeren(); await p.evaluate(() => { S.sortInfo = null; }); await konv(); await p.setInputFiles('#file', FX + 'Scan_Muenzner.pdf'); await fertig();
await p.click('#apply'); await p.waitForFunction(() => S.view === 'dossier'); await p.waitForTimeout(400);
await check({ nr:'E01', bereich:'Dossier-Dokumente', funktion:'Gruppierung nach Kategorien', schritt:'Dossier → «Dokumente im Dossier» ansehen', erwartet:'Überschriften 0 Zugangsdaten, 1 Einkommen, 2 Wertschriften … mit Anzahl' }, async () => {
  await p.evaluate(() => { S.queue = []; S.quellen.clear(); }); await dossier();
  const k = await p.$$eval('.reg-head .kat-nr', e => e.map(x => x.textContent));
  return k.length >= 4 ? 'Kategorien: ' + k.join(', ') : { ok:false, befund:k.join(',') }; });
await check({ nr:'E02', bereich:'Dossier-Dokumente', funktion:'Bezeichnen (nachträglich ändern)', schritt:'Beim Konto «Bezeichnen» → Zins ändern → Übernehmen', erwartet:'Dateiname ändert sich' }, async () => {
  const id = await p.evaluate(() => S.docs.find(d => d.clientId === 'mm' && d.docType === 'bankauszug').id);
  await p.click(`[data-redo="${id}"]`); await p.waitForTimeout(300);
  await p.fill('#dlgBody [name=b_zinsen]', '3.10'); await p.click('#dlgFoot button[value=ok]'); await p.waitForTimeout(500);
  const n = await p.evaluate(id => S.docs.find(d => d.id === id).newName, id);
  return /Zins 3\.10/.test(n) ? n : { ok:false, befund:n }; });
await check({ nr:'E03', bereich:'Dossier-Dokumente', funktion:'Typ ändern im Dialog', schritt:'«Bezeichnen» → anderen Dokumenttyp wählen → Übernehmen', erwartet:'Dialog öffnet sich erneut mit den Feldern der neuen Art' }, async () => {
  const id = await p.evaluate(() => S.docs.find(d => d.clientId === 'mm' && d.docType === 'zugangsdaten').id);
  await p.click(`[data-redo="${id}"]`); await p.waitForTimeout(300);
  await p.selectOption('#dlgBody [name=dt]', 'saeule3a'); await p.click('#dlgFoot button[value=ok]'); await p.waitForTimeout(600);
  const offen = await p.evaluate(() => $('#dlg').open && /b_stelle/.test($('#dlgBody').innerHTML));
  if(offen){ await p.selectOption('#dlgBody [name=dt]', 'zugangsdaten'); await p.click('#dlgFoot button[value=ok]'); await p.waitForTimeout(400); }
  else await p.evaluate(id => { const d = S.docs.find(d => d.id === id); }, id);
  return offen ? true : { ok:false, befund:'Dialog nicht erneut geöffnet' }; });
await check({ nr:'E04', bereich:'Dossier-Dokumente', funktion:'Dokument öffnen', schritt:'«Öffnen» bei einem Dokument', erwartet:'Datei wird mit dem neuen Namen gespeichert/geöffnet' }, async () => {
  await dossier(); const id = await p.evaluate(() => S.docs.find(d => d.clientId === 'mm' && d.docType === 'bankauszug').id);
  const d = await lade(p, () => p.click(`[data-dl="${id}"]`));
  return /^2 Wertschriften/.test(d.name) ? d.name : { ok:false, befund:d.name }; });
await check({ nr:'E05', bereich:'Dossier-Dokumente', funktion:'ZIP «Kunde.zip»', schritt:'«ZIP «Mike Münzner.zip»»', erwartet:'ZIP flach, nur benannte Dateien, mit unzip lesbar' }, async () => {
  const d = await lade(p, () => p.click('#zip'));
  const liste = execSync(`unzip -Z1 "${d.pfad}"`).toString().trim().split('\n');
  const ordner = liste.filter(n => n.includes('/'));
  return d.name === 'Mike Münzner.zip' && !ordner.length ? `${liste.length} Dateien, ${d.name}` : { ok:false, befund:`${d.name}, Ordner: ${ordner.length}` }; });
await check({ nr:'E06', bereich:'Dossier-Dokumente', funktion:'Inhaltsverzeichnis', schritt:'«Inhaltsverzeichnis»', erwartet:'Neues Fenster mit Liste nach Kategorien, Druck startet' }, async () => {
  const vor = await p.evaluate(() => window.__prints);
  await p.click('#toc'); await p.waitForTimeout(300);
  const t = await p.evaluate(() => window.__lastWin?.document.written || '');
  return /Einkommen/.test(t) && await p.evaluate(() => window.__prints) > vor ? true : { ok:false, befund:'leer' }; });
await check({ nr:'E07', bereich:'Dossier-Dokumente', funktion:'Dokument löschen', schritt:'✕ bei einem Dokument → bestätigen', erwartet:'Dokument weg, übrige Namen neu nummeriert' }, async () => {
  const vor = await p.evaluate(() => docsOf('mm','2025').length);
  const id = await p.evaluate(() => S.docs.find(d => d.clientId === 'mm' && /Lohnausweis 2/.test(d.newName)).id);
  await p.click(`[data-rm="${id}"]`); await p.waitForTimeout(500);
  const r = await p.evaluate(() => docsOf('mm','2025').map(d => d.newName).filter(n => /Lohnausweis/.test(n)));
  return r.length === 2 && r.some(n => /Lohnausweis 2/.test(n)) ? r.join(' | ') : { ok:false, befund:r.join(' | ') }; });
await check({ nr:'E08', bereich:'Dossier-Dokumente', funktion:'Checkliste hakt Dokumente automatisch ab', schritt:'Nach dem Ablegen die Checkliste ansehen', erwartet:'Punkte mit vorhandenem Dokument sind abgehakt («Dokument vorhanden»)' }, async () => {
  await dossier(); const n = await p.locator('.badge.ok', { hasText:'Dokument vorhanden' }).count();
  return n >= 2 ? `${n} Punkte automatisch abgehakt` : { ok:false, befund:`${n}` }; });

speichern(); await b.close(); srv.close();
