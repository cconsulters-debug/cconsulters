# Systemtest Steuer-CRM

Simuliert jede Funktion des CRM in einem echten Browser (Playwright/Chromium) und protokolliert
das Ergebnis – rund 140 Prüfschritte in fünf Teilen.

```bash
npm install playwright jsqr          # einmalig, in einem Ordner ausserhalb des Projekts reicht
export LANG=C.UTF-8                  # sonst verlieren Downloads mit Umlauten ihren Namen
node tests/fixtures.mjs              # Testbelege erzeugen (Scan-Stapel, Foto, Steuererklärung …)
node tests/teil1.mjs                 # Start, Kunden, Dossier & Checkliste
node tests/teil2.mjs                 # Dokumenten-Konverter, Dokumente im Dossier
node tests/teil3.mjs                 # Steuervergleich, Rechnungen, E-Mail-Vorlagen
node tests/teil4.mjs                 # Einstellungen, Marke, Backup, Sicherheit, Bedienung
node tests/teil5.mjs                 # Zusatzprüfungen
```

Jede Zeile der Ausgabe beginnt mit `OK`, `FEHLER` oder `HINWEIS`. Die Ergebnisse liegen als JSON
in `$CRM_TEST_DIR/out` (Standard: Temp-Ordner `crm-systemtest`). Umgebungsvariablen:
`CRM_TEST_DIR` (Arbeitsordner), `CRM_CHROME` (eigener Chromium-Pfad).
