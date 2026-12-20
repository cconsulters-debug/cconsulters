import { browser, SP } from './lib.mjs'; import fs from 'node:fs';
const OUT = SP + '/fx';
const b = await browser(); const p = await (await b.newContext({ viewport:{ width:1240, height:1754 } })).newPage();
const seite = h => `<section style="page-break-after:always;font:13px Arial;padding:30px;min-height:900px">${h}</section>`;
const tab = rows => `<table style="width:100%">${rows.map(([a,c])=>`<tr><td>${a}</td><td style="text-align:right">${c}</td></tr>`).join('')}</table>`;
const pdf = async (name, seiten) => { await p.setContent(seiten.join('')); await p.pdf({ path:`${OUT}/${name}`, format:'A4' }); };
const lohn = (ag, ort, von, bis, netto, name='Mike Münzner', f='', g='') => seite(`<h2>Lohnausweis – Certificat de salaire</h2>
  <p>C AHV-Nr. 756.1234.5678.97 &nbsp; D Jahr 2025 &nbsp; E von ${von} bis ${bis}</p>
  <p>F ${f} Unentgeltliche Beförderung zwischen Wohn- und Arbeitsort</p><p>G ${g} Kantinenverpflegung / Lunch-Checks</p>
  <p>H ${name}, Seestrasse 5, 8002 Zürich</p><p>1. Lohn ${netto + 6000}</p><p>11. Nettolohn ${netto}</p>
  <p>Diese Angaben benötigen Sie für Ihre Steuererklärung.</p><p>I ${ort} · Stempel und Unterschrift des Arbeitgebers: ${ag}, ${ort}</p>`);
