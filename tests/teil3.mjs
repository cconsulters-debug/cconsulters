import { server, browser, seite, lade, protokoll, warte, SP } from './lib.mjs'; import fs from 'node:fs';
import { execSync } from 'node:child_process'; import jsQR from 'jsqr';
const PORT = 4503, srv = server(PORT), b = await browser();
const { check, speichern } = protokoll('teil3.json');
const FX = SP + '/fx/';
let { p, fehler } = await seite(b, PORT);
const ohneFehler = (txt = true) => { const f = fehler.splice(0); return f.length ? { ok:false, befund:f.join(' | ').slice(0, 300), schwere:'Hoch' } : txt; };
await p.evaluate(async () => { const c = { id:'mm', vorname:'Mike', name:'Münzner', strasse:'Seestrasse 5', plz:'8002', ort:'Zürich', gemeinde:'Winterthur', kanton:'ZH',
  email:'mike@example.ch', anrede:'Herr', zivilstand:'ledig', partner:{}, kinder:[], profil:{ unselbstaendig:true, saeule3a:true }, honorar:'380', created:today(), updated:today() };
  S.clients.push(c); await dbPut('clients', c);
  const o = { id:'oe', vorname:'Olga', name:'Ohnemail', kanton:'ZH', zivilstand:'verheiratet', partner:{ vorname:'Otto' }, kinder:[{ name:'Ida' }], profil:{ unselbstaendig:true, partner_erwerb:true }, created:today(), updated:today() };
  S.clients.push(o); await dbPut('clients', o); });
const vgl = async (j = '2025', id = 'mm') => { await p.evaluate(([j, id]) => go('vergleich', { clientId:id, jahr:j }), [j, id]); await p.waitForTimeout(350); };
const setz = async (seite, key, wert) => { const sel = `.vgl-in[data-seite="${seite}"][data-key="${key}"]`; await p.fill(sel, String(wert)); await p.locator(sel).dispatchEvent('change'); await p.waitForTimeout(150); };
const V = () => p.evaluate(() => vergleichOf('mm', '2025'));

// ===== F Steuervergleich =====
await check({ nr:'F01', bereich:'Steuervergleich', funktion:'Vergleich anlegen', schritt:'Steuervergleich → Kunde und Jahr 2025 → «Vergleich 2025 anlegen»', erwartet:'Eingabemaske 2024 → 2025 erscheint' }, async () => {
  await vgl(); await p.click('#vglNew'); await p.waitForTimeout(400);
  return /2024 → 2025/.test(await p.textContent('h1')) ? ohneFehler() : { ok:false, befund:await p.textContent('h1') }; });
await check({ nr:'F02', bereich:'Steuervergleich', funktion:'Werte erfassen und rechnen', schritt:'Lohn 2025 60\'000, Berufsauslagen 3\'000, Säule 3a 7\'258, Prämien 2\'900 eintragen', erwartet:'Steuerbares Einkommen = 60\'000 − Abzüge, abgerundet auf 100; Steuer > 0' }, async () => {
  await setz('neu','e_lohn',"60'000"); await setz('neu','a_berufsauslagen','3000'); await setz('neu','a_saeule3a','7258'); await setz('neu','a_praemien','2900');
  const r = await p.evaluate(() => vglBericht(vergleichOf('mm','2025')).rNeu);
  const soll = Math.floor((60000 - 3000 - 7258 - 2900) / 100) * 100;
  return r.stbKanton === soll && r.total > 0 ? `steuerbar ${r.stbKanton}, Steuer total ${r.total.toFixed(2)}, Grenzsatz ${(r.grenzsatz*100).toFixed(1)} %` : { ok:false, befund:`steuerbar ${r.stbKanton} statt ${soll}` }; });
await check({ nr:'F03', bereich:'Steuervergleich', funktion:'Eingabe mit Apostroph/Komma', schritt:'Betrag «60\'000» bzw. «1234,50» eingeben', erwartet:'Wird korrekt als Zahl gelesen' }, async () => {
  await setz('neu','e_wertschriften','12,50'); const v = await p.evaluate(() => vglNum(vergleichOf('mm','2025').daten.neu.e_wertschriften));
  return v === 12.5 ? true : { ok:false, befund:String(v) }; });
