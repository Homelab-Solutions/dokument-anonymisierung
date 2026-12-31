# DocShade – Dokumente lokal anonymisieren

DocShade ersetzt Namen, Adressen, Telefonnummern, Kontodaten und ähnliche Angaben in Dokumenten durch Platzhalter wie `[PERSON_1]` – bevor der Text an einen KI-Assistenten weitergegeben wird. Die Erkennung läuft **nur mit einer eigenen Ollama-KI**; die Originaldaten verlassen Ihr Netz nicht.

![DocShade](docs/screenshots/titelbild-dokument_anonymisierung.png)
## Was es kann

- **Aufträge mit mehreren Dateien** (bis 20 Dateien je 25 MB): PDF (auch Scans per Texterkennung), DOCX, TXT, PNG, JPEG. Die Verarbeitung läuft im Hintergrund.
- **Zwei Stufen:** feste Muster mit Prüfsummen (IBAN, E-Mail, Telefon, Steuer-ID, Adressen, Namen mit Anrede oder Funktion, Firmen mit Rechtsform) und ein **lokales Ollama-Modell** für Namen, Firmen und Orte im Fließtext. Gleiche Angaben bekommen in allen Dateien denselben Platzhalter; eigene Listen „immer ersetzen“ / „nie ersetzen“.
- **Weitergabe:** „Für Claude kopieren“ (alle Dokumente in einem Block), Download als TXT oder DOCX, Antwort des Assistenten wieder **zurückübersetzen**.
- **Ersetzungsliste** (Platzhalter → Original) verschlüsselt gespeichert, nur in DocShade sichtbar. Originaldateien werden nicht gespeichert; Aufträge werden nach 90 Tagen gelöscht (archivierte ausgenommen).
- **Optionale Frage** an ein lokales oder Ollama-Cloud-Modell – es bekommt nur den anonymisierten Text.
- **Anmeldung nach Sicherheitsstandard:** Erstzugang `admin`/`admin` mit Pflicht zum eigenen Passwort, Zwei-Faktor-Anmeldung (Authenticator-App mit Wiederherstellungscodes oder Code per E-Mail; aus/freiwillig/Pflicht), „Passwort vergessen“ mit Sperr-Link „Das war ich nicht“, Registrierung abschaltbar, Notfallzugang für Administratoren.
- **Designs:** Hell, Dunkel, Blaugrau, Sand und Automatisch (folgt dem Gerät); jeder Benutzer kann sein eigenes wählen. Läuft auf Telefon, Tablet und Desktop.

## Schnellstart (Docker)

Voraussetzungen: Docker, eine vorhandene leere MariaDB/MySQL-Datenbank und Ollama im Netz mit einem lokalen Chat-Modell (empfohlen ab ca. 14B, z. B. `qwen3:14b`).

```bash
docker run -d --name docshade -p 3004:3004 \
  -v /pfad/zu/daten:/app/data \
  -e DB_HOST=<db-host> -e DB_NAME=docshade -e DB_USER=docshade -e DB_PASSWORD=<passwort> \
  -e OLLAMA_URL=http://<ollama-host>:11434 \
  ghcr.io/homelab-solutions/dokument-anonymisierung:latest
```

Dann `http://<server>:3004` öffnen, mit `admin`/`admin` anmelden und ein eigenes Passwort festlegen. Unter **Administration → KI (Ollama)** die Adresse prüfen und das Standardmodell wählen. Mehr zu Ollama: [OLLAMA_SETUP.md](OLLAMA_SETUP.md).

## Einstellungen

| Variable | Bedeutung |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Datenbank (Pflicht). Tabellen legt DocShade beim Start selbst an. |
| `DB_WARTEN_SEKUNDEN` | Wie lange DocShade beim Start auf die Datenbank wartet (Standard 600, 0 = nicht warten). |
| `OLLAMA_URL` | Ollama-Adresse; gilt nur, solange in der Administration keine hinterlegt ist. |
| `JWT_SECRET` | leer = wird beim ersten Start erzeugt und als `jwt_secret` im Datenordner gespeichert. Verschlüsselt auch Ersetzungslisten und SMTP-Passwort. |
| `ADMIN_USER`, `ADMIN_PASSWORD` | Erstzugang, nur wenn noch kein Benutzer existiert (leer = `admin`/`admin`). |
| `PUID`, `PGID` | Benutzer/Gruppe der App und des Datenordners (Standard 99:100; nie 0). |
| `SICHERUNG_BEHALTEN` | Anzahl täglicher automatischer Sicherungen (Standard 7, `0` = aus). |
| `FRONTEND_URL` | Adresse der Oberfläche (für Links in E-Mails). |

Alles Weitere (E-Mail/SMTP, Registrierung, Zwei-Faktor-Pflicht, „Angemeldet bleiben“, vertrauenswürdige Netze, Design, Rechtstexte) stellt der Administrator in der Oberfläche ein.

## Betrieb als Container

