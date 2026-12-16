> **Historisch – nicht mehr aktuell.** Beschreibt einen Stand vor dem Umbau vom 2026-12-15 (u. a. API-Anbieter wie OpenAI/Claude, Einzel-Upload über `/api/documents`). Aktuell gilt: KI nur über Ollama, Aufträge über `/api/auftraege`. Siehe [README](README.md), [QUICKSTART](QUICKSTART.md), [OLLAMA_SETUP](OLLAMA_SETUP.md) und `docs/`.

# ✅ DocShade - Deployment & Release Checklist

## 🎯 Vor Deployment

### Code & Qualität
- [ ] Alle JavaScript-Dateien auf Syntax überprüft
- [ ] package.json Dependencies sind korrekt
- [ ] .gitignore ist richtig konfiguriert
- [ ] Keine hardcodierten Secrets in Code
- [ ] SQL-Schema ist normalisiert & optimiert

### Dokumentation
- [ ] README.md ist vollständig & aktuell
- [ ] INSTALLATION.md ist detailliert
- [ ] API.md deckt alle Endpoints ab
- [ ] SECURITY.md ist DSGVO-konform
- [ ] ADMIN.md ist praxisnah
- [ ] QUICKSTART.md ist verständlich

### Sicherheit
- [ ] JWT_SECRET ist stark generiert
- [ ] DB_PASSWORD ist nicht Standard
- [ ] API-Endpoints sind geschützt (JWT)
- [ ] Rate Limiting ist aktiviert
- [ ] CORS ist richtig konfiguriert
- [ ] Input-Validierung ist implementiert
- [ ] SQL-Injection Prevention (Prepared Statements)
- [ ] XSS-Protection ist aktiv

### Docker & Infrastruktur
- [ ] docker-compose.yml ist validiert
- [ ] Alle Umgebungsvariablen sind dokumentiert
- [ ] Health Checks sind funktionsfähig
- [ ] Volumes sind korrekt gemappt
- [ ] Port-Mappings sind korrekt (3004, 3000, 3306)
- [ ] Container-Namen sind eindeutig

### Datenbank
- [ ] init.sql erstellt alle Tabellen
- [ ] Indizes sind auf Performance-kritischen Spalten
- [ ] Cleanup-Events sind konfiguriert
- [ ] Datenschutz-Anforderungen sind eingebaut
- [ ] Automatische Archivierung nach 30 Tagen

---

## 🚀 Deployment Steps

### 1. Vorbereitung
```bash
# [ ] Repository klonen
git clone <repo-url> docshade
cd docshade

# [ ] Rechte für Installation-Script
chmod +x install-script/install.sh

# [ ] Umgebungsvariablen vorbereiten
# JWT_SECRET generieren
openssl rand -base64 32
```

### 2. Installation
```bash
# [ ] One-Click Installation ausführen
sudo ./install-script/install.sh

# Oder manuell:
# [ ] docker-compose pull
# [ ] docker-compose build
# [ ] docker-compose up -d
# [ ] Datenbank initialisieren
```

### 3. Konfiguration
```bash
# [ ] backend/.env mit Produktions-Werten
# [ ] frontend/.env mit API-URL anpassen
# [ ] JWT_SECRET ändern
# [ ] DB-Credentials updaten (falls externe DB)
# [ ] FRONTEND_URL setzen
```

### 4. Initialisierung
```bash
# [ ] Datenbank-Schema initialisieren
# [ ] Admin-Benutzer erstellen (SQL Query)
# [ ] Theme anpassen
# [ ] Impressum & Datenschutzerklärung aktualisieren
```

### 5. Testing
```bash
# [ ] API Health-Check: curl http://localhost:3004/api/health
# [ ] Frontend erreichbar: http://localhost:3000
# [ ] Registrierung funktioniert
# [ ] Login funktioniert
# [ ] Dokument-Upload funktioniert
# [ ] Admin-Panel erreichbar (mit Admin-Rolle)
```

### 6. Sicherheit (Produktion)
```bash
# [ ] HTTPS aktivieren (Let's Encrypt/Reverse Proxy)
# [ ] Firewall-Regeln setzen (nur Ports 80, 443 extern)
# [ ] Database-Port nur intern erreichbar (3306)
# [ ] Automatische Backups einrichten
# [ ] Monitoring/Logging aktivieren
```

### 7. Monitoring
```bash
# [ ] Logs überwachen
# [ ] CPU/RAM Usage überwachen
# [ ] Fehler-Rate überwachen
# [ ] API Response Times überwachen
```

---

## 📦 Paket-Checkliste (zum Verteilen)

### Verzeichnisse
- [x] backend/ - Vollständig
- [x] frontend/ - Vollständig
- [x] db-scripts/ - SQL initialisierung
- [x] docs/ - Dokumentation
- [x] install-script/ - Automatische Installation

### Dokumentation
- [x] README.md - Hauptdokumentation
- [x] QUICKSTART.md - Schnelleinstieg
- [x] docs/INSTALLATION.md - Schritt-für-Schritt
- [x] docs/API.md - API-Referenz
- [x] docs/SECURITY.md - DSGVO & Sicherheit
- [x] docs/ADMIN.md - Admin-Handbuch

