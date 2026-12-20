import React, { useState, useEffect, lazy, Suspense } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import CookieConsent from './components/CookieConsent'
import axios from 'axios'
import { ladeDesign, wendeDesignAn, gespeichertesDesign, setzeEigenenModus, beobachteGeraet } from './design'

// Selten gebrauchte Seiten erst bei Bedarf laden (kleinerer Start)
const Register = lazy(() => import('./pages/Register'))
const PasswortNeu = lazy(() => import('./pages/PasswortNeu'))
const Pflichtwechsel = lazy(() => import('./pages/Pflichtwechsel'))
const EmailBestaetigen = lazy(() => import('./pages/Kontolinks').then((m) => ({ default: m.EmailBestaetigen })))
const KontoSperren = lazy(() => import('./pages/Kontolinks').then((m) => ({ default: m.KontoSperren })))
const Zugang = lazy(() => import('./pages/Kontolinks').then((m) => ({ default: m.Zugang })))
const Settings = lazy(() => import('./pages/Settings'))
const Admin = lazy(() => import('./pages/Admin'))
const Legal = lazy(() => import('./pages/Legal'))
const Laden = () => <div className="min-h-screen" aria-busy="true" />

// Abgelaufene oder ungültige Sitzung: bei 401 einer geschützten Anfrage abmelden
const ANMELDE_PFADE = ['/api/auth/login', '/api/auth/register', '/api/auth/2fa/', '/api/auth/entsperren', '/api/auth/zugang', '/api/auth/vertrauen', '/api/auth/me']
const istSitzungsFehler = (url, status) =>
  status === 401 && typeof url === 'string' && url.includes('/api/') && !ANMELDE_PFADE.some(p => url.includes(p))

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [user, setUser] = useState(null)
  const [theme, setTheme] = useState(() => gespeichertesDesign().modus)
  const [pruefe, setPruefe] = useState(true)

  useEffect(() => {
    const sitzungAbgelaufen = () => {
      if (!localStorage.getItem('token')) return
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      sessionStorage.setItem('docshade-hinweis', 'Sitzung abgelaufen – bitte neu anmelden.')
      setIsAuthenticated(false)
      setUser(null)
    }
    const interceptor = axios.interceptors.response.use(r => r, err => {
      if (istSitzungsFehler(err.config?.url, err.response?.status)) sitzungAbgelaufen()
      // Offener Pflichtschritt (Passwortwechsel, 2FA): Stand neu holen, die Oberfläche führt dann dorthin
      if (err.response?.status === 403 && ['passwortwechsel', 'zwei_fa_pflicht'].includes(err.response?.data?.code)) holeMich()
      return Promise.reject(err)
    })
    const originalFetch = window.fetch
    window.fetch = async (...args) => {
      const antwort = await originalFetch(...args)
      const url = typeof args[0] === 'string' ? args[0] : args[0]?.url
      if (istSitzungsFehler(url, antwort.status)) sitzungAbgelaufen()
      return antwort
    }

    // Anmeldung steckt im HttpOnly-Cookie: beim Start beim Server nachfragen.
    // Ohne Anmeldung: vielleicht ein vertrauenswürdiges Netz (vom Admin eingerichtet).
    holeMich()
      .then((ok) => ok || axios.post('/api/auth/vertrauen').then((r) => { if (r.status === 200 && r.data?.user) handleLogin(r.data.user) }).catch(() => {}))
      .finally(() => setPruefe(false))

    ladeDesign().then((d) => setTheme(d.aktiv))
    const ohneGeraet = beobachteGeraet((d) => setTheme(d.aktiv))
    return () => { axios.interceptors.response.eject(interceptor); window.fetch = originalFetch; ohneGeraet() }
  }, [])

  /** Fragt den Server, wer angemeldet ist (Cookie oder älteres Token). */
  const holeMich = async () => {
    const alt = localStorage.getItem('token')
    const kopf = alt && alt.split('.').length === 3 ? { headers: { Authorization: `Bearer ${alt}` } } : {}
    try {
      const r = await axios.get('/api/auth/me', kopf)
      localStorage.setItem('user', JSON.stringify(r.data))
      if (!alt) localStorage.setItem('token', 'cookie')
      setUser(r.data)
      setIsAuthenticated(true)
      ladeEigenesDesign()
      return true
    } catch {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      setIsAuthenticated(false)
      setUser(null)
      return false
    }
  }

  // Eigenes Design des Benutzers (in seinen Einstellungen gewählt) holen
  const ladeEigenesDesign = () =>
    axios.get('/api/konto', { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      .then((r) => setTheme(setzeEigenenModus(r.data.design_modus).aktiv))
      .catch(() => {})

  // Das eigentliche Token liegt im HttpOnly-Cookie; im Browser-Speicher steht nur ein Merker.
  const handleLogin = (userData) => {
    localStorage.setItem('token', 'cookie')
    ladeEigenesDesign()
    localStorage.setItem('user', JSON.stringify(userData))
    setIsAuthenticated(true)
    setUser(userData)
  }

  const handleLogout = () => {
    axios.post('/api/auth/logout').catch(() => {})
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    setIsAuthenticated(false)
    setUser(null)
    setTheme(setzeEigenenModus('').aktiv)
  }

  const waehleEigenesDesign = (modus) => setTheme(setzeEigenenModus(modus).aktiv)

  const toggleTheme = (newTheme) => {
    const d = wendeDesignAn({ ...gespeichertesDesign(), modus: newTheme })
    setTheme(d.aktiv)
  }

  const aktualisiereUser = (u) => { setUser(u); localStorage.setItem('user', JSON.stringify(u)) }

  if (pruefe) return <div className={theme}><div className="min-h-screen" /></div>

  // Offene Pflichtschritte: zuerst eigenes Passwort, dann (falls vorgeschrieben) Zwei-Faktor-Anmeldung
  if (isAuthenticated && user?.must_change_password) {
    return (
      <Router>
        <div className={theme}>
          <Suspense fallback={<Laden />}>
            <Pflichtwechsel user={user} onFertig={() => holeMich()} onLogout={handleLogout} />
          </Suspense>
        </div>
      </Router>
    )
  }
  const zweiFaOffen = isAuthenticated && user?.zwei_fa_einrichten

  return (
    <Router>
      <div className={theme}>
        <Suspense fallback={<Laden />}>
        <Routes>
          <Route path="/login" element={!isAuthenticated ? <Login onLogin={handleLogin} /> : <Navigate to="/dashboard" />} />
          <Route path="/passwort-zuruecksetzen" element={<PasswortNeu />} />
          <Route path="/register" element={!isAuthenticated ? <Register /> : <Navigate to="/dashboard" />} />
          <Route path="/email-bestaetigen" element={<EmailBestaetigen />} />
          <Route path="/konto-sperren" element={<KontoSperren />} />
          <Route path="/zugang" element={<Zugang onLogin={handleLogin} />} />

          <Route
            path="/dashboard"
            element={zweiFaOffen ? <Navigate to="/settings" /> : isAuthenticated ? <Dashboard user={user} onLogout={handleLogout} theme={theme} /> : <Navigate to="/login" />}
          />

          <Route
            path="/settings"
            element={isAuthenticated ? <Settings user={user} onLogout={handleLogout} onDesign={waehleEigenesDesign} onUserChange={aktualisiereUser} onZweiFaGeaendert={() => holeMich()} /> : <Navigate to="/login" />}
          />

          <Route
            path="/admin"
            element={zweiFaOffen ? <Navigate to="/settings" /> : isAuthenticated && user?.role === 'admin' ? <Admin user={user} onLogout={handleLogout} theme={theme} onThemeChange={toggleTheme} /> : <Navigate to="/dashboard" />}
          />

          <Route path="/impressum" element={<Legal page="impressum" />} />
          <Route path="/datenschutz" element={<Legal page="datenschutz" />} />

          <Route path="/" element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} />} />
        </Routes>
        </Suspense>

        <CookieConsent />
      </div>
    </Router>
  )
}
