import React, { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'

/* Eine Kopfzeile für alles: Logo, Start, Benutzermenü (Einstellungen, Administration nur für Admins, Abmelden). */
export default function Header({ user, onLogout }) {
  const [offen, setOffen] = useState(false)
  const menue = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!offen) return
    const zu = (e) => { if (menue.current && !menue.current.contains(e.target)) setOffen(false) }
    const taste = (e) => { if (e.key === 'Escape') setOffen(false) }
    document.addEventListener('mousedown', zu)
    document.addEventListener('keydown', taste)
    return () => { document.removeEventListener('mousedown', zu); document.removeEventListener('keydown', taste) }
  }, [offen])

  const abmelden = () => {
    setOffen(false)
    onLogout()
    navigate('/login')
  }

  const navKlasse = ({ isActive }) =>
    `px-3 py-2 rounded-lg font-medium ${isActive ? 'bg-gray-100 text-gray-900' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'}`
  const menueKlasse = 'block w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded'

  return (
    <header className="bg-white shadow-sm sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Link to="/dashboard" className="text-2xl font-bold text-blue-600 flex items-center gap-2">🎭 DocShade</Link>
          <NavLink to="/dashboard" className={navKlasse} title="Startseite: Aufträge anlegen und ansehen">🏠 Start</NavLink>
        </div>

        <div className="relative" ref={menue}>
          <button
            onClick={() => setOffen(!offen)}
            aria-haspopup="menu"
            aria-expanded={offen}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200"
          >
            👤 <span className="hidden sm:inline">{user?.name || 'Konto'}</span> <span aria-hidden="true">▾</span>
          </button>

          {offen && (
            <div role="menu" className="absolute right-0 mt-2 w-60 bg-white rounded-lg shadow-lg border border-gray-200 p-2 space-y-1">
              <div className="px-3 py-2">
                <p className="text-sm font-medium text-gray-900 break-all">{user?.name}</p>
                <p className="text-xs text-gray-500 break-all">{user?.email}</p>
              </div>
              <hr className="border-gray-200" />
              <Link role="menuitem" to="/settings" className={menueKlasse} onClick={() => setOffen(false)}>⚙️ Meine Einstellungen</Link>
              {user?.role === 'admin' && (
                <Link role="menuitem" to="/admin" className={menueKlasse} onClick={() => setOffen(false)}>🔧 Administration</Link>
              )}
              {user?.role === 'admin' && (
                <a role="menuitem" href="/api/export-alles" className={menueKlasse}>🔐 Alles exportieren</a>
              )}
              <hr className="border-gray-200" />
              <button role="menuitem" onClick={abmelden} className="block w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded">
                🚪 Abmelden
              </button>
            </div>
          )}
        </div>
      </div>
      {user && !user.two_fa_enabled && (
        <div role="status" className="bg-red-50 text-red-800 border-t border-red-200 px-4 py-2 text-sm">
          <strong>Zwei-Faktor-Anmeldung ist noch nicht eingerichtet.</strong> Ohne sie genügt ein gestohlenes oder erratenes Passwort für den Zugriff auf deine Aufträge. Die Verantwortung für den Schutz der Daten liegt bei dir. <Link to="/settings" className="underline">Jetzt einrichten</Link>
        </div>
      )}
    </header>
  )
}
