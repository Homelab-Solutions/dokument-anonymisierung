# DocShade – Sicherheit und Datenschutz

Diese Seite beschreibt, was DocShade technisch tut. Sie ist keine Rechtsberatung; ob eine Verarbeitung zulässig ist, muss die verantwortliche Stelle beurteilen.

## Datenfluss
1. **Upload** (HTTP im LAN; für andere Netze TLS-Proxy davorschalten): Dateien bleiben nur im Arbeitsspeicher des Containers.
2. **Text lesen** lokal im Container: `pdftotext`, `pdftoppm` + `tesseract` (Scans/Bilder), `mammoth` (DOCX). Zwischendateien in einem privaten Temp-Ordner, sofort gelöscht.
3. **Anonymisieren:** Muster-Regelwerk (IBAN/Steuer-ID/Kartennummer mit Prüfsumme, E-Mail, Telefon, Adressen, Namen mit Anrede/Funktion, Firmen mit Rechtsform) und ein **lokales Ollama-Modell** für Namen, Firmen und Orte. Der Originaltext geht nur an diese lokale Ollama-Instanz. Cloud-Modelle sind hier technisch ausgeschlossen (fail-closed, Prüfung anhand der Ollama-Metadaten).
4. **Speichern:** nur anonymisierte Texte; die Ersetzungsliste (Platzhalter → Original) AES-256-GCM-verschlüsselt (Schlüssel abgeleitet aus `JWT_SECRET`).
5. **Optional Frage an Ollama:** lokal oder Ollama-Cloud; erhält ausschließlich den anonymisierten Text.
6. **Weitergabe** an externe Assistenten (z. B. Claude) nur durch den Benutzer per Kopieren/Download. DocShade ruft keine anderen KI-Anbieter auf.
7. **Rückübersetzung** einer eingefügten Antwort geschieht auf dem Server, ohne Speicherung und ohne KI.

## Grenzen
- Die Erkennung ist **nicht lückenlos** (v. a. ungewöhnliche Namen, OCR-Fehler, indirekte Hinweise). Ergebnis vor der Weitergabe prüfen; „Immer ersetzen“ nutzen.
- Ist die lokale KI nicht erreichbar, wird nur nach Mustern ersetzt; der Auftrag zeigt dann eine deutliche Warnung.
- Pseudonymisierte Texte können personenbeziehbar bleiben, wenn Personen aus dem Zusammenhang erkennbar sind.
- Der Gemeindename und andere Orte werden ersetzt, sofern sie nicht unter „Nie ersetzen“ stehen.

## Zugriffsschutz
- Anmeldung mit JWT (7 Tage), Passwörter mit bcrypt; optional 2FA (E-Mail-Code oder Authenticator-App).
- Neue Konten müssen von einem Admin freigeschaltet werden.
- Aufträge sind nur für ihren Ersteller sichtbar; Admin-Funktionen nur mit Rolle `admin`.
- Helmet-Sicherheitsheader, CORS auf `FRONTEND_URL`, Rate-Limit 100 Anfragen/15 min je IP für `/api/*` (Statusabfragen ausgenommen).

## Löschung
- Auftrag löschen entfernt Texte, Ersetzungsliste und Frage/Antwort sofort.
- Nicht archivierte Aufträge werden nach 90 Tagen automatisch gelöscht; archivierte bleiben bis zur manuellen Löschung.
- Benutzer löschen (Admin): Konto wird als gelöscht markiert, seine Aufträge werden entfernt.
- Sicherungen der Datenbank enthalten die (verschlüsselten) Ersetzungslisten und anonymisierten Texte.
