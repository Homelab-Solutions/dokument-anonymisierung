import React, { useState, useEffect } from 'react'
import axios from 'axios'

export default function CookieConsent() {
  const [showConsent, setShowConsent] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const [categories, setCategories] = useState([])
  const [selections, setSelections] = useState({})
  const [settings, setSettings] = useState({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadCookieConfig()

    // Listen for show settings event
    const handleShowSettings = () => {
      setShowDetails(true)
      setShowConsent(true)
    }
    window.addEventListener('showCookieSettings', handleShowSettings)
    return () => window.removeEventListener('showCookieSettings', handleShowSettings)
  }, [])

  const loadCookieConfig = async () => {
    try {
      // Load from admin settings
      const res = await axios.get('/api/admin/cookies')
      const cats = res.data.categories || []
      const sett = res.data.settings || {}

      setCategories(cats)
      setSettings(sett)

      // Load saved selections or initialize with defaults
      const saved = localStorage.getItem('cookiePreferences')
      if (saved) {
        try {
          setSelections(JSON.parse(saved))
        } catch {
          initializeSelections(cats)
        }
      } else {
        initializeSelections(cats)
      }

      // Show banner if no preferences saved and banner is enabled
      if (!saved && sett.cookie_show_banner !== 'false') {
        setShowConsent(true)
      }

      setLoading(false)
    } catch (err) {
      console.error('Fehler beim Laden der Cookie-Konfiguration:', err)
      setLoading(false)
      // Fallback: show banner with minimal config
      setShowConsent(true)
    }
  }

  const initializeSelections = (cats) => {
    const init = {}
    cats.forEach(cat => {
      init[cat.key_name] = cat.is_required || cat.is_enabled
    })
    setSelections(init)
  }

  const handleToggle = (key) => {
    const cat = categories.find(c => c.key_name === key)
    if (cat?.is_required) return // Can't toggle required

    setSelections(prev => ({
      ...prev,
      [key]: !prev[key]
    }))
  }

  const handleAcceptAll = () => {
    const all = {}
    categories.forEach(cat => {
      all[cat.key_name] = true
    })
    setSelections(all)
    saveAndClose(all)
  }

  const handleRejectAll = () => {
    const rejected = {}
    categories.forEach(cat => {
      rejected[cat.key_name] = cat.is_required
    })
    setSelections(rejected)
    saveAndClose(rejected)
  }

  const handleSavePreferences = () => {
    saveAndClose(selections)
  }

  const saveAndClose = (prefs) => {
    localStorage.setItem('cookiePreferences', JSON.stringify(prefs))
    setShowConsent(false)
    setShowDetails(false)

    // Trigger custom event for app to listen to cookie changes
    window.dispatchEvent(new CustomEvent('cookiePreferencesChanged', { detail: prefs }))
  }

  if (loading || !showConsent || !categories.length) return null

  const bannerMessage = settings.cookie_consent_message || 'Wir verwenden Cookies und andere Technologien, um Ihre Erfahrung zu verbessern.'
  const linkText = settings.cookie_consent_link_text || 'Mehr erfahren'
  const linkUrl = settings.cookie_consent_link_url || '/datenschutz'

  return (
    <>
      {/* Backdrop for Details Modal */}
      {showDetails && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40"
          onClick={() => setShowDetails(false)}
        />
      )}

      {/* Main Banner */}
      {!showDetails && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-2xl z-50">
          <div className="max-w-6xl mx-auto px-4 py-4">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex-1 min-w-64">
                <h3 className="font-bold text-gray-900 mb-2">🍪 Cookie-Einstellungen</h3>
                <p className="text-sm text-gray-600 mb-2">{bannerMessage}</p>
                <a href={linkUrl} className="text-blue-600 hover:underline text-sm font-medium">
                  {linkText}
                </a>
              </div>

              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => setShowDetails(true)}
                  className="btn-secondary text-sm px-4 py-2"
                >
                  ⚙️ Anpassen
                </button>
                <button
                  onClick={handleRejectAll}
                  className="btn-secondary text-sm px-4 py-2"
                >
                  Nur Notwendig
                </button>
                <button
                  onClick={handleAcceptAll}
                  className="btn-primary text-sm px-4 py-2"
                >
                  Alle akzeptieren
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Details Modal */}
      {showDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-2xl w-full max-h-screen overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-gray-900">🍪 Cookie-Einstellungen</h2>
                <button
                  onClick={() => setShowDetails(false)}
                  className="text-gray-500 hover:text-gray-700 text-2xl"
                >
                  ×
                </button>
              </div>
              <p className="text-sm text-gray-600 mt-2">{bannerMessage}</p>
            </div>

            <div className="p-6 space-y-4">
              {categories.map(cat => (
                <div
                  key={cat.id}
                  className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-lg">{cat.icon}</span>
                        <h3 className="font-semibold text-gray-900">{cat.title}</h3>
                        {cat.is_required && (
                          <span className="text-xs bg-gray-200 text-gray-700 px-2 py-1 rounded">
                            Erforderlich
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-gray-600">{cat.description}</p>
                    </div>

                    <label className="flex items-center gap-2 flex-shrink-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selections[cat.key_name] || false}
                        onChange={() => handleToggle(cat.key_name)}
                        disabled={cat.is_required}
                        className="w-5 h-5 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 p-6 flex gap-2 justify-end">
              <button
                onClick={() => setShowDetails(false)}
                className="btn-secondary text-sm px-4 py-2"
              >
                Abbrechen
              </button>
              <button
                onClick={handleSavePreferences}
                className="btn-primary text-sm px-4 py-2"
              >
                Einstellungen speichern
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
