# 🎭 DocShade - Sichere Dokumentenanonymisierung mit KI

Eine benutzerfreundliche, **DSGVO-konforme** Webanwendung zur automatisierten Anonymisierung und KI-gestützten Verarbeitung von Dokumenten.

![Ergebnis mit Rest-Risiko-Prüfung](docs/screenshots/01-ergebnis-rest-risiko.png)


## ✨ Features

### 🔐 Kernfunktionalität
- **Aufträge mit mehreren Dateien:** z. B. ein ganzer Tagesordnungspunkt mit Anlagen (bis 20 Dateien, je 25 MB), Verarbeitung im Hintergrund mit Statusanzeige
- **Dateitypen:** PDF (Textebene per `pdftotext`, Scan-Seiten per Texterkennung mit Tesseract/Deutsch), DOCX, TXT, PNG, JPEG
- **Anonymisierung in zwei Stufen:**
  - feste Muster mit Prüfsummen: IBAN, E-Mail, Telefon, Steuer-ID, SV-Nummer, Kartennummer, Geburtsdatum, Straße + Hausnummer, PLZ + Ort, Namen mit Anrede oder Funktion („Bürgermeisterin …“), Firmen mit Rechtsform
  - Namen, Firmen/Vereine und Orte im Fließtext erkennt ein **lokales Ollama-Modell**
  - gleiche Werte bekommen in allen Dateien eines Auftrags denselben Platzhalter (`[PERSON_1]`), eigene Listen „immer ersetzen“ / „nie ersetzen“
- **Übergabe an Claude o. ä.:** Knopf „Für Claude kopieren“ (alle Dokumente in einem Block mit Hinweis zu den Platzhaltern, optional mit vorangestellter Aufgabe), Download als TXT oder DOCX
- **Ersetzungsliste:** Platzhalter → Original, verschlüsselt gespeichert, nur in DocShade sichtbar
- **Optionale Frage an Ollama** nach der Anonymisierung (lokal oder Ollama-Cloud; bekommt nur den anonymisierten Text)
- **Keine Originaldateien gespeichert:** nur anonymisierter Text; Aufträge werden nach 90 Tagen gelöscht (archivierte ausgenommen)

### 🦙 KI nur über Ollama
DocShade ruft **ausschließlich Ollama** auf (Adresse in Administration → KI (Ollama), z. B. der Büro-PC). Die Anonymisierung läuft nur mit **lokalen** Modellen; Cloud-Modelle derselben Ollama-Instanz sind nur für die optionale Frage danach wählbar. OpenAI, Claude oder andere Anbieter werden vom Programm nicht angesprochen – die Weitergabe an Claude erfolgt bewusst per Kopieren/Einfügen durch den Benutzer.

### 📊 Datenverwaltung
- **Verarbeitungsverlauf:** Alle früheren Anfragen einsehbar
- **Archivieren:** Alte Anfragen können archiviert werden
- **Löschen:** Datenschutz-konforme Löschung
- **Automatische Bereinigung:** Nach 90 Tagen automatisch gelöscht

### 👥 Benutzerverwaltung
- **Registrierung & Login:** Sichere Authentifizierung mit JWT
- **Admin-Panel:** Benutzer- und Design-Verwaltung
- **Rollenbasierte Zugriffe:** Admin/Benutzer-Rollen
- **API-Key-Management:** Sichere Speicherung in Einstellungen

### 🎨 Design & Benutzerfreundlichkeit
- **Responsives Design:** Desktop, Tablet, Smartphone
- **Mehrere Design-Optionen:** Hell/Dunkel/Auto-Modus
- **Admin Theme-Einstellungen:** Farben, Logo, Website-Name konfigurierbar
- **Interaktive Anmeldeseite:** Spielerisch, professionell, nicht überladen
- **Drag & Drop:** Dokumenten-Upload per Ziehen & Ablegen

### ⚖️ Rechtliche Compliance
- **Datenschutzerklärung:** Nach deutschem Recht (DSGVO)
- **Impressum:** Vollständige Angaben
- **Cookie-Consent:** DSGVO-konforme Cookie-Verwaltung
- **Sichere Datenhandhabung:** Verschlüsselung, sichere Speicherung
- **Für Gemeinde/Stadträte:** Hohe Datenschutzstandards

