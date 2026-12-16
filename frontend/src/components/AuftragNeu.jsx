import React, { useEffect, useState } from 'react'
import axios from 'axios'
import { authHeader } from '../utils/kopieren'

const ERLAUBT = '.pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg'
const MAX_DATEIEN = 20
const groesse = (b) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`)

export default function AuftragNeu({ onErstellt }) {
  const [dateien, setDateien] = useState([])
  const [titel, setTitel] = useState('')
  const [kategorie, setKategorie] = useState('')
  const [kategorien, setKategorien] = useState([])
  useEffect(() => {
    axios.get('/api/auftraege/kategorien', { headers: authHeader() }).then((r) => setKategorien(r.data.map((k) => k.kategorie))).catch(() => {})
  }, [])
  const [modelle, setModelle] = useState(null)
  const [anonModell, setAnonModell] = useState('')
  const [immer, setImmer] = useState(() => localStorage.getItem('docshade-immer') || '')
  const [nie, setNie] = useState(() => localStorage.getItem('docshade-nie') || '')
  const [frageAn, setFrageAn] = useState(false)
  const [frage, setFrage] = useState('')
  const [frageModell, setFrageModell] = useState('')
  const [laden, setLaden] = useState(false)
  const [fehler, setFehler] = useState('')
  const [ziehen, setZiehen] = useState(false)

  useEffect(() => {
    axios.get('/api/auftraege/modelle', { headers: authHeader() }).then((r) => {
      setModelle(r.data)
      const lokal = r.data.lokal.map((m) => m.name)
      setAnonModell(lokal.includes(r.data.anonModell) ? r.data.anonModell : lokal[0] || '')
      const alle = [...r.data.lokal, ...r.data.cloud].map((m) => m.name)
      setFrageModell(alle.includes(r.data.frageModell) ? r.data.frageModell : lokal[0] || '')
    }).catch(() => setModelle({ erreichbar: false, fehler: 'Modelle konnten nicht geladen werden', lokal: [], cloud: [] }))
  }, [])

  const hinzufuegen = (liste) => {
    const neu = Array.from(liste || [])
    setDateien((alt) => {
      const vorhanden = new Set(alt.map((f) => `${f.name}:${f.size}`))
      return [...alt, ...neu.filter((f) => !vorhanden.has(`${f.name}:${f.size}`))].slice(0, MAX_DATEIEN)
    })
  }

  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setZiehen(e.type === 'dragenter' || e.type === 'dragover')
  }

  const handleDrop = (e) => {
    handleDrag(e)
    setZiehen(false)
    hinzufuegen(e.dataTransfer.files)
  }

  const cloudGewaehlt = frageAn && modelle?.cloud.some((m) => m.name === frageModell)

  const absenden = async (e) => {
    e.preventDefault()
    setFehler('')
    if (!dateien.length) return setFehler('Bitte mindestens eine Datei auswählen')
    if (!anonModell) return setFehler('Kein lokales Ollama-Modell verfügbar')
    if (frageAn && !frage.trim()) return setFehler('Bitte die Frage eingeben oder die Frage abschalten')
    localStorage.setItem('docshade-immer', immer)
    localStorage.setItem('docshade-nie', nie)
    const fd = new FormData()
    dateien.forEach((f) => fd.append('dateien', f))
    fd.append('titel', titel)
    fd.append('kategorie', kategorie)
    fd.append('anonModell', anonModell)
    fd.append('immer', immer)
    fd.append('nie', nie)
    if (frageAn) {
      fd.append('frage', frage)
      fd.append('frageModell', frageModell)
    }
    setLaden(true)
    try {
      const r = await axios.post('/api/auftraege', fd, { headers: authHeader() })
      setDateien([])
      setTitel('')
      setFrage('')
      onErstellt(r.data.id)
    } catch (err) {
      setFehler(err.response?.data?.error || 'Auftrag konnte nicht angelegt werden')
    } finally {
      setLaden(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="card">
        <h2 className="text-2xl font-bold text-gray-900 mb-1">📤 Dokumente anonymisieren</h2>
        <p className="text-sm text-gray-600 mb-4">
          Eine oder mehrere Dateien (z. B. ein Tagesordnungspunkt mit Anlagen) werden im Hintergrund gelesen und
          anonymisiert. Gleiche Namen erhalten in allen Dateien denselben Platzhalter.
        </p>

        {modelle && !modelle.erreichbar && (
          <div className="px-4 py-3 mb-4 rounded-lg border bg-red-100 border-red-400 text-red-700">
            Ollama ist nicht erreichbar: {modelle.fehler}. Ein Administrator muss die Ollama-Adresse prüfen.
          </div>
        )}

        <form onSubmit={absenden} className="space-y-4">
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-lg p-6 text-center transition-all ${ziehen ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-gray-50'}`}
          >
            <div className="text-4xl mb-2">📄</div>
            <p className="text-gray-700 font-semibold mb-1">Dateien hierher ziehen oder auswählen</p>
            <p className="text-sm text-gray-500 mb-3">PDF (auch Scans), DOCX, TXT, PNG, JPEG · bis 25 MB je Datei · höchstens {MAX_DATEIEN} Dateien</p>
            <input type="file" multiple accept={ERLAUBT} className="hidden" id="dateien-input" disabled={laden}
              onChange={(e) => { hinzufuegen(e.target.files); e.target.value = '' }} />
            <label htmlFor="dateien-input" className="btn-primary cursor-pointer inline-block">Dateien auswählen</label>
          </div>

          {dateien.length > 0 && (
            <ul className="divide-y divide-gray-200 border border-gray-200 rounded-lg">
              {dateien.map((f, i) => (
                <li key={`${f.name}:${f.size}`} className="flex items-center justify-between px-3 py-2 text-sm">
                  <span className="truncate">📎 {f.name} <span className="text-gray-500">({groesse(f.size)})</span></span>
                  <button type="button" className="text-red-600 hover:underline ml-3" disabled={laden}
                    onClick={() => setDateien(dateien.filter((_, j) => j !== i))}>entfernen</button>
                </li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Titel (optional)</label>
              <input className="input-field" value={titel} onChange={(e) => setTitel(e.target.value)} maxLength={200}
                placeholder="z. B. Rat 12.01. – TOP 5 Bebauungsplan" disabled={laden} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Kategorie (optional)</label>
              <input className="input-field" value={kategorie} onChange={(e) => setKategorie(e.target.value)} maxLength={80}
                list="kategorie-vorschlaege" placeholder="z. B. Gemeinderat, Bauausschuss, Haushalt" disabled={laden} />
              <datalist id="kategorie-vorschlaege">
                {kategorien.map((k) => <option key={k} value={k} />)}
              </datalist>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Lokales Modell für die Namenserkennung</label>
              <select className="input-field" value={anonModell} onChange={(e) => setAnonModell(e.target.value)} disabled={laden}>
                {(modelle?.lokal || []).map((m) => (
                  <option key={m.name} value={m.name}>{m.name}{m.groesse ? ` (${m.groesse})` : ''}</option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">🔒 Nur lokale Modelle des Büro-PCs – die Originaldaten verlassen das Haus nicht.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Immer ersetzen (optional)</label>
              <textarea className="input-field h-20 resize-y" value={immer} onChange={(e) => setImmer(e.target.value)} disabled={laden}
                placeholder="Begriffe, je Zeile oder mit Komma, z. B. Ortsteile, Flurnamen, Hofnamen" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Nie ersetzen (optional)</label>
              <textarea className="input-field h-20 resize-y" value={nie} onChange={(e) => setNie(e.target.value)} disabled={laden}
                placeholder="z. B. Gemeinde Musterdorf, Kreis Coesfeld" />
            </div>
          </div>
          <p className="text-xs text-gray-500 -mt-2">Beide Listen werden in diesem Browser gemerkt.</p>

          <div className="border border-gray-200 rounded-lg p-4">
            <label className="flex items-center gap-2 font-medium text-gray-800">
              <input type="checkbox" checked={frageAn} onChange={(e) => setFrageAn(e.target.checked)} disabled={laden} />
              Optional: danach eine Frage an Ollama stellen (z. B. Zusammenfassung)
            </label>
            {frageAn && (
              <div className="mt-3 space-y-3">
                <textarea className="input-field h-24 resize-y" value={frage} onChange={(e) => setFrage(e.target.value)} disabled={laden}
                  placeholder="z. B. Fasse den Tagesordnungspunkt in 5 Stichpunkten zusammen und nenne offene Fragen." />
                <select className="input-field" value={frageModell} onChange={(e) => setFrageModell(e.target.value)} disabled={laden}>
                  <optgroup label="Lokal (Büro-PC)">
                    {(modelle?.lokal || []).map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
                  </optgroup>
                  {modelle?.cloud?.length > 0 && (
                    <optgroup label="Ollama-Cloud (nur anonymisierter Text)">
                      {modelle.cloud.map((m) => <option key={m.name} value={m.name}>☁️ {m.name}</option>)}
                    </optgroup>
                  )}
                </select>
                {cloudGewaehlt && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                    ☁️ Cloud-Modell: Der <strong>bereits anonymisierte</strong> Text wird an ollama.com gesendet. Originaldaten gehen nie in die Cloud.
                  </p>
                )}
              </div>
            )}
          </div>

          {fehler && <div className="px-4 py-3 rounded-lg border bg-red-100 border-red-400 text-red-700">{fehler}</div>}

          <button type="submit" disabled={laden || !dateien.length || !anonModell}
            className="btn-primary w-full py-3 text-lg font-semibold disabled:opacity-50">
            {laden ? '⏳ Wird hochgeladen …' : `✨ ${dateien.length || ''} Datei${dateien.length === 1 ? '' : 'en'} im Hintergrund anonymisieren`}
          </button>
        </form>
      </div>

      <div className="card bg-blue-50 border-l-4 border-blue-500">
        <h3 className="font-bold text-blue-900 mb-2">🔐 So werden Ihre Daten verarbeitet</h3>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>✓ Text wird auf diesem Server gelesen (Scans per Texterkennung); die Originaldateien werden nicht gespeichert.</li>
          <li>✓ Namen, Firmen und Orte erkennt ausschließlich ein lokales Ollama-Modell, feste Muster (IBAN, Telefon …) ein Regelwerk.</li>
          <li>✓ Gespeichert werden nur der anonymisierte Text und die verschlüsselte Ersetzungsliste (automatische Löschung nach 90 Tagen).</li>
          <li>⚠️ Die Erkennung ist nicht lückenlos – das Ergebnis vor der Weitergabe bitte kurz prüfen.</li>
        </ul>
      </div>
    </div>
  )
}
