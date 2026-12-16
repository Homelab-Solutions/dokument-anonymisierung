# Ollama für DocShade

DocShade spricht **nur Ollama** an (Endpunkte `/api/tags` und `/api/chat` der in der Administration hinterlegten Instanz). Andere KI-Anbieter (OpenAI, Claude …) werden vom Programm nicht aufgerufen; die Weitergabe an solche Dienste geschieht bewusst manuell per Kopieren.

## Lokal vs. Cloud
| Verwendung | Erlaubte Modelle | Was das Modell bekommt |
|---|---|---|
| Anonymisierung (Namen, Firmen, Orte erkennen) | nur **lokale** Modelle | Originaltext (verlässt den Ollama-Rechner nicht) |
| Optionale Frage danach | lokale **oder** Ollama-Cloud-Modelle | nur den **anonymisierten** Text |

Ob ein Modell Cloud ist, entscheidet DocShade anhand der Angaben von Ollama selbst (`remote_host`/`remote_model` in `/api/tags`), nicht anhand des Namens. Ein Cloud-Modell für die Anonymisierung wird beim Anlegen des Auftrags und erneut vor der Verarbeitung abgelehnt.

## Einrichtung
1. Ollama auf dem Rechner im Netz installieren und so starten, dass es im LAN erreichbar ist (z. B. `OLLAMA_HOST=0.0.0.0:11434`).
2. Ein lokales Modell laden, z. B.:
   ```bash
   ollama pull qwen3:14b
   ```
3. Optional ein Cloud-Modell (Ollama-Konto auf dem Rechner angemeldet), z. B.:
   ```bash
   ollama pull glm-5.3-flash:cloud
   ```
4. In DocShade: **Administration → KI (Ollama)** → Adresse eintragen → „Prüfen & speichern“ → Standardmodelle wählen.

Ohne Eintrag in der Administration nutzt DocShade die Umgebungsvariable `OLLAMA_URL` (optional).

## Modellwahl
- Für die Namenserkennung haben sich Modelle ab ca. 14B bewährt (z. B. `qwen3:14b`); sehr kleine Modelle übersehen mehr.
- Embedding-Modelle (`nomic-embed-text` u. ä.) werden nicht angeboten.
- DocShade schaltet bei Modellen mit „Denkmodus“ das Denken ab (`think: false`) und verlangt für die Erkennung JSON-Ausgabe.

## Zeitverhalten
Der Text wird in Blöcken von ca. 3 500 Zeichen geprüft (je Block bis 5 Minuten). Aufträge laufen nacheinander. Antwortet Ollama nicht, wird der Auftrag trotzdem fertig – mit deutlicher Warnung, dass nur feste Muster ersetzt wurden.

## Fehlersuche
| Meldung | Ursache / Abhilfe |
|---|---|
| „Ollama ist nicht erreichbar“ | Adresse/Port prüfen, Ollama läuft? Firewall? Test: `curl http://<adresse>:11434/api/tags` |
| „Modell … ist auf der Ollama-Instanz nicht vorhanden“ | mit `ollama pull` laden oder anderes Modell wählen |
| „… ist ein Cloud-Modell und für die Anonymisierung nicht erlaubt“ | lokales Modell wählen |
| Cloud-Frage scheitert mit Hinweis von ollama.com | Modell abgeschaltet oder Konto nicht angemeldet; anderes Cloud-Modell laden |
