import React, { useEffect, useState } from 'react'
import axios from 'axios'
import { authHeader } from '../utils/kopieren'

const STATUS = {
  wartet: { zeichen: '⏳', text: 'wartet', farbe: 'bg-gray-100 text-gray-700' },
  laeuft: { zeichen: '⚙️', text: 'läuft', farbe: 'bg-blue-100 text-blue-700' },
  fertig: { zeichen: '✅', text: 'fertig', farbe: 'bg-green-100 text-green-700' },
  fehler: { zeichen: '❌', text: 'Fehler', farbe: 'bg-red-100 text-red-700' }
}

export default function AuftragListe({ auftraege, laden, zeigeArchiv, setZeigeArchiv, onOeffnen, onAktualisieren }) {
  const [suche, setSuche] = useState('')
  const [kategorie, setKategorie] = useState(null) // null = alle, '' = ohne Kategorie
  const [kategorien, setKategorien] = useState([])
  const [treffer, setTreffer] = useState(null)
  const [sucht, setSucht] = useState(false)
  const filterAktiv = suche.trim() !== '' || kategorie !== null

  useEffect(() => {
    axios.get('/api/auftraege/kategorien', { headers: authHeader() }).then((r) => setKategorien(r.data)).catch(() => {})
  }, [auftraege])

  // Suche läuft auf dem Server (auch im anonymisierten Text), kurz nach der letzten Eingabe
  useEffect(() => {
    if (!filterAktiv) { setTreffer(null); return }
    setSucht(true)
    const t = setTimeout(async () => {
      try {
        const params = new URLSearchParams()
        if (suche.trim()) params.set('q', suche.trim())
        if (kategorie !== null) params.set('kategorie', kategorie)
        const r = await axios.get(`/api/auftraege?${params}`, { headers: authHeader() })
        setTreffer(r.data)
      } catch {
        setTreffer([])
      } finally {
        setSucht(false)
      }
    }, 300)
    return () => clearTimeout(t)
  }, [suche, kategorie, auftraege])

  const liste = (treffer || auftraege).filter((a) => a.archived === zeigeArchiv)
  const chip = (wert, text) => (
    <button type="button" onClick={() => setKategorie(kategorie === wert ? null : wert)}
      className={`text-sm px-3 py-1 rounded-full border ${kategorie === wert ? 'bg-blue-600 border-blue-600' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-100'}`}>
      {text}
    </button>
  )
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-900">{zeigeArchiv ? 'Archiv' : 'Aufträge'}</h2>
        <div className="flex gap-2">
          <button className="btn-secondary text-sm" onClick={() => setZeigeArchiv(!zeigeArchiv)}>
            {zeigeArchiv ? '← Aktuelle Aufträge' : '📦 Archiv'}
          </button>
          <button className="btn-secondary text-sm" onClick={onAktualisieren}>🔄 Aktualisieren</button>
        </div>
      </div>

      <div className="card space-y-3">
        <div className="flex gap-2 items-center">
          <input type="search" className="input-field flex-1" value={suche} onChange={(e) => setSuche(e.target.value)}
            placeholder="🔍 Suchen in Titel, Dateiname, Kategorie und anonymisiertem Text" aria-label="Aufträge durchsuchen" />
          {filterAktiv && (
            <button type="button" className="btn-secondary text-sm whitespace-nowrap" onClick={() => { setSuche(''); setKategorie(null) }}>✕ Filter löschen</button>
          )}
        </div>
        {kategorien.length > 0 && (
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-sm text-gray-600">Kategorie:</span>
            {kategorien.map((k) => <React.Fragment key={k.kategorie}>{chip(k.kategorie, `🏷️ ${k.kategorie} (${k.anzahl})`)}</React.Fragment>)}
            {chip('', 'ohne Kategorie')}
          </div>
        )}
        {filterAktiv && (
          <p className="text-sm text-gray-600">{sucht ? 'Suche läuft …' : `${liste.length} Treffer${zeigeArchiv ? ' im Archiv' : ''}`}</p>
        )}
        <p className="text-xs text-gray-500">Gesucht wird im anonymisierten Text – echte Namen stehen dort nicht, nur Platzhalter wie [PERSON_1].</p>
      </div>

      {laden && !auftraege.length && <div className="card text-center text-gray-600">Wird geladen …</div>}
      {!laden && !sucht && !liste.length && (
        <div className="card text-center text-gray-600">
          <p className="text-lg mb-1">📭 {filterAktiv ? 'Keine Treffer' : `Keine ${zeigeArchiv ? 'archivierten ' : ''}Aufträge`}</p>
        </div>
      )}

      <div className="space-y-3">
        {liste.map((a) => {
          const s = STATUS[a.status] || STATUS.wartet
          return (
            <button key={a.id} type="button" onClick={() => onOeffnen(a.id)}
              className="card w-full text-left hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span>{s.zeichen}</span>
                    <span className="font-semibold text-gray-900 break-all">{a.titel}</span>
                    <span className={`text-xs px-2 py-0.5 rounded ${s.farbe}`}>{s.text}</span>
                    {a.kategorie && <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">🏷️ {a.kategorie}</span>}
                    {a.status === 'fertig' && a.ner_status && a.ner_status !== 'ok' && (
                      <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-800">⚠️ Namenserkennung {a.ner_status === 'fehler' ? 'ausgefallen' : 'unvollständig'}</span>
                    )}
                    {a.dateien_fehler > 0 && (
                      <span className="text-xs px-2 py-0.5 rounded bg-red-100 text-red-700">{a.dateien_fehler} Datei(en) nicht lesbar</span>
                    )}
                  </div>
                  <p className="text-sm text-gray-600">
                    {a.dateien} Datei{a.dateien === 1 ? '' : 'en'}{a.mit_frage ? ' · mit Frage' : ''} · {new Date(a.created_at).toLocaleString('de-DE')}
                  </p>
                  {a.status === 'laeuft' && a.phase && <p className="text-sm text-blue-700 mt-1">{a.phase}</p>}
                  {a.status === 'wartet' && a.position != null && <p className="text-sm text-gray-600 mt-1">Position in der Warteschlange: {a.position}</p>}
                </div>
                <span className="text-gray-400">›</span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
