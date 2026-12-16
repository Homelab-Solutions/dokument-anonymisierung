import React, { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import axios from 'axios'

export default function Login({ onLogin }) {
  const [regModus, setRegModus] = useState('aus') // erst nach Abfrage anzeigen
  useEffect(() => {
    axios.get('/api/auth/registrierung').then((r) => setRegModus(r.data.modus)).catch(() => {})
  }, [])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(() => {
    const hinweis = sessionStorage.getItem('docshade-hinweis') || ''
    sessionStorage.removeItem('docshade-hinweis')
    return hinweis
  })
  const [loading, setLoading] = useState(false)
  const [twoFARequired, setTwoFARequired] = useState(false)
  const [twoFAMethod, setTwoFAMethod] = useState('')
  const [tempToken, setTempToken] = useState('')
  const [twoFACode, setTwoFACode] = useState('')
  const [notfall, setNotfall] = useState(false)
  const [vergessen, setVergessen] = useState(false)
  const [erfolg, setErfolg] = useState('')
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await axios.post('/api/auth/login', { email, password })

      if (response.data.two_fa_required) {
        setTempToken(response.data.tempToken)
        setTwoFARequired(true)
        setTwoFAMethod(response.data.two_fa_method)
      } else {
        onLogin(response.data.token, response.data.user)
        navigate('/dashboard')
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Login fehlgeschlagen')
    } finally {
      setLoading(false)
    }
  }

  const handleTwoFASubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await axios.post('/api/auth/2fa/verify-otp', {
        email,
        otp: twoFACode
      })

      onLogin(response.data.token, { email })
      navigate('/dashboard')
    } catch (err) {
      setError(err.response?.data?.error || '2FA Verifizierung fehlgeschlagen')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-700 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Animierte Hintergrund-Elemente */}
      <div className="absolute top-0 left-0 w-96 h-96 bg-blue-500 opacity-10 rounded-full blur-3xl animate-pulse"></div>
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-purple-500 opacity-10 rounded-full blur-3xl animate-pulse"></div>

      <div className="relative z-10 w-full max-w-md">
        {/* Logo/Header */}
        <div className="text-center mb-8 animate-slideIn">
          <h1 className="text-5xl font-bold text-white mb-2 flex items-center justify-center gap-2">
            🎭 DocShade
          </h1>
          <p className="text-gray-400">Sichere Dokumentenanonymisierung</p>
        </div>

        {/* Login Card */}
        <div className="bg-white bg-opacity-95 backdrop-blur rounded-2xl shadow-2xl p-8 animate-slideIn">
          {vergessen ? (
            <VergessenForm onZurueck={() => { setVergessen(false); setError('') }} />
          ) : notfall ? (
            <NotfallForm
              onFertig={(text) => { setNotfall(false); setError(''); setErfolg(text) }}
              onZurueck={() => { setNotfall(false); setError('') }}
            />
          ) : !twoFARequired ? (
            <>
              <h2 className="text-2xl font-bold text-gray-900 mb-6">Willkommen zurück</h2>

              {erfolg && (
                <div className="bg-green-100 border border-green-400 text-green-800 px-4 py-3 rounded-lg mb-4 animate-fadeIn">
                  {erfolg}
                </div>
              )}
              {error && (
                <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg mb-4 animate-fadeIn">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                    E-Mail-Adresse
                  </label>
                  <input
                    type="email"
                    id="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ihre@email.de"
                    className="input-field"
                    required
                    disabled={loading}
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                    Passwort
                  </label>
                  <input
                    type="password"
                    id="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="input-field"
                    required
                    disabled={loading}
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primary w-full py-3 text-lg font-semibold hover:shadow-lg"
                  disabled={loading}
                >
                  {loading ? 'Wird angemeldet...' : 'Anmelden'}
                </button>
              </form>
              <button
                type="button"
                onClick={() => { setVergessen(true); setError(''); setErfolg('') }}
                className="w-full text-center text-blue-600 hover:text-blue-700 mt-4 text-sm font-medium"
              >
                Passwort vergessen?
              </button>
            </>
          ) : (
            <>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">🔐 Zwei-Faktor-Authentifizierung</h2>
              <p className="text-gray-600 mb-6">
                {twoFAMethod === 'email'
                  ? 'Geben Sie den Code ein, den wir an Ihre E-Mail versendet haben'
                  : 'Geben Sie den Code aus Ihrer Authenticator-App ein'}
              </p>

              {error && (
                <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg mb-4 animate-fadeIn">
                  {error}
                </div>
              )}

              <form onSubmit={handleTwoFASubmit} className="space-y-4">
                <div>
                  <label htmlFor="twoFACode" className="block text-sm font-medium text-gray-700 mb-2">
                    {twoFAMethod === 'email' ? 'Einmalpasswort (OTP)' : 'Authentifizierungs-Code'}
                  </label>
                  <input
                    type="text"
                    id="twoFACode"
                    value={twoFACode}
                    onChange={(e) => setTwoFACode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder={twoFAMethod === 'email' ? '000000' : '000000'}
                    className="input-field text-center text-2xl tracking-widest"
                    required
                    disabled={loading}
                    maxLength="6"
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primary w-full py-3 text-lg font-semibold hover:shadow-lg"
                  disabled={loading}
                >
                  {loading ? 'Wird verifiziert...' : 'Verifizieren'}
                </button>
              </form>

              <button
                onClick={() => {
                  setTwoFARequired(false)
                  setTwoFACode('')
                  setError('')
                }}
                className="w-full text-center text-blue-600 hover:text-blue-700 font-semibold mt-4 text-sm"
              >
                Zurück zum Login
              </button>
            </>
          )}

          {regModus !== 'aus' && (
            <p className="text-center text-gray-600 mt-6">
              Noch kein Konto?{' '}
              <Link to="/register" className="text-blue-600 hover:text-blue-700 font-semibold">
                Jetzt registrieren
              </Link>
            </p>
          )}

          <div className="mt-6 pt-6 border-t border-gray-200 text-center text-xs text-gray-500 space-y-2">
            <p>
              <Link to="/datenschutz" className="text-blue-600 hover:underline">
                Datenschutz
              </Link>
              {' '}&bull;{' '}
              <Link to="/impressum" className="text-blue-600 hover:underline">
                Impressum
              </Link>
            </p>
          </div>
        </div>

        {/* Footer Hinweis */}
        <p className="text-center text-gray-400 text-sm mt-6">
          DSGVO-konform • Mit KI verarbeitet • Sichere Authentifizierung
        </p>
        {!notfall && (
          <p className="text-center mt-3">
            <button type="button" onClick={() => { setNotfall(true); setVergessen(false); setError(''); setErfolg('') }}
              className="text-xs text-gray-500 hover:text-gray-300 underline">
              Notfallzugang für Administratoren
            </button>
          </p>
        )}
      </div>
    </div>
  )
}

function NotfallForm({ onFertig, onZurueck }) {
  const [token, setToken] = useState('')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [admin, setAdmin] = useState(false)
  const [fehler, setFehler] = useState('')
  const [laeuft, setLaeuft] = useState(false)

  const absenden = async (e) => {
    e.preventDefault()
    setFehler('')
    if (pw !== pw2) { setFehler('Die Passwörter stimmen nicht überein'); return }
    if (pw.length < 10) { setFehler('Das neue Passwort muss mindestens 10 Zeichen haben'); return }
    setLaeuft(true)
    try {
      const r = await axios.post('/api/auth/notfall', { token: token.trim(), email: email.trim(), password: pw, admin })
      onFertig(r.data.message)
    } catch (err) {
      setFehler(err.response?.data?.error || 'Wiederherstellung fehlgeschlagen')
    } finally {
      setLaeuft(false)
    }
  }

  return (
    <>
      <h2 className="text-2xl font-bold text-gray-900 mb-2">🛟 Notfallzugang</h2>
      <p className="text-gray-600 mb-4 text-sm">
        Das Einmal-Token erzeugst du auf dem Server:
        <code className="block bg-gray-100 rounded p-2 mt-2 text-xs break-all">
          docker exec -it dokument_anonymisierung_app node backend/scripts/notfall-token.js
        </code>
        Es ist 30 Minuten gültig und funktioniert nur einmal.
      </p>
      {fehler && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg mb-4">{fehler}</div>
      )}
      <form onSubmit={absenden} className="space-y-4">
        <div>
          <label htmlFor="nf-token" className="block text-sm font-medium text-gray-700 mb-2">Notfall-Token</label>
          <input id="nf-token" type="text" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} className="input-field font-mono" required disabled={laeuft} />
        </div>
        <div>
          <label htmlFor="nf-email" className="block text-sm font-medium text-gray-700 mb-2">E-Mail des Kontos</label>
          <input id="nf-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" required disabled={laeuft} />
        </div>
        <div>
          <label htmlFor="nf-pw" className="block text-sm font-medium text-gray-700 mb-2">Neues Passwort (mind. 10 Zeichen)</label>
          <input id="nf-pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className="input-field" required disabled={laeuft} />
        </div>
        <div>
          <label htmlFor="nf-pw2" className="block text-sm font-medium text-gray-700 mb-2">Neues Passwort wiederholen</label>
          <input id="nf-pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className="input-field" required disabled={laeuft} />
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={admin} onChange={(e) => setAdmin(e.target.checked)} disabled={laeuft} />
          Konto zum Administrator machen
        </label>
        <button type="submit" className="btn-primary w-full py-3 text-lg font-semibold" disabled={laeuft}>
          {laeuft ? 'Wird wiederhergestellt...' : 'Konto wiederherstellen'}
        </button>
      </form>
      <button type="button" onClick={onZurueck} className="w-full text-center text-blue-600 hover:text-blue-700 font-semibold mt-4 text-sm">
        Zurück zum Login
      </button>
    </>
  )
}

