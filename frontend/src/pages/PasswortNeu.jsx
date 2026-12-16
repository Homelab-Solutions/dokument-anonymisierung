import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'

/** Neues Passwort über den Einmal-Link aus der E-Mail festlegen. */
export default function PasswortNeu() {
  const token = new URLSearchParams(window.location.search).get('token') || ''
  const navigate = useNavigate()
  const [gueltig, setGueltig] = useState(null)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [zeigen, setZeigen] = useState(false)
  const [laeuft, setLaeuft] = useState(false)
  const [fehler, setFehler] = useState('')
  const [fertig, setFertig] = useState('')

  useEffect(() => {
    // Token nicht in der Adresszeile/Verlauf stehen lassen
    window.history.replaceState(null, '', '/passwort-zuruecksetzen')
    if (!token) { setGueltig(false); return }
    axios.get('/api/auth/passwort-zuruecksetzen/pruefen', { params: { token } })
      .then((r) => setGueltig(r.data.gueltig)).catch(() => setGueltig(false))
  }, [])

  const speichern = async (e) => {
    e.preventDefault()
    setFehler('')
    if (pw.length < 10) return setFehler('Das neue Passwort muss mindestens 10 Zeichen haben.')
    if (pw !== pw2) return setFehler('Die beiden Passwörter stimmen nicht überein.')
    setLaeuft(true)
    try {
      const r = await axios.post('/api/auth/passwort-zuruecksetzen', { token, password: pw })
      setFertig(r.data.message)
      setTimeout(() => navigate('/login'), 3000)
    } catch (err) {
      setFehler(err.response?.data?.error || err.message)
    } finally { setLaeuft(false) }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-700 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-5xl font-bold text-white mb-2">🎭 DocShade</h1>
          <p className="text-gray-400">Neues Passwort festlegen</p>
        </div>
        <div className="bg-white rounded-2xl shadow-2xl p-8 space-y-4">
          <h2 className="text-2xl font-bold text-gray-900">🔑 Neues Passwort</h2>
          {gueltig === null && <p className="text-gray-600">Link wird geprüft …</p>}
          {gueltig === false && !fertig && (
            <>
              <p role="alert" className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg">
                Der Link ist ungültig, abgelaufen oder wurde schon benutzt. Bitte auf der Anmeldeseite unter „Passwort vergessen?“ einen neuen anfordern.
              </p>
              <Link to="/login" className="btn-primary block text-center">Zur Anmeldung</Link>
            </>
          )}
          {fertig && (
            <>
              <p role="status" className="bg-green-100 border border-green-400 text-green-800 px-4 py-3 rounded-lg">✓ {fertig}</p>
              <Link to="/login" className="btn-primary block text-center">Zur Anmeldung</Link>
            </>
          )}
          {gueltig && !fertig && (
            <form onSubmit={speichern} className="space-y-4">
              {fehler && <p role="alert" className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg">{fehler}</p>}
              <div>
                <label htmlFor="pn-1" className="block text-sm font-medium text-gray-700 mb-2">Neues Passwort (mind. 10 Zeichen)</label>
                <div className="flex gap-2">
                  <input id="pn-1" type={zeigen ? 'text' : 'password'} className="input-field flex-1" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required />
                  <button type="button" className="btn-secondary px-3" onClick={() => setZeigen(!zeigen)} aria-label={zeigen ? 'Passwort verbergen' : 'Passwort anzeigen'}>{zeigen ? '🙈' : '👁️'}</button>
                </div>
              </div>
              <div>
                <label htmlFor="pn-2" className="block text-sm font-medium text-gray-700 mb-2">Neues Passwort wiederholen</label>
                <input id="pn-2" type={zeigen ? 'text' : 'password'} className="input-field" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" required />
              </div>
              <p className="text-xs text-gray-600">Danach werden alle bisherigen Anmeldungen dieses Kontos auf anderen Geräten abgemeldet.</p>
              <button type="submit" className="btn-primary w-full py-3" disabled={laeuft}>{laeuft ? '⏳ Wird gespeichert …' : 'Passwort speichern'}</button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
