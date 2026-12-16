-- DocShade Database Schema
-- DSGVO-konformes Datenbankschema für sichere Dokumentenanonymisierung

CREATE DATABASE IF NOT EXISTS dokument_anonymisierung_db;
USE dokument_anonymisierung_db;

-- Benutzer-Tabelle
CREATE TABLE IF NOT EXISTS users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') DEFAULT 'user',
  approved BOOLEAN DEFAULT FALSE,
  two_fa_enabled BOOLEAN DEFAULT FALSE,
  two_fa_method ENUM('email', 'app') DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  INDEX idx_email (email),
  INDEX idx_approved (approved)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Alte Spalten zu users hinzufügen falls noch nicht vorhanden
ALTER TABLE users ADD COLUMN IF NOT EXISTS approved BOOLEAN DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS two_fa_enabled BOOLEAN DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS two_fa_method ENUM('email', 'app') DEFAULT NULL;

-- Dokumentverabeitungs-Anfragen
CREATE TABLE IF NOT EXISTS requests (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  original_content LONGTEXT NULL,
  anonymized_content LONGTEXT NOT NULL,
  ai_response LONGTEXT NOT NULL,
  ai_model VARCHAR(100) NOT NULL,
  ai_provider ENUM('api', 'ollama') DEFAULT 'api',
  prompt TEXT NOT NULL,
  status ENUM('pending', 'processing', 'completed', 'failed') DEFAULT 'pending',
  archived BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_created (user_id, created_at),
  INDEX idx_status (status),
  INDEX idx_archived (archived)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Benutzer-Einstellungen
CREATE TABLE IF NOT EXISTS settings (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  setting_key VARCHAR(255) NOT NULL,
  setting_value LONGTEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_setting (user_id, setting_key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_key (user_id, setting_key)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Admin-Einstellungen (Global)
CREATE TABLE IF NOT EXISTS admin_settings (
  id INT PRIMARY KEY AUTO_INCREMENT,
  setting_key VARCHAR(255) UNIQUE NOT NULL,
  setting_value LONGTEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_key (setting_key)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Audit-Log
CREATE TABLE IF NOT EXISTS audit_logs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT,
  action VARCHAR(255) NOT NULL,
  details LONGTEXT,
  ip_address VARCHAR(45),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_user_action (user_id, action),
  INDEX idx_created (created_at)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2FA: Email OTP Codes
CREATE TABLE otp_codes (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  code VARCHAR(6) NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  used BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_expires (user_id, expires_at),
  INDEX idx_code (code)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2FA: TOTP Secrets für Authenticator-Apps
CREATE TABLE user_totp_secrets (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT UNIQUE NOT NULL,
  secret VARCHAR(255) NOT NULL,
  backup_codes JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Automatisches Cleanup für alte Daten (nach 90 Tagen)
CREATE EVENT IF NOT EXISTS cleanup_old_requests
ON SCHEDULE EVERY 1 DAY
DO
  DELETE FROM requests WHERE created_at < DATE_SUB(NOW(), INTERVAL 90 DAY) AND archived = FALSE;

CREATE EVENT IF NOT EXISTS archive_old_requests
ON SCHEDULE EVERY 1 WEEK
DO
  UPDATE requests SET archived = TRUE WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY) AND archived = FALSE;

-- Kein fest eingebauter Admin mehr (entfernt 2026-12-15). Zugang zurückholen: backend/scripts/notfall-token.js (docs/ADMIN.md)

-- Standard Admin-Einstellungen
INSERT IGNORE INTO admin_settings (setting_key, setting_value) VALUES
  ('smtp_host', 'localhost'),
  ('smtp_port', '587'),
  ('smtp_user', ''),
  ('smtp_password', ''),
  ('smtp_from', 'noreply@docshade.local'),
  ('smtp_secure', 'false'),
  ('theme_mode', 'light'),
  ('theme_primary_color', '#3B82F6'),
  ('theme_secondary_color', '#64748B'),
  ('dsgvo_datenschutz', ''),
  ('dsgvo_impressum', ''),
  ('app_name', 'DocShade'),
  ('app_description', 'Sichere Dokumentenanonymisierung mit KI'),
  ('ai_engine', 'api'),
  ('ai_model', 'gpt-3.5-turbo'),
  ('ollama_url', ''),
  ('ollama_model', 'llama2');
