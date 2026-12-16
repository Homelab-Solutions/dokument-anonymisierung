import React, { useEffect, useState } from 'react'
import axios from 'axios'

const auth = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } })
const fehler = (err) => err.response?.data?.error || err.message

/** Kasten für ein einmalig angezeigtes Passwort (nur wenn keine Mail verschickt werden konnte). */
function EinmalPasswort({ daten, onSchliessen }) {
  const [kopiert, setKopiert] = useState(false)
  return (
    <div role="alert" className="p-4 rounded-lg border-2 border-amber-400 bg-amber-50 text-amber-900 space-y-2">
      <p className="font-semibold">🔑 Passwort für {daten.name} – wird nur jetzt angezeigt</p>
      <p className="text-sm">Die E-Mail ging nicht raus. Bitte das Passwort selbst sicher weitergeben (nicht per Messenger-Gruppe).</p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="px-3 py-2 rounded bg-white border border-amber-300 text-lg tracking-wide select-all">{daten.passwort}</code>
        <button type="button" className="btn-secondary text-sm" onClick={async () => { await navigator.clipboard.writeText(daten.passwort); setKopiert(true) }}>
          {kopiert ? '✓ Kopiert' : '📋 Kopieren'}
        </button>
        <button type="button" className="btn-secondary text-sm" onClick={onSchliessen}>Fertig, ausblenden</button>
      </div>
    </div>
  )
}

