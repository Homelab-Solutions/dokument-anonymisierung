/* Zugriff auf Ollama – die EINZIGE KI-Schnittstelle von DocShade.
 * Es gibt bewusst keinen anderen Anbieter (kein OpenAI, Claude o. ä.). Aufgerufen werden nur die Ollama-Endpunkte
 * /api/tags und /api/chat der in der Administration hinterlegten Instanz.
 * Cloud-Modelle (Ollama meldet remote_host/remote_model) sind nur für die optionale Frage NACH der Anonymisierung
 * erlaubt; die Anonymisierung selbst läuft ausschließlich mit lokalen Modellen (fail-closed). */
const axios = require('axios')
const pool = require('./db')

const KEIN_CHAT = /(?:^|[-_:/])(?:embed|embedding)|nomic-embed|bge-|mxbai-embed|all-minilm|snowflake-arctic-embed/i

/** Normalisiert und prüft eine Ollama-Adresse (nur http/https, ohne Pfad). Wirft bei ungültiger Angabe. */
function normiereUrl(roh) {
  const u = new URL(String(roh || '').trim())
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Nur http:// oder https:// ist erlaubt')
  if (u.username || u.password) throw new Error('Zugangsdaten in der Adresse sind nicht erlaubt')
  return `${u.protocol}//${u.host}`
}

/** Liest die Einstellungen der KI-Verarbeitung (Adresse, Standardmodelle). */
async function einstellungen() {
  const [zeilen] = await pool.query(
    "SELECT setting_key, setting_value FROM admin_settings WHERE setting_key IN ('ollama_url','anon_modell','frage_modell')"
  )
  const e = {}
  for (const z of zeilen) e[z.setting_key] = z.setting_value
  let url = ''
  try {
    url = e.ollama_url ? normiereUrl(e.ollama_url) : process.env.OLLAMA_URL ? normiereUrl(process.env.OLLAMA_URL) : ''
  } catch {
    url = ''
  }
  return { url, anonModell: e.anon_modell || '', frageModell: e.frage_modell || '' }
}

/** Modelle der Instanz: [{ name, cloud, groesse }]. Wirft, wenn Ollama nicht antwortet. */
async function modelle(url, { timeout = 8000 } = {}) {
  if (!url) throw new Error('Keine Ollama-Adresse hinterlegt (Administration → KI / Ollama)')
  const res = await axios.get(`${url}/api/tags`, { timeout })
  if (!res.data || !Array.isArray(res.data.models)) throw new Error('Die Adresse antwortet nicht wie eine Ollama-Instanz')
  return res.data.models
    .filter((m) => m && m.name && !KEIN_CHAT.test(m.name))
    .map((m) => ({
      name: m.name,
      cloud: Boolean(m.remote_host || m.remote_model),
      groesse: (m.details && m.details.parameter_size) || ''
    }))
    .sort((a, b) => Number(a.cloud) - Number(b.cloud) || a.name.localeCompare(b.name))
}

/** Prüft, dass ein Modell auf der Instanz existiert und (falls verlangt) lokal ist. Gibt das Modell zurück. */
async function pruefeModell(url, name, { nurLokal }) {
  const liste = await modelle(url)
  const m = liste.find((x) => x.name === name)
  if (!m) throw new Error(`Modell „${name}" ist auf der Ollama-Instanz nicht vorhanden`)
  if (nurLokal && m.cloud) throw new Error(`Modell „${name}" ist ein Cloud-Modell und für die Anonymisierung nicht erlaubt`)
  return m
}

/** Ein Chat-Aufruf ohne Streaming. Liefert den Antworttext. */
async function chat(url, modell, nachrichten, { json = false, timeout = 300000, numCtx = 8192, temperatur = 0 } = {}) {
  const res = await axios.post(
    `${url}/api/chat`,
    {
      model: modell,
      messages: nachrichten,
      stream: false,
      think: false,
      ...(json ? { format: 'json' } : {}),
      options: { temperature: temperatur, num_ctx: numCtx }
    },
    { timeout, maxContentLength: 50 * 1024 * 1024 }
  )
  const text = res.data && res.data.message && res.data.message.content
  if (typeof text !== 'string') throw new Error('Leere Antwort von Ollama')
  return text
}

/** Lesbare Fehlermeldung (ohne interne Details wie Stacktraces). */
function fehlerText(err) {
  if (!err) return 'Unbekannter Fehler'
  if (err.code === 'ECONNREFUSED' || err.code === 'EHOSTUNREACH' || err.code === 'ENETUNREACH') return 'Ollama ist nicht erreichbar'
  if (err.code === 'ECONNABORTED' || /timeout/i.test(err.message || '')) return 'Zeitüberschreitung bei Ollama'
  const detail = err.response && err.response.data && (err.response.data.error || err.response.data.message)
  if (detail) return `Ollama: ${String(detail).slice(0, 200)}`
  return String(err.message || err).slice(0, 200)
}

module.exports = { normiereUrl, einstellungen, modelle, pruefeModell, chat, fehlerText }
