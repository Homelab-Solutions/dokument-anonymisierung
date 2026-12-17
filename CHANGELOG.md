# Changelog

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
