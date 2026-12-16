-- Cookie Consent Manager Migration
-- Adds cookie categories table for DSGVO-compliant consent management

USE dokument_anonymisierung_db;

-- Cookie Categories Table
CREATE TABLE IF NOT EXISTS cookie_categories (
  id INT PRIMARY KEY AUTO_INCREMENT,
  key_name VARCHAR(50) UNIQUE NOT NULL,
  title VARCHAR(100) NOT NULL,
  description LONGTEXT NOT NULL,
  icon VARCHAR(10),
  is_required BOOLEAN DEFAULT FALSE,
  is_enabled BOOLEAN DEFAULT FALSE,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_key (key_name),
  INDEX idx_sort (sort_order)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Insert DSGVO-compliant default cookie categories
INSERT IGNORE INTO cookie_categories (key_name, title, description, icon, is_required, is_enabled, sort_order) VALUES
  ('essential', 'Notwendige Cookies', 'Erforderlich für die Grundfunktionalität der Seite und Sicherheit. Diese können nicht deaktiviert werden.', '🔒', TRUE, TRUE, 1),
  ('analytics', 'Analyse-Cookies', 'Helfen uns, die Nutzung der Seite zu verstehen und zu verbessern. Daten werden anonymisiert erhoben.', '📊', FALSE, FALSE, 2),
  ('marketing', 'Marketing-Cookies', 'Ermöglichen personalisierte Werbung und Tracking zu Marketingzwecken.', '📢', FALSE, FALSE, 3),
  ('ai_features', 'KI & Datenverarbeitung', 'Aktiviert KI-gestützte Funktionen zur Dokumentenanonymisierung. Ihre Daten werden zur KI-Verarbeitung übermittelt.', '🤖', FALSE, TRUE, 4);

-- Add cookie settings to admin_settings
INSERT IGNORE INTO admin_settings (setting_key, setting_value) VALUES
  ('cookie_consent_message', 'Wir verwenden Cookies und andere Technologien, um Ihre Erfahrung zu verbessern.'),
  ('cookie_consent_link_text', 'Mehr erfahren'),
  ('cookie_consent_link_url', '/datenschutz'),
  ('cookie_show_banner', 'true'),
  ('cookie_require_consent_before_ai', 'true');
