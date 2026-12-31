import React, { useState, useEffect, useRef } from 'react'
import { wendeDesignAn, gespeichertesDesign } from '../design'
import axios from 'axios'
import Header from '../components/Header'
import Benutzerverwaltung from '../components/Benutzerverwaltung'
import MailEinrichtung from '../components/MailEinrichtung'
import AnmeldungSicherheit from '../components/AnmeldungSicherheit'
import PasswortFeld from '../components/PasswortFeld'

export default function Admin({ user, onLogout, theme, onThemeChange }) {
  const [activeTab, setActiveTab] = useState('general')
  const [users, setUsers] = useState([])
  const [settings, setSettings] = useState({})
  const [aiSettings, setAiSettings] = useState({})
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [smtpTest, setSmtpTest] = useState('')
  const speicherTimer = useRef({})
  const istFehler = (t) => /fehler|erforderlich|fehlgeschlagen|ungültig/i.test(t || '')
  // Erfolgsmeldungen verschwinden nach einigen Sekunden, Fehler bleiben bis zum Wegklicken.
  useEffect(() => {
    if (!message || istFehler(message) || message.startsWith('⏳')) return
    const t = setTimeout(() => setMessage(''), 3500)
    return () => clearTimeout(t)
  }, [message])
  const BEZEICHNUNG = {
    smtp_host: 'SMTP-Host', smtp_port: 'SMTP-Port', smtp_user: 'Benutzername', smtp_password: 'SMTP-Passwort',
    smtp_from: 'Von-Adresse', registrierung_modus: 'Registrierung', registrierung_je_stunde: 'Registrierungen je Stunde', zwei_fa_modus: 'Zwei-Faktor-Anmeldung', angemeldet_bleiben: 'Angemeldet bleiben', passwort_anmeldung: 'Anmeldung mit Passwort', vertrauen_netze: 'Vertrauenswürdige Netze', vertrauen_benutzer: 'Benutzer im vertrauenswürdigen Netz', smtp_secure: 'SSL/TLS', theme_modus: 'Design', theme_primary_color: 'Primärfarbe'
  }
  const uhrzeit = () => new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  /** Speichert verzögert (nach kurzer Tipppause) und zeigt den Zustand sichtbar an. */
  const speichereVerzoegert = (key, aufruf, verzoegerung = 700) => {
    setMessage('⏳ Wird gespeichert …')
    clearTimeout(speicherTimer.current[key])
    speicherTimer.current[key] = setTimeout(async () => {
      try {
        await aufruf()
        setMessage(`✓ Gespeichert: ${BEZEICHNUNG[key] || key} (${uhrzeit()})`)
      } catch (err) {
        setMessage(`Fehler beim Speichern (${BEZEICHNUNG[key] || key}): ` + (err.response?.data?.error || err.message))
      }
    }, verzoegerung)
  }
  const [mailLaeuft, setMailLaeuft] = useState('') // '' | 'pruefen' | 'senden'
  const [mailStatus, setMailStatus] = useState(null) // { ok, text, zeit }
  const [ollamaUrl, setOllamaUrl] = useState('')
  const [pruefeOllama, setPruefeOllama] = useState(false)
  const [cookieCategories, setCookieCategories] = useState([])
  const [cookieSettings, setCookieSettings] = useState({})
  const [newCookie, setNewCookie] = useState({ key_name: '', title: '', description: '', icon: '🍪' })

  useEffect(() => {
    loadAdminData()
  }, [])

  const loadAdminData = async () => {
    setLoading(true)
    try {
      const token = localStorage.getItem('token')

      const hole = (url) => axios.get(url, { headers: { Authorization: `Bearer ${token}` } })
      // Jeder Bereich einzeln: Ein Fehler in einem Bereich darf die anderen (z. B. die Ollama-Adresse) nicht leeren.
      const [usersRes, settingsRes, aiRes, cookiesRes] = await Promise.allSettled([
        hole('/api/admin/users'),
        hole('/api/admin/settings'),
        hole('/api/admin/ai-engines'),
        hole('/api/admin/cookies')
      ])

      if (usersRes.status === 'fulfilled') setUsers(usersRes.value.data)
      if (settingsRes.status === 'fulfilled') setSettings(settingsRes.value.data || {})
      if (aiRes.status === 'fulfilled') {
        setAiSettings(aiRes.value.data || {})
        setOllamaUrl(aiRes.value.data?.ollama_url || '')
      }
      if (cookiesRes.status === 'fulfilled') {
        setCookieCategories(cookiesRes.value.data.categories || [])
        setCookieSettings(cookiesRes.value.data.settings || {})
      }
      const fehler = [['Benutzer', usersRes], ['Einstellungen', settingsRes], ['KI', aiRes], ['Cookies', cookiesRes]]
        .filter(([, r]) => r.status === 'rejected')
        .map(([n, r]) => `${n}: ${r.reason?.response?.data?.error || r.reason?.message}`)
      if (fehler.length) setMessage('Fehler beim Laden – ' + fehler.join(' · '))
    } catch (err) {
      console.error('Fehler beim Laden der Admin-Daten:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleSaveSettings = (key, value, verzoegerung) => {
    setSettings(prev => ({ ...prev, [key]: value }))
    speichereVerzoegert(key, () => axios.post(`/api/admin/settings/${key}`, { value }, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
    }), verzoegerung)
  }

  const [anbieterListe, setAnbieterListe] = useState([])
  useEffect(() => {
    axios.get('/api/admin/email/anbieter', { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      .then((r) => setAnbieterListe(r.data)).catch(() => {})
  }, [])

  /** Mehrere Mail-Werte auf einmal speichern (aus der Schnell-Einrichtung). */
  const uebernehmeMail = async (werte) => {
    setSettings((prev) => ({ ...prev, ...werte }))
    setMailStatus(null)
    setMessage('⏳ Wird gespeichert …')
    try {
      await Promise.all(Object.entries(werte).map(([k, v]) =>
        axios.post(`/api/admin/settings/${k}`, { value: v }, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })))
      setMessage(`✓ Mailserver übernommen (${uhrzeit()}) – jetzt Passwort eintragen und „Verbindung prüfen“`)
    } catch (err) {
      setMessage('Fehler beim Speichern: ' + (err.response?.data?.error || err.message))
    }
  }

  const handleDesignModus = (modus) => {
    onThemeChange(modus)
    handleSaveSettings('theme_modus', modus, 0)
  }

  const handleDesignFarbe = (farbe) => {
    wendeDesignAn({ ...gespeichertesDesign(), primaer: farbe })
    handleSaveSettings('theme_primary_color', farbe, 400)
  }

  const mailAufruf = (pfad, daten) =>
    axios.post(pfad, daten, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
  const jetzt = () => new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

  const [smtpPw, setSmtpPw] = useState('')
  /** Passwort erst auf Knopfdruck speichern und gleich die Anmeldung am Server prüfen. */
  const speicherePasswort = async () => {
    setMailLaeuft('pruefen')
    setMailStatus(null)
    try {
      await axios.post('/api/admin/settings/smtp_password', { value: smtpPw }, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
      setSettings((prev) => ({ ...prev, smtp_password_gesetzt: true }))
      setSmtpPw('')
      setPwZeigen(false)
      const r = await mailAufruf('/api/admin/email/verbindung', {})
      setMailStatus({ ok: r.data.ok, text: (r.data.ok ? 'Passwort gespeichert. ' : 'Passwort gespeichert, aber: ') + r.data.meldung, zeit: jetzt() })
    } catch (err) {
      setMailStatus({ ok: false, text: err.response?.data?.error || err.message, zeit: jetzt() })
    } finally {
      setMailLaeuft('')
    }
  }

  const handlePruefeMail = async () => {
    setMailLaeuft('pruefen')
    setMailStatus(null)
    try {
      const r = await mailAufruf('/api/admin/email/verbindung', {})
      setMailStatus({ ok: r.data.ok, text: r.data.meldung, zeit: jetzt() })
    } catch (err) {
      setMailStatus({ ok: false, text: err.response?.data?.error || err.message, zeit: jetzt() })
    } finally {
      setMailLaeuft('')
    }
  }

  const handleSendTestEmail = async () => {
    if (!smtpTest) {
      setMailStatus({ ok: false, text: 'Bitte zuerst eine Empfänger-Adresse eingeben.', zeit: jetzt() })
      return
    }
    setMailLaeuft('senden')
    setMailStatus(null)
    try {
      const r = await mailAufruf('/api/admin/email/test', { email: smtpTest })
      setMailStatus({ ok: true, text: r.data.message, zeit: jetzt() })
    } catch (err) {
      setMailStatus({ ok: false, text: err.response?.data?.error || err.message, zeit: jetzt() })
    } finally {
      setMailLaeuft('')
    }
  }

  const ladeKi = async () => {
    const res = await axios.get('/api/admin/ai-engines', { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
    setAiSettings(res.data || {})
    setOllamaUrl(res.data?.ollama_url || '')
  }

  const handleSaveAiSetting = async (key, value) => {
    try {
      const token = localStorage.getItem('token')
      await axios.post(`/api/admin/ai-engines/${key}`, { value }, {
        headers: { Authorization: `Bearer ${token}` }
      })
      setMessage('KI-Einstellung gespeichert ✓')
      await ladeKi()
    } catch (err) {
      setMessage('Fehler: ' + (err.response?.data?.error || err.message))
    }
  }

  const handleSaveOllamaUrl = async () => {
    setPruefeOllama(true)
    await handleSaveAiSetting('ollama_url', ollamaUrl)
    setPruefeOllama(false)
  }

  const handleAddCookieCategory = async () => {
    if (!newCookie.key_name || !newCookie.title) {
      setMessage('Key und Titel sind erforderlich')
      return
    }

    try {
      const token = localStorage.getItem('token')
      await axios.post('/api/admin/cookies/category', newCookie, {
        headers: { Authorization: `Bearer ${token}` }
      })
      loadAdminData()
      setNewCookie({ key_name: '', title: '', description: '', icon: '🍪' })
      setMessage('Cookie-Kategorie erstellt ✓')
    } catch (err) {
      setMessage('Fehler: ' + (err.response?.data?.error || err.message))
    }
  }

  const handleUpdateCookieCategory = async (id, updates) => {
    try {
      const token = localStorage.getItem('token')
      await axios.put(`/api/admin/cookies/category/${id}`, updates, {
        headers: { Authorization: `Bearer ${token}` }
      })
      loadAdminData()
      setMessage('Cookie-Kategorie aktualisiert ✓')
    } catch (err) {
      setMessage('Fehler: ' + (err.response?.data?.error || err.message))
    }
  }

  const handleDeleteCookieCategory = async (id) => {
    if (!window.confirm('Cookie-Kategorie wirklich löschen?')) return

    try {
      const token = localStorage.getItem('token')
      await axios.delete(`/api/admin/cookies/category/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      loadAdminData()
      setMessage('Cookie-Kategorie gelöscht ✓')
    } catch (err) {
      setMessage('Fehler: ' + (err.response?.data?.error || err.message))
    }
  }

  const handleCookieSettingChange = (key, value) => {
    setCookieSettings(prev => ({ ...prev, [key]: value }))
    speichereVerzoegert(key, () => axios.post('/api/admin/cookies/setting', { key, value }, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
    }))
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Header user={user} onLogout={onLogout} />

      <main className="max-w-6xl mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-6">🔧 Administration</h1>

        {message && (
          <div role="status" aria-live="polite"
            className={`speicher-toast ${message.startsWith('⏳') ? 'laeuft' : istFehler(message) ? 'fehler' : 'ok'}`}>
            <span>{message}</span>
            <button type="button" onClick={() => setMessage('')} aria-label="Meldung schließen">✕</button>
          </div>
        )}

        {/* Tabs */}
        <div className="card mb-6">
          <div className="flex border-b border-gray-200 overflow-x-auto">
            {['general', 'email', 'ai', 'dsgvo', 'design', 'cookies', 'users'].map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-3 font-medium whitespace-nowrap ${
                  activeTab === tab
                    ? 'text-blue-600 border-b-2 border-blue-600'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {tab === 'general' && '📋 Allgemein'}
                {tab === 'email' && '📧 Email'}
                {tab === 'ai' && '🤖 KI (Ollama)'}
                {tab === 'dsgvo' && '⚖️ DSGVO'}
                {tab === 'design' && '🎨 Design'}
                {tab === 'cookies' && '🍪 Cookies'}
                {tab === 'users' && '👥 Benutzer'}
              </button>
            ))}
          </div>
          {activeTab !== 'users' && (
            <p className="px-6 pt-4 text-sm text-gray-500">
              💾 Änderungen werden automatisch gespeichert – die Bestätigung erscheint unten rechts.
            </p>
          )}

          {/* General Tab */}
          {activeTab === 'general' && (
            <div className="p-6 space-y-4">
              <fieldset className="p-4 rounded-lg border border-gray-200">
                <legend className="px-1 text-sm font-semibold text-gray-900">👤 Registrierung neuer Benutzer</legend>
                <div className="space-y-2 mt-1">
                  {[
                    ['aus', '🔒 Aus', 'Niemand kann sich selbst registrieren. Neue Benutzer legst du unter „Benutzer“ an.'],
                    ['freigabe', '✋ Mit Freigabe', 'Jeder kann sich registrieren und muss die E-Mail-Adresse bestätigen; nutzbar ist das Konto erst nach deiner Freigabe. Du bekommst eine Hinweis-Mail.'],
                    ['offen', '🔓 Offen', 'Jeder kann sich registrieren und nach Bestätigung der E-Mail-Adresse sofort loslegen.']
                  ].map(([wert, titel, text]) => (
                    <label key={wert} className={`flex gap-3 p-3 rounded-lg border cursor-pointer ${(settings.registrierung_modus || 'freigabe') === wert ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                      <input type="radio" name="registrierung_modus" value={wert} className="mt-1"
                        checked={(settings.registrierung_modus || 'freigabe') === wert}
                        onChange={() => handleSaveSettings('registrierung_modus', wert, 0)} />
                      <span>
                        <span className="block font-medium text-gray-900">{titel}</span>
                        <span className="block text-sm text-gray-600">{text}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <p className="text-xs text-gray-600 mt-2">Registrieren geht nur mit eingerichtetem E-Mail-Versand (Bestätigungslink). Schutz gegen Bots: verstecktes Feld, Mindestzeit, Grenzen je Adresse; unbestätigte Konten verschwinden nach zwei Tagen.</p>
                <label className="block text-sm font-medium text-gray-700 mt-3">
                  Höchstzahl neuer Registrierungen je Stunde
                  <input type="number" min="0" max="9999" className="block w-32 mt-1 px-3 py-2 border border-gray-300 rounded-lg"
                    value={settings.registrierung_je_stunde ?? '10'}
                    onChange={(e) => handleSaveSettings('registrierung_je_stunde', e.target.value)} />
                </label>
              </fieldset>
              <AnmeldungSicherheit settings={settings} speichere={handleSaveSettings} />
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Anwendungsname</label>
                <input
                  type="text"
                  value={settings.app_name || ''}
                  onChange={(e) => handleSaveSettings('app_name', e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Beschreibung</label>
                <textarea
                  value={settings.app_description || ''}
                  onChange={(e) => handleSaveSettings('app_description', e.target.value)}
                  className="input-field"
                  rows="3"
                />
              </div>
            </div>
          )}

          {/* KI-Tab: ausschließlich Ollama */}
          {activeTab === 'ai' && (
            <div className="p-6 space-y-6">
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-800">
                <strong>Nur Ollama:</strong> DocShade ruft keine anderen KI-Anbieter auf. Die Anonymisierung (Namenserkennung)
                läuft ausschließlich mit <strong>lokalen</strong> Modellen dieser Instanz. Cloud-Modelle derselben Instanz
                (Ollama-Cloud) sind nur für die optionale Frage danach wählbar und erhalten nur den anonymisierten Text.
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Ollama-Adresse</label>
                <div className="flex gap-2">
                  <input type="text" value={ollamaUrl} onChange={(e) => setOllamaUrl(e.target.value)} className="input-field flex-1"
                    placeholder="http://<ollama-host>:11434" />
                  <button onClick={handleSaveOllamaUrl} disabled={pruefeOllama || !ollamaUrl} className="btn-primary px-4">
                    {pruefeOllama ? '🔄 Prüfe …' : 'Prüfen & speichern'}
                  </button>
                </div>
                <p className="text-sm text-gray-600 mt-1">Gespeichert wird nur, wenn unter der Adresse eine Ollama-Instanz antwortet.</p>
                <p className={`text-sm mt-2 ${aiSettings.erreichbar ? 'text-green-700' : 'text-red-700'}`}>
                  {aiSettings.erreichbar
                    ? `✓ Erreichbar: ${(aiSettings.modelle || []).filter((m) => !m.cloud).length} lokale, ${(aiSettings.modelle || []).filter((m) => m.cloud).length} Cloud-Modelle`
                    : `✗ ${aiSettings.fehler || 'Keine Adresse hinterlegt'}`}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Standardmodell Anonymisierung (nur lokal)</label>
                  <select className="input-field" value={aiSettings.anon_modell || ''} onChange={(e) => handleSaveAiSetting('anon_modell', e.target.value)}>
                    <option value="">– bitte wählen –</option>
                    {(aiSettings.modelle || []).filter((m) => !m.cloud).map((m) => (
                      <option key={m.name} value={m.name}>{m.name}{m.groesse ? ` (${m.groesse})` : ''}</option>
                    ))}
                  </select>
                  <p className="text-sm text-gray-600 mt-1">Empfehlung: ein Modell ab ca. 14B (z. B. qwen3:14b) für zuverlässige Namenserkennung.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Standardmodell für Fragen (optional)</label>
                  <select className="input-field" value={aiSettings.frage_modell || ''} onChange={(e) => handleSaveAiSetting('frage_modell', e.target.value)}>
                    <option value="">– wie Anonymisierung –</option>
                    {(aiSettings.modelle || []).map((m) => (
                      <option key={m.name} value={m.name}>{m.cloud ? '☁️ ' : ''}{m.name}</option>
                    ))}
                  </select>
                  <p className="text-sm text-gray-600 mt-1">☁️ = Ollama-Cloud (bekommt nur anonymisierten Text).</p>
                </div>
              </div>
            </div>
          )}

          {/* Email Tab */}
          {activeTab === 'email' && (
            <div className="p-6 space-y-4">
              <MailEinrichtung anbieterListe={anbieterListe} onUebernehmen={uebernehmeMail} />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">SMTP-Host</label>
                  <input
                    type="text"
                    value={settings.smtp_host || ''}
                    onChange={(e) => handleSaveSettings('smtp_host', e.target.value)}
                    className="input-field"
                    placeholder="smtp.example.com"
                    list="smtp-hosts"
                  />
                  <datalist id="smtp-hosts">{anbieterListe.filter((a) => a.host).map((a) => <option key={a.host} value={a.host}>{a.name}</option>)}</datalist>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">SMTP-Port</label>
                  <input
                    type="number"
                    value={settings.smtp_port || ''}
                    onChange={(e) => handleSaveSettings('smtp_port', e.target.value)}
                    className="input-field"
                    placeholder="587"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Benutzername</label>
                  <input
                    type="text"
                    value={settings.smtp_user || ''}
                    onChange={(e) => handleSaveSettings('smtp_user', e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Passwort</label>
                  <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); speicherePasswort() }}>
                    <div className="flex-1"><PasswortFeld
                      value={smtpPw}
                      onChange={(e) => setSmtpPw(e.target.value)}
                      placeholder={settings.smtp_password_gesetzt ? 'hinterlegt – zum Ändern neu eingeben' : 'Passwort des Postfachs'}
                      autoComplete="new-password"
                      aria-label="SMTP-Passwort"
                    /></div>
                    <button type="submit" className="btn-primary whitespace-nowrap" disabled={!smtpPw || mailLaeuft !== ''}>Speichern & prüfen</button>
                  </form>
                  <p className="text-xs text-gray-600 mt-1">Wird erst mit „Speichern & prüfen“ übernommen und dann sofort am Server getestet.</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Von-Adresse</label>
                  <input
                    type="email"
                    value={settings.smtp_from || ''}
                    onChange={(e) => handleSaveSettings('smtp_from', e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">SSL/TLS</label>
                  <select
                    value={settings.smtp_secure || 'false'}
                    onChange={(e) => handleSaveSettings('smtp_secure', e.target.value)}
                    className="input-field"
                  >
                    <option value="false">Nein</option>
                    <option value="true">Ja</option>
                  </select>
                </div>
              </div>
              {['993', '143', '995', '110'].includes(String(settings.smtp_port || '').trim()) && (
                <div className="bg-yellow-50 border border-yellow-300 text-yellow-900 px-4 py-3 rounded-lg text-sm">
                  ⚠️ Port {settings.smtp_port} ist zum <strong>Empfangen</strong> von Mails (IMAP/POP3). Zum Versenden: <strong>465</strong> (SSL) oder <strong>587</strong> (STARTTLS).
                </div>
              )}
              <p className="text-xs text-gray-500">
                Bei Port 465 wird immer SSL, bei 587 immer STARTTLS benutzt – die Auswahl „SSL/TLS“ gilt nur für andere Ports. Änderungen werden sofort gespeichert.
              </p>

              <div className="border-t border-gray-200 pt-4 space-y-3">
                <div className="flex flex-wrap gap-2 items-center">
                  <button onClick={handlePruefeMail} disabled={!!mailLaeuft} className="btn-secondary px-4">
                    {mailLaeuft === 'pruefen' ? '⏳ Verbindung wird geprüft …' : '🔌 Verbindung prüfen'}
                  </button>
                  <span className="text-sm text-gray-500">prüft Server und Anmeldung, ohne eine Mail zu senden</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={smtpTest}
                    onChange={(e) => setSmtpTest(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleSendTestEmail() }}
                    className="input-field flex-1"
                    placeholder="Empfänger für die Test-Mail"
                    disabled={!!mailLaeuft}
                  />
                  <button onClick={handleSendTestEmail} disabled={!!mailLaeuft} className="btn-primary px-4 whitespace-nowrap">
                    {mailLaeuft === 'senden' ? '⏳ Wird gesendet …' : '✉️ Test-Mail senden'}
                  </button>
                </div>
                {mailLaeuft && (
                  <p className="text-sm text-gray-600">Bitte warten – das dauert höchstens etwa 20 Sekunden.</p>
                )}
                {mailStatus && (
                  <div role="status" className={`px-4 py-3 rounded-lg text-sm border ${mailStatus.ok ? 'bg-green-50 border-green-300 text-green-800' : 'bg-red-50 border-red-300 text-red-800'}`}>
                    <strong>{mailStatus.ok ? '✓ ' : '✗ '}</strong>{mailStatus.text}
                    <span className="block text-xs opacity-70 mt-1">Stand {mailStatus.zeit}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* DSGVO Tab */}
          {activeTab === 'dsgvo' && (
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Datenschutzerklärung</label>
                <textarea
                  value={settings.dsgvo_datenschutz || ''}
                  onChange={(e) => handleSaveSettings('dsgvo_datenschutz', e.target.value)}
                  className="input-field"
                  rows="8"
                  placeholder="Geben Sie Ihre Datenschutzerklärung ein..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Impressum</label>
                <textarea
                  value={settings.dsgvo_impressum || ''}
                  onChange={(e) => handleSaveSettings('dsgvo_impressum', e.target.value)}
                  className="input-field"
                  rows="8"
                  placeholder="Geben Sie Ihr Impressum ein..."
                />
              </div>
            </div>
          )}

          {/* Design Tab */}
          {activeTab === 'design' && (
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Standard-Design für alle Benutzer</label>
                <select
                  value={settings.theme_modus || gespeichertesDesign().modus}
                  onChange={(e) => handleDesignModus(e.target.value)}
                  className="input-field"
                >
                  <option value="light">🌞 Hell</option>
                  <option value="dark">🌙 Dunkel</option>
                  <option value="blueGray">🔵 Blaugrau</option>
                  <option value="sand">📜 Sand</option>
                  <option value="auto">🖥️ Automatisch (Gerät)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Primärfarbe (Knöpfe, Links, Markierungen)</label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={settings.theme_primary_color || '#2563EB'}
                    onChange={(e) => handleDesignFarbe(e.target.value)}
                    className="w-20 h-10 border border-gray-300 rounded-lg cursor-pointer"
                  />
                  <button type="button" className="btn-primary">Beispiel-Knopf</button>
                  <button type="button" className="btn-secondary text-sm" onClick={() => handleDesignFarbe('#2563EB')}>Standardfarbe</button>
                </div>
              </div>
              <p className="text-sm text-gray-600">Gilt sofort für alle Benutzer und die Anmeldeseite. Jeder Benutzer kann unter „Meine Einstellungen“ ein eigenes Design wählen; das hat dann Vorrang.</p>
            </div>
          )}

          {/* Cookies Tab */}
          {activeTab === 'cookies' && (
            <div className="p-6 space-y-6">
              {/* Cookie Consent Settings */}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Consent Banner Einstellungen</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Banner anzeigen</label>
                    <select
                      value={cookieSettings.cookie_show_banner || 'true'}
                      onChange={(e) => handleCookieSettingChange('cookie_show_banner', e.target.value)}
                      className="input-field"
                    >
                      <option value="true">Ja</option>
                      <option value="false">Nein</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Banner Text</label>
                    <input
                      type="text"
                      value={cookieSettings.cookie_consent_message || ''}
                      onChange={(e) => handleCookieSettingChange('cookie_consent_message', e.target.value)}
                      className="input-field"
                      placeholder="Wir verwenden Cookies..."
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Link-Text</label>
                    <input
                      type="text"
                      value={cookieSettings.cookie_consent_link_text || ''}
                      onChange={(e) => handleCookieSettingChange('cookie_consent_link_text', e.target.value)}
                      className="input-field"
                      placeholder="Mehr erfahren"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Link-URL</label>
                    <input
                      type="text"
                      value={cookieSettings.cookie_consent_link_url || ''}
                      onChange={(e) => handleCookieSettingChange('cookie_consent_link_url', e.target.value)}
                      className="input-field"
                      placeholder="/datenschutz"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={cookieSettings.cookie_require_consent_before_ai === 'true'}
                        onChange={(e) => handleCookieSettingChange('cookie_require_consent_before_ai', e.target.checked ? 'true' : 'false')}
                        className="w-4 h-4"
                      />
                      <span className="text-sm font-medium text-gray-700">Nur KI-Cookies vor Datenverarbeitung zustimmen lassen (DSGVO-konform)</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Cookie Categories */}
              <div className="border-t pt-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Cookie-Kategorien</h3>

                {/* Add New Category */}
                <div className="mb-6 p-4 bg-blue-50 rounded-lg">
                  <h4 className="font-medium text-gray-900 mb-3">Neue Kategorie hinzufügen</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Eindeutiger Schlüssel (z.B. 'tracking')"
                      value={newCookie.key_name}
                      onChange={(e) => setNewCookie(prev => ({ ...prev, key_name: e.target.value.toLowerCase().replace(/\s+/g, '_') }))}
                      className="input-field text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Titel"
                      value={newCookie.title}
                      onChange={(e) => setNewCookie(prev => ({ ...prev, title: e.target.value }))}
                      className="input-field text-sm"
                    />
                  </div>
                  <textarea
                    placeholder="Beschreibung"
                    value={newCookie.description}
                    onChange={(e) => setNewCookie(prev => ({ ...prev, description: e.target.value }))}
                    className="input-field text-sm mt-2"
                    rows="2"
                  />
                  <div className="flex gap-2 mt-2">
                    <input
                      type="text"
                      placeholder="Icon (z.B. 📊)"
                      value={newCookie.icon}
                      onChange={(e) => setNewCookie(prev => ({ ...prev, icon: e.target.value }))}
                      maxLength="2"
                      className="input-field text-sm w-20"
                    />
                    <button
                      onClick={handleAddCookieCategory}
                      className="btn-primary px-4"
                    >
                      Hinzufügen
                    </button>
                  </div>
                </div>

                {/* Existing Categories */}
                <div className="space-y-3">
                  {cookieCategories.map(cat => (
                    <div key={cat.id} className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">Titel</label>
                          <input
                            type="text"
                            value={cat.title}
                            onChange={(e) => handleUpdateCookieCategory(cat.id, { ...cat, title: e.target.value })}
                            className="input-field text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">Icon</label>
                          <input
                            type="text"
                            value={cat.icon}
                            onChange={(e) => handleUpdateCookieCategory(cat.id, { ...cat, icon: e.target.value })}
                            maxLength="2"
                            className="input-field text-sm"
                          />
                        </div>
                      </div>
                      <div className="mb-3">
                        <label className="block text-xs font-medium text-gray-600 mb-1">Beschreibung</label>
                        <textarea
                          value={cat.description}
                          onChange={(e) => handleUpdateCookieCategory(cat.id, { ...cat, description: e.target.value })}
                          className="input-field text-sm"
                          rows="2"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2 mb-3">
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={cat.is_enabled}
                            onChange={(e) => handleUpdateCookieCategory(cat.id, { ...cat, is_enabled: e.target.checked })}
                            className="w-4 h-4"
                            disabled={cat.is_required}
                          />
                          <span>Aktiviert</span>
                        </label>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={cat.is_required}
                            onChange={(e) => handleUpdateCookieCategory(cat.id, { ...cat, is_required: e.target.checked })}
                            className="w-4 h-4"
                            disabled
                          />
                          <span>Erforderlich</span>
                        </label>
                        <input
                          type="number"
                          value={cat.sort_order}
                          onChange={(e) => handleUpdateCookieCategory(cat.id, { ...cat, sort_order: parseInt(e.target.value) })}
                          className="input-field text-sm w-16"
                          placeholder="Reihenfolge"
                        />
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-gray-500">Key: <code className="bg-gray-100 px-1">{cat.key_name}</code></span>
                        {!cat.is_required && (
                          <button
                            onClick={() => handleDeleteCookieCategory(cat.id)}
                            className="text-red-600 hover:text-red-700 text-sm font-medium"
                          >
                            Löschen
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-6">
                <p className="text-sm text-blue-700">
                  <strong>💡 Hinweis:</strong> Der Kategorie-Schlüssel "ai_features" ist speziell für KI-Funktionen reserviert. Nutzer müssen dieser Kategorie zustimmen, bevor sie KI-gestützte Dokumentenanonymisierung nutzen können (DSGVO-konform).
                </p>
              </div>
            </div>
          )}

          {/* Users Tab */}
          {activeTab === 'users' && <Benutzerverwaltung ich={user} melde={setMessage} />}
        </div>
      </main>
    </div>
  )
}