## Screenshots

| Ansicht | Beschreibung |
|---|---|
| ![Ergebnis mit Rest-Risiko-Prüfung](docs/screenshots/01-ergebnis-rest-risiko.png) | Fertiger Auftrag: Die lokale Rest-Risiko-Prüfung schlägt weitere Stellen vor, über die man auf Personen oder Betriebe schließen könnte (Funktion, Familie, Ereignis mit Jahreszahl, Umzugspläne). |
| ![Neuer Auftrag](docs/screenshots/02-neuer-auftrag.png) | Neuer Auftrag: mehrere Dateien (PDF, DOCX, TXT), Titel, Kategorie, lokales Modell, Listen „immer“/„nie ersetzen“ und optionale Frage an ein Ollama-Cloud-Modell. |
| ![Frage und Dokumente](docs/screenshots/03-frage-und-dokumente.png) | Antwort des Cloud-Modells auf den anonymisierten Text und die Dokumente mit Platzhaltern wie [PERSON_1] und [FIRMA_1]. |
| ![Ersetzungsliste](docs/screenshots/04-ersetzungsliste.png) | Verschlüsselt gespeicherte Ersetzungsliste (Platzhalter, Art, Original) zum Prüfen und Zurückübersetzen. |
| ![Aufträge im Design Blaugrau](docs/screenshots/05-auftraege-blaugrau.png) | Auftragsliste mit Suche im anonymisierten Text und Kategorien, im Design „Blaugrau“. |
| ![Administration KI im Design Dunkel](docs/screenshots/06-administration-ki-dunkel.png) | Administration „KI (Ollama)“: Adresse prüfen, lokales Modell für die Anonymisierung, Cloud-Modell nur für Fragen; Design „Dunkel“. |
| ![Anmeldung beim ersten Start](docs/screenshots/07-anmeldung-erstzugang.png) | Anmeldung beim ersten Start: Hinweis auf den Erstzugang admin/admin (danach ist ein eigenes Passwort Pflicht), Passwortfeld mit Auge-Symbol, „Passwort vergessen?“. |
| ![Administration Sicherheit](docs/screenshots/08-administration-sicherheit.png) | Administration „Allgemein“: Registrierung (aus, mit Freigabe, offen) und Zwei-Faktor-Anmeldung (freiwillig oder Pflicht). |

Die Screenshots zeigen eine eigens angelegte Demo-Instanz mit erfundenen Beispielen (Gemeinde, Firmen, Personen, Adressen und Kontodaten sind ausgedacht). Statt einer echten KI hat ein lokaler Ollama-Ersatz mit festen Antworten geantwortet; es wurde kein echtes Dokument verarbeitet.

## Kurzbedienung

1. Registrieren und von einem Admin freischalten lassen, dann anmelden.
2. **Neuer Auftrag**: eine oder mehrere Dateien wählen oder hineinziehen, optional Titel, „immer/nie ersetzen“ und eine Frage an Ollama, dann starten.
3. Unter **Aufträge** den Fortschritt verfolgen; fertig: Ergebnis prüfen, **Für Claude kopieren** oder als TXT/DOCX herunterladen, archivieren oder löschen.
4. Admins hinterlegen unter **Administration → KI (Ollama)** die Ollama-Adresse und das Standardmodell (lokal, empfohlen ab ca. 14B, z. B. `qwen3:14b`).

## 🚀 Schnellstart

```bash
cp .env.example .env   # Werte eintragen, JWT_SECRET z. B. mit: openssl rand -base64 32
docker compose up -d --build
```

Danach im Browser `http://<server>:3004` öffnen, mit dem Erstzugang `admin`/`admin` anmelden und ein eigenes Passwort setzen, dann als Admin die Ollama-Adresse unter **Administration → KI (Ollama)** prüfen. Ausführlich: [docs/INSTALLATION.md](docs/INSTALLATION.md).

## 📋 Systemanforderungen

- Docker 20.10+
- Docker Compose 1.29+
- 4 GB RAM (mind. 2 GB)
- 2 GB Festplatte
- Linux-System (Ubuntu, Debian, CentOS, etc.)

## 📁 Projektstruktur

