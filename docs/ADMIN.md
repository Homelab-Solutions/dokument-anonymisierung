# DocShade – Admin-Handbuch

Administration: im Dashboard „⚙️ Administration“ (nur Rolle `admin`).

## Reiter
| Reiter | Inhalt |
|---|---|
| Allgemein | App-Name, Beschreibung |
| E-Mail | SMTP für Login-Codes und Benachrichtigungen, Testmail |
| **KI (Ollama)** | Ollama-Adresse, Standardmodell Anonymisierung (nur lokal), Standardmodell für Fragen (lokal oder Cloud) |
| DSGVO | Texte für Datenschutzerklärung und Impressum |
| Design | Farben, Modus |
| Cookies | Kategorien und Banner |
| Benutzer | Freischalten, Rolle ändern, anlegen, löschen |

## KI (Ollama)
- **Adresse** eintragen und „Prüfen & speichern“: gespeichert wird nur, wenn die Adresse wie Ollama antwortet. Anzeige: Erreichbarkeit und Anzahl lokaler/Cloud-Modelle.
- **Standardmodell Anonymisierung:** nur lokale Modelle wählbar (Server prüft das auch). Empfehlung ab ca. 14B, z. B. `qwen3:14b`.
- **Standardmodell für Fragen:** optional; ☁️ = Ollama-Cloud, bekommt nur anonymisierten Text.
- Benutzer können je Auftrag ein anderes vorhandenes Modell wählen; die Regel „Anonymisierung nur lokal“ gilt immer.
- Neue Modelle werden auf dem Ollama-Rechner geladen (`ollama pull …`) und erscheinen danach automatisch.

## Benutzer
- Neue Registrierungen müssen freigeschaltet werden, sonst ist keine Anmeldung möglich.
- Löschen markiert das Konto als gelöscht und entfernt dessen Aufträge.

## Datenhaltung
- Gespeichert je Auftrag: anonymisierte Texte, verschlüsselte Ersetzungsliste, Metadaten (Dateiname, Seiten, Anzahl Ersetzungen), optionale Frage/Antwort. Keine Originaldateien.
- Datenbank-Event `cleanup_old_auftraege`: löscht täglich nicht archivierte Aufträge, die älter als 90 Tage sind. Archivierte bleiben, bis sie gelöscht werden.
- Das App-Audit-Log (`audit_logs`) vermerkt das Anlegen von Aufträgen (Anzahl Dateien, Modelle), keine Inhalte.

## Wartung
```bash
docker compose logs -f dokument_anonymisierung_app
docker compose restart                  # wartende Aufträge gehen verloren
docker compose up -d --build            # nach Änderungen am Dockerfile
cd backend && node --test test/anonymisierung.test.js
```

## Notfallzugang (Passwort vergessen, Admin ausgesperrt)

Wer Zugriff auf den Server hat, erzeugt ein Einmal-Token:

```bash
docker exec -it dokument_anonymisierung_app node backend/scripts/notfall-token.js
```

Konten anzeigen (E-Mail, Rolle, Zustand): dasselbe mit `--konten`.

Das Token ist 30 Minuten gültig, funktioniert nur einmal, und gespeichert wird nur sein SHA-256-Hash (Tabelle `notfall_token`). Ein neues Token macht ältere, unbenutzte Token ungültig. Auf der Anmeldeseite unter „Passwort vergessen? Notfallzugang“ gibst du Token, E-Mail-Adresse und ein neues Passwort (mindestens 10 Zeichen) ein. Das Konto bekommt dann das neue Passwort, wird freigegeben und, falls gelöscht, wiederhergestellt. Die Zwei-Faktor-Anmeldung wird abgeschaltet, und auf Wunsch wird das Konto Administrator. Eine unbekannte E-Mail-Adresse verbraucht das Token nicht.
