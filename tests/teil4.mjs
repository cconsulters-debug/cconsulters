import { server, browser, seite, lade, protokoll, warte, SP } from './lib.mjs'; import fs from 'node:fs';
import { execSync } from 'node:child_process';
const PORT = 4504, srv = server(PORT), b = await browser();
const { check, speichern } = protokoll('teil4.json');
const FX = SP + '/fx/';
let { p, fehler, ctx } = await seite(b, PORT);
const ohneFehler = (txt = true) => { const f = fehler.splice(0); return f.length ? { ok:false, befund:f.join(' | ').slice(0, 300), schwere:'Hoch' } : txt; };
const einst = async () => { await p.click('#nav button[data-view="settings"]'); await p.waitForTimeout(350); };
const toast = () => p.textContent('#toast');
await p.evaluate(async () => { const c = { id:'mm', vorname:'Mike', name:'Münzner', kanton:'ZH', partner:{}, kinder:[], profil:{ unselbstaendig:true }, created:today(), updated:today() };
  S.clients.push(c); await dbPut('clients', c); });
// ein Beleg im Dossier für die Backup-Tests
await p.evaluate(async b64 => { const blob = new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type:'application/pdf' });
  const d = { id:'doc1', clientId:'mm', jahr:'2025', origName:'3a.pdf', size:blob.size, docType:'saeule3a', register:'R03', ziffer:'14.1', bez:{ person:'Mike Münzner', stelle:'AXA', betrag:'7258' }, istPdf:true, blob, added:new Date().toISOString() };
  d.newName = buildName(d, clientById('mm')); await dbPut('docs', d); delete d.blob; S.docs.push(d); }, fs.readFileSync(FX + 'Saeule3a_AXA.pdf').toString('base64'));

// ===== I Einstellungen =====
await check({ nr:'I01', bereich:'Einstellungen', funktion:'Kanzleidaten speichern', schritt:'Kanzlei, Bearbeiter, E-Mail, Telefon eintragen → Speichern → neu laden', erwartet:'Werte bleiben; erscheinen in Briefkopf und E-Mail-Signatur' }, async () => {
  await einst(); await p.fill('#sKanzlei', 'Treuhand Muster GmbH'); await p.fill('#sBearb', 'Simone Muster'); await p.fill('#sEmail', 'info@muster.ch'); await p.fill('#sTel', '052 000 00 00');
  await p.click('#saveSet'); await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(800);
  const s = await p.evaluate(() => [S.settings.kanzlei, S.settings.bearbeiter]);
  return s[0] === 'Treuhand Muster GmbH' && s[1] === 'Simone Muster' ? true : { ok:false, befund:s.join('/') }; });
await check({ nr:'I02', bereich:'Einstellungen', funktion:'Standard-Kanton', schritt:'Feld «Standard-Kanton» mit Tippfehler «Bärn» speichern, neuen Kunden anlegen', erwartet:'Auswahlliste oder Warnung statt stillem Ersatz durch Zürich' }, async () => {
  await einst(); const typ = await p.evaluate(() => $('#sKanton').tagName);
  return typ === 'SELECT' ? true : { ok:false, schwere:'Niedrig', befund:'Freies Textfeld: ein Tippfehler («Bärn») wird stillschweigend als Zürich behandelt. Besser Auswahlliste wie beim Kunden.' }; });
await check({ nr:'I03', bereich:'Marke', funktion:'Logo hochladen', schritt:'Marke → «Logo wählen» → PNG', erwartet:'Logo in Seitenleiste, Briefkopf und als Browser-Symbol' }, async () => {
  await einst(); await p.setInputFiles('#logoFile', FX + 'logo.png'); await p.waitForTimeout(800);
  const r = await p.evaluate(() => ({ side:!!$('.brand .logo img'), fav:($('#favicon')?.href || '').startsWith('data:image/png') }));
  return r.side && r.fav ? true : { ok:false, befund:JSON.stringify(r) }; });
