-- Sicherheitsstandard (2026-12-17): Erstzugang, Kontosperre, Fehlversuche, E-Mail-Bestätigung, 2FA-Wiederherstellung, Zugangslinks

-- Passwortwechsel erzwingen (Erstzugang admin/admin, vom Admin vergebenes Passwort)
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
-- Vorläufige Sperre über den Link „Das war ich nicht“ (Freigabe: Admin oder selbst mit Authenticator-Code)
ALTER TABLE users ADD COLUMN IF NOT EXISTS gesperrt_at DATETIME NULL;
-- Schutz gegen Durchprobieren: Fehlversuche je Konto und kurze Zwangspause
ALTER TABLE users ADD COLUMN IF NOT EXISTS fehlversuche INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pause_bis DATETIME NULL;
-- Neue Selbstregistrierungen gelten erst nach dem Bestätigungslink (bestehende Konten: bestätigt)
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_bestaetigt BOOLEAN NOT NULL DEFAULT TRUE;

-- Einmal-Links: Sperren („Das war ich nicht“) und E-Mail-Bestätigung (nur Hash gespeichert)
CREATE TABLE IF NOT EXISTS konto_links (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  art ENUM('sperren', 'bestaetigen') NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  CONSTRAINT fk_kontolink_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Zugangslinks (Anmeldung ohne Passwort, vom Admin je Benutzer vergeben, widerrufbar)
CREATE TABLE IF NOT EXISTS zugangslinks (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  bezeichnung VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  zuletzt_at DATETIME NULL,
  CONSTRAINT fk_zugang_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Anmelde-Codes per E-Mail: Fehlversuche je Code
ALTER TABLE otp_codes ADD COLUMN IF NOT EXISTS versuche INT NOT NULL DEFAULT 0;
-- Codes werden nur noch als Hash gespeichert
ALTER TABLE otp_codes MODIFY code VARCHAR(64) NOT NULL;
