import React, { useEffect, useMemo, useState } from 'react'
import axios from 'axios'

const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })

/**
 * Schnell-Einrichtung: E-Mail-Adresse oder Servernamen eingeben → DocShade schlägt die SMTP-Werte vor.
 * Bekannte Anbieter kommen aus einer lokalen Liste; sonst wird der Mailserver der Domain geprüft.
 */
export default function MailEinrichtung({ onUebernehmen, anbieterListe }) {
  const [eingabe, setEingabe] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  const [ergebnis, setErgebnis] = useState(null)

  // Vorschläge beim Tippen: „name@g“ → name@gmail.com, name@gmx.de, …
  const vorschlaege = useMemo(() => {
    const t = eingabe.trim().toLowerCase()
    if (t.includes('@')) {
      const [lokal, teil] = t.split('@')
      if (!lokal) return []
      return anbieterListe.flatMap((a) => a.domains).filter((d) => d.startsWith(teil) && d !== teil).slice(0, 12).map((d) => `${lokal}@${d}`)
    }
    return t.length >= 2 ? anbieterListe.map((a) => a.host).filter((h) => h && h.includes(t)).slice(0, 12) : []
  }, [eingabe, anbieterListe])

  useEffect(() => { setErgebnis(null) }, [eingabe])

  const erkennen = async (e) => {
    e && e.preventDefault()
    if (!eingabe.trim()) return
    setLaeuft(true)
    setErgebnis(null)
    try {
      const r = await axios.post('/api/admin/email/erkennen', { eingabe: eingabe.trim() }, auth())
      setErgebnis(r.data)
    } catch (err) {
      setErgebnis({ gefunden: false, meldung: err.response?.data?.error || err.message })
    } finally {
      setLaeuft(false)
    }
  }

  const istMail = eingabe.includes('@')
  const uebernehmen = () => {
    const werte = {}
    if (ergebnis.host) werte.smtp_host = ergebnis.host
    if (ergebnis.port) { werte.smtp_port = String(ergebnis.port); werte.smtp_secure = ergebnis.ssl ? 'true' : 'false' }
    if (istMail) { werte.smtp_user = eingabe.trim().toLowerCase(); werte.smtp_from = eingabe.trim().toLowerCase() }
    onUebernehmen(werte)
  }

  return (
    <div className="p-4 rounded-lg border border-blue-200 bg-blue-50 space-y-3">
      <div>
        <h3 className="font-semibold text-gray-900">⚡ Schnell einrichten</h3>
        <p className="text-sm text-gray-700">E-Mail-Adresse des Absender-Postfachs eingeben (oder nur den Servernamen) – Server, Port und Verschlüsselung werden ermittelt. Das Passwort trägst du danach unten ein.</p>
      </div>
      <form onSubmit={erkennen} className="flex flex-wrap gap-2">
        <input className="input-field flex-1 min-w-[14rem]" value={eingabe} onChange={(e) => setEingabe(e.target.value)}
          list="mail-vorschlaege" placeholder="z. B. gemeinde@gmx.de oder smtp.meinserver.de" aria-label="E-Mail-Adresse oder Servername" autoComplete="off" />
        <datalist id="mail-vorschlaege">{vorschlaege.map((v) => <option key={v} value={v} />)}</datalist>
        <button type="submit" className="btn-primary" disabled={laeuft || !eingabe.trim()}>{laeuft ? '⏳ Suche …' : '🔎 Erkennen'}</button>
      </form>

      {ergebnis && !ergebnis.gefunden && (
        <p role="status" className="text-sm px-3 py-2 rounded border bg-amber-50 border-amber-300 text-amber-900">{ergebnis.meldung}</p>
      )}
      {ergebnis && ergebnis.gefunden && (
        <div role="status" className="text-sm px-3 py-3 rounded border bg-white border-gray-200 space-y-2">
          <p className="font-medium text-gray-900">✓ {ergebnis.anbieter || 'Server gefunden'} <span className="font-normal text-gray-600">– {ergebnis.quelle}</span></p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-gray-800">
            <dt className="text-gray-600">Server</dt><dd className="break-all">{ergebnis.host || '– bitte selbst eintragen –'}</dd>
            {ergebnis.port > 0 && <><dt className="text-gray-600">Port</dt><dd>{ergebnis.port} ({ergebnis.ssl ? 'SSL' : 'STARTTLS'})</dd></>}
            {istMail && <><dt className="text-gray-600">Benutzername / Absender</dt><dd className="break-all">{eingabe.trim().toLowerCase()}</dd></>}
          </dl>
          {ergebnis.hinweis && <p className="text-amber-900 bg-amber-50 border border-amber-200 rounded px-2 py-1">ℹ️ {ergebnis.hinweis}</p>}
          {ergebnis.port > 0 && <button type="button" className="btn-primary" onClick={uebernehmen}>Übernehmen</button>}
        </div>
      )}
    </div>
  )
}