await check({ nr:'I04', bereich:'Marke', funktion:'Name, Claim, Farben', schritt:'Markenname, Claim, Farbpaar «Waldgrün» wählen → «Marke speichern»', erwartet:'Seitenleiste und Farben ändern sich, bleiben nach Neuladen' }, async () => {
  await p.fill('#mkName', 'Muster Treuhand'); await p.fill('#mkClaim', 'Steuern einfach'); await p.click('.palette >> nth=3'); await p.click('#mkSave'); await p.waitForTimeout(400);
  await p.reload(); await p.waitForTimeout(800);
  const r = await p.evaluate(() => [ $('#brandName').textContent, getComputedStyle(document.documentElement).getPropertyValue('--navy').trim() ]);
  return r[0] === 'Muster Treuhand' && r[1] === '#1f4738' ? r.join(' / ') : { ok:false, befund:r.join(' / ') }; });
let profilPfad;
await check({ nr:'I05', bereich:'Marke', funktion:'Markenprofil exportieren', schritt:'«Markenprofil exportieren»', erwartet:'JSON mit Logo, Name, Farben – ohne Kundendaten' }, async () => {
  await einst(); const d = await lade(p, () => p.click('#mkExp')); profilPfad = d.pfad;
  const j = JSON.parse(fs.readFileSync(d.pfad, 'utf8'));
  return j.marke?.logo && !JSON.stringify(j).includes('Münzner') ? d.name : { ok:false, befund:'Inhalt falsch' }; });
await check({ nr:'I06', bereich:'Marke', funktion:'Markenprofil einlesen (anderer Browser)', schritt:'Frischer Browser → «Markenprofil einlesen»', erwartet:'Logo, Name, Farben übernommen' }, async () => {
  const s2 = await seite(b, PORT); await s2.p.click('#nav button[data-view="settings"]'); await s2.p.waitForTimeout(300);
  await s2.p.setInputFiles('#mkFile', profilPfad); await s2.p.waitForTimeout(600);
  const n = await s2.p.evaluate(() => $('#brandName').textContent); await s2.ctx.close();
  return n === 'Muster Treuhand' ? true : { ok:false, befund:n }; });
await check({ nr:'I07', bereich:'Marke', funktion:'Logo entfernen', schritt:'«Entfernen» beim Logo', erwartet:'Monogramm statt Logo' }, async () => {
  await einst(); await p.click('#logoDel'); await p.waitForTimeout(300);
  return await p.evaluate(() => !$('.brand .logo img')) ? true : { ok:false, befund:'' }; });
await check({ nr:'I08', bereich:'Rechnungsdaten', funktion:'IBAN-Prüfung', schritt:'Falsche IBAN «CH93 0076 2011 6238 5295 8» speichern', erwartet:'Warnung «IBAN ist ungültig»' }, async () => {
  await einst(); await p.fill('#sIban', 'CH93 0076 2011 6238 5295 8'); await p.click('#saveInvSet'); await p.waitForTimeout(300);
  return /IBAN ist ungültig/.test(await p.textContent('#main')) ? true : { ok:false, befund:'keine Warnung' }; });
await check({ nr:'I09', bereich:'Rechnungsdaten', funktion:'Tarifliste und Nummernkreis', schritt:'Tarifliste um «Grundstückgewinn | 450» ergänzen, Nummernkreis «{jahr}/{nr}», nächste Nr. 50', erwartet:'Vorschau «Nächste Rechnung erhält die Nummer 2025/050»' }, async () => {
  await p.fill('#sTarife', (await p.inputValue('#sTarife')) + '\nGrundstückgewinn | 450'); await p.fill('#sKreis', '{jahr}/{nr}'); await p.fill('#sNr', '50');
  await p.click('#saveInvSet'); await p.waitForTimeout(300);
  const t = await p.textContent('#main'); return /\/050/.test(t) ? t.match(/Nummer \S+/)[0] : { ok:false, befund:'' }; });
