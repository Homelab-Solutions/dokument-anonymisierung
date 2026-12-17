import React, { useState } from 'react'
import axios from 'axios'
import PasswortFeld from '../components/PasswortFeld'

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Pflicht nach dem Erstzugang (admin/admin) oder einem vom Administrator vergebenen Passwort: eigenes Passwort festlegen. */
export default function Pflichtwechsel({ user, onFertig, onLogout }) {
  const brauchtEmail = !EMAIL_OK.test(user?.email || '')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [fehler, setFehler] = useState('')
  const [laeuft, setLaeuft] = useState(false)

  const speichern = async (e) => {
    e.preventDefault()
    setFehler('')
    if (pw.length < 10) { setFehler('Das neue Passwort muss mindestens 10 Zeichen haben.'); return }
    if (pw !== pw2) { setFehler('Die Passwörter stimmen nicht überein.'); return }
    if (brauchtEmail && !EMAIL_OK.test(email.trim())) { setFehler('Bitte eine gültige E-Mail-Adresse eingeben.'); return }
    setLaeuft(true)
    try {
      await axios.post('/api/konto/erstwechsel', { neu: pw, ...(brauchtEmail ? { email: email.trim() } : {}) })
      onFertig()
    } catch (err) {
      setFehler(err.response?.data?.error || err.message)
    } finally { setLaeuft(false) }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-700 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-5xl font-bold text-white mb-2">🎭 DocShade</h1>
          <p className="text-gray-400">Zugang einrichten</p>
        </div>
        <div className="bg-white rounded-2xl shadow-2xl p-8 space-y-4">
          <h2 className="text-2xl font-bold text-gray-900">🔑 Eigenes Passwort festlegen</h2>
          <p className="text-gray-700 text-sm">
            {brauchtEmail
              ? 'Sie sind mit dem Erstzugang angemeldet. Bevor es weitergeht, legen Sie ein eigenes Passwort und Ihre E-Mail-Adresse fest. Mit der E-Mail-Adresse melden Sie sich künftig an; sie wird auch für „Passwort vergessen“ gebraucht.'
              : 'Ihr Passwort wurde von der Administration vergeben. Bitte legen Sie jetzt ein eigenes fest.'}
          </p>
          {fehler && <p role="alert" className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg">{fehler}</p>}
          <form onSubmit={speichern} className="space-y-4">
            {brauchtEmail && (
              <div>
                <label htmlFor="pw-email" className="block text-sm font-medium text-gray-700 mb-2">Ihre E-Mail-Adresse</label>
                <input id="pw-email" type="email" autoComplete="email" className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={laeuft} />
              </div>
            )}
            <div>
              <label htmlFor="pw-neu1" className="block text-sm font-medium text-gray-700 mb-2">Neues Passwort (mindestens 10 Zeichen)</label>
              <PasswortFeld id="pw-neu1" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required disabled={laeuft} />
            </div>
            <div>
              <label htmlFor="pw-neu2" className="block text-sm font-medium text-gray-700 mb-2">Neues Passwort wiederholen</label>
              <PasswortFeld id="pw-neu2" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required disabled={laeuft} />
            </div>
            <button type="submit" className="btn-primary w-full py-3" disabled={laeuft}>{laeuft ? '⏳ Wird gespeichert …' : 'Speichern und weiter'}</button>
          </form>
          <button type="button" onClick={onLogout} className="w-full text-center text-blue-600 hover:text-blue-700 text-sm">Abmelden</button>
        </div>
      </div>
    </div>
  )
}
