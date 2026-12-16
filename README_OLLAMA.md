> **Historisch – nicht mehr aktuell.** Beschreibt einen Stand vor dem Umbau vom 2026-12-15 (u. a. API-Anbieter wie OpenAI/Claude, Einzel-Upload über `/api/documents`). Aktuell gilt: KI nur über Ollama, Aufträge über `/api/auftraege`. Siehe [README](README.md), [QUICKSTART](QUICKSTART.md), [OLLAMA_SETUP](OLLAMA_SETUP.md) und `docs/`.

# Ollama-Integration in DocShade

**Kurzbeschreibung:** DocShade kann jetzt mit lokalen KI-Modellen (Ollama) arbeiten, ohne auf externe APIs angewiesen zu sein.

## Schnelleinstieg (5 Minuten)

### 1. Ollama installieren und starten

```bash
# Option A: Auf lokalem Server
ollama serve

# Option B: Docker
docker run -d -p 11434:11434 ollama/ollama
```

### 2. Modell herunterladen

```bash
ollama pull llama2  # oder: mistral, neural-chat
```

### 3. Admin-Panel öffnen

- DocShade als Admin aufrufen
- "Administration" → "🤖 KI-Engines" Tab
- "🦙 Ollama (lokal/offline)" auswählen
- Ollama-URL eingeben: `http://ollama:11434` (Docker) oder `http://localhost:11434` (lokal)
- "✓ Test" klicken
- Modell auswählen und speichern

### 4. Fertig!

Dokumente werden jetzt offline anonymisiert. 🎉

## Detaillierte Dokumentation

Siehe **[OLLAMA_SETUP.md](OLLAMA_SETUP.md)** für:
- Vollständige Installation und Konfiguration
- Netzwerk-Topologien
- Troubleshooting
- Performance-Optimierung
- GPU-Beschleunigung

## Wichtigste Features

✅ **Offline**: Keine Internetanbindung erforderlich  
✅ **Privat**: Dokumente verlassen den lokalen Server nicht  
✅ **Kostenlos**: Keine API-Kosten (nur Hardware)  
✅ **Flexibel**: Einfach zwischen API und Ollama wechseln  
✅ **Auditiert**: Jeder Request speichert, welche Engine verwendet wurde  

## Häufige Fragen

**F: Kann ich API und Ollama gleichzeitig nutzen?**  
A: Nicht gleichzeitig, aber du kannst jederzeit zwischen ihnen wechseln.

**F: Welches Modell sollte ich wählen?**  
A: `llama2` ist ein guter Anfang (4GB RAM, schnell). Für bessere Qualität: `mistral` oder `neural-chat`.

**F: Ist Ollama schneller/besser als API?**  
A: Ollama ist schneller (offline), aber Modelle wie GPT-4 sind qualitativ besser. Trade-off zwischen Geschwindigkeit und Qualität.

**F: Funktioniert das auch auf meiner Grafikkarte?**  
A: Ja, mit NVIDIA/ROCm GPU-Support ist Ollama viel schneller. Siehe OLLAMA_SETUP.md.

## System-Anforderungen

| Ressource | Minimum | Empfohlen |
|-----------|---------|-----------|
| RAM | 4GB | 8GB+ |
| Netzwerk | Lokal/LAN | Gig-Ethernet |
| Model Storage | 4GB | 20GB+ |
| GPU (optional) | - | NVIDIA/AMD mit VRAM |

## Architektur

```
┌─────────────────────────────────┐
│   DocShade Frontend (React)      │
├─────────────────────────────────┤
│   DocShade Backend (Node.js)     │
│  ├─ aiService.js (Router)       │
│  ├─ API-Provider (OpenAI, etc.) │
│  └─ Ollama-Provider (HTTP)      │
├─────────────────────────────────┤
│   MariaDB (Datenbank)           │
├─────────────────────────────────┤
│   Ollama (Optional)             │
│   └─ llama2, mistral, etc.      │
└─────────────────────────────────┘
```

## Was wurde geändert?

### Backend
- `utils/aiService.js` - KI-Engine Abstraktionsschicht
- `routes/admin.js` - KI-Engine-Verwaltungs-Endpoints
- `routes/documents.js` - Integriert aiService für Dokumentverarbeitung
- `db-scripts/` - Neue Spalte `ai_provider` in `requests` Tabelle

### Frontend
- `Admin.jsx` - Neuer "🤖 KI-Engines" Tab mit Einstellungen und Test-Button
- Vollständige UI für Engine-Auswahl und Konfiguration

### Datenbank
- `requests.ai_provider` - Dokumentiert, welche Engine verwendet wurde
- `admin_settings` - Neue Einträge für Ollama-Konfiguration

## Deployment

Bei Verwendung von Ollama:

1. **Bereits in AppFactory**: Container-basierte Umgebung
2. **docker-compose.yml erweitern** (optional):
   ```yaml
   ollama:
     image: ollama/ollama:latest
     ports:
       - "11434:11434"
     volumes:
       - ollama_data:/root/.ollama
   ```
3. **oder Ollama auf separatem Server** starten und URL in Admin-Panel eintragen

## Support & Ressourcen

- **Ollama-Dokumentation**: https://ollama.ai
- **Verfügbare Modelle**: `ollama list` oder https://ollama.ai/library
- **DocShade-Admin**: Settings im Admin-Panel
- **Dieses Projekt**: OLLAMA_SETUP.md

---

**Version**: 2026-09-16  
**Status**: ✅ Produktionsreif