await check({ nr:'I10', bereich:'Steuertarife', funktion:'Bearbeiten, speichern, bestätigen, zurücksetzen', schritt:'«Tarife bearbeiten» → Kinderabzug ändern → speichern → bestätigen → «Ausgangswerte wiederherstellen»', erwartet:'Jeder Schritt wirkt, Bestätigung fällt bei Änderung weg' }, async () => {
  await p.click('#tarifEdit'); await p.waitForTimeout(300); await p.fill('[data-tp="vorgaben.kinderabzugKanton"]', '9300'); await p.locator('[data-tp="vorgaben.kinderabzugKanton"]').dispatchEvent('change');
  await p.click('#tarifSpeichern'); await p.waitForTimeout(400);
  const a = await p.evaluate(() => TARIFE.vorgaben.kinderabzugKanton);
  await p.click('#tarifOk'); await p.waitForTimeout(300); await p.click('#dlgFoot button[value=ok]'); await p.waitForTimeout(300);
  const g = await p.evaluate(() => !!S.settings.tarifGeprueft);
  await p.click('#tarifStd'); await p.waitForTimeout(300); const z = await p.evaluate(() => TARIFE.vorgaben.kinderabzugKanton);
  return a === 9300 && g && z === 9000 ? true : { ok:false, befund:`${a}/${g}/${z}` }; });
await check({ nr:'I11', bereich:'Steuertarife', funktion:'Tarifeingabe ohne Neuladen verlassen', schritt:'«Tarife bearbeiten», Wert ändern, ohne Speichern zu einer anderen Seite wechseln', erwartet:'Warnung «nicht gespeichert» oder Entwurf bleibt erhalten' }, async () => {
  await p.click('#tarifEdit'); await p.waitForTimeout(200); await p.fill('[data-tp="vorgaben.kinderabzugBund"]', '7000'); await p.locator('[data-tp="vorgaben.kinderabzugBund"]').dispatchEvent('change');
  await p.click('#nav button[data-view="dashboard"]'); await einst();
  const bleibt = await p.evaluate(() => S.tarifEntwurf?.vorgaben?.kinderabzugBund === 7000);
  await p.click('#tarifAbbruch').catch(() => {});
  return bleibt ? 'Entwurf bleibt erhalten' : { ok:false, befund:'Eingaben verloren' }; });
await check({ nr:'I12', bereich:'Texterkennung', funktion:'OCR ausschalten', schritt:'Häkchen «OCR automatisch anwenden» entfernen → Konverter', erwartet:'Konverter zeigt Hinweis, dass Scans nicht gelesen werden' }, async () => {
  await einst(); await p.uncheck('#sOcr'); await p.waitForTimeout(200); await p.click('#nav button[data-view="converter"]'); await p.waitForTimeout(300);
  const t = await p.textContent('#main'); await einst(); await p.check('#sOcr');
  return /ausgeschaltet/.test(t) ? true : { ok:false, befund:'kein Hinweis' }; });
await check({ nr:'I13', bereich:'Kantons-Profile', funktion:'Ziffern für Bern erfassen', schritt:'Kanton BE wählen → «Ziffern bearbeiten» → «Zürcher Ziffern als Startwert» → Speichern', erwartet:'Profil BE gespeichert, Kunde in BE zeigt Ziffern' }, async () => {
  await einst(); await p.selectOption('#ktSel', 'BE'); await p.click('#ktEdit'); await p.waitForTimeout(300);
  await p.click('#ktCopyZH'); await p.click('#dlgFoot button[value=ok]'); await p.waitForTimeout(300);
  const z = await p.evaluate(() => zifferFor('lohnausweis', 'BE'));
  return z === '1.1' ? true : { ok:false, befund:'Ziffer ' + z }; });
