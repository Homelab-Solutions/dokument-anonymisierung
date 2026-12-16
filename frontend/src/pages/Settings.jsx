import React, { useState, useEffect } from 'react'
import axios from 'axios'
import Header from '../components/Header'
import { eigenerModus } from '../design'

const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
const zahl = (n) => Number(n || 0).toLocaleString('de-DE')
const datum = (d) => (d ? new Date(d).toLocaleDateString('de-DE') : '–')

/** Kleine Statuszeile direkt unter einer Aktion: läuft / ok / Fehler. */
function Status({ wert }) {
  if (!wert) return null
  const fehler = wert.startsWith('Fehler')
  return (
    <p role="status" className={`mt-3 px-3 py-2 rounded-lg text-sm border ${wert.startsWith('⏳') ? 'bg-gray-50 border-gray-200 text-gray-700' : fehler ? 'bg-red-50 border-red-300 text-red-800' : 'bg-green-50 border-green-300 text-green-800'}`}>
      {wert}
    </p>
  )
}

const DESIGNS = [
  ['', '⚙️ Standard', 'wie von der Administration festgelegt'],
  ['light', '🌞 Hell', ''],
  ['dark', '🌙 Dunkel', ''],
  ['blueGray', '🔵 Blaugrau', '']
]

export default function Settings({ user, onLogout, onDesign, onUserChange }) {
  const [message, setMessage] = useState('')
  const [twoFAEnabled, setTwoFAEnabled] = useState(false)
  const [twoFAMethod, setTwoFAMethod] = useState('')
  const [setupMode, setSetupMode] = useState(null)
  const [qrCode, setQrCode] = useState('')
  const [backupCodes, setBackupCodes] = useState([])
  const [konto, setKonto] = useState(null)
  const [name, setName] = useState('')
  const [design, setDesign] = useState(eigenerModus())
  const [pw, setPw] = useState({ alt: '', neu: '', neu2: '' })
  const [status, setStatus] = useState({})
  const melde = (bereich, text, dauer = 4000) => {
    setStatus((s) => ({ ...s, [bereich]: text }))
    if (dauer && !text.startsWith('Fehler') && !text.startsWith('⏳')) setTimeout(() => setStatus((s) => (s[bereich] === text ? { ...s, [bereich]: '' } : s)), dauer)
  }
  const fehlerText = (err) => 'Fehler: ' + (err.response?.data?.error || err.message)

  useEffect(() => {
    loadSettings()
  }, [])

  const loadSettings = async () => {
    try {
      const [userRes, kontoRes] = await Promise.all([axios.get('/api/auth/me', auth()), axios.get('/api/konto', auth())])
      setTwoFAEnabled(userRes.data.two_fa_enabled)
      setTwoFAMethod(userRes.data.two_fa_method)
      setKonto(kontoRes.data)
      setName(kontoRes.data.profil.name || '')
      setDesign(kontoRes.data.design_modus || '')
    } catch (err) {
      console.error('Fehler beim Laden der Einstellungen:', err)
      melde('laden', 'Fehler: Einstellungen konnten nicht geladen werden', 0)
    }
  }

  const nameSpeichern = async (e) => {
    e.preventDefault()
    melde('profil', '⏳ Wird gespeichert …')
    try {
      const r = await axios.put('/api/konto/name', { name }, auth())
      onUserChange && onUserChange({ ...user, name: r.data.name })
      melde('profil', '✓ Name gespeichert')
    } catch (err) { melde('profil', fehlerText(err)) }
  }

  const designWaehlen = async (modus) => {
    setDesign(modus)
    onDesign && onDesign(modus) // wirkt sofort
    melde('design', '⏳ Wird gespeichert …')
    try {
      await axios.put('/api/konto/design', { modus }, auth())
      melde('design', `✓ Design gespeichert: ${DESIGNS.find((d) => d[0] === modus)[1].slice(3)}`)
    } catch (err) { melde('design', fehlerText(err)) }
  }

  const passwortAendern = async (e) => {
    e.preventDefault()
    if (pw.neu !== pw.neu2) return melde('passwort', 'Fehler: Die neuen Passwörter stimmen nicht überein')
    if (pw.neu.length < 10) return melde('passwort', 'Fehler: Das neue Passwort muss mindestens 10 Zeichen haben')
    melde('passwort', '⏳ Wird geändert …')
    try {
      await axios.put('/api/konto/passwort', { alt: pw.alt, neu: pw.neu }, auth())
      setPw({ alt: '', neu: '', neu2: '' })
      melde('passwort', '✓ Passwort geändert – ab der nächsten Anmeldung gilt das neue Passwort', 6000)
    } catch (err) { melde('passwort', fehlerText(err)) }
  }

  const alleLoeschen = async () => {
    const n = konto?.gespeichert?.auftraege || 0
    if (!window.confirm(`Wirklich alle ${n} eigenen Aufträge (auch archivierte) endgültig löschen?\n\nDie anonymisierten Texte und Ersetzungslisten sind danach weg. Die Statistik (nur Zahlen) bleibt.`)) return
    melde('daten', '⏳ Wird gelöscht …')
    try {
      const r = await axios.delete('/api/konto/auftraege', { ...auth(), data: { bestaetigt: true } })
      melde('daten', `✓ ${r.data.message}`, 6000)
      loadSettings()
    } catch (err) { melde('daten', fehlerText(err)) }
  }

  const handle2FASetup = async (method) => {
    try {
      const token = localStorage.getItem('token')
      const response = await axios.post('/api/auth/2fa/setup', { method }, {
        headers: { Authorization: `Bearer ${token}` }
      })

      if (method === 'app') {
        setQrCode(response.data.qrCode)
        setBackupCodes(response.data.backupCodes)
      }
      setSetupMode(method)
    } catch (err) {
      setMessage('Fehler: ' + (err.response?.data?.error || err.message))
    }
  }

  const handleEnable2FA = async (method, secret) => {
    try {
      const token = localStorage.getItem('token')
      await axios.post('/api/auth/2fa/enable', { method, secret, backupCodes }, {
        headers: { Authorization: `Bearer ${token}` }
      })
      setMessage(`2FA (${method}) erfolgreich aktiviert ✓`)
      setSetupMode(null)
      setQrCode('')
      setBackupCodes([])
      loadSettings()
    } catch (err) {
      setMessage('Fehler: ' + (err.response?.data?.error || err.message))
    }
  }

  const handleDisable2FA = async () => {
    if (!window.confirm('2FA wirklich deaktivieren?')) return
    try {
      const token = localStorage.getItem('token')
      await axios.post('/api/auth/2fa/disable', {}, {
        headers: { Authorization: `Bearer ${token}` }
      })
      setMessage('2FA deaktiviert ✓')
      loadSettings()
    } catch (err) {
      setMessage('Fehler: ' + (err.response?.data?.error || err.message))
    }
  }

  const st = konto?.statistik
  const gs = konto?.gespeichert
  const kachel = (wert, text) => (
    <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
      <p className="text-2xl font-bold text-gray-900">{wert}</p>
      <p className="text-sm text-gray-600">{text}</p>
    </div>
  )

  return (
    <div className="min-h-screen bg-gray-50">
      <Header user={user} onLogout={onLogout} />

      <main className="max-w-6xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="lg:col-span-2">
          <h1 className="text-3xl font-bold text-gray-900">⚙️ Meine Einstellungen</h1>
          <nav className="flex flex-wrap gap-2 mt-3 text-sm" aria-label="Abschnitte">
            {[['profil', 'Profil'], ['design', 'Design'], ['statistik', 'Statistik'], ['passwort', 'Passwort'], ['zwei-faktor', 'Zwei-Faktor'], ['datenschutz', 'Datenschutz']].map(([id, t]) => (
              <a key={id} href={`#${id}`} className="px-3 py-1 rounded-full bg-white border border-gray-300 text-gray-700 hover:bg-gray-100">{t}</a>
            ))}
          </nav>
          <Status wert={status.laden} />
        </div>

        <section className="card" id="profil">
          <h2 className="text-xl font-bold text-gray-900 mb-4">👤 Profil</h2>
          <form onSubmit={nameSpeichern} className="space-y-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">Name</label>
              <div className="flex gap-2">
                <input id="name" className="input-field flex-1" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
                <button type="submit" className="btn-primary" disabled={!konto || name.trim() === konto.profil.name}>Speichern</button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div><p className="text-gray-600">E-Mail (Anmeldename)</p><p className="text-gray-900 break-all">{konto?.profil.email}</p></div>
              <div><p className="text-gray-600">Konto seit</p><p className="text-gray-900">{datum(konto?.profil.seit)}{konto?.profil.rolle === 'admin' ? ' · Administrator' : ''}</p></div>
            </div>
          </form>
          <Status wert={status.profil} />
        </section>

        <section className="card" id="design">
          <h2 className="text-xl font-bold text-gray-900 mb-1">🎨 Design</h2>
          <p className="text-sm text-gray-600 mb-4">Gilt sofort und nur für dich. Wird gespeichert und auf jedem Gerät nach der Anmeldung übernommen.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-3" role="radiogroup" aria-label="Design">
            {DESIGNS.map(([wert, text, hinweis]) => (
              <button key={wert || 'standard'} type="button" role="radio" aria-checked={design === wert} onClick={() => designWaehlen(wert)}
                className={`p-3 rounded-lg border-2 text-left ${design === wert ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                <span className="block font-medium text-gray-900">{text}</span>
                {hinweis && <span className="block text-xs text-gray-600 mt-1">{hinweis}</span>}
                {design === wert && <span className="block text-xs text-blue-700 mt-1">✓ ausgewählt</span>}
              </button>
            ))}
          </div>
          <Status wert={status.design} />
        </section>

        <section className="card lg:col-span-2" id="statistik">
          <h2 className="text-xl font-bold text-gray-900 mb-1">📊 Meine Statistik</h2>
          <p className="text-sm text-gray-600 mb-4">Nur Zahlen, keine Inhalte. Sie bleibt auch erhalten, wenn Aufträge gelöscht werden.</p>
          {!st ? <p className="text-gray-600">Wird geladen …</p> : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {kachel(zahl(st.auftraege), 'Aufträge abgeschlossen')}
                {kachel(zahl(st.dateien), 'Dokumente anonymisiert')}
                {kachel(zahl(st.seiten), 'Seiten gelesen')}
                {kachel(zahl(st.ocr_seiten), 'davon per Texterkennung (Scan)')}
                {kachel(zahl(st.ersetzungen), 'Stellen ersetzt')}
                {kachel(zahl(st.zeichen), 'Zeichen verarbeitet')}
              </div>
              <p className="text-sm text-gray-600 mt-4">
                Erster Auftrag: {datum(st.erster_auftrag)} · Letzter Auftrag: {datum(st.letzter_auftrag)}<br />
                Zurzeit gespeichert: {zahl(gs.auftraege)} Auftrag/Aufträge{gs.archiviert ? `, davon ${zahl(gs.archiviert)} archiviert` : ''}.
                {gs.aeltester && <> Der älteste nicht archivierte wird am {datum(new Date(new Date(gs.aeltester).getTime() + gs.aufbewahrung_tage * 86400000))} automatisch gelöscht.</>}
              </p>
              {st.auftraege === 0 && gs.auftraege > 0 && (
                <p className="text-xs text-gray-500 mt-2">Gezählt wird ab heute; frühere Aufträge sind nicht enthalten.</p>
              )}
            </>
          )}
        </section>

        <section className="card" id="passwort">
          <h2 className="text-xl font-bold text-gray-900 mb-4">🔑 Passwort ändern</h2>
          <form onSubmit={passwortAendern} className="space-y-3">
            <div>
              <label htmlFor="pw-alt" className="block text-sm font-medium text-gray-700 mb-1">Aktuelles Passwort</label>
              <input id="pw-alt" type="password" autoComplete="current-password" className="input-field" value={pw.alt} onChange={(e) => setPw({ ...pw, alt: e.target.value })} required />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="pw-neu" className="block text-sm font-medium text-gray-700 mb-1">Neues Passwort (mind. 10 Zeichen)</label>
                <input id="pw-neu" type="password" autoComplete="new-password" className="input-field" value={pw.neu} onChange={(e) => setPw({ ...pw, neu: e.target.value })} required />
              </div>
              <div>
                <label htmlFor="pw-neu2" className="block text-sm font-medium text-gray-700 mb-1">Neues Passwort wiederholen</label>
                <input id="pw-neu2" type="password" autoComplete="new-password" className="input-field" value={pw.neu2} onChange={(e) => setPw({ ...pw, neu2: e.target.value })} required />
              </div>
            </div>
            <button type="submit" className="btn-primary">Passwort ändern</button>
          </form>
          <Status wert={status.passwort} />
        </section>

        {message && (
          <p role="status" className={`lg:col-span-2 p-3 rounded-lg ${message.includes('Fehler') ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>{message}</p>
        )}
        <div className="card" id="zwei-faktor">
          <h2 className="text-xl font-bold text-gray-900 mb-4">🔐 Zwei-Faktor-Authentifizierung</h2>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div>
                <p className="font-medium text-gray-900">Status:</p>
                <p className="text-sm text-gray-600">
                  {twoFAEnabled ? `✅ Aktiv (${twoFAMethod})` : '❌ Inaktiv'}
                </p>
              </div>
              {twoFAEnabled && (
                <button
                  onClick={handleDisable2FA}
                  className="btn-secondary"
                >
                  Deaktivieren
                </button>
              )}
            </div>

            {!twoFAEnabled && !setupMode && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  onClick={() => handle2FASetup('email')}
                  className="p-4 border border-gray-300 rounded-lg hover:bg-blue-50 transition"
                >
                  <p className="font-medium text-gray-900">📧 Email OTP</p>
                  <p className="text-sm text-gray-600 mt-1">Code per E-Mail erhalten</p>
                </button>
                <button
                  onClick={() => handle2FASetup('app')}
                  className="p-4 border border-gray-300 rounded-lg hover:bg-blue-50 transition"
                >
                  <p className="font-medium text-gray-900">📱 Authenticator App</p>
                  <p className="text-sm text-gray-600 mt-1">Mit Google Authenticator</p>
                </button>
              </div>
            )}

            {setupMode === 'email' && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-gray-700 mb-4">
                  2FA per Email wird aktiviert. Sie erhalten Codes per E-Mail zur Anmeldung.
                </p>
                <button
                  onClick={() => handleEnable2FA('email', null)}
                  className="btn-primary w-full"
                >
                  Aktivieren
                </button>
              </div>
            )}

            {setupMode === 'app' && qrCode && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-gray-700 mb-4">
                  1. Scannen Sie diesen QR-Code mit Ihrer Authenticator-App (z.B. Google Authenticator)
                </p>
                <div className="flex justify-center mb-4 bg-white p-2 rounded">
                  <img src={qrCode} alt="QR Code" className="w-48 h-48" />
                </div>
                <p className="text-sm text-gray-700 mb-2 font-medium">2. Speichern Sie diese Backup-Codes sicher:</p>
                <div className="bg-white p-2 rounded mb-4 font-mono text-xs space-y-1">
                  {backupCodes.map(code => (
                    <div key={code} className="text-gray-600">{code}</div>
                  ))}
                </div>
                <button
                  onClick={() => handleEnable2FA('app', backupCodes[0])}
                  className="btn-primary w-full"
                >
                  Aktivieren
                </button>
              </div>
            )}
          </div>
        </div>


        <section className="card lg:col-span-2" id="datenschutz">
          <h2 className="text-xl font-bold text-gray-900 mb-4">🛡️ Datenschutz</h2>
          <ul className="space-y-2 text-sm text-gray-700">
            <li>✅ Du siehst nur deine eigenen Aufträge. Andere Benutzer sehen nicht, was du hochgeladen hast.</li>
            <li>✅ Originaldateien werden nicht gespeichert, nur der anonymisierte Text.</li>
            <li>✅ Die Ersetzungsliste (Platzhalter → Original) wird verschlüsselt gespeichert.</li>
            <li>✅ Die Anonymisierung läuft nur mit einem lokalen Ollama-Modell auf dem Büro-PC; nur eine optionale Frage danach darf an ein Ollama-Cloud-Modell gehen – mit anonymisiertem Text.</li>
            <li>✅ Aufträge werden nach {gs?.aufbewahrung_tage || 90} Tagen automatisch gelöscht (archivierte ausgenommen).</li>
          </ul>
          <div className="mt-5 pt-4 border-t border-gray-200">
            <button type="button" className="btn-danger" onClick={alleLoeschen} disabled={!gs || gs.auftraege === 0}>
              🗑️ Alle meine Aufträge jetzt löschen{gs ? ` (${zahl(gs.auftraege)})` : ''}
            </button>
          </div>
          <Status wert={status.daten} />
        </section>
      </main>
    </div>
  )
}