await check({ nr:'F04', bereich:'Steuervergleich', funktion:'Tarif-Vorbehalt', schritt:'Hinweise im Bericht ansehen (Tarife nicht bestätigt)', erwartet:'Deutlicher ACHTUNG-Hinweis' }, async () => {
  const h = await p.evaluate(() => vglBericht(vergleichOf('mm','2025')).hinweise.join(' '));
  return /ACHTUNG/.test(h) ? true : { ok:false, befund:'kein Vorbehalt' }; });
await check({ nr:'F05', bereich:'Steuervergleich', funktion:'Grenzsatz-Modus', schritt:'«Grenzsatz-Schätzung» wählen, Grenzsatz 30 %', erwartet:'Keine Steuerlast, Wirkung = Einsatz × 30 %' }, async () => {
  await p.click('[data-modus="grenzsatz"]'); await p.waitForTimeout(300);
  const b2 = await p.evaluate(() => vglBericht(vergleichOf('mm','2025')));
  const sz = b2.szenarien.find(s => parseFloat(s.pk) > 0);
  await p.click('[data-modus="tarif"]'); await p.waitForTimeout(300);
  return b2.steuern.length === 0 && sz && Math.abs(sz.ersparnis - sz.einsatz * 0.3) < 0.01 ? `PK 10\'000 → ${sz.ersparnis}` : { ok:false, befund:JSON.stringify(sz) }; });
await check({ nr:'F06', bereich:'Steuervergleich', funktion:'Variante «Säule 3a max»', schritt:'Standardvariante «Säule 3a bis zum Maximum» ansehen (3a bereits 7\'258)', erwartet:'Einsatz 0, keine falsche Überschreitungswarnung' }, async () => {
  const b2 = await p.evaluate(() => vglBericht(vergleichOf('mm','2025')));
  const m = b2.szenarien.find(s => /Maximum/.test(s.label)); const warn = b2.hinweise.some(h => /Säule 3a:/.test(h));
  return m && m.einsatz === 0 && !warn ? true : { ok:false, befund:`Einsatz ${m?.einsatz}, Warnung ${warn}` }; });
await check({ nr:'F07', bereich:'Steuervergleich', funktion:'Variante hinzufügen und löschen', schritt:'«+ Variante», PK-Einkauf 5\'000 eintragen, dann ✕', erwartet:'Ersparnis wird gerechnet, Zeile verschwindet wieder' }, async () => {
  await p.click('#szAdd'); await p.waitForTimeout(300); const n = await p.locator('[data-szx]').count();
  await p.fill(`[data-sz="${n-1}"][data-k="pk"]`, '5000'); await p.locator(`[data-sz="${n-1}"][data-k="pk"]`).dispatchEvent('change'); await p.waitForTimeout(300);
  const e = await p.evaluate(n => vglSzenario(vergleichOf('mm','2025').daten.neu, vergleichOf('mm','2025').stat, vglBericht(vergleichOf('mm','2025')).rNeu, vergleichOf('mm','2025').szenarien[n-1]).ersparnis, n);
  await p.click(`[data-szx="${n-1}"]`); await p.waitForTimeout(300);
  return e > 0 && await p.locator('[data-szx]').count() === n - 1 ? `Ersparnis ${e.toFixed(2)}` : { ok:false, befund:'Ersparnis ' + e }; });
await check({ nr:'F08', bereich:'Steuervergleich', funktion:'PK-Einkauf staffeln', schritt:'Einkaufspotenzial 45\'000 auf 3 Jahre', erwartet:'Ersparnis einmalig und gestaffelt; gestaffelt ≥ einmalig' }, async () => {
  await p.fill('#stfBetrag', '45000'); await p.locator('#stfBetrag').dispatchEvent('change'); await p.waitForTimeout(300);
  const s = await p.evaluate(() => vglBericht(vergleichOf('mm','2025')).staffel);
  return s && s.gestaffelt >= s.einmalig ? `einmalig ${s.einmalig.toFixed(0)}, gestaffelt ${s.gestaffelt.toFixed(0)}` : { ok:false, befund:JSON.stringify(s) }; });
