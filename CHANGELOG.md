# Changelog

## 1.4.3 - 2027-01-01

- Sicherheit: Fremde Websites können Besucher nicht mehr aussperren lassen. Aufrufe, die sie auslösen, zählen getrennt und treffen nie den direkten Besuch.

## 1.4.2 - 2027-01-01

- Sicherheit: Der Schutz gegen Rateversuche zählt bei IPv6 jetzt je Anschluss (/64) statt je Einzeladresse; ein Adresswechsel im eigenen Netz umgeht die Grenzen nicht mehr.

## 1.4.1 - 2026-12-31

- Passwortgeschützte Exporte: sehr große Sicherungen (über 4 GB oder mehr als 65.000 Dateien) sind jetzt lesbar, ein abgebrochener Download wird sauber beendet, Tabellenzellen mit Zeilenumbruch am Anfang sind gegen Formeln entschärft.

## 1.4.0 - 2026-12-30

- Neu: Schutz gegen Suchläufe und Angriffe. Köderwege (`/.env`, `/wp-login.php` …), viele unbekannte Adressen oder viele falsche Anmeldungen sperren die fremde Adresse zeitweise (1 Stunde, bei Wiederholung länger). Geräte im eigenen Netz werden nie gesperrt. Höchstens 300 Anfragen je Minute je fremder Adresse. Administratoren bekommen höchstens eine Sammelmeldung je Stunde per E-Mail. Entsperren: Adresse in `entsperren.txt` im Datenordner schreiben oder neu starten.
- Neu: Höchstzahl der Registrierungen je Stunde (Standard 10), unter Administration → Allgemein einstellbar.
- Unbekannte Adressen erhalten eine leere 404-Antwort statt der Anmeldeseite.

## 1.3.0 - 2026-12-25
- Neu: **Ruhe-Verschlüsselung** der Auftragsinhalte in der Datenbank (anonymisierter Text, Frage, Antwort, Hinweise; `afe1:`, Schlüssel unter `data/.data-key` oder `DATA_KEY`). Bestand wird beim Start verschlüsselt. Die Volltextsuche im anonymisierten Text entfällt (Suche nach Titel, Kategorie und Dateiname bleibt). Die Ersetzungslisten waren schon verschlüsselt.
- Neu: **Alles exportieren (verschlüsselt)** (Menü → Alles exportieren, nur Administratoren): Einrichtung von Entschlüsselungsschlüssel und 12 Wiederherstellungs-Wörtern, ZIP mit AES-256 mit Benutzern, allen Aufträgen, anonymisierten Texten und Ersetzungslisten, Einstellungen ohne Zugangsdaten; 2FA-Code wenn aktiv (nur App-2FA); Fehlversuche begrenzt, Eintrag im Audit-Log.
- Neu: dauerhafter Hinweis, solange die 2FA nicht eingerichtet ist.
- Offen: nur mit Attrappen getestet (nicht gegen die echte Datenbank); Ersetzungslisten nutzen weiter den JWT_SECRET-Schlüssel.

## [1.2.0] - 2026-12-20