```
docshade/
├── backend/                  # Node.js + Express Backend
│   ├── routes/              # API-Endpoints
│   ├── middleware/          # Authentifizierung, etc.
│   ├── utils/               # Datenbankverbindung
│   ├── server.js            # Hauptserver
│   ├── package.json
│   └── .env                 # Umgebungsvariablen
├── frontend/                # React + Vite Frontend
│   ├── src/
│   │   ├── pages/          # Seiten (Login, Dashboard, etc.)
│   │   ├── components/     # Wiederverwendbare Komponenten
│   │   ├── App.jsx         # Haupt-App
│   │   └── main.jsx        # Einstiegspunkt
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── package.json
│   └── .env
├── db-scripts/              # SQL-Initialisierungsskripte
│   └── init.sql            # Datenbankschema
├── docs/                    # Dokumentation
│   ├── INSTALLATION.md      # Installationsanleitung
│   ├── SECURITY.md         # Sicherheitsdokumentation
│   └── API.md              # API-Referenz
├── docker-compose.yml       # Docker-Konfiguration
└── README.md               # Diese Datei
```

## 🔧 Technologie-Stack

### Backend
- **Node.js 26** (Runtime)
- **Express.js** (Web-Framework)
- **MySQL 2/Promise** (Datenbank-Driver)
- **JWT** (Authentifizierung)
- **bcryptjs** (Passwort-Hashing)
- **Multer** (Datei-Upload)
- **Axios** (HTTP-Client für KI-APIs)

### Frontend
- **React 18** (UI-Framework)
- **Vite 5** (Build-Tool)
- **Tailwind CSS** (Styling)
- **React Router** (Navigation)
- **Axios** (API-Client)

### Datenbank
- **MariaDB 11** (SQL-Datenbank)
- Automatische Events für Datenschutz & Cleanup

## 📖 Dokumentation

- **[Schnellstart](QUICKSTART.md)** - in wenigen Schritten startklar
- **[Ollama einrichten](OLLAMA_SETUP.md)** - lokale und Cloud-Modelle
- **[Installationsanleitung](docs/INSTALLATION.md)** - Schritt-für-Schritt Anleitung
- **[API-Dokumentation](docs/API.md)** - REST-API Endpoints
- **[Sicherheit](docs/SECURITY.md)** - Sicherheitsrichtlinien & DSGVO
- **[Admin-Handbuch](docs/ADMIN.md)** - Theme-Konfiguration & Verwaltung

## 🔐 Sicherheit & Datenschutz

- ✅ DSGVO-konform
- ✅ HTTPS-Ready (TLS/SSL)
- ✅ Passwörter mit bcrypt gehashed
- ✅ Ersetzungsliste (Platzhalter → Original) verschlüsselt gespeichert
- ✅ JWT Token-basierte Authentifizierung
- ✅ Automatische Löschung sensibler Daten
- ✅ Rate-Limiting gegen Brute-Force
- ✅ Helmet.js für Security-Header
- ✅ CORS-Schutz

## 🛠️ Entwicklung

### Backend starten (Development)
```bash
cd backend
npm install
npm run dev
```

### Frontend starten (Development)
```bash
cd frontend
npm install
npm run dev
```

### Datenbankschema ändern
1. SQL-Änderungen in `db-scripts/init.sql` vornehmen
2. Container neu starten: `docker-compose down -v`
3. Neu aufbauen: `docker-compose up -d`

## 📊 API-Übersicht

### Authentifizierung
- `POST /api/auth/register` - Benutzer registrieren
- `POST /api/auth/login` - Anmelden
- `GET /api/auth/me` - Benutzerdaten abrufen

### Aufträge
- `GET /api/auftraege/modelle` - verfügbare Ollama-Modelle (lokal/Cloud)
- `POST /api/auftraege` - Auftrag mit 1–20 Dateien anlegen (läuft im Hintergrund)
- `GET /api/auftraege` / `GET /api/auftraege/:id` - Liste / Details mit anonymisiertem Text
- `GET /api/auftraege/:id/export?format=txt|docx` - Download
- `POST /api/auftraege/:id/rueckuebersetzung` - Antwort einer externen KI zurückübersetzen
- `PATCH /api/auftraege/:id/archiv`, `DELETE /api/auftraege/:id`

### Einstellungen
- `GET /api/settings` - Benutzer-Einstellungen abrufen
- `POST /api/settings/:key` - Einstellung speichern