await check({ nr:'I14', bereich:'Kantons-Profile', funktion:'Profil exportieren und einlesen', schritt:'«Profil exportieren» → in frischem Browser «Profil einlesen»', erwartet:'Profil BE vorhanden' }, async () => {
  const d = await lade(p, () => p.click('#ktExp'));
  const s2 = await seite(b, PORT); await s2.p.click('#nav button[data-view="settings"]'); await s2.p.waitForTimeout(300);
  await s2.p.setInputFiles('#ktFile', d.pfad); await s2.p.waitForTimeout(400);
  const z = await s2.p.evaluate(() => zifferFor('lohnausweis', 'BE')); await s2.ctx.close();
  return z === '1.1' ? true : { ok:false, befund:z }; });
await check({ nr:'I15', bereich:'Gmail', funktion:'Verbindung testen ohne Client-ID', schritt:'«Verbindung testen» ohne Client-ID', erwartet:'Verständliche Meldung, kein Absturz' }, async () => {
  await einst(); await p.click('#gmTest'); await p.waitForTimeout(500);
  return /Client-ID/.test(await p.textContent('#gmMsg')) ? ohneFehler() : { ok:false, befund:await p.textContent('#gmMsg') }; });
await check({ nr:'I16', bereich:'Synchronisation', funktion:'Ungültige Konfiguration', schritt:'Text «abc» als Firebase-Konfiguration speichern', erwartet:'Meldung «kein gültiges JSON»; Synchronisieren gesperrt ohne Verschlüsselung' }, async () => {
  await p.fill('#sSync', 'abc'); await p.click('#syncSave'); await p.waitForTimeout(200);
  const t = await toast(); const dis = await p.isDisabled('#syncGo');
  return /JSON/.test(t) && dis ? true : { ok:false, befund:`${t} / gesperrt ${dis}` }; });
await check({ nr:'I17', bereich:'Datensicherung', funktion:'Speicherbelegung', schritt:'«Demo & Statistik» ansehen', erwartet:'Belegung und Zusage «dauerhafter Speicher» werden angezeigt' }, async () => {
  await einst(); await p.waitForTimeout(500); const t = await p.textContent('#platzInfo');
  return /Speicher belegt/.test(t) ? t.slice(0, 140) : { ok:false, befund:t }; });

// ===== Backup =====
let jsonBackup, zipBackup;
await check({ nr:'K01', bereich:'Backup', funktion:'Backup Stammdaten (unverschlüsselt)', schritt:'«Backup exportieren (Stammdaten)»', erwartet:'JSON-Datei mit Kunden, Dossiers, Einstellungen' }, async () => {
  const d = await lade(p, () => p.click('#expJson')); jsonBackup = d.pfad; const j = JSON.parse(fs.readFileSync(d.pfad, 'utf8'));
  return j.clients?.length && j.settings ? d.name : { ok:false, befund:'Inhalt' }; });
