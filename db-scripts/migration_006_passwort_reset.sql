-- Passwort-Wiederherstellung per E-Mail: Einmal-Link (nur Hash gespeichert)
CREATE TABLE IF NOT EXISTS passwort_resets (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Nach einem Zurücksetzen werden ältere Anmeldungen ungültig
ALTER TABLE users ADD COLUMN IF NOT EXISTS passwort_geaendert_at DATETIME NULL;
