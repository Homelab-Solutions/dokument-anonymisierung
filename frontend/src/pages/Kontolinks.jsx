import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'

/* Seiten für die Links aus E-Mails und vom Administrator. Das Token steht hinter „#“, damit es nicht in Server-Protokollen landet.
 * Jede Aktion braucht einen Klick (Mail-Programme rufen Links manchmal automatisch auf). */
const tokenAusAdresse = () => decodeURIComponent((window.location.hash || '').slice(1))

function Rahmen({ untertitel, children }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-700 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-5xl font-bold text-white mb-2">🎭 DocShade</h1>
          <p className="text-gray-400">{untertitel}</p>
        </div>
        <div className="bg-white rounded-2xl shadow-2xl p-8 space-y-4">{children}</div>
      </div>
    </div>
  )
}
const Erfolg = ({ text }) => <p role="status" className="bg-green-100 border border-green-400 text-green-800 px-4 py-3 rounded-lg">✓ {text}</p>
const Fehler = ({ text }) => <p role="alert" className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg">{text}</p>
const ZurAnmeldung = () => <Link to="/login" className="btn-primary block text-center">Zur Anmeldung</Link>

export function EmailBestaetigen() {
  const [token] = useState(tokenAusAdresse)
  const [laeuft, setLaeuft] = useState(false)
  const [ergebnis, setErgebnis] = useState(null)
  const bestaetigen = async () => {
    setLaeuft(true)
    try {
      const r = await axios.post('/api/auth/email-bestaetigen', { token })
      setErgebnis({ ok: true, text: r.data.message })
    } catch (err) {
      setErgebnis({ ok: false, text: err.response?.data?.error || err.message })
    } finally { setLaeuft(false) }
  }
  return (
    <Rahmen untertitel="E-Mail-Adresse bestätigen">
      <h2 className="text-2xl font-bold text-gray-900">✉️ Registrierung abschließen</h2>
      {!ergebnis && (token
        ? <>
            <p className="text-gray-700">Bitte bestätigen Sie, dass diese E-Mail-Adresse Ihnen gehört.</p>
            <button type="button" className="btn-primary w-full py-3" onClick={bestaetigen} disabled={laeuft}>{laeuft ? '⏳ Wird bestätigt …' : 'E-Mail-Adresse bestätigen'}</button>
          </>
        : <Fehler text="Der Link ist unvollständig. Bitte den Link aus der E-Mail vollständig öffnen." />)}
      {ergebnis && (ergebnis.ok ? <Erfolg text={ergebnis.text} /> : <Fehler text={ergebnis.text} />)}
      {ergebnis && <ZurAnmeldung />}
    </Rahmen>
  )
}

export function KontoSperren() {
  const [token] = useState(tokenAusAdresse)
  const [laeuft, setLaeuft] = useState(false)
  const [ergebnis, setErgebnis] = useState('')
  const sperren = async () => {
    setLaeuft(true)
    try {
      const r = await axios.post('/api/auth/konto-sperren', { token })
      setErgebnis(r.data.message)
    } catch (err) {
      setErgebnis(err.response?.data?.error || err.message)
    } finally { setLaeuft(false) }
  }
  return (
    <Rahmen untertitel="Das war ich nicht">
      <h2 className="text-2xl font-bold text-gray-900">🛑 Konto vorläufig sperren</h2>
      {!ergebnis && (token
        ? <>
            <p className="text-gray-700">
              Für Ihr Konto wurde ein neues Passwort angefordert. Wenn Sie das nicht waren, sperren Sie das Konto jetzt.
              Danach gelten keine Links zum Zurücksetzen und keine Anmeldungen mehr.
            </p>
            <p className="text-sm text-gray-600">
              Freigeben kann das Konto danach ein Administrator – oder Sie selbst, wenn Sie eine Authenticator-App eingerichtet haben.
            </p>
            <button type="button" className="btn-danger w-full py-3" onClick={sperren} disabled={laeuft}>{laeuft ? '⏳ Wird gesperrt …' : 'Ja, Konto jetzt sperren'}</button>
            <Link to="/login" className="block text-center text-blue-600 hover:text-blue-700 text-sm">Nein, das war ich – nichts tun</Link>
          </>
        : <Fehler text="Der Link ist unvollständig. Bitte den Link aus der E-Mail vollständig öffnen." />)}
      {ergebnis && <><Erfolg text={ergebnis} /><ZurAnmeldung /></>}
    </Rahmen>
  )
}

/** Zugangslink des Administrators: meldet den zugehörigen Benutzer ohne Passwort an. */
export function Zugang({ onLogin }) {
  const navigate = useNavigate()
  const [fehler, setFehler] = useState('')
  useEffect(() => {
    const token = tokenAusAdresse()
    if (!token) { setFehler('Der Zugangslink ist unvollständig.'); return }
    axios.post('/api/auth/zugang', { token })
      .then((r) => { window.history.replaceState(null, '', '/zugang'); onLogin(r.data.user); navigate('/dashboard') })
      .catch((err) => setFehler(err.response?.data?.error || err.message))
  }, [])
  return (
    <Rahmen untertitel="Anmeldung per Zugangslink">
      {!fehler ? <p className="text-gray-700">⏳ Anmeldung läuft …</p> : <><Fehler text={fehler} /><ZurAnmeldung /></>}
    </Rahmen>
  )
}
