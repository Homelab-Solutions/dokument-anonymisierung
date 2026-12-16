-- Rest-Risiko-Prüfung: Vorschläge der lokalen KI zu indirekt identifizierenden oder vertraulichen Stellen
-- (nur Ausschnitte der bereits pseudonymisierten Texte, wird mit dem Auftrag gelöscht)
ALTER TABLE auftraege ADD COLUMN IF NOT EXISTS restrisiko_status VARCHAR(20) NULL;
ALTER TABLE auftraege ADD COLUMN IF NOT EXISTS restrisiko_json LONGTEXT NULL;
ALTER TABLE auftraege ADD COLUMN IF NOT EXISTS restrisiko_hinweis VARCHAR(500) NULL;