await check({ nr:'F09', bereich:'Steuervergleich', funktion:'Gemeinde-Steuerfüsse übernehmen', schritt:'Gemeinde «Winterthur» → «Steuerfüsse der Gemeinde übernehmen»', erwartet:'Steuerfuss Gemeinde 122 %' }, async () => {
  await p.fill('#stGemeinde', 'Winterthur'); await p.locator('#stGemeinde').dispatchEvent('change'); await p.waitForTimeout(300);
  await p.click('#stFuessePreset'); await p.waitForTimeout(300);
  return (await V()).stat.fussGemeinde === 122 ? true : { ok:false, befund:String((await V()).stat.fussGemeinde) }; });
await check({ nr:'F10', bereich:'Steuervergleich', funktion:'Kirchensteuer nach Konfession', schritt:'Kirchensteuerfuss: Wird er aus Gemeinde/Konfession übernommen?', erwartet:'Kirchensteuerfuss gemäss Konfession der Person' }, async () => {
  await p.selectOption('#stKonf', 'ev.-ref.'); await p.waitForTimeout(300);
  const st = (await V()).stat;
  return st.fussKirche === 10 ? 'Winterthur ev.-ref. → 10 %' : { ok:false, schwere:'Niedrig', befund:'Kirchensteuerfuss bleibt 0 – keine Auswahl der Konfession; die Kirchenfüsse aus den Tarif-Einstellungen werden nie übernommen. Muss von Hand eingetragen werden.' }; });
await check({ nr:'F11', bereich:'Steuervergleich', funktion:'Kanton ohne Tarif', schritt:'Kanton auf «BE – Bern» stellen', erwartet:'Hinweis, dass nur die Bundessteuer gerechnet wird' }, async () => {
  await p.selectOption('#stKanton', 'BE'); await p.waitForTimeout(300);
  const h = await p.evaluate(() => vglBericht(vergleichOf('mm','2025')).hinweise.join(' '));
  await p.selectOption('#stKanton', 'ZH'); await p.waitForTimeout(300);
  return /kein Tarif hinterlegt/.test(h) ? true : { ok:false, befund:'kein Hinweis' }; });
await check({ nr:'F12', bereich:'Steuervergleich', funktion:'Abzüge aus Tarif-Einstellungen holen', schritt:'Knopf «Abzüge aus Tarif-Einstellungen holen»', erwartet:'Kinder-/Verheiratetenabzug und 3a-Maximum aus den Einstellungen' }, async () => {
  await p.click('#vglTarifNeu'); await p.waitForTimeout(300); const st = (await V()).stat;
  return st.kinderabzugKanton === await p.evaluate(() => TARIFE.vorgaben.kinderabzugKanton) ? true : { ok:false, befund:'' }; });
await check({ nr:'F13', bereich:'Steuervergleich', funktion:'Steuererklärung einlesen', schritt:'PDF «Steuererklärung 2024» in die Fläche ziehen → Werte prüfen → «In Spalte 2024 übernehmen»', erwartet:'Positionen erkannt (Lohn 53\'034 …), Kontrollwert steuerbares Einkommen, PDF im Dossier 2024' }, async () => {
  await p.setInputFiles('#vglFile', FX + 'Steuererklaerung_2024.pdf');
  await p.waitForFunction(() => S.vglScan, null, { timeout:60000 }); await p.waitForTimeout(300);
  const t = await p.evaluate(() => S.vglScan.treffer.map(x => `${x.key}=${x.wert}`));
  await p.click('#scanAlt'); await p.waitForTimeout(800);
  const v = await V(); const doc = await p.evaluate(() => S.docs.find(d => d.clientId === 'mm' && d.jahr === '2024'));
  const ok = vglNumSafe(v.daten.alt.e_lohn) === 53034 && v.kontroll?.alt?.stbEinkommen === 38800 && doc;
  return ok ? `erkannt: ${t.join(', ')} | Dossier: ${doc.newName}` : { ok:false, befund:`erkannt: ${t.join(', ')}; Kontrolle ${JSON.stringify(v.kontroll)}; Dossier ${!!doc}` }; });
