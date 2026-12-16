import React, { useState, useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Register from './pages/Register'
import PasswortNeu from './pages/PasswortNeu'
import Dashboard from './pages/Dashboard'
import Settings from './pages/Settings'
import Admin from './pages/Admin'
import Legal from './pages/Legal'
import CookieConsent from './components/CookieConsent'
import axios from 'axios'
import { ladeDesign, wendeDesignAn, gespeichertesDesign, setzeEigenenModus } from './design'

// Abgelaufene oder ungültige Sitzung: bei 401 einer geschützten Anfrage abmelden
const ANMELDE_PFADE = ['/api/auth/login', '/api/auth/register', '/api/auth/2fa/verify-otp']
const istSitzungsFehler = (url, status) =>
  status === 401 && typeof url === 'string' && url.includes('/api/') && !ANMELDE_PFADE.some(p => url.includes(p))

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [user, setUser] = useState(null)
  const [theme, setTheme] = useState(() => gespeichertesDesign().modus)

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
      return Promise.reject(err)
    })
    const originalFetch = window.fetch
    window.fetch = async (...args) => {
      const antwort = await originalFetch(...args)
      const url = typeof args[0] === 'string' ? args[0] : args[0]?.url
      if (istSitzungsFehler(url, antwort.status)) sitzungAbgelaufen()
      return antwort
    }

    const token = localStorage.getItem('token')
    if (token) {
      setIsAuthenticated(true)
      const userData = JSON.parse(localStorage.getItem('user') || '{}')
      setUser(userData)
      // Token beim Start prüfen (abgelaufen, Konto gelöscht …)
      axios.get('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }).catch(() => {})
      ladeEigenesDesign(token)
    }

    ladeDesign().then((d) => setTheme(d.aktiv))
    return () => { axios.interceptors.response.eject(interceptor); window.fetch = originalFetch }
  }, [])

  // Eigenes Design des Benutzers (in seinen Einstellungen gewählt) holen
  const ladeEigenesDesign = (token) =>
    axios.get('/api/konto', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => setTheme(setzeEigenenModus(r.data.design_modus).aktiv))
      .catch(() => {})

  const handleLogin = (token, userData) => {
    ladeEigenesDesign(token)
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(userData))
    setIsAuthenticated(true)
    setUser(userData)
  }

  const handleLogout = () => {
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

  return (
    <Router>
      <div className={theme}>
        <Routes>
          <Route path="/login" element={!isAuthenticated ? <Login onLogin={handleLogin} /> : <Navigate to="/dashboard" />} />
          <Route path="/passwort-zuruecksetzen" element={<PasswortNeu />} />
          <Route path="/register" element={!isAuthenticated ? <Register /> : <Navigate to="/dashboard" />} />

          <Route
            path="/dashboard"
            element={isAuthenticated ? <Dashboard user={user} onLogout={handleLogout} theme={theme} /> : <Navigate to="/login" />}
          />

          <Route
            path="/settings"
            element={isAuthenticated ? <Settings user={user} onLogout={handleLogout} onDesign={waehleEigenesDesign} onUserChange={(u) => { setUser(u); localStorage.setItem('user', JSON.stringify(u)) }} /> : <Navigate to="/login" />}
          />

          <Route
            path="/admin"
            element={isAuthenticated && user?.role === 'admin' ? <Admin user={user} onLogout={handleLogout} theme={theme} onThemeChange={toggleTheme} /> : <Navigate to="/dashboard" />}
          />

          <Route path="/impressum" element={<Legal page="impressum" />} />
          <Route path="/datenschutz" element={<Legal page="datenschutz" />} />

          <Route path="/" element={<Navigate to={isAuthenticated ? "/dashboard" : "/login"} />} />
        </Routes>

        <CookieConsent />
      </div>
    </Router>
  )
}