- **Image:** `ghcr.io/homelab-solutions/dokument-anonymisierung` (linux/amd64), Unraid-Vorlage `templates/dokument-anonymisierung.xml`. Port 3004, Daten unter `/app/data`.
- **Update:** neues Image ziehen und den Container neu erstellen (`docker pull …` und neu anlegen). Datenbank-Änderungen laufen beim Start automatisch. Zurück auf eine frühere Version: den Versions-Tag (z. B. `:1.1.1`) verwenden.
- **Sicherung:** DocShade sichert die Datenbank täglich nach `/app/data/sicherungen/` (Modus 600, die letzten 7). Von Hand:
  ```bash
  docker exec docshade node scripts/sicherung.js erstellen
  docker exec docshade node scripts/sicherung.js liste
  ```
  Den ganzen Datenordner sichern – er enthält auch `jwt_secret`, ohne den Ersetzungslisten nicht mehr lesbar sind.
- **Wiederherstellen:** ersetzt alle Daten der Datenbank; der jetzige Stand wird vorher automatisch gesichert.
  ```bash
  docker exec docshade node scripts/sicherung.js wiederherstellen <dateiname> --ja
  docker restart docshade
  ```
- **Notfall** (Administrator-Passwort vergessen): `docker exec docshade node scripts/notfall-token.js` und mit dem Token auf der Anmeldeseite unter „Notfallzugang für Administratoren“ ein neues Passwort setzen.
- **HTTPS:** DocShade spricht nur HTTP. Außerhalb des eigenen Netzes einen Reverse-Proxy mit TLS davorschalten.
- Ein Neustart bricht wartende Aufträge ab (Dateien liegen nur im Arbeitsspeicher); sie müssen neu hochgeladen werden.

**Schutz gegen Suchläufe:** Köderwege, viele unbekannte Adressen oder falsche Anmeldungen sperren fremde Adressen zeitweise; das eigene Netz wird nie gesperrt. Entsperren: Adresse in `entsperren.txt` im Datenordner schreiben oder neu starten. Hinter einem eigenen Proxy wird die Adresse aus `X-Forwarded-For` übernommen (abschalten: `HINTER_PROXY=0`). Die Höchstzahl der Registrierungen je Stunde (Standard 10) stellt der Administrator ein.

## Bilder

| Ansicht | Beschreibung |
|---|---|
| ![Ergebnis](docs/screenshots/01-ergebnis-rest-risiko.png) | Fertiger Auftrag mit Rest-Risiko-Prüfung: weitere Stellen, über die man auf Personen schließen könnte. |
| ![Neuer Auftrag](docs/screenshots/02-neuer-auftrag.png) | Neuer Auftrag: mehrere Dateien, Kategorie, lokales Modell, „immer/nie ersetzen“, optionale Frage. |
| ![Frage und Dokumente](docs/screenshots/03-frage-und-dokumente.png) | Antwort auf den anonymisierten Text und Dokumente mit Platzhaltern. |
| ![Ersetzungsliste](docs/screenshots/04-ersetzungsliste.png) | Verschlüsselt gespeicherte Ersetzungsliste zum Prüfen und Zurückübersetzen. |
| ![Aufträge in Blaugrau](docs/screenshots/05-auftraege-blaugrau.png) | Auftragsliste mit Suche und Kategorien (Design „Blaugrau“). |
| ![Administration KI](docs/screenshots/06-administration-ki-dunkel.png) | Administration „KI (Ollama)“ im Design „Dunkel“. |
| ![Anmeldung](docs/screenshots/07-anmeldung-erstzugang.png) | Anmeldung beim ersten Start mit Hinweis auf den Erstzugang. |
| ![Administration Sicherheit](docs/screenshots/08-administration-sicherheit.png) | Registrierung und Zwei-Faktor-Anmeldung einstellen. |
| ![Design Sand](docs/screenshots/09-neuer-auftrag-sand.png) | Neuer Auftrag im Design „Sand“. |
| ![Schmale Ansicht](docs/screenshots/10-anmeldung-schmal-dunkel.png) | Anmeldeseite in schmaler Ansicht (500 px, Design „Dunkel“). |

Alle Bilder stammen aus einer Demo-Instanz mit erfundenen Daten.

## Entwicklung

```bash
cd frontend && npm install && npm run build
cd ../backend && npm install && npm start      # liest ../.env (Vorlage: .env.example)
node --test test/*.test.js                       # Tests; Datenbank-Tests nur mit DOCSHADE_TEST_DB=1 und eigener Test-Datenbank
```

Aufbau: Node.js/Express (`backend/`), React/Vite/Tailwind (`frontend/`), MariaDB-Schema und Migrationen (`db-scripts/`). Weitere Unterlagen: [docs/](docs/) (Installation, Admin, API, Sicherheit).

## Kontakt und Lizenz

Fragen: info@mildenberger.ms oder GitHub Issues. MIT-Lizenz, siehe `LICENSE`.

---

**English:** DocShade replaces personal data in documents (PDF incl. scans, DOCX, TXT, images) with placeholders, using checksum rules and a local Ollama model only, so the text can be passed to an AI assistant safely. Node.js, React, MariaDB; Docker image on port 3004.