function vglNumSafe(x){ return parseFloat(String(x ?? '').replace(/['\s’]/g,'').replace(',','.')) || 0; }
await check({ nr:'F14', bereich:'Steuervergleich', funktion:'Abgleich mit Kontrollwert', schritt:'Hinweise im Bericht nach dem Einlesen', erwartet:'Abgleich «laut Beleg … hier berechnet …» erscheint' }, async () => {
  const h = await p.evaluate(() => vglBericht(vergleichOf('mm','2025')).hinweise.join(' | '));
  return /Abgleich 2024/.test(h) ? h.match(/Abgleich 2024[^|]*/)[0] : { ok:false, befund:'kein Abgleich' }; });
await check({ nr:'F15', bereich:'Steuervergleich', funktion:'Steuererklärung zweimal einlesen', schritt:'Dieselbe Steuererklärung nochmals einlesen und übernehmen', erwartet:'Im Dossier nur einmal abgelegt' }, async () => {
  await p.setInputFiles('#vglFile', FX + 'Steuererklaerung_2024.pdf');
  await p.waitForFunction(() => S.vglScan, null, { timeout:60000 }); await p.click('#scanAlt'); await p.waitForTimeout(800);
  const n = await p.evaluate(() => S.docs.filter(d => d.clientId === 'mm' && d.jahr === '2024' && d.docType === 'steuererklaerung').length);
  return n === 1 ? true : { ok:false, schwere:'Niedrig', befund:`${n}× im Dossier 2024 – kein Duplikat-Schutz beim Einlesen im Steuervergleich.` }; });
await check({ nr:'F16', bereich:'Steuervergleich', funktion:'Bericht Word und PDF', schritt:'«Bericht erstellen (Word + PDF)», «nur Word», «nur PDF»', erwartet:'Dateien öffnen, enthalten Tabellen und Hinweise' }, async () => {
  const dls = []; p.on('download', d => dls.push(d.suggestedFilename()));
  await p.click('#vglBeide'); await p.waitForTimeout(3000); p.removeAllListeners('download');
  const w = await lade(p, () => p.click('#vglWord')); const pd = await lade(p, () => p.click('#vglPdf'));
  const xml = execSync(`unzip -p "${w.pfad}" word/document.xml`).toString();
  return dls.length === 2 && xml.includes('Steuerbelastung') && fs.readFileSync(pd.pfad).slice(0,5).toString() === '%PDF-' ? dls.join(' + ') : { ok:false, befund:`${dls.length} Dateien` }; });
await check({ nr:'F17', bereich:'Steuervergleich', funktion:'Drucken', schritt:'«Drucken»', erwartet:'Nur der Berichtsbogen wird gedruckt' }, async () => {
  const vor = await p.evaluate(() => window.__prints); await p.click('#vglPrint');
  return await p.evaluate(() => window.__prints) === vor + 1 ? true : { ok:false, befund:'kein Druck' }; });
await check({ nr:'F18', bereich:'Steuervergleich', funktion:'Vorjahreswerte kopieren', schritt:'«Vorjahreswerte ins neue Jahr kopieren» → bestätigen', erwartet:'Spalte 2025 = Spalte 2024' }, async () => {
  await p.click('#vglCopyAlt'); await p.waitForTimeout(400); const v = await V();
  return JSON.stringify(v.daten.neu) === JSON.stringify(v.daten.alt) ? true : { ok:false, befund:'ungleich' }; });
await check({ nr:'F19', bereich:'Steuervergleich', funktion:'Jahreskette', schritt:'Vergleich 2026 anlegen', erwartet:'Spalte 2025 wird automatisch aus dem Vergleich 2025 übernommen' }, async () => {
  await vgl('2026'); if(await p.locator('#vglNew').count()) await p.click('#vglNew'); await p.waitForTimeout(400);
  const r = await p.evaluate(() => ({ a:vergleichOf('mm','2026')?.daten.alt.e_lohn, n:vergleichOf('mm','2025').daten.neu.e_lohn }));
  return r.a === r.n ? `Lohn übernommen: ${r.a}` : { ok:false, befund:JSON.stringify(r) }; });
await check({ nr:'F20', bereich:'Steuervergleich', funktion:'Jahr 2026 auswählbar', schritt:'Jahr-Auswahl im Steuervergleich', erwartet:'Laufendes und künftiges Steuerjahr wählbar' }, async () => {
  const opts = await p.$$eval('#vglYear option', o => o.map(x => x.value));
  const jetzt = new Date().getFullYear();
  return opts.includes(String(jetzt)) ? `Jahre ${opts[opts.length-1]}–${opts[0]}` : { ok:false, befund:opts.join(',') }; });
await check({ nr:'F21', bereich:'Steuervergleich', funktion:'Ehepaar: Säule 3a für beide', schritt:'Verheirateter Kunde mit erwerbstätigem Partner, 3a 14\'516', erwartet:'Keine Überschreitungswarnung, Auswahl «beide Ehegatten»' }, async () => {
  await vgl('2025', 'oe'); await p.click('#vglNew'); await p.waitForTimeout(300);
  const sel = '.vgl-in[data-seite="neu"][data-key="a_saeule3a"]'; await p.fill(sel, '14516'); await p.locator(sel).dispatchEvent('change'); await p.waitForTimeout(300);
  const h = await p.evaluate(() => vglBericht(vergleichOf('oe','2025')).hinweise.some(x => /Säule 3a:/.test(x)));
  return !h ? true : { ok:false, befund:'Warnung trotz zwei Erwerbstätiger' }; });
await check({ nr:'F22', bereich:'Steuervergleich', funktion:'Vergleich löschen', schritt:'«Vergleich löschen» → bestätigen', erwartet:'Vergleich weg' }, async () => {
  await p.click('#vglDel'); await p.waitForTimeout(400);
  return await p.evaluate(() => !vergleichOf('oe','2025')) ? ohneFehler() : { ok:false, befund:'noch da' }; });

// ===== G Rechnungen =====
const inv = () => p.evaluate(() => S.invoices.find(i => i.id === S.invoiceId));
await check({ nr:'G01', bereich:'Rechnungen', funktion:'Neue Rechnung ohne Kunde', schritt:'Honorar & Rechnungen → «+ Neue Rechnung» ohne Kundenwahl', erwartet:'Hinweis «Bitte zuerst einen Kunden wählen»' }, async () => {
  await p.click('#nav button[data-view="invoices"]'); await p.waitForTimeout(300); await p.click('#invNew'); await p.waitForTimeout(300);
  return /Kunden wählen/.test(await p.textContent('#toast')) ? true : { ok:false, befund:'kein Hinweis' }; });
await check({ nr:'G02', bereich:'Rechnungen', funktion:'Neue Rechnung', schritt:'Kunde wählen → «+ Neue Rechnung»', erwartet:'Rechnung R-<Jahr>-001 mit Honorar des Kunden' }, async () => {
  await p.selectOption('#invClient', 'mm'); await p.click('#invNew'); await p.waitForTimeout(400);
  const i = await inv(); return /^R-\d{4}-001$/.test(i.nr) && i.positionen[0].ansatz === '380' ? i.nr : { ok:false, befund:JSON.stringify(i).slice(0,150) }; });
await check({ nr:'G03', bereich:'Rechnungen', funktion:'Positionen, Tarifliste, MwSt', schritt:'Position aus Tarifliste wählen, MwSt 8.1 % eintragen', erwartet:'Total = (380 + Ansatz) × 1.081' }, async () => {
  await p.selectOption('#tarif', '1'); await p.waitForTimeout(300);
  await p.fill('#invMwst', '8.1'); await p.locator('#invMwst').dispatchEvent('change'); await p.waitForTimeout(300);
  const s = await p.evaluate(() => invSum(S.invoices.find(i => i.id === S.invoiceId)));
  const soll = (380 + 60) * 1.081;
  return Math.abs(s.total - soll) < 0.01 ? `Total ${s.total.toFixed(2)}` : { ok:false, befund:`${s.total} statt ${soll}` }; });
await check({ nr:'G04', bereich:'Rechnungen', funktion:'Rundung auf 5 Rappen', schritt:'Total einer Rechnung mit MwSt ansehen', erwartet:'Schweizer Rechnungen runden auf 5 Rappen (z.B. 475.65)' }, async () => {
  const s = await p.evaluate(() => invSum(S.invoices.find(i => i.id === S.invoiceId)).total);
  return Math.abs(s * 20 - Math.round(s * 20)) < 1e-9 ? true : { ok:false, schwere:'Niedrig', befund:`Total ${s.toFixed(2)} – nicht auf 5 Rappen gerundet (üblich in der Schweiz, auch im QR-Zahlteil).` }; });
await check({ nr:'G05', bereich:'Rechnungen', funktion:'QR-Rechnung ohne IBAN', schritt:'Ohne IBAN «Rechnung als PDF (mit QR-Zahlteil)»', erwartet:'Hinweis «IBAN fehlt», PDF ohne Zahlteil' }, async () => {
  const d = await lade(p, () => p.click('#invQrPdf'));
  const hinweis = /IBAN|Zahlungsempfänger/.test(await p.textContent('#main'));
  return hinweis && d.groesse > 1000 ? `${d.name}` : { ok:false, befund:'kein Hinweis' }; });
await check({ nr:'G06', bereich:'Rechnungen', funktion:'QR-Rechnung mit IBAN', schritt:'Einstellungen: IBAN + Zahlungsempfänger → Rechnung als PDF', erwartet:'PDF mit lesbarem QR-Code (Swiss QR, Betrag, IBAN)' }, async () => {
  await p.evaluate(async () => { S.settings.iban = 'CH93 0076 2011 6238 5295 7'; S.settings.qrEmpf = { name:'Treuhand Test GmbH', strasse:'Bahnhofstrasse', nr:'1', plz:'8400', ort:'Winterthur' }; await saveSettings(); render(); });
  const d = await lade(p, () => p.click('#invQrPdf'));
  const r = await p.evaluate(async b64 => { const lib = await loadPdfJs(); const pdf = await lib.getDocument({ data:Uint8Array.from(atob(b64), c => c.charCodeAt(0)) }).promise;
    const c = await seiteRendern(await pdf.getPage(pdf.numPages), 2); const y0 = Math.round(c.height * 0.62);
    const img = c.getContext('2d').getImageData(0, y0, c.width, c.height - y0);
    return { w:img.width, h:img.height, d:Array.from(img.data) }; }, fs.readFileSync(d.pfad).toString('base64'));
  const q = jsQR(new Uint8ClampedArray(r.d), r.w, r.h);
  return q && q.data.startsWith('SPC') ? 'QR gelesen: ' + q.data.split(/\r?\n/).filter(Boolean).slice(3, 20).join(' | ') : { ok:false, befund:'QR nicht lesbar' }; });
await check({ nr:'G07', bereich:'Rechnungen', funktion:'Status bezahlt', schritt:'Status auf «Bezahlt» setzen', erwartet:'«Bezahlt am» = heute, Umsatz zählt' }, async () => {
  await p.selectOption('#invStatus', 'bezahlt'); await p.waitForTimeout(300); const i = await inv();
  return i.bezahltAm === await p.evaluate(() => today()) ? true : { ok:false, befund:i.bezahltAm }; });
await check({ nr:'G08', bereich:'Rechnungen', funktion:'Rechnung per E-Mail', schritt:'«Per E-Mail»', erwartet:'Vorlage «Honorarrechnung» mit Nummer und Betrag' }, async () => {
  await p.click('#invMail'); await p.waitForTimeout(300); const t = await p.inputValue('#mBody');
  return /R-\d{4}-001/.test(t) && /CHF \d/.test(t) ? true : { ok:false, befund:t.slice(0, 150) }; });
await check({ nr:'G09', bereich:'Rechnungen', funktion:'Zweite Rechnung, Nummernkreis', schritt:'Weitere Rechnung anlegen', erwartet:'Nummer 002' }, async () => {
  await p.click('#nav button[data-view="invoices"]'); await p.waitForTimeout(300); await p.selectOption('#invClient', 'mm'); await p.click('#invNew'); await p.waitForTimeout(300);
  return /002$/.test((await inv()).nr) ? (await inv()).nr : { ok:false, befund:(await inv()).nr }; });
await check({ nr:'G10', bereich:'Rechnungen', funktion:'Überfällig', schritt:'«Zahlbar bis» in die Vergangenheit, Status «Offen»', erwartet:'Liste zeigt «überfällig»' }, async () => {
  await p.selectOption('#invStatus', 'offen'); await p.waitForTimeout(200);
  await p.fill('#invFaellig', '2020-01-31'); await p.locator('#invFaellig').dispatchEvent('change'); await p.waitForTimeout(200);
  await p.click('#nav button[data-view="invoices"]'); await p.waitForTimeout(300);
  return /überfällig/.test(await p.textContent('#main')) ? true : { ok:false, befund:'keine Markierung' }; });
await check({ nr:'G11', bereich:'Rechnungen', funktion:'Filter', schritt:'Filter «Bezahlt» anklicken', erwartet:'Nur bezahlte Rechnungen' }, async () => {
  await p.click('.pill[data-f="bezahlt"]'); await p.waitForTimeout(200); const n = await p.locator('[data-open]').count();
  await p.click('.pill[data-f=""]'); return n === 1 ? true : { ok:false, befund:`${n}` }; });
await check({ nr:'G12', bereich:'Rechnungen', funktion:'Gleiche Rechnungsnummer von Hand', schritt:'Bei der zweiten Rechnung die Nummer der ersten eintragen', erwartet:'Warnung bei doppelter Nummer' }, async () => {
  await p.locator('[data-open]').first().click(); await p.waitForTimeout(300);
  const andere = await p.evaluate(() => S.invoices.find(i => i.id !== S.invoiceId).nr);
  await p.fill('#invNr', andere); await p.locator('#invNr').dispatchEvent('change'); await p.waitForTimeout(300);
  const gefragt = p.__dialogLog.some(x => /bereits vergeben/.test(x));
  return gefragt ? 'Rückfrage «bereits vergeben» erscheint' : { ok:false, schwere:'Niedrig', befund:'Doppelte Rechnungsnummer wird ohne Warnung gespeichert.' }; });
await check({ nr:'G13', bereich:'Rechnungen', funktion:'Rechnung löschen', schritt:'«Löschen» → bestätigen', erwartet:'Rechnung weg' }, async () => {
  const vor = await p.evaluate(() => S.invoices.length); await p.click('#invDel'); await p.waitForTimeout(300);
  return await p.evaluate(() => S.invoices.length) === vor - 1 ? ohneFehler() : { ok:false, befund:'' }; });

// ===== H E-Mail-Vorlagen =====
await check({ nr:'H01', bereich:'E-Mail', funktion:'Alle Vorlagen füllen ihre Platzhalter', schritt:'E-Mail-Vorlagen → jede der 5 Vorlagen anklicken', erwartet:'Kein «{…}» bleibt stehen; Anrede, Jahr, offene Punkte gefüllt' }, async () => {
  await p.evaluate(() => go('mail', { clientId:'mm', jahr:'2025' })); await p.waitForTimeout(300);
  const ids = await p.$$eval('[data-tpl]', e => e.map(x => x.dataset.tpl)), rest = [];
  for(const id of ids){ await p.click(`[data-tpl="${id}"]`); await p.waitForTimeout(150);
    const t = await p.inputValue('#mBody') + await p.inputValue('#mSubj'); const m = t.match(/\{[a-z_]+\}/g); if(m) rest.push(id + ': ' + m.join(',')); }
  return rest.length ? { ok:false, befund:rest.join('; ') } : `${ids.length} Vorlagen ok`; });
await check({ nr:'H02', bereich:'E-Mail', funktion:'Anrede', schritt:'Vorlage «Unterlagen anfordern» bei Herrn Münzner', erwartet:'«Guten Tag Herr Münzner»' }, async () => {
  await p.click('[data-tpl="anfordern"]'); const t = await p.inputValue('#mBody');
  return /Guten Tag Herr Münzner/.test(t) ? true : { ok:false, befund:t.split('\n')[0] }; });
await check({ nr:'H03', bereich:'E-Mail', funktion:'Unterschrift', schritt:'Vorlage ohne erfassten Bearbeiter', erwartet:'Keine leere Zeile/kein doppelter Firmenname in der Signatur' }, async () => {
  const t = await p.inputValue('#mBody'); const z = t.trim().split('\n').slice(-3);
  return z[0] !== z[1] ? true : { ok:false, schwere:'Niedrig', befund:`Signatur zeigt den Firmennamen doppelt, wenn kein Bearbeiter erfasst ist: «${z.join(' / ')}»` }; });
await check({ nr:'H04', bereich:'E-Mail', funktion:'In Gmail öffnen', schritt:'«In Gmail öffnen»', erwartet:'Gmail-Entwurf mit Empfänger, Betreff, Text' }, async () => {
  await p.click('#sendGmail'); const u = await p.evaluate(() => window.__opened.at(-1));
  return /mail\.google\.com.*to=mike%40example\.ch.*su=/.test(u) ? true : { ok:false, befund:u }; });
await check({ nr:'H05', bereich:'E-Mail', funktion:'Text kopieren', schritt:'«Text kopieren»', erwartet:'Betreff + Text in der Zwischenablage' }, async () => {
  await p.click('#copyMail'); await p.waitForTimeout(200); const t = await p.evaluate(() => navigator.clipboard.readText());
  return /Steuererklärung/.test(t) ? true : { ok:false, befund:'leer' }; });
await check({ nr:'H06', bereich:'E-Mail', funktion:'Als «angefordert» markieren', schritt:'«Als «angefordert» markieren»', erwartet:'Dossier-Status «Unterlagen angefordert»' }, async () => {
  await p.click('#markSent'); await p.waitForTimeout(300);
  return await p.evaluate(() => dossierOf('mm','2025')?.status) === 'angefordert' ? true : { ok:false, befund:'' }; });
await check({ nr:'H07', bereich:'E-Mail', funktion:'Kunde ohne E-Mail', schritt:'Kunde ohne E-Mail-Adresse wählen', erwartet:'Hinweis «keine E-Mail-Adresse»' }, async () => {
  await p.selectOption('#mailClient', 'oe'); await p.waitForTimeout(300);
  return /keine E-Mail-Adresse/.test(await p.textContent('#main')) ? true : { ok:false, befund:'' }; });
await check({ nr:'H08', bereich:'E-Mail', funktion:'Direkt über Gmail senden ohne Einrichtung', schritt:'Knopf «Direkt über Gmail senden»', erwartet:'Deaktiviert, mit Erklärung' }, async () => {
  return await p.isDisabled('#sendApi') ? true : { ok:false, befund:'aktiv' }; });
await check({ nr:'H09', bereich:'E-Mail', funktion:'Mailprogramm (mailto)', schritt:'«Mailprogramm»', erwartet:'Standard-Mailprogramm öffnet, CRM bleibt offen' }, async () => {
  await p.selectOption('#mailClient', 'mm'); await p.waitForTimeout(300);
  await p.click('#sendMailto'); await p.waitForTimeout(400);
  return /E-Mail an/.test(await p.textContent('h1').catch(() => '')) ? ohneFehler() : { ok:false, befund:'CRM verlassen' }; });

speichern(); await b.close(); srv.close();
