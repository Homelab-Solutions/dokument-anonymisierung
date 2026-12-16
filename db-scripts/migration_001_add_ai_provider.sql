-- Migration: Hinzufügen der ai_provider Spalte zur requests Tabelle
-- Datum: 2026-09-16

USE dokument_anonymisierung_db;

-- Spalte zur requests-Tabelle hinzufügen, falls noch nicht vorhanden
ALTER TABLE requests ADD COLUMN IF NOT EXISTS ai_provider ENUM('api', 'ollama') DEFAULT 'api';

-- KI-Engine-Einstellungen zu admin_settings hinzufügen, falls noch nicht vorhanden
INSERT IGNORE INTO admin_settings (setting_key, setting_value) VALUES
  ('ai_engine', 'api'),
  ('ai_model', 'gpt-3.5-turbo'),
  ('ollama_url', ''),
  ('ollama_model', 'llama2');