await check({ nr:'K02', bereich:'Backup', funktion:'Backup inkl. Dateien (ZIP)', schritt:'«Backup inkl. Dateien (ZIP)»', erwartet:'ZIP mit backup.json und Belegen, mit unzip lesbar' }, async () => {
  const d = await lade(p, () => p.click('#expFull')); zipBackup = d.pfad;
  const l = execSync(`unzip -Z1 "${d.pfad}"`).toString(); return /backup\.json/.test(l) && /dateien\//.test(l) ? d.name : { ok:false, befund:l }; });
await check({ nr:'K03', bereich:'Backup', funktion:'Backup einlesen (neuer Rechner)', schritt:'Frischer Browser → «Backup einlesen» → ZIP', erwartet:'Kunden und Belege vollständig, Datei bitgenau' }, async () => {
  const s2 = await seite(b, PORT); await s2.p.click('#nav button[data-view="settings"]'); await s2.p.waitForTimeout(300);
  await s2.p.setInputFiles('#impFile', zipBackup); await s2.p.waitForTimeout(1500);
  const r = await s2.p.evaluate(async () => { const d = await dbGet('docs', 'doc1'); return { k:S.clients.length, n:S.docs.length, g:d?.blob?.size }; });
  await s2.ctx.close();
  return r.k >= 1 && r.n === 1 && r.g === fs.statSync(FX + 'Saeule3a_AXA.pdf').size ? JSON.stringify(r) : { ok:false, befund:JSON.stringify(r) }; });
await check({ nr:'K04', bereich:'Backup', funktion:'Altes JSON-Backup einlesen', schritt:'Stammdaten-JSON in frischem Browser einlesen', erwartet:'Kunden da, Belege als Liste (ohne Datei) – Hinweis darauf' }, async () => {
  const s2 = await seite(b, PORT); await s2.p.click('#nav button[data-view="settings"]'); await s2.p.waitForTimeout(300);
  await s2.p.setInputFiles('#impFile', jsonBackup); await s2.p.waitForTimeout(1200);
  const r = await s2.p.evaluate(() => ({ k:S.clients.length, n:S.docs.length, ohne:S.docs.filter(d => d.ohneDatei).length, t:$('#toast').textContent }));
  await s2.p.evaluate(() => go('dossier', { clientId:'mm', jahr:'2025' })); await s2.p.waitForTimeout(300);
  const badge = await s2.p.locator('.badge.danger', { hasText:'Datei fehlt' }).count(); await s2.ctx.close();
  return r.k >= 1 && r.ohne === 1 && /ohne Datei/.test(r.t) && badge === 1 ? `Meldung «${r.t.slice(0, 80)}…», Kennzeichen «Datei fehlt» im Dossier` : { ok:false, befund:JSON.stringify(r) + ' badge ' + badge }; });
// ===== S Sicherheit =====
let recKey = '';
await check({ nr:'S01', bereich:'Sicherheit', funktion:'Passwort zu kurz / ungleich', schritt:'Verschlüsselung mit «kurz» bzw. zwei verschiedenen Passwörtern', erwartet:'Meldung, keine Verschlüsselung' }, async () => {
  await einst(); await p.fill('#encPass', 'kurz'); await p.fill('#encPass2', 'kurz'); await p.click('#encOn'); await p.waitForTimeout(200); const a = await toast();
  await p.fill('#encPass', 'geheim1234'); await p.fill('#encPass2', 'geheim1235'); await p.click('#encOn'); await p.waitForTimeout(200); const b2 = await toast();
  return /kurz/.test(a) && /nicht überein/.test(b2) && !(await p.evaluate(() => SEC.on)) ? true : { ok:false, befund:`${a} / ${b2}` }; });
await check({ nr:'S02', bereich:'Sicherheit', funktion:'Verschlüsselung aktivieren', schritt:'Passwort zweimal → «Verschlüsselung aktivieren»', erwartet:'Wiederherstellungsschlüssel angezeigt; Daten in der Datenbank nicht mehr lesbar' }, async () => {
  await p.fill('#encPass', 'geheim1234'); await p.fill('#encPass2', 'geheim1234'); await p.click('#encOn'); await p.waitForSelector('#dlg[open] .keybox', { timeout:15000 });
  recKey = (await p.textContent('.keybox')).trim(); await p.click('#dlgFoot button[value=ok]'); await p.waitForTimeout(300);
  const roh = await p.evaluate(async () => { const r = await rawGet('clients', 'mm'); return JSON.stringify(Object.keys(r)) + (JSON.stringify(r).includes('Münzner') ? ' KLARTEXT' : ''); });
  return !/KLARTEXT/.test(roh) && recKey.length > 20 ? 'Datensatz: ' + roh : { ok:false, schwere:'Hoch', befund:roh }; });
await check({ nr:'S03', bereich:'Sicherheit', funktion:'Sperren und entsperren', schritt:'«Jetzt sperren» → falsches Passwort → richtiges Passwort', erwartet:'Sperrbildschirm, Meldung «Falsches Passwort», danach alle Daten da' }, async () => {
  await p.click('#lockBtn'); await p.waitForTimeout(300); await p.fill('#lockPass', 'falsch123'); await p.click('#lockGo'); await p.waitForTimeout(2500);
  const m = await p.textContent('#lockMsg'); await p.fill('#lockPass', 'geheim1234'); await p.click('#lockGo'); await p.waitForTimeout(2500);
  const ok = await p.evaluate(() => !$('#lockScreen') && S.clients.length >= 1);
  return /Falsches/.test(m) && ok ? true : { ok:false, befund:m }; });
await check({ nr:'S04', bereich:'Sicherheit', funktion:'Neu laden = gesperrt', schritt:'Seite neu laden', erwartet:'Sperrbildschirm, keine Daten sichtbar' }, async () => {
  await p.reload(); await p.waitForTimeout(800); const r = await p.evaluate(() => ({ lock:!!$('#lockScreen'), n:S.clients.length }));
  await p.fill('#lockPass', 'geheim1234'); await p.click('#lockGo'); await p.waitForTimeout(2500);
  return r.lock && r.n === 0 ? true : { ok:false, schwere:'Hoch', befund:JSON.stringify(r) }; });
await check({ nr:'S05', bereich:'Sicherheit', funktion:'Automatische Sperre', schritt:'Sperre nach Minuten einstellen und nichts tun', erwartet:'CRM sperrt sich selbst' }, async () => {
  await p.evaluate(() => { SEC.idleMs = 800; touchIdle(); }); await p.waitForTimeout(1500);
  const lock = await p.evaluate(() => !!$('#lockScreen'));
  await p.evaluate(() => { SEC.idleMs = 15 * 60000; }); await p.fill('#lockPass', 'geheim1234'); await p.click('#lockGo'); await p.waitForTimeout(2500);
  return lock ? true : { ok:false, befund:'nicht gesperrt' }; });
await check({ nr:'S06', bereich:'Sicherheit', funktion:'Passwort ändern', schritt:'«Passwort ändern» mit falschem bzw. richtigem altem Passwort', erwartet:'Falsch → Meldung; richtig → neues Passwort gilt' }, async () => {
  await einst(); await p.click('#pwChange'); await p.fill('#dlgBody [name=alt]', 'falsch999'); await p.fill('#dlgBody [name=neu]', 'neuespw123'); await p.click('#dlgFoot button[value=ok]'); await p.waitForTimeout(2500);
  const a = await toast();
  await p.click('#pwChange'); await p.fill('#dlgBody [name=alt]', 'geheim1234'); await p.fill('#dlgBody [name=neu]', 'neuespw123'); await p.click('#dlgFoot button[value=ok]'); await p.waitForTimeout(3000);
  await p.click('#lockBtn'); await p.fill('#lockPass', 'neuespw123'); await p.click('#lockGo'); await p.waitForTimeout(2500);
  const ok = await p.evaluate(() => !$('#lockScreen'));
  return /falsch/.test(a) && ok ? true : { ok:false, befund:`${a} / entsperrt ${ok}` }; });
await check({ nr:'S07', bereich:'Sicherheit', funktion:'Passwort vergessen (Wiederherstellungsschlüssel)', schritt:'Sperren → «Passwort vergessen?» → Schlüssel + neues Passwort', erwartet:'Entsperrt, neues Passwort gilt' }, async () => {
  await p.evaluate(() => lockNow()); await p.click('#lockRec'); await p.fill('#recKey', recKey.toLowerCase()); await p.fill('#recPass', 'wieder1234'); await p.click('#recGo'); await p.waitForTimeout(3500);
  return await p.evaluate(() => !$('#lockScreen') && S.clients.length >= 1) ? 'auch klein geschrieben akzeptiert' : { ok:false, schwere:'Hoch', befund:await p.textContent('#lockMsg') }; });
await check({ nr:'S08', bereich:'Sicherheit', funktion:'Verschlüsseltes Backup', schritt:'Backup exportieren → Passwort festlegen → in frischem Browser mit falschem / richtigem Passwort einlesen', erwartet:'Falsch → Meldung; richtig → Daten da; Datei ohne Klartext' }, async () => {
  await einst(); await p.click('#expFull'); await p.waitForSelector('#dlg[open]'); await p.fill('#dlgBody [name=bp]', 'backup1234');
  const d = await lade(p, () => p.click('#dlgFoot button[value=ok]'));
  const klar = fs.readFileSync(d.pfad).includes(Buffer.from('Münzner'));
  const s2 = await seite(b, PORT); await s2.p.click('#nav button[data-view="settings"]'); await s2.p.waitForTimeout(300);
  await s2.p.setInputFiles('#impFile', d.pfad); await s2.p.waitForSelector('#dlg[open]'); await s2.p.fill('#dlgBody [name=bp]', 'falsch'); await s2.p.click('#dlgFoot button[value=ok]'); await s2.p.waitForTimeout(2500);
  const t = await s2.p.textContent('#toast');
  await s2.p.setInputFiles('#impFile', d.pfad); await s2.p.waitForSelector('#dlg[open]'); await s2.p.fill('#dlgBody [name=bp]', 'backup1234'); await s2.p.click('#dlgFoot button[value=ok]'); await s2.p.waitForTimeout(3500);
  const n = await s2.p.evaluate(() => S.clients.length); await s2.ctx.close();
  return !klar && /Falsches/.test(t) && n >= 1 ? true : { ok:false, befund:`Klartext ${klar}, ${t}, Kunden ${n}` }; });
await check({ nr:'S09', bereich:'Sicherheit', funktion:'Verschlüsselung aufheben', schritt:'«Verschlüsselung aufheben» mit Passwort', erwartet:'Daten wieder unverschlüsselt, Beleg-Datei erhalten' }, async () => {
  await einst(); await p.click('#encOff'); await p.fill('#dlgBody [name=pw]', 'wieder1234'); await p.click('#dlgFoot button[value=ok]'); await p.waitForTimeout(4000);
  const r = await p.evaluate(async () => ({ on:SEC.on, datei:!!(await dbGet('docs','doc1'))?.blob }));
  return !r.on && r.datei ? true : { ok:false, befund:JSON.stringify(r) }; });

// ===== Demo / Löschen / Robustheit =====
await check({ nr:'L01', bereich:'Demo', funktion:'Demo-Daten entfernen', schritt:'Demo laden, dann «Demo-Daten entfernen»', erwartet:'Nur Demo weg, eigene Kunden bleiben' }, async () => {
  await einst(); await p.click('#demoOn'); await p.waitForTimeout(1800); await einst(); await p.click('#demoOff'); await p.waitForTimeout(1200);
  const r = await p.evaluate(() => S.clients.map(c => c.id)); return r.length === 1 && r[0] === 'mm' ? true : { ok:false, befund:r.join(',') }; });
await check({ nr:'L02', bereich:'Zurücksetzen', funktion:'Alle Daten löschen – Abbruch', schritt:'«Alle Daten löschen» → erste Frage OK, zweite Abbrechen', erwartet:'Nichts gelöscht' }, async () => {
  await einst(); p.__dialoge.push(true, false); await p.click('#wipe'); await p.waitForTimeout(400);
  return await p.evaluate(() => S.clients.length) === 1 ? true : { ok:false, schwere:'Hoch', befund:'trotz Abbruch gelöscht' }; });
await check({ nr:'L03', bereich:'Zurücksetzen', funktion:'Alle Daten löschen', schritt:'«Alle Daten löschen» zweimal bestätigen, neu laden', erwartet:'Kunden, Dossiers, Belege, Rechnungen weg' }, async () => {
  await einst(); p.__dialoge.push(true, true); await p.click('#wipe'); await p.waitForTimeout(600); await p.reload(); await p.waitForTimeout(800);
  return await p.evaluate(() => S.clients.length + S.docs.length) === 0 ? ohneFehler() : { ok:false, befund:'' }; });
await check({ nr:'R01', bereich:'Bedienung', funktion:'Kunde verlassen ohne Speichern', schritt:'Kunde bearbeiten, Namen ändern, ohne Speichern auf «Übersicht» klicken', erwartet:'Rückfrage «Änderungen nicht gespeichert»' }, async () => {
  await p.evaluate(async () => { const c = { id:'x1', vorname:'Test', name:'Person', partner:{}, kinder:[], profil:{} }; S.clients.push(c); await dbPut('clients', c); go('client', { clientId:'x1' }); });
  await p.waitForTimeout(300); await p.fill('[name=name]', 'Geändert'); const vorher = p.__dialogLog.length;
  p.__dialoge.push(false); await p.click('#nav button[data-view="dashboard"]'); await p.waitForTimeout(300);
  const gefragt = p.__dialogLog.length > vorher && await p.evaluate(() => S.view === 'client'); const name = await p.evaluate(() => clientById('x1').name);
  return gefragt || name === 'Geändert' ? true : { ok:false, schwere:'Mittel', befund:'Änderungen im Kundenformular gehen ohne Rückfrage verloren, wenn man die Seite wechselt.' }; });
await check({ nr:'R03', bereich:'Bedienung', funktion:'Handy-Ansicht', schritt:'CRM auf dem Handy (390 px breit) öffnen', erwartet:'Kein seitliches Scrollen, Menü erreichbar' }, async () => {
  const s2 = await seite(b, PORT); await s2.p.setViewportSize({ width:390, height:844 }); await s2.p.waitForTimeout(300);
  const r = await s2.p.evaluate(() => ({ sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth }));
  await s2.ctx.close(); return r.sw <= r.cw + 2 ? true : { ok:false, schwere:'Niedrig', befund:`Seite ist ${r.sw}px breit bei ${r.cw}px Bildschirm (seitliches Scrollen).` }; });
await check({ nr:'R04', bereich:'Bedienung', funktion:'Dialog mit Esc schliessen', schritt:'Einen Dialog öffnen und Esc drücken', erwartet:'Dialog schliesst ohne zu speichern' }, async () => {
  await einst(); await p.click('#tarifOk'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  return await p.evaluate(() => !$('#dlg').open && !S.settings.tarifGeprueft) ? true : { ok:false, befund:'' }; });
await check({ nr:'R05', bereich:'Datensicherung', funktion:'Erinnerung an Backup', schritt:'Längere Zeit ohne Backup arbeiten', erwartet:'CRM erinnert ans Backup (z.B. monatlich)' }, async () => {
  const t = await p.evaluate(() => typeof S.settings.letztesBackup);
  return t !== 'undefined' ? true : { ok:false, schwere:'Mittel', befund:'Keine Backup-Erinnerung. Ohne Synchronisation liegen alle Daten nur im Browser – eine Erinnerung (z.B. nach 30 Tagen) fehlt.' }; });

await check({ nr:'R02', bereich:'Bedienung', funktion:'Browser-Zurück-Taste', schritt:'Im CRM mehrere Seiten öffnen, dann «Zurück» im Browser', erwartet:'Vorherige Seite im CRM' }, async () => {
  await p.click('#nav button[data-view="clients"]'); await p.click('#nav button[data-view="invoices"]'); await p.waitForTimeout(200);
  await p.goBack().catch(() => {}); await p.waitForTimeout(500);
  const url = p.url(); const h = await p.textContent('h1').catch(() => '');
  return /Kunden/.test(h) ? true : { ok:false, schwere:'Niedrig', befund:`Zurück-Taste verlässt das CRM bzw. springt nicht zur vorherigen Seite (${url.slice(-30)}).` }; });
speichern(); await b.close(); srv.close();
