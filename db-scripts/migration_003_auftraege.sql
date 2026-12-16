-- Migration 003: Hintergrund-Aufträge zur Anonymisierung (nur Ollama)
-- Datum: 2026-12-15

USE dokument_anonymisierung_db;

CREATE TABLE IF NOT EXISTS auftraege (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  titel VARCHAR(255) NOT NULL,
  status ENUM('wartet', 'laeuft', 'fertig', 'fehler') DEFAULT 'wartet',
  phase VARCHAR(255) NULL,
  anon_modell VARCHAR(255) NOT NULL,
  ner_status ENUM('ok', 'teilweise', 'fehler', 'aus') NULL,
  ner_hinweis TEXT NULL,
  ersetzungen_enc LONGTEXT NULL,
  frage TEXT NULL,
  frage_modell VARCHAR(255) NULL,
  frage_cloud BOOLEAN DEFAULT FALSE,
  frage_antwort LONGTEXT NULL,
  frage_fehler TEXT NULL,
  fehler TEXT NULL,
  archived BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  finished_at TIMESTAMP NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_auftrag_user (user_id, created_at),
  INDEX idx_auftrag_status (status)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auftrag_dateien (
  id INT PRIMARY KEY AUTO_INCREMENT,
  auftrag_id INT NOT NULL,
  position INT NOT NULL DEFAULT 0,
  dateiname VARCHAR(255) NOT NULL,
  typ VARCHAR(20) NULL,
  groesse INT NULL,
  status ENUM('wartet', 'laeuft', 'fertig', 'fehler') DEFAULT 'wartet',
  seiten INT NULL,
  ocr_seiten INT NULL,
  zeichen INT NULL,
  ersetzt INT NULL,
  anonym_text LONGTEXT NULL,
  fehler TEXT NULL,
  FOREIGN KEY (auftrag_id) REFERENCES auftraege(id) ON DELETE CASCADE,
  INDEX idx_datei_auftrag (auftrag_id, position)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO admin_settings (setting_key, setting_value) VALUES
  ('anon_modell', ''),
  ('frage_modell', '');

CREATE EVENT IF NOT EXISTS cleanup_old_auftraege
ON SCHEDULE EVERY 1 DAY
DO
  DELETE FROM auftraege WHERE created_at < DATE_SUB(NOW(), INTERVAL 90 DAY) AND archived = FALSE;
