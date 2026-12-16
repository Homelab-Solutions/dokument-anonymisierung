# DocShade – API

Basis: `http://<server>:3004/api`. Geschützte Endpunkte brauchen `Authorization: Bearer <token>` (JWT aus `/auth/login`, gültig 7 Tage).

## Authentifizierung
| Methode | Pfad | Zweck |
|---|---|---|
| POST | `/auth/register` | `{name, email, password}` → 201; Konto muss danach von einem Admin freigeschaltet werden |
| POST | `/auth/login` | `{email, password}` → `{token, user}`; 403 wenn nicht freigeschaltet; mit aktiver 2FA Zwischenschritt |
| GET | `/auth/me` | eigene Benutzerdaten |
| POST | `/auth/2fa/send-otp`, `/auth/2fa/verify-otp` | Login-Code per E-Mail |
| POST | `/auth/2fa/setup`, `/auth/2fa/enable`, `/auth/2fa/disable` | 2FA (E-Mail oder Authenticator-App) verwalten |

## Aufträge (Anonymisierung)
Alle Endpunkte beziehen sich nur auf **eigene** Aufträge (fremde ⇒ 404).

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/auftraege/modelle` | Ollama-Modelle: `{erreichbar, lokal[], cloud[], anonModell, frageModell}` |
| POST | `/auftraege` | Auftrag anlegen (multipart, siehe unten) → **202** `{id}` |
| GET | `/auftraege` | Liste (max. 200): Titel, Status, Phase, Warteschlangenposition, Dateianzahl, Status der Namenserkennung |
| GET | `/auftraege/:id` | Details: Dateien mit anonymisiertem Text, `uebergabe` (Kopiertext), Ersetzungsliste, Frage/Antwort, Warnungen |
| GET | `/auftraege/:id/export?format=txt\|docx` | Download (nur fertige Aufträge, sonst 409) |
| POST | `/auftraege/:id/rueckuebersetzung` | `{text}` → `{text, ersetzt, unbekannt[]}`; Platzhalter → Originale, nichts wird gespeichert |
| PATCH | `/auftraege/:id/archiv` | `{archived: true\|false}` |
| DELETE | `/auftraege/:id` | Auftrag samt Texten und Ersetzungsliste löschen |

**POST `/auftraege`** – Felder (multipart/form-data):

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `dateien` | ja | 1–20 Dateien, je ≤ 25 MB: `.pdf .docx .txt .md .csv .png .jpg .jpeg` (Typ wird zusätzlich am Inhalt geprüft) |
| `titel` | nein | Anzeigename (Standard: Dateiname) |
| `anonModell` | nein | **lokales** Ollama-Modell (Standard aus der Administration); Cloud-Modell ⇒ 400 |
| `immer`, `nie` | nein | Begriffe, getrennt durch Zeilenumbruch, Komma oder Semikolon |
| `frage`, `frageModell` | nein | optionale Frage nach der Anonymisierung; Modell lokal oder Cloud, bekommt nur den anonymisierten Text |

Status eines Auftrags: `wartet` → `laeuft` → `fertig` oder `fehler`. `nerStatus`: `ok`, `teilweise`, `fehler` (lokale KI nicht/teilweise erreicht ⇒ nur Muster).

Beispiel:
```bash
curl -H "Authorization: Bearer $TOKEN" \
  -F dateien=@vorlage.pdf -F dateien=@anlage.docx \
  --form-string "titel=TOP 5" --form-string "nie=Gemeinde Musterdorf" \
  http://<server>:3004/api/auftraege
```

## Benutzer-Einstellungen
| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/settings` | eigene Einstellungen |
| POST | `/settings/:key` | `{value}`; Schlüssel mit `api_key` oder `ai_` werden abgelehnt (keine externen KI-Anbieter) |

## Administration (nur Rolle `admin`)
| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/admin/ai-engines` | Ollama-Adresse, Standardmodelle, Modellliste, Erreichbarkeit |
| POST | `/admin/ai-engines/:key` | `ollama_url` (nur gespeichert, wenn dort Ollama antwortet), `anon_modell` (nur lokal), `frage_modell` |
| GET/POST | `/admin/settings`, `/admin/settings/:key` | allgemeine Einstellungen (E-Mail, Rechtstexte …); KI-Schlüssel hier gesperrt |
| GET/POST | `/admin/theme`, `/admin/theme/:key` | Design |
| POST | `/admin/email/test` | Testmail |
| GET | `/admin/users` | Benutzerliste |
| POST | `/admin/users/create` | Benutzer anlegen |
| PATCH | `/admin/users/:id/role`, `/admin/users/:id/approve` | Rolle, Freischaltung |
| DELETE | `/admin/users/:id` | Benutzer löschen |
| GET/POST/PUT/DELETE | `/admin/cookies…` | Cookie-Kategorien und -Einstellungen |

## Sonstiges
- `GET /health` → `{status: "ok", timestamp}` (ohne Anmeldung)
- Rate-Limit: 100 Anfragen je IP in 15 Minuten für `/api/*`; nicht gezählt werden statische Dateien und `GET /api/auftraege…` (Statusabfragen).
- Fehlerantworten: `{error: "…"}` mit 400, 401, 403, 404, 409, 500 bzw. 503 (Ollama nicht verfügbar beim Anlegen).
