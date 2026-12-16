# DocShade – Schnellstart

DocShade anonymisiert Dokumente (z. B. einen Tagesordnungspunkt mit Anlagen) im Hintergrund. Die KI-Verarbeitung läuft **ausschließlich über Ollama**: Namen, Firmen und Orte erkennt ein **lokales** Ollama-Modell; Cloud-Modelle derselben Ollama-Instanz sind nur für eine optionale Frage **nach** der Anonymisierung erlaubt. Das Ergebnis lässt sich kopieren (z. B. in Claude) oder als TXT/DOCX herunterladen.

## Voraussetzungen
- Docker mit Compose v2
- eine erreichbare MariaDB/MySQL (Zugangsdaten in `.env`, siehe `backend/.env.example`)
- eine Ollama-Instanz im Netz mit mindestens einem lokalen Chat-Modell (empfohlen ab ca. 14B, z. B. `qwen3:14b`)

## Start
```bash
docker compose up -d --build
docker compose logs -f
```
Das Image (`Dockerfile`) enthält Node 20 sowie `poppler-utils` und `tesseract-ocr` (Deutsch) für PDF-Text und Texterkennung. Beim Start werden Frontend gebaut, Abhängigkeiten installiert und das Datenbankschema samt Migrationen angelegt. Danach: `http://<server>:3004`.

## Erste Schritte
1. **Registrieren** und von einem Admin freischalten lassen (oder als Admin anmelden).
2. Als Admin: **Administration → KI (Ollama)** → Ollama-Adresse eintragen (z. B. `http://10.10.10.30:11434`) → „Prüfen & speichern“. Gespeichert wird nur, wenn dort Ollama antwortet. Dann das **Standardmodell Anonymisierung** (nur lokale Modelle) und optional das **Standardmodell für Fragen** wählen.
3. **Neuer Auftrag:** Dateien hineinziehen (PDF auch als Scan, DOCX, TXT, PNG, JPEG; bis 20 Dateien je 25 MB), optional Titel, „Immer ersetzen“ / „Nie ersetzen“ (z. B. den Gemeindenamen) und eine Frage an Ollama → starten.
4. **Aufträge:** Fortschritt verfolgen. Wenn fertig:
   - **Für Claude kopieren** – alle Dokumente in einem Block mit Hinweis zu den Platzhaltern, optional mit vorangestellter Aufgabe
   - **TXT / DOCX** herunterladen
   - **Ersetzungsliste** prüfen (Platzhalter → Original, nur hier sichtbar)
   - **Antwort von Claude zurückübersetzen** – Antwort einfügen, Platzhalter werden wieder durch die echten Angaben ersetzt
5. Archivieren oder löschen. Nicht archivierte Aufträge werden nach 90 Tagen automatisch gelöscht.

## Häufige Befehle
```bash
docker compose restart          # Neustart (wartende Aufträge gehen dabei verloren)
docker compose up -d --build    # nach Änderung am Dockerfile
docker compose logs -f
docker compose exec dokument_anonymisierung_app sh
```

## Tests
```bash
cd backend && node --test test/anonymisierung.test.js
```

Weiter: [Ollama einrichten](OLLAMA_SETUP.md) · [Installation](docs/INSTALLATION.md) · [Admin-Handbuch](docs/ADMIN.md) · [API](docs/API.md) · [Sicherheit](docs/SECURITY.md)
