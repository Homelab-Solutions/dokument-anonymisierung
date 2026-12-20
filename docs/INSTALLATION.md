# DocShade – Installation

## Voraussetzungen
- Linux-Server mit Docker und Compose v2
- MariaDB/MySQL, erreichbar vom Container (DocShade bringt **keine** eigene Datenbank mit)
- Ollama im Netz mit mindestens einem lokalen Chat-Modell (siehe [OLLAMA_SETUP.md](../OLLAMA_SETUP.md))
- Internet nur beim Bauen/Starten (Debian-Pakete, npm). Für die Verarbeitung selbst nicht – außer bei bewusst gewählten Ollama-Cloud-Modellen für die optionale Frage.

## Schritte
1. Projekt in ein Verzeichnis legen.
2. `.env` im Projektwurzelverzeichnis anlegen (Vorlage: `.env.example`):
   `PORT`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET` (Pflicht, mindestens 32 Zeichen Zufallswert, z. B. `openssl rand -base64 32` – ohne startet DocShade nicht), `FRONTEND_URL`; optional `OLLAMA_URL`.
   Hinweis: Aus `JWT_SECRET` wird auch der Schlüssel der Ersetzungslisten abgeleitet – wird er geändert, sind gespeicherte Ersetzungslisten nicht mehr lesbar (Anmeldungen ebenfalls ungültig).
3. Starten:
   ```bash
   docker compose up -d --build
   docker compose logs -f
   ```
   Beim Start: Frontend-Build, `npm install`, Schema `db-scripts/init.sql` und Migrationen `db-scripts/migration_*.sql` (idempotent).
4. Prüfen: `curl http://<server>:3004/api/health`
5. Im Browser anmelden, als Admin die Ollama-Adresse eintragen (Administration → KI (Ollama)).

## Betrieb
- **Port:** 3004 (in `docker-compose.yml` änderbar).
- **HTTPS:** Die App selbst spricht nur HTTP. Für Zugriff außerhalb des LAN einen Reverse-Proxy mit TLS davorschalten. Ohne HTTPS funktioniert „Kopieren“ trotzdem (Rückfall im Browser).
- **Neustart:** wartende/laufende Aufträge werden als fehlgeschlagen markiert (Dateien liegen nur im Arbeitsspeicher) und müssen neu hochgeladen werden.
- **Sicherung:** `docker compose exec dokument_anonymisierung_app sh -c 'cd backend && node scripts/sicherung.js erstellen'` legt eine Sicherung der Datenbank unter `data/sicherungen/` ab (Wiederherstellen: `… wiederherstellen <datei> --ja`). Zusätzlich die `.env` sichern (enthält `JWT_SECRET`, ohne den die Ersetzungslisten nicht lesbar sind). Im Container-Image läuft die Sicherung täglich automatisch (siehe README).

## Häufige Probleme
| Problem | Abhilfe |
|---|---|
| Container startet, Log zeigt „Datenbankinitialisierung fehlgeschlagen“ | DB-Zugangsdaten/Erreichbarkeit in `.env` prüfen |
| „Ollama nicht verfügbar“ beim Anlegen eines Auftrags | Adresse in der Administration prüfen, siehe OLLAMA_SETUP.md |
| Scan-PDF ergibt kaum Text | Scanqualität (mind. 200–300 dpi); Seiten mit vorhandener, aber unvollständiger Textebene werden nicht zusätzlich erkannt |
| Port belegt | Portzuordnung in `docker-compose.yml` ändern |
