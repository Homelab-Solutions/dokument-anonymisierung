import React, { useEffect, useState } from 'react'
import axios from 'axios'

const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })

function Auswahl({ name, wert, optionen, onWahl }) {
  return (
    <div className="space-y-2 mt-1">
      {optionen.map(([w, titel, text]) => (
        <label key={w} className={`flex gap-3 p-3 rounded-lg border cursor-pointer ${wert === w ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:bg-gray-50'}`}>
          <input type="radio" name={name} value={w} className="mt-1" checked={wert === w} onChange={() => onWahl(w)} />
          <span>
            <span className="block font-medium text-gray-900">{titel}</span>
            {text && <span className="block text-sm text-gray-600">{text}</span>}
          </span>
        </label>
      ))}
    </div>
  )
}

/** Administration → Allgemein: Zwei-Faktor-Pflicht, Angemeldet bleiben, Anmeldung ohne Passwort. Alles wird serverseitig geprüft. */
export default function AnmeldungSicherheit({ settings, speichere }) {
  const [benutzer, setBenutzer] = useState([])
  const [adresse, setAdresse] = useState('')
  const [netze, setNetze] = useState(settings.vertrauen_netze || '')
  useEffect(() => { setNetze(settings.vertrauen_netze || '') }, [settings.vertrauen_netze])
  useEffect(() => {
    axios.get('/api/admin/users', auth()).then((r) => setBenutzer(r.data.filter((u) => u.role === 'user' && u.approved))).catch(() => {})
    axios.get('/api/admin/meine-adresse', auth()).then((r) => setAdresse(r.data.adresse)).catch(() => {})
  }, [])

  return (
    <div className="space-y-4">
      <fieldset className="p-4 rounded-lg border border-gray-200">
        <legend className="px-1 text-sm font-semibold text-gray-900">🔐 Zwei-Faktor-Anmeldung</legend>
        <Auswahl name="zwei_fa_modus" wert={settings.zwei_fa_modus || 'optional'} onWahl={(w) => speichere('zwei_fa_modus', w, 0)} optionen={[
          ['optional', 'Freiwillig (Standard)', 'Jeder Benutzer entscheidet selbst unter „Meine Einstellungen“.'],
          ['pflicht_admins', 'Pflicht für Administratoren', 'Administratoren müssen sie beim nächsten Anmelden einrichten.'],
          ['pflicht_alle', 'Pflicht für alle', 'Jeder muss sie beim nächsten Anmelden einrichten (außer bei Anmeldung per Zugangslink oder aus einem vertrauenswürdigen Netz).'],
          ['aus', 'Aus', 'Niemand kann sie neu einrichten. Bereits eingerichtete Zwei-Faktor-Anmeldungen bleiben aktiv.']
        ]} />
        <p className="text-xs text-gray-600 mt-2">Verlorenes Telefon: unter „Benutzer“ → Bearbeiten → „2FA zurücksetzen“.</p>
      </fieldset>

      <fieldset className="p-4 rounded-lg border border-gray-200">
        <legend className="px-1 text-sm font-semibold text-gray-900">⏱️ Angemeldet bleiben</legend>
        <label htmlFor="angemeldet-bleiben" className="block text-sm text-gray-700 mb-2">
          Wie lange darf eine Anmeldung auf einem Gerät erhalten bleiben? Die Benutzer sehen beim Anmelden ein Häkchen „Angemeldet bleiben“.
        </label>
        <select id="angemeldet-bleiben" className="input-field" value={settings.angemeldet_bleiben || 'sitzung'} onChange={(e) => speichere('angemeldet_bleiben', e.target.value, 0)}>
          <option value="sitzung">Nur bis der Browser geschlossen wird (Standard, höchstens 12 Stunden)</option>
          <option value="1">1 Monat</option>
          <option value="3">3 Monate</option>
          <option value="6">6 Monate</option>
          <option value="9">9 Monate</option>
          <option value="12">12 Monate</option>
        </select>
        <p className="text-xs text-gray-600 mt-2">Die Anmeldung liegt in einem geschützten Cookie (HttpOnly, SameSite). Ein Passwortwechsel oder eine Kontosperre beendet sie sofort.</p>
      </fieldset>

      <fieldset className="p-4 rounded-lg border border-gray-200">
        <legend className="px-1 text-sm font-semibold text-gray-900">🔓 Anmeldung mit Passwort</legend>
        <Auswahl name="passwort_anmeldung" wert={settings.passwort_anmeldung || 'an'} onWahl={(w) => speichere('passwort_anmeldung', w, 0)} optionen={[
          ['an', 'Für alle (Standard)', ''],
          ['nur_admins', 'Nur für Administratoren', 'Benutzer kommen nur noch über einen Zugangslink (Benutzer → Bearbeiten → Zugangslinks) oder aus einem vertrauenswürdigen Netz hinein. Administratoren melden sich immer mit Passwort an.']
        ]} />
      </fieldset>

      <fieldset className="p-4 rounded-lg border border-gray-200 space-y-3">
        <legend className="px-1 text-sm font-semibold text-gray-900">🏠 Vertrauenswürdiges Netz (ohne Anmeldung)</legend>
        <p className="text-sm text-gray-600">
          Aus diesen Netzen arbeitet man ohne Anmeldung als der unten gewählte Benutzer. Nur für Netze, in denen ausschließlich Sie Zugriff haben.
          Administratoren sind ausgeschlossen. Zum Abschalten das Feld leeren.
        </p>
        <div>
          <label htmlFor="vertrauen-netze" className="block text-sm font-medium text-gray-700 mb-1">Netze (IPv4, mit Komma getrennt)</label>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); speichere('vertrauen_netze', netze.trim(), 0) }}>
            <input id="vertrauen-netze" className="input-field flex-1" value={netze} onChange={(e) => setNetze(e.target.value)} placeholder="z. B. 192.168.1.0/24" />
            <button type="submit" className="btn-primary whitespace-nowrap" disabled={netze.trim() === (settings.vertrauen_netze || '')}>Speichern</button>
          </form>
          {adresse && <p className="text-xs text-gray-600 mt-1">Der Server sieht diesen Browser unter <code>{adresse}</code>.</p>}
        </div>
        <div>
          <label htmlFor="vertrauen-benutzer" className="block text-sm font-medium text-gray-700 mb-1">Benutzer im vertrauenswürdigen Netz</label>
          <select id="vertrauen-benutzer" className="input-field" value={settings.vertrauen_benutzer || ''} onChange={(e) => speichere('vertrauen_benutzer', e.target.value, 0)}>
            <option value="">– niemand (abgeschaltet) –</option>
            {benutzer.map((u) => <option key={u.id} value={String(u.id)}>{u.name} ({u.email})</option>)}
          </select>
        </div>
      </fieldset>
    </div>
  )
}