### Admin
- `GET /api/admin/theme` - Theme-Einstellungen abrufen
- `POST /api/admin/theme/:key` - Theme speichern
- `GET /api/admin/users` - Alle Benutzer auflisten
- `PATCH /api/admin/users/:id/role` - Benutzerrolle ändern
- `GET/POST /api/admin/ai-engines…` - Ollama-Adresse und Standardmodelle

Vollständig: [docs/API.md](docs/API.md)

## 🌍 Mehrsprachigkeit

Aktuell: Deutsch
Erweiterbar für weitere Sprachen durch i18n-Integration

## 📱 Responsive Design

- ✅ Mobile (< 640px)
- ✅ Tablet (640px - 1024px)
- ✅ Desktop (> 1024px)
- ✅ Dark Mode Support

## 🐳 Docker-Befehle

```bash
# Alle Container starten
docker-compose up -d

# Logs anschauen
docker-compose logs -f

# Container stoppen
docker-compose down

# Nur Backend neu starten
docker-compose restart dokument_anonymisierung_app

# Datenbank-Backup
docker-compose exec mariadb mysqldump -u appfactory_admin -p"$DB_PASSWORD" dokument_anonymisierung_db > backup.sql
```

## ⚙️ Umgebungsvariablen

### Backend (.env)
```
NODE_ENV=production
PORT=3004
DB_HOST=dokument_anonymisierung_db
DB_USER=appfactory_admin
DB_PASSWORD=<dein-datenbank-passwort>
DB_NAME=dokument_anonymisierung_db
JWT_SECRET=<generiert>
FRONTEND_URL=http://localhost:3000
```

### Frontend (.env)
```
VITE_API_URL=http://localhost:3004
VITE_APP_NAME=DocShade
VITE_APP_VERSION=1.0.0
```

## 🐛 Häufige Probleme

### Port 3004 ist belegt
Ändern Sie in `docker-compose.yml`:
```yaml
ports:
  - "3005:3004"
```

### Datenbank-Fehler
```bash
docker-compose down -v  # Alles löschen
docker-compose up -d    # Neu starten
```

### Frontend verbindet sich nicht
```bash
# Überprüfen Sie VITE_API_URL in frontend/.env
# Sollte auf Backend-URL zeigen
```

## 📞 Support

- **Dokumentation:** Siehe `docs/` Ordner
- **E-Mail:** info@mildenberger.ms
- **Issues:** GitHub Issues (falls verfügbar)

## 📝 Lizenz

DocShade ist unter der MIT-Lizenz lizenziert.

## 👥 Beiträge

Beiträge sind willkommen! Bitte erstellen Sie einen Pull Request mit:
- Klare Beschreibung der Änderungen
- Tests für neue Features
- Dokumentation aktualisiert

---

**Version:** 1.1.1  
**Letzte Aktualisierung:** 18.12.2026  
**Status:** ✅ Production Ready

## Download

Über **Code → Download ZIP** oder unter **Releases** auf GitHub.

## Lizenz

MIT-Lizenz, siehe die Datei `LICENSE` im Projekt.

---

## English summary

DocShade anonymises personal data in one or more uploaded documents (PDF incl. scans via OCR, DOCX, TXT, images) in the background, using pattern rules and a local Ollama model only; the result can be copied for use in an external assistant or downloaded as TXT/DOCX. Node.js backend, React frontend, MariaDB; runs with Docker (port 3004).

## Betrieb als Container

Image: `ghcr.io/homelab-solutions/dokument-anonymisierung` (linux/amd64). Unraid-Vorlage: `templates/dokument-anonymisierung.xml`.
Weboberfläche auf Port 3004, Daten unter `/app/data` (PUID/PGID, Standard 99:100).

Benötigt eine vorhandene, leere MariaDB/MySQL-Datenbank (`DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`) und Ollama.

Ersten Administrator anlegen: auf der Anmeldeseite registrieren, dann in der Container-Konsole
`node scripts/notfall-token.js` ausführen und mit dem Token über die Wiederherstellung das Konto zum Administrator machen.

Update: neues Image ziehen und den Container neu erstellen. Sicherung: den Datenordner kopieren.
Zurück auf eine frühere Version: den entsprechenden Versions-Tag verwenden.