### Konfiguration
- [x] docker-compose.yml - Docker-Setup
- [x] .gitignore - Git-Ignorefile
- [x] backend/.env.example - Umgebungs-Template
- [x] frontend/.env.example - Frontend-Template
- [x] install-script/install.sh - Installationsscript

### Code Quality
- [x] Backend: 6 JavaScript-Dateien
- [x] Frontend: 11 JSX/JS-Dateien
- [x] Alle Dateien: Syntax validiert ✓
- [x] Database: SQL-Schema normalisiert ✓

---

## 🔍 Quality Assurance

### Code Review
- [ ] Alle Backend-Dateien reviewed
- [ ] Alle Frontend-Komponenten reviewed
- [ ] Keine TODO-Kommentare offenlassen
- [ ] Error Handling vollständig
- [ ] Logging implementiert

### Sicherheits-Review
- [ ] OWASP Top 10 beachtet
- [ ] DSGVO-Anforderungen erfüllt
- [ ] Authentifizierung sicher
- [ ] Autorisierung korrekt
- [ ] Rate Limiting aktiv

### Performance-Review
- [ ] API-Response Times akzeptabel
- [ ] Database-Queries optimiert
- [ ] Frontend-Bundle gzip-komprimiert
- [ ] Lazy-Loading wo sinnvoll
- [ ] Caching wo möglich

### Usability-Review
- [ ] Mobile-Responsive Design
- [ ] Dark/Light Mode funktioniert
- [ ] Fehlerausgaben verständlich
- [ ] Benutterführung intuitiv
- [ ] Accessibility Features

---

## 🚨 Kritische Punkte vor Go-Live

### MUST-HAVE
- [ ] HTTPS aktiviert
- [ ] Database-Backup funktioniert
- [ ] Admin-Benutzer erstellt
- [ ] Datenschutzerklärung angepasst
- [ ] Impressum angepasst
- [ ] JWT_SECRET sicher generiert
- [ ] Datenbankpasswörter nicht-standard
- [ ] Rate Limiting aktiv

### SHOULD-HAVE
- [ ] Monitoring eingerichtet
- [ ] Logging konfiguriert
- [ ] Automatische Updates geplant
- [ ] Disaster Recovery Plan
- [ ] Support-Kontakt dokumentiert

### NICE-TO-HAVE
- [ ] Theme angepasst
- [ ] Custom Logo hochgeladen
- [ ] Weitere Rollen definiert
- [ ] Automatische Tests geschrieben

---

## 📋 Nach Deployment

### Wöchentliche Aufgaben
- [ ] Logs überprüfen
- [ ] Performance-Metriken anschauen
- [ ] Security-Updates prüfen
- [ ] Backups überprüfen

### Monatliche Aufgaben
- [ ] API-Key rotieren
- [ ] Admin-Passwort überprüfen
- [ ] Datenbank-Größe überprüfen
- [ ] Alte Daten archivieren

### Vierteljährliche Aufgaben
- [ ] Security Audit durchführen
- [ ] DSGVO-Compliance überprüfen
- [ ] Performance-Analyse durchführen
- [ ] Abhängigkeits-Updates planen

### Jährliche Aufgaben
- [ ] Penetration Test (optional)
- [ ] Datenschutz-Audit
- [ ] Benutzer-Feedback sammeln
- [ ] Neue Features planen

---

## 🆘 Emergency Procedures

### Wenn Datenbank ausfällt
```bash
# 1. Sofort Backup wiederherstellen
docker-compose exec -T mariadb mysql -u user -ppass db < backup.sql

# 2. Backend neu starten
docker-compose restart dokument_anonymisierung_app
```

### Wenn Sicherheitslücke gefunden wird
```bash
# 1. Sofort Patch anwenden
git pull origin main
docker-compose up -d --build

# 2. Nutzern Nachricht senden (Optional)
# 3. Logs analysieren
docker-compose logs > security_analysis.log
```

### Wenn Performance degradiert
```bash
# 1. Database optimieren
docker-compose exec mariadb OPTIMIZE TABLE requests, users;

# 2. Alte Daten löschen
docker-compose exec mariadb mysql -e "DELETE FROM requests WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY);"

# 3. Cache leeren (falls implementiert)
# 4. Monitoring überprüfen
```

---

## 📞 Support & Escalation

### Level 1: Selbsthilfe
- Dokumentation: /docs/
- FAQ: /docs/INSTALLATION.md
- Logs: `docker-compose logs -f`

### Level 2: Admin-Aktionen
- Benutzer verwalten: /admin/users
- Theme anpassen: /admin/theme
- Datenbank optimieren: siehe ADMIN.md

### Level 3: Technical Support
- E-Mail: technical@docshade.de
- GitHub Issues (falls verfügbar)
- Logs bereitstellen

---

## ✨ Signoff

| Rolle | Name | Datum | Unterschrift |
|-------|------|-------|-------------|
| Projekt-Leiter | | | |
| Entwickler | | | |
| QA/Testing | | | |
| Security | | | |
| DevOps/Admin | | | |

---

**Version:** 1.0.0  
**Letzte Aktualisierung:** September 2024  
**Status:** Ready for Deployment ✅
