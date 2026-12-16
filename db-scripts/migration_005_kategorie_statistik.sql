-- Kategorie je Auftrag (frei wählbar, nur für den eigenen Benutzer sichtbar)
ALTER TABLE auftraege ADD COLUMN IF NOT EXISTS kategorie VARCHAR(80) NULL;
CREATE INDEX IF NOT EXISTS idx_auftrag_kategorie ON auftraege (user_id, kategorie);

-- Statistik je Benutzer: nur Zähler, keine Inhalte. Bleibt erhalten, wenn Aufträge nach 90 Tagen gelöscht werden.
CREATE TABLE IF NOT EXISTS nutzer_statistik (
  user_id INT PRIMARY KEY,
  auftraege INT NOT NULL DEFAULT 0,
  dateien INT NOT NULL DEFAULT 0,
  seiten INT NOT NULL DEFAULT 0,
  ocr_seiten INT NOT NULL DEFAULT 0,
  zeichen BIGINT NOT NULL DEFAULT 0,
  ersetzungen INT NOT NULL DEFAULT 0,
  erster_auftrag DATETIME NULL,
  letzter_auftrag DATETIME NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Einmalige Nachzählung bereits fertiger Aufträge für Benutzer, die noch keine Statistik haben
INSERT IGNORE INTO nutzer_statistik (user_id, auftraege, dateien, seiten, ocr_seiten, zeichen, ersetzungen, erster_auftrag, letzter_auftrag)
SELECT a.user_id, COUNT(DISTINCT a.id), COUNT(d.id), COALESCE(SUM(d.seiten),0), COALESCE(SUM(d.ocr_seiten),0), COALESCE(SUM(d.zeichen),0), COALESCE(SUM(d.ersetzt),0), MIN(a.created_at), MAX(a.created_at)
  FROM auftraege a LEFT JOIN auftrag_dateien d ON d.auftrag_id = a.id AND d.status = 'fertig'
 WHERE a.status = 'fertig'
 GROUP BY a.user_id;