- Sicherung und Wiederherstellung der Datenbank: täglich automatisch im Container (die letzten 7, `SICHERUNG_BEHALTEN`), von Hand mit `node scripts/sicherung.js erstellen | liste | wiederherstellen`. Vor dem Wiederherstellen wird der jetzige Stand gesichert; manipulierte Sicherungen werden abgelehnt.
- Sicherheit: Das SMTP-Passwort wird verschlüsselt gespeichert (ein bisher gespeichertes gilt weiter, beim nächsten Speichern wird es verschlüsselt). Ungenutzter Endpunkt zum Speichern beliebiger Benutzer-Einstellungen entfernt. Administrations-Einstellungen und Design-Werte werden streng geprüft (Schlüssel, Länge, nur bekannte Designs und Farben im Format #RRGGBB). Anfragen höchstens 2 MB statt 50 MB; zu große oder kaputte Anfragen bekommen eine klare Meldung statt „Fehler“.
- Datenbank: Die Skripte wechseln nicht mehr selbst die Datenbank; es gilt immer `DB_NAME`. Ist die Datenbank beim Start noch nicht erreichbar (z. B. nach einem Neustart des Servers), wartet DocShade bis zu 10 Minuten und versucht es erneut, statt sich zu beenden (`DB_WARTEN_SEKUNDEN`, Standard 600). Falsche Zugangsdaten werden weiter sofort gemeldet.
- Schneller: Antworten werden komprimiert, Programmdateien lange zwischengespeichert, selten gebrauchte Seiten erst bei Bedarf geladen (Startseite ca. 423 KB → 108 KB).
- Aussehen: neues Design „Sand“ und „Automatisch“ (folgt Hell/Dunkel des Geräts); ruhige Anmeldeseiten ohne Farbverläufe; Überschriften in Buchschrift; besserer Kontrast (Links, helles Grau); auf dem Telefon mindestens 44 px hohe Bedienelemente; weniger Bewegung bei entsprechender Systemeinstellung; App-Symbol als Favicon.
- Texte ohne Bezug auf einen bestimmten Rechner („Büro-PC“); README neu und kürzer, Schnellstart-Datei darin aufgegangen; neue Beispielbilder (Sand, schmale Ansicht, Erstanmeldung).
- Entwicklungs-Dockerfile (`Dockerfile.dev`): Gesundheitsprüfung ergänzt.

## [1.1.1] - 2026-12-18

- Laufzeit auf Node.js 26 (aktuelle LTS) umgestellt; Node 20 erhält keine Sicherheitsupdates mehr.
- Passwort ändern unter „Meine Einstellungen“ meldet alle anderen Geräte ab; das aktuelle bleibt angemeldet.
- Erkennung verbessert: eine IBAN, die im PDF über einen Zeilenumbruch läuft, wird jetzt vollständig ersetzt (vorher blieb der Anfang stehen); Adressen ohne Straßen-Endung wie „Am Mühlenbach 7“ oder „An der Kirche 2“ werden erkannt.
- Neue Beispielbilder (8 Ansichten, u. a. Erstanmeldung und Sicherheitseinstellungen) aus einer Demo-Instanz mit erfundenen Daten.
- Veraltete Dokumente aus der Zeit vor dem Umbau und das alte Installationsskript entfernt; Schnellstart im README auf den Container-Weg mit Erstzugang umgestellt.

## [1.1.0] - 2026-12-17

- Sicherheitsstandard: Erstzugang admin/admin mit Pflicht zum eigenen Passwort, Anmeldung im geschützten Cookie, „Angemeldet bleiben“ (1–12 Monate, vom Admin festgelegt).
- Zwei-Faktor-Anmeldung neu (Authenticator-App mit Wiederherstellungscodes oder Code per E-Mail); Admin legt fest: aus, freiwillig, Pflicht für Admins oder für alle. Eine früher eingerichtete App-2FA muss neu eingerichtet werden.
- „Das war ich nicht“-Link in der Passwort-Mail sperrt das Konto; Pause nach 5 Fehlversuchen; Registrierung mit E-Mail-Bestätigung und Bot-Schutz.
- Zugangslinks und vertrauenswürdiges Netz (nie für Administratoren); Passwortfelder mit Auge-Symbol.
- Abhängigkeiten aktualisiert (u. a. multer, nodemailer, react-router, vite); `.env.example` im Projektstamm; `DB_PORT` wird beachtet.

## [1.0.3] - 2026-12-16

- Kontaktadresse ist info@mildenberger.ms; erfundene Firmenangaben im Impressum entfernt, Datumsangaben berichtigt.

## [1.0.2] - 2026-12-16

- Image-Bau: Basis-Image kommt aus dem Spiegel mirror.gcr.io, weil die Anmeldung bei Docker Hub auf GitHub scheiterte.

## [1.0.1] - 2026-12-16

- Image-Bau repariert: Das Dockerfile kopiert keinen leeren Ordner mehr.

## [1.0.0] - 2026-12-16

- Erste Version mit eigenständigem Container-Image und Unraid-Vorlage.
