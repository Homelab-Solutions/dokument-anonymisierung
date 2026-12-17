import React, { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import axios from 'axios'
import PasswortFeld from '../components/PasswortFeld'

export default function Register() {
  const [formData, setFormData] = useState({ name: '', email: '', password: '', confirmPassword: '' })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  const navigate = useNavigate()
  const [modus, setModus] = useState(null)
  const [grund, setGrund] = useState('')
  const [formular, setFormular] = useState('')
  const [website, setWebsite] = useState('') // verstecktes Feld: Menschen lassen es leer
  useEffect(() => {
    axios.get('/api/auth/registrierung').then((r) => { setModus(r.data.modus); setGrund(r.data.grund || ''); setFormular(r.data.formular || '') }).catch(() => setModus('aus'))
  }, [])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (formData.password !== formData.confirmPassword) {
      setError('Passwörter stimmen nicht überein')
      return
    }

    if (formData.password.length < 10) {
      setError('Das Passwort muss mindestens 10 Zeichen haben')
      return
    }

    if (!agreedToTerms) {
      setError('Bitte akzeptieren Sie die Datenschutzerklärung')
      return
    }

    setLoading(true)

    try {
      const r = await axios.post('/api/auth/register', {
        name: formData.name,
        email: formData.email,
        password: formData.password,
        formular,
        website
      })
      setSuccess(r.data.message)
    } catch (err) {
      setError(err.response?.data?.error || 'Registrierung fehlgeschlagen')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-700 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-0 left-0 w-96 h-96 bg-blue-500 opacity-10 rounded-full blur-3xl animate-pulse"></div>
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-purple-500 opacity-10 rounded-full blur-3xl animate-pulse"></div>

      <div className="relative z-10 w-full max-w-md">
        <div className="text-center mb-8 animate-slideIn">
          <h1 className="text-5xl font-bold text-white mb-2">🎭 DocShade</h1>
          <p className="text-gray-400">Jetzt registrieren</p>
        </div>

        <div className="bg-white bg-opacity-95 backdrop-blur rounded-2xl shadow-2xl p-8 animate-slideIn">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Neues Konto erstellen</h2>

          {modus === 'aus' && (
            <div className="space-y-4">
              <p className="px-4 py-3 rounded-lg border bg-amber-50 border-amber-300 text-amber-900">
                🔒 {grund === 'kein_smtp'
                  ? 'Die Registrierung braucht einen E-Mail-Versand für den Bestätigungslink; der ist auf diesem Server nicht eingerichtet. Ein Administrator kann Ihnen einen Zugang anlegen.'
                  : 'Die Registrierung ist abgeschaltet. Ein Administrator kann Ihnen einen Zugang anlegen.'}
              </p>
              <Link to="/login" className="btn-primary block text-center">Zur Anmeldung</Link>
            </div>
          )}
          {modus === 'freigabe' && !success && (
            <p className="text-sm px-4 py-3 rounded-lg border bg-blue-50 border-blue-200 text-blue-900 mb-4">
              ✋ Nach der Registrierung bestätigen Sie Ihre E-Mail-Adresse; danach muss ein Administrator Ihr Konto freigeben.
            </p>
          )}
          {modus && modus !== 'aus' && (<>

          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg mb-4 animate-fadeIn">
              {error}
            </div>
          )}

          {success && (
            <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded-lg mb-4 animate-fadeIn">
              {success}
            </div>
          )}

          {!success && <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Name</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Max Mustermann"
                className="input-field"
                required
                disabled={loading}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">E-Mail-Adresse</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="ihre@email.de"
                className="input-field"
                required
                disabled={loading}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Passwort</label>
              <PasswortFeld
                name="password"
                autoComplete="new-password"
                value={formData.password}
                onChange={handleChange}
                placeholder="mindestens 10 Zeichen"
                required
                disabled={loading}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Passwort wiederholen</label>
              <PasswortFeld
                name="confirmPassword"
                autoComplete="new-password"
                value={formData.confirmPassword}
                onChange={handleChange}
                placeholder="••••••••"
                required
                disabled={loading}
              />
            </div>

            {/* Für Bots: verstecktes Feld, das Menschen nicht sehen und nicht ausfüllen */}
            <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: '1px', height: '1px', overflow: 'hidden' }}>
              <label>Webseite<input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
            </div>

            <div className="flex items-start gap-3 bg-gray-50 p-3 rounded-lg">
              <input
                type="checkbox"
                id="terms"
                checked={agreedToTerms}
                onChange={(e) => setAgreedToTerms(e.target.checked)}
                className="mt-1"
                disabled={loading}
              />
              <label htmlFor="terms" className="text-sm text-gray-700">
                Ich akzeptiere die <Link to="/datenschutz" className="text-blue-600 hover:underline">Datenschutzerklärung</Link> und <Link to="/impressum" className="text-blue-600 hover:underline">Nutzungsbedingungen</Link>
              </label>
            </div>

            <button
              type="submit"
              className="btn-primary w-full py-3 text-lg font-semibold hover:shadow-lg"
              disabled={loading}
            >
              {loading ? 'Wird registriert...' : 'Registrieren'}
            </button>
          </form>}

          <p className="text-center text-gray-600 mt-6">
            Bereits registriert?{' '}
            <Link to="/login" className="text-blue-600 hover:text-blue-700 font-semibold">
              Jetzt anmelden
            </Link>
          </p>
          </>)}
        </div>
      </div>
    </div>
  )
}