// 1) Referenzfall Münzner (9 Belege)
await pdf('Scan_Muenzner.pdf', [
 seite(`<h1>Zugangsdaten Online-Steuererklärung 2025</h1><p>Kantonales Steueramt Zürich</p><p>Mike Münzner, Seestrasse 5, 8002 Zürich</p><p>Zugangscode: QX7-22K</p>`),
 lohn('SV (Schweiz) AG','Dübendorf','01.01.2025','31.12.2025',48316),
 lohn('Universitätsklinik Balgrist','Zürich','16.06.2025','31.12.2025',1355),
 lohn('Coople (Schweiz) AG','Zürich','11.04.2025','03.12.2025',3363),
 seite(`<p>UBS Switzerland AG</p><h1>Steuerauszug 2025</h1><p>Für Ihre Steuererklärung · Kontoinhaber Mike Münzner</p>${tab([["Privatkonto","IBAN CH23 0029 1291 8175 3740 M"],["Saldo per 31.12.2025","-298.60"],["Zinsen","2.85"],["Spesen","39.00"]])}`),
 seite(`<p>UBS Switzerland AG</p><h1>Steuerauszug 2025</h1><p>Für Ihre Steuererklärung · Kontoinhaber Mike Münzner</p>${tab([["Sparkonto","IBAN CH12 0029 1291 8175 37M1 D"],["Saldo per 31.12.2025","0.10"],["Zinsen","0.00"],["Spesen","0.00"]])}`),
 seite(`<h1>Bestätigung Unterhaltsbeiträge 2025</h1><p>Mike Münzner hat für Lea Barbara Maurer folgende Unterhaltsbeiträge bezahlt:</p>${tab([["Total Unterhaltsbeiträge 2025","3'000.00"]])}`),
 seite(`<p>CONCORDIA Kranken- und Unfallversicherung AG</p><h1>Prämienbescheinigung 2025</h1><p>Versicherte Person: Mike Münzner</p>${tab([["Total Prämien","6'011.40"],["Total Kostenbeteiligung","357.25"]])}<p>Für Ihre Steuererklärung</p>`),
 seite(`<p>UBS Switzerland AG · UBS Kartenkonto</p><h1>Kreditkarte Jahresauszug 2025</h1><p>Karteninhaber Mike Münzner</p>${tab([["Saldo per 31.12.2025 zu Gunsten der Bank","2'866.18"],["Schuldzinsen 2025","359.91"]])}`)
]);
// 2) Stapel mit Leerseite, doppelter Seite, Zusatzblatt, 3 Monatsabos, Kita, Hypothek
const zvv = (m, nr) => seite(`<div style="float:right">ZVV Zürcher Verkehrsverbund</div><h1>Rechnung Monatsabo ${m} 2025</h1><p>Rechnungsnummer: ${nr}</p><p>Kunde: Mike Münzner</p>${tab([["Monatsabo Zonen 110-120","Total 89.00"]])}`);
const bank = seite(`<div style="float:right">PostFinance AG<br>3030 Bern</div><h1>Steuerauszug 2025</h1><p>Kontoinhaber: Mike Münzner</p>${tab([["IBAN","CH93 0076 2011 6238 5295 7"],["Saldo per 31.12.2025","42'318.55"],["Bruttozins","126.40"],["Spesen","24.00"]])}`);
await pdf('Stapel_gemischt.pdf', [
 lohn('Muster Bau AG','Winterthur','01.01.2025','31.12.2025',84500,'Mike Münzner','X',''),
 seite(`<h2>Zusatzblatt zum Lohnausweis</h2><p>Bemerkungen des Arbeitgebers: Pikett.</p><p>Seite 2 von 2</p>`),
 seite(``), bank, bank,
 zvv('Januar','ZVV-25-01'), zvv('Februar','ZVV-25-02'), zvv('März','ZVV-25-03'),
 seite(`<div style="float:right">Kita Sonnenschein GmbH</div><h1>Jahresbestätigung Kinderbetreuung 2025</h1><p>Rechnung Nr. KITA-2025-77</p>${tab([["Total Betreuungskosten 2025","12'480.00"]])}`),
 seite(`<div style="float:right">Zürcher Kantonalbank</div><h1>Hypothekarzinsbescheinigung 2025</h1>${tab([["IBAN","CH12 0070 0110 0012 3456 7"],["Hypothekarschuld per 31.12.2025","480'000.00"],["Bezahlte Zinsen 2025","7'920.00"]])}`),
 seite(`<h1>Amtliche Schätzung – Eigenmietwert</h1><p>Liegenschaft Seestrasse 5</p>${tab([["Eigenmietwert","21'600.00"]])}`)
]);
// 3) Einzelbelege
await pdf('Kita_Kopie.pdf', [seite(`<div style="float:right">Kita Sonnenschein GmbH</div><h1>Kopie Jahresbestätigung 2025</h1><p>Rechnung Nr. KITA-2025-77</p>`)]);
await pdf('Saeule3a_AXA.pdf', [seite(`<div style="float:right">AXA Leben AG</div><h1>Bescheinigung Säule 3a</h1><p>Beitragsjahr 2025</p>${tab([["Vorsorgenehmer","Mike Münzner"],["Total der Beiträge 2025","7'258.00"]])}`)]);
fs.copyFileSync(`${OUT}/Saeule3a_AXA.pdf`, `${OUT}/Saeule3a_AXA_nochmals.pdf`);
// 4) Foto eines Belegs (PNG, keine Textebene)
await p.setContent(`<div style="font:34px Arial;padding:90px;background:#fff;height:1754px;box-sizing:border-box"><p style="text-align:right">CSS Versicherung AG</p>
  <h1>Prämienbescheinigung</h1><p>Steuerperiode 2025</p><p>Versicherte Person: Mike Münzner</p><p>Total Prämien 4'380.00</p></div>`);
fs.writeFileSync(`${OUT}/IMG_20260115_0001.png`, await p.screenshot({ type:'png' }));
// 5) Steuererklärung für den Vergleich
await pdf('Steuererklaerung_2024.pdf', [seite(`<h1>Steuererklärung 2024</h1><p>Kanton Zürich · Mike Münzner</p>
 ${tab([["1.1 Einkünfte aus unselbständiger Erwerbstätigkeit","53'034"],["4.1 Wertschriftenertrag","2"],["11 Berufsauslagen","4'200"],
 ["14.1 Beiträge Säule 3a","7'056"],["15 Versicherungsprämien und Zinsen von Sparkapitalien","2'900"],["22.1 Krankheits- und Unfallkosten","0"],
 ["33 Total der Aktiven","12'500"],["34 Total Schulden","2'866"],["Steuerbares Einkommen","38'800"]])}`)]);
// 6) Excel-Datei (Nicht-PDF)
fs.writeFileSync(`${OUT}/Aufstellung_Arztkosten.xlsx`, Buffer.from('PK\x03\x04 Testinhalt Aufstellung Arztkosten 2025'));
// 7) Logo
await p.setViewportSize({ width:400, height:160 });
await p.setContent(`<div style="width:400px;height:160px;background:#123c69;color:#fff;font:bold 56px Arial;display:grid;place-items:center">MS</div>`);
fs.writeFileSync(`${OUT}/logo.png`, await p.screenshot({ type:'png' }));
console.log(fs.readdirSync(OUT).join('\n'));
await b.close();