/** „Passwort vergessen“: E-Mail eingeben, Link kommt per Mail. Die Antwort verrät nicht, ob es das Konto gibt. */
function VergessenForm({ onZurueck }) {
  const [email, setEmail] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  const [meldung, setMeldung] = useState('')
  const [fehler, setFehler] = useState('')
  const senden = async (e) => {
    e.preventDefault()
    setLaeuft(true); setFehler(''); setMeldung('')
    try {
      const r = await axios.post('/api/auth/passwort-vergessen', { email: email.trim() })
      setMeldung(r.data.message)
    } catch (err) {
      setFehler(err.response?.data?.error || err.message)
    } finally { setLaeuft(false) }
  }
  return (
    <>
      <h2 className="text-2xl font-bold text-gray-900 mb-2">🔑 Passwort vergessen</h2>
      <p className="text-gray-600 mb-6 text-sm">Geben Sie Ihre E-Mail-Adresse ein. Sie bekommen einen Link, mit dem Sie ein neues Passwort festlegen.</p>
      {meldung && <div role="status" className="bg-green-100 border border-green-400 text-green-800 px-4 py-3 rounded-lg mb-4">✉️ {meldung}</div>}
      {fehler && <div role="alert" className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg mb-4">{fehler}</div>}
      {!meldung && (
        <form onSubmit={senden} className="space-y-4">
          <div>
            <label htmlFor="vg-email" className="block text-sm font-medium text-gray-700 mb-2">E-Mail-Adresse</label>
            <input id="vg-email" type="email" className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" disabled={laeuft} />
          </div>
          <button type="submit" className="btn-primary w-full py-3" disabled={laeuft}>{laeuft ? '⏳ Wird gesendet …' : 'Link anfordern'}</button>
        </form>
      )}
      <button type="button" onClick={onZurueck} className="w-full text-center text-blue-600 hover:text-blue-700 font-semibold mt-4 text-sm">Zurück zur Anmeldung</button>
    </>
  )
}
