-- Notfallzugang: Einmal-Token (nur Hash gespeichert), erzeugt per Skript im Container
CREATE TABLE IF NOT EXISTS notfall_token (
  id INT PRIMARY KEY AUTO_INCREMENT,
  token_hash CHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  used_for_email VARCHAR(255) NULL
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