function BearbeitenFormular({ u, ich, onGespeichert, onAbbrechen, melde, setEinmal }) {
  const [f, setF] = useState({ name: u.name, email: u.email, role: u.role, approved: !!u.approved })
  const [laeuft, setLaeuft] = useState('')
  const selbst = u.id === ich.id
  const geaendert = f.name !== u.name || f.email !== u.email || f.role !== u.role || f.approved !== !!u.approved

  const speichern = async (e) => {
    e.preventDefault()
    setLaeuft('speichern')
    try {
      const r = await axios.patch(`/api/admin/users/${u.id}`, f, auth())
      melde(r.data.message)
      onGespeichert()
    } catch (err) { melde('Fehler: ' + fehler(err)) } finally { setLaeuft('') }
  }
  const neuesPasswort = async () => {
    if (!window.confirm(`Für ${u.name} ein neues Passwort vergeben? Das bisherige gilt dann nicht mehr.`)) return
    setLaeuft('passwort')
    try {
      const r = await axios.post(`/api/admin/users/${u.id}/neues-passwort`, {}, auth())
      melde(r.data.message)
      if (r.data.passwort) setEinmal({ name: u.name, passwort: r.data.passwort })
    } catch (err) { melde('Fehler: ' + fehler(err)) } finally { setLaeuft('') }
  }
  const loeschen = async () => {
    if (!window.confirm(`${u.name} wirklich löschen? Alle Aufträge dieses Benutzers werden mitgelöscht.`)) return
    setLaeuft('loeschen')
    try {
      await axios.delete(`/api/admin/users/${u.id}`, auth())
      melde(`Benutzer „${u.name}“ gelöscht.`)
      onGespeichert()
    } catch (err) { melde('Fehler: ' + fehler(err)) } finally { setLaeuft('') }
  }

  return (
    <form onSubmit={speichern} className="p-4 bg-gray-50 border border-gray-200 rounded-lg space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="block text-sm"><span className="text-gray-700">Name</span>
          <input className="input-field mt-1" value={f.name} maxLength={100} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        </label>
        <label className="block text-sm"><span className="text-gray-700">E-Mail (Anmeldename)</span>
          <input type="email" className="input-field mt-1" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
        </label>
        <label className="block text-sm"><span className="text-gray-700">Rolle</span>
          <select className="input-field mt-1" value={f.role} disabled={selbst} onChange={(e) => setF({ ...f, role: e.target.value })}>
            <option value="user">Benutzer</option>
            <option value="admin">Administrator</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm mt-6">
          <input type="checkbox" checked={f.approved} disabled={selbst} onChange={(e) => setF({ ...f, approved: e.target.checked })} />
          <span className="text-gray-700">Freigegeben (darf sich anmelden)</span>
        </label>
      </div>
      {selbst && <p className="text-xs text-gray-600">Eigene Rolle und Freigabe sind gesperrt, damit du dich nicht aussperrst. Dein Passwort änderst du unter „Meine Einstellungen“.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={!geaendert || !!laeuft}>{laeuft === 'speichern' ? '⏳ Speichert …' : 'Speichern'}</button>
        <button type="button" className="btn-secondary" onClick={onAbbrechen}>Schließen</button>
        {!selbst && <>
          <button type="button" className="btn-secondary" onClick={neuesPasswort} disabled={!!laeuft}>{laeuft === 'passwort' ? '⏳ …' : '🔑 Neues Passwort senden'}</button>
          <button type="button" className="btn-danger ml-auto" onClick={loeschen} disabled={!!laeuft}>🗑️ Löschen</button>
        </>}
      </div>
    </form>
  )
}

export default function Benutzerverwaltung({ ich, melde }) {
  const [liste, setListe] = useState([])
  const [laden, setLaden] = useState(true)
  const [ladeFehler, setLadeFehler] = useState('')
  const [neu, setNeu] = useState(null)
  const [offen, setOffen] = useState(null)
  const [einmal, setEinmal] = useState(null)
  const [legtAn, setLegtAn] = useState(false)

  const lade = async () => {
    try {
      const r = await axios.get('/api/admin/users', auth())
      setListe(r.data)
      setLadeFehler('')
    } catch (err) { setLadeFehler(fehler(err)) } finally { setLaden(false) }
  }
  useEffect(() => { lade() }, [])

  const anlegen = async (e) => {
    e.preventDefault()
    setLegtAn(true)
    try {
      const r = await axios.post('/api/admin/users/create', neu, auth())
      melde(r.data.message)
      if (r.data.passwort) setEinmal({ name: neu.name, passwort: r.data.passwort })
      setNeu(null)
      lade()
    } catch (err) { melde('Fehler: ' + fehler(err)) } finally { setLegtAn(false) }
  }

  return (
    <div className="p-6 space-y-4">
      {einmal && <EinmalPasswort daten={einmal} onSchliessen={() => setEinmal(null)} />}

      {!neu ? (
        <button className="btn-primary" onClick={() => setNeu({ name: '', email: '', role: 'user' })}>➕ Benutzer hinzufügen</button>
      ) : (
        <form onSubmit={anlegen} className="p-4 bg-blue-50 rounded-lg border border-blue-200 space-y-3">
          <h4 className="font-semibold text-gray-900">Neuer Benutzer</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input className="input-field" placeholder="Name" value={neu.name} maxLength={100} onChange={(e) => setNeu({ ...neu, name: e.target.value })} required />
            <input type="email" className="input-field" placeholder="E-Mail" value={neu.email} onChange={(e) => setNeu({ ...neu, email: e.target.value })} required />
            <select className="input-field" value={neu.role} onChange={(e) => setNeu({ ...neu, role: e.target.value })} aria-label="Rolle">
              <option value="user">Benutzer</option>
              <option value="admin">Administrator</option>
            </select>
          </div>
          <p className="text-xs text-gray-600">DocShade vergibt ein zufälliges Startpasswort und schickt es per E-Mail. Klappt der Versand nicht, wird es dir einmalig angezeigt.</p>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary" disabled={legtAn}>{legtAn ? '⏳ Wird angelegt …' : 'Anlegen & Zugangsdaten senden'}</button>
            <button type="button" className="btn-secondary" onClick={() => setNeu(null)}>Abbrechen</button>
          </div>
        </form>
      )}

      {laden ? <p className="text-gray-600">Wird geladen …</p> : ladeFehler ? (
        <p className="text-red-700">Benutzer konnten nicht geladen werden: {ladeFehler}</p>
      ) : (
        <ul className="divide-y divide-gray-200 border border-gray-200 rounded-lg">
          {[...liste].sort((a, b) => (a.approved ? 1 : 0) - (b.approved ? 1 : 0)).map((u) => (
            <li key={u.id} className="p-3 space-y-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-gray-900 break-all">{u.name}{u.id === ich.id && <span className="text-xs text-gray-500"> (du)</span>}</p>
                  <p className="text-sm text-gray-600 break-all">{u.email}</p>
                </div>
                <span className={`text-xs px-2 py-1 rounded ${u.approved ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>{u.approved ? 'Freigegeben' : 'Gesperrt / wartet'}</span>
                <span className="text-xs px-2 py-1 rounded bg-gray-100 text-gray-700">{u.role === 'admin' ? 'Administrator' : 'Benutzer'}</span>
                <span className="text-xs text-gray-600">2FA {u.two_fa_enabled ? '✅' : '–'}</span>
                {!u.approved && (
                  <button type="button" className="btn-primary text-sm" onClick={async () => {
                    try {
                      await axios.patch(`/api/admin/users/${u.id}`, { approved: true }, auth())
                      melde(`✓ ${u.name} freigegeben – Anmeldung jetzt möglich.`)
                      lade()
                    } catch (err) { melde('Fehler: ' + fehler(err)) }
                  }}>✓ Freigeben</button>
                )}
                <button type="button" className="btn-secondary text-sm" aria-expanded={offen === u.id} onClick={() => setOffen(offen === u.id ? null : u.id)}>
                  ✏️ {offen === u.id ? 'Zuklappen' : 'Bearbeiten'}
                </button>
              </div>
              {offen === u.id && (
                <BearbeitenFormular u={u} ich={ich} melde={melde} setEinmal={setEinmal}
                  onAbbrechen={() => setOffen(null)} onGespeichert={() => { setOffen(null); lade() }} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
