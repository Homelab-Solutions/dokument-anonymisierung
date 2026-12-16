import React, { useEffect, useState } from 'react'
import axios from 'axios'
import { authHeader, kopiere } from '../utils/kopieren'

export default function AuftragDetail({ id, onZurueck, onGeaendert }) {
  const [a, setA] = useState(null)
  const [fehler, setFehler] = useState('')
  const [anweisung, setAnweisung] = useState('')
  const [meldung, setMeldung] = useState('')
  const [offen, setOffen] = useState(null)
  const [zeigeErsetzungen, setZeigeErsetzungen] = useState(false)
  const [antwort, setAntwort] = useState('')
  const [rueck, setRueck] = useState(null)
  const [rueckLaeuft, setRueckLaeuft] = useState(false)
  const [neuLaden, setNeuLaden] = useState(0)

  const laden = async () => {
    try {
      const r = await axios.get(`/api/auftraege/${id}`, { headers: authHeader() })
      setA(r.data)
      return r.data
    } catch (err) {
      setFehler(err.response?.data?.error || 'Auftrag konnte nicht geladen werden')
      return null
    }
  }

  useEffect(() => {
    let aktiv = true
    let timer
    const schleife = async () => {
      const d = await laden()
      const rr = d && d.restrisiko && d.restrisiko.status
      if (aktiv && d && (d.status === 'wartet' || d.status === 'laeuft' || rr === 'wartet' || rr === 'laeuft')) timer = setTimeout(schleife, 3000)
      else if (d) onGeaendert()
    }
    schleife()
    return () => { aktiv = false; clearTimeout(timer) }
  }, [id, neuLaden])

  const melde = (text) => {
    setMeldung(text)
    setTimeout(() => setMeldung(''), 3000)
  }

  const kopiereText = async (text, was, hinweis = '') => {
    const ok = await kopiere(text)
    melde(ok ? `✓ ${was} kopiert${hinweis}` : 'Kopieren nicht möglich – bitte Text markieren und manuell kopieren')
  }

  const fuerClaude = () => (anweisung.trim() ? `${anweisung.trim()}\n\n` : '') + a.uebergabe

  const herunterladen = async (format) => {
    try {
      const r = await axios.get(`/api/auftraege/${id}/export?format=${format}`, { headers: authHeader(), responseType: 'blob' })
      const name = decodeURIComponent((r.headers['content-disposition'] || '').split("''")[1] || `auftrag-${id}.${format}`)
      const url = URL.createObjectURL(r.data)
      const link = document.createElement('a')
      link.href = url
      link.download = name
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      melde('Download fehlgeschlagen')
    }
  }

  const zurueckuebersetzen = async () => {
    setRueckLaeuft(true)
    try {
      const r = await axios.post(`/api/auftraege/${id}/rueckuebersetzung`, { text: antwort }, { headers: authHeader() })
      setRueck(r.data)
    } catch (err) {
      setRueck({ fehler: err.response?.data?.error || 'Rückübersetzung fehlgeschlagen' })
    } finally {
      setRueckLaeuft(false)
    }
  }

  const archivieren = async () => {
    await axios.patch(`/api/auftraege/${id}/archiv`, { archived: !a.archived }, { headers: authHeader() })
    onGeaendert()
    onZurueck()
  }

  const loeschen = async () => {
    if (!window.confirm('Auftrag mit allen anonymisierten Texten und der Ersetzungsliste endgültig löschen?')) return
    await axios.delete(`/api/auftraege/${id}`, { headers: authHeader() })
    onGeaendert()
    onZurueck()
  }

  if (fehler) return <div className="card"><button className="btn-secondary mb-4" onClick={onZurueck}>← Zurück</button><p className="text-red-700">{fehler}</p></div>
  if (!a) return <div className="card text-center text-gray-600">Wird geladen …</div>

  const fertig = a.status === 'fertig'
  const fertigeDateien = a.dateien.filter((d) => d.status === 'fertig')

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 justify-between items-center">
        <button className="btn-secondary" onClick={onZurueck}>← Alle Aufträge</button>
        <div className="flex gap-2">
          <button className="btn-secondary text-sm" onClick={archivieren}>{a.archived ? '↩︎ Aus Archiv holen' : '📦 Archivieren'}</button>
          <button className="btn-danger text-sm" onClick={loeschen}>🗑️ Löschen</button>
        </div>
      </div>

      <div className="card">
        <h2 className="text-2xl font-bold text-gray-900 break-all">{a.titel}</h2>
        <p className="text-sm text-gray-600 mt-1">
          Erstellt {new Date(a.createdAt).toLocaleString('de-DE')} · Namenserkennung lokal mit {a.anonModell}
        </p>
        <KategorieFeld id={id} wert={a.kategorie || ''} onGespeichert={(k) => { setA((x) => ({ ...x, kategorie: k })); onGeaendert() }} />
        {(a.status === 'wartet' || a.status === 'laeuft') && (
          <div className="mt-4 flex items-center gap-3 text-blue-800 bg-blue-50 border border-blue-200 rounded-lg p-3">
            <span className="animate-spin inline-block">⚙️</span>
            <span>{a.status === 'wartet' ? `Wartet${a.position != null ? ` (Position ${a.position})` : ''} …` : a.phase || 'Läuft …'}</span>
          </div>
        )}
        {a.status === 'fehler' && <div className="mt-4 px-4 py-3 rounded-lg border bg-red-100 border-red-400 text-red-700">{a.fehler}</div>}
        {fertig && a.nerHinweis && (
          <div className="mt-4 px-4 py-3 rounded-lg border bg-amber-50 border-amber-400 text-amber-900">⚠️ {a.nerHinweis}</div>
        )}
      </div>

      {fertig && fertigeDateien.length > 0 && (
        <RestRisiko id={id} r={a.restrisiko} onGeaendert={() => setNeuLaden((n) => n + 1)} melde={melde} />
      )}

      {fertig && fertigeDateien.length > 0 && (
        <div className="card border-l-4 border-green-500">
          <h3 className="text-lg font-bold text-gray-900 mb-2">📋 An Claude übergeben</h3>
          <p className="text-sm text-gray-600 mb-3">
            Kopiert alle anonymisierten Dokumente in einem Block (mit Hinweis zu den Platzhaltern). In Claude einfügen und loslegen.
            Die Ersetzungsliste und die Original-Dateinamen werden <strong>nicht</strong> mitkopiert.
          </p>
          {a.restrisiko?.status === 'offen' && a.restrisiko.funde.length > 0 && (
            <div className="mb-3 px-3 py-2 rounded-lg border bg-amber-50 border-amber-400 text-amber-900 text-sm">
              ⚠️ Die Rest-Risiko-Prüfung hat {a.restrisiko.funde.length} Stelle{a.restrisiko.funde.length === 1 ? '' : 'n'} gefunden, über die noch nicht entschieden ist (oben).
            </div>
          )}
          <textarea className="input-field h-20 resize-y mb-3" value={anweisung} onChange={(e) => setAnweisung(e.target.value)}
            placeholder="Optional: Aufgabe für Claude, wird vorangestellt (z. B. „Bereite mir eine kritische Stellungnahme für die Ratssitzung vor.“)" />
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => kopiereText(fuerClaude(), 'Alle Dokumente', ' – jetzt in Claude einfügen (Strg+V)')}>📋 Für Claude kopieren</button>
            <button className="btn-secondary" onClick={() => herunterladen('txt')}>⬇️ TXT</button>
            <button className="btn-secondary" onClick={() => herunterladen('docx')}>⬇️ DOCX</button>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {(a.uebergabe || '').length.toLocaleString('de-DE')} Zeichen · {fertigeDateien.length} Dokument{fertigeDateien.length === 1 ? '' : 'e'}
          </p>
        </div>
      )}

      {fertig && a.ersetzungen && (
        <div className="card border-l-4 border-purple-500">
          <h3 className="text-lg font-bold text-gray-900 mb-2">↩️ Antwort von Claude zurückübersetzen</h3>
          <p className="text-sm text-gray-600 mb-3">
            Claudes Antwort hier einfügen: Platzhalter wie [PERSON_1] werden wieder durch die echten Angaben ersetzt.
            Das passiert nur auf diesem Server, es wird nichts gespeichert und nichts an eine KI geschickt.
          </p>
          <textarea className="input-field h-40 resize-y mb-3 font-mono text-sm" value={antwort}
            onChange={(e) => { setAntwort(e.target.value); setRueck(null) }} placeholder="Antwort von Claude einfügen (Strg+V)" />
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" onClick={zurueckuebersetzen} disabled={rueckLaeuft || !antwort.trim()}>
              {rueckLaeuft ? '⏳ …' : '↩️ Zurückübersetzen'}
            </button>
            {antwort && <button className="btn-secondary" onClick={() => { setAntwort(''); setRueck(null) }}>Leeren</button>}
          </div>
          {rueck?.fehler && <p className="text-red-700 text-sm mt-3">{rueck.fehler}</p>}
          {rueck && !rueck.fehler && (
            <div className="mt-4">
              <p className="text-sm text-gray-600 mb-2">{rueck.ersetzt} Platzhalter ersetzt.</p>
              {rueck.unbekannt.length > 0 && (
                <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded p-2 mb-2">
                  ⚠️ Nicht zuordenbar (stehen nicht in der Ersetzungsliste dieses Auftrags): {rueck.unbekannt.join(', ')}
                </p>
              )}
              <div className="bg-gray-50 border border-gray-200 rounded p-3 whitespace-pre-wrap text-sm max-h-[32rem] overflow-y-auto">{rueck.text}</div>
              <button className="btn-secondary text-sm mt-2" onClick={() => kopiereText(rueck.text, 'Rückübersetzte Antwort')}>📋 Kopieren</button>
              <p className="text-xs text-red-700 mt-2">Enthält wieder Originaldaten – nicht zurück an Claude geben.</p>
            </div>
          )}
        </div>
      )}

      {meldung && <div className="sticky top-2 z-10 px-4 py-2 rounded-lg bg-gray-900 text-white text-sm shadow">{meldung}</div>}

      {a.frage && (
        <div className="card">
          <h3 className="text-lg font-bold text-gray-900 mb-1">💬 Frage an Ollama {a.frageCloud ? '☁️' : '🔒'}</h3>
          <p className="text-sm text-gray-600 mb-2">{a.frageModell}{a.frageCloud ? ' (Cloud, erhielt nur den anonymisierten Text)' : ' (lokal)'} · „{a.frage}"</p>
          {a.frageFehler && <p className="text-red-700">{a.frageFehler}</p>}
          {a.frageAntwort && (
            <>
              <div className="bg-gray-50 p-3 rounded whitespace-pre-wrap text-sm max-h-96 overflow-y-auto">{a.frageAntwort}</div>
              <button className="btn-secondary text-sm mt-2" onClick={() => kopiereText(a.frageAntwort, 'Antwort')}>📋 Antwort kopieren</button>
            </>
          )}
          {!a.frageAntwort && !a.frageFehler && <p className="text-gray-500 text-sm">Noch keine Antwort.</p>}
        </div>
      )}

      <div className="card">
        <h3 className="text-lg font-bold text-gray-900 mb-3">📄 Dokumente</h3>
        <div className="space-y-2">
          {a.dateien.map((d) => (
            <div key={d.id} className="border border-gray-200 rounded-lg">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                <button type="button" className="text-left min-w-0 flex-1" onClick={() => setOffen(offen === d.id ? null : d.id)} disabled={d.status !== 'fertig'}>
                  <span className="font-medium break-all">{d.status === 'fertig' ? '✅' : d.status === 'fehler' ? '❌' : '⏳'} {d.name}</span>
                  <span className="block text-xs text-gray-500">
                    {d.seiten ? `${d.seiten} Seite${d.seiten === 1 ? '' : 'n'}` : ''}
                    {d.ocrSeiten ? ` · ${d.ocrSeiten} per Texterkennung` : ''}
                    {d.zeichen ? ` · ${d.zeichen.toLocaleString('de-DE')} Zeichen` : ''}
                    {d.ersetzt != null ? ` · ${d.ersetzt} Ersetzungen` : ''}
                  </span>
                  {d.fehler && <span className="block text-xs text-red-700">{d.fehler}</span>}
                </button>
                {d.status === 'fertig' && (
                  <div className="flex gap-2">
                    <button className="btn-secondary text-sm px-3 py-1" onClick={() => setOffen(offen === d.id ? null : d.id)}>{offen === d.id ? 'Zuklappen' : 'Ansehen'}</button>
                    <button className="btn-secondary text-sm px-3 py-1" onClick={() => kopiereText(d.text, d.name)}>📋</button>
                  </div>
                )}
              </div>
              {offen === d.id && (
                <pre className="border-t border-gray-200 bg-gray-50 p-3 text-sm whitespace-pre-wrap break-words max-h-[32rem] overflow-y-auto font-mono">{d.text}</pre>
              )}
            </div>
          ))}
        </div>
      </div>

      {fertig && (
        <div className="card">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-gray-900">🔑 Ersetzungsliste ({a.ersetzungen ? a.ersetzungen.length : 0})</h3>
            <button className="btn-secondary text-sm" onClick={() => setZeigeErsetzungen(!zeigeErsetzungen)} disabled={!a.ersetzungen}>
              {zeigeErsetzungen ? 'Verbergen' : 'Anzeigen'}
            </button>
          </div>
          <p className="text-sm text-gray-600 mt-1">Zum Prüfen und um Platzhalter in Claudes Antwort selbst zuzuordnen. Enthält Originaldaten – nicht weitergeben.</p>
          {a.ersetzungenFehler && <p className="text-red-700 text-sm mt-2">{a.ersetzungenFehler}</p>}
          {zeigeErsetzungen && a.ersetzungen && (
            <div className="overflow-x-auto mt-3">
              <table className="min-w-full text-sm">
                <thead><tr className="text-left text-gray-600 border-b"><th className="py-1 pr-4">Platzhalter</th><th className="py-1 pr-4">Art</th><th className="py-1">Original</th></tr></thead>
                <tbody>
                  {a.ersetzungen.map((e, i) => (
                    <tr key={i} className="border-b border-gray-100">
                      <td className="py-1 pr-4 font-mono">{e.platzhalter}</td>
                      <td className="py-1 pr-4 text-gray-600">{e.artText}</td>
                      <td className="py-1 break-all">{e.wert}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Kategorie eines Auftrags ändern – mit Vorschlägen aus den eigenen Kategorien und sichtbarer Bestätigung. */
const RISIKO_ARTEN = [
  ['FUNKTION', 'Funktion/Rolle'],
  ['BEZIEHUNG', 'Persönliche Beziehung'],
  ['EREIGNIS', 'Ereignis mit Zeitbezug'],
  ['VERTRAULICH', 'Vertrauliche Angabe'],
  ['MERKMAL', 'Sonstiges Merkmal']
]

/** Rest-Risiko-Prüfung: Vorschläge der lokalen KI zu indirekten Merkmalen; der Benutzer wählt, was ersetzt wird. */
function RestRisiko({ id, r, onGeaendert, melde }) {
  const [auswahl, setAuswahl] = useState({})
  const [eigene, setEigene] = useState([])
  const [eigenText, setEigenText] = useState('')
  const [eigenArt, setEigenArt] = useState('MERKMAL')
  const [laeuft, setLaeuft] = useState(false)
  const [fehler, setFehler] = useState('')
  const [zeigeBelassen, setZeigeBelassen] = useState(false)
  const status = r?.status || null
  const funde = r?.funde || []

  useEffect(() => {
    const neu = {}
    for (const f of funde) neu[f.text] = true
    setAuswahl(neu)
  }, [status, funde.length])

  const pruefen = async () => {
    setFehler('')
    try {
      await axios.post(`/api/auftraege/${id}/restrisiko/pruefen`, {}, { headers: authHeader() })
      onGeaendert()
    } catch (err) {
      setFehler(err.response?.data?.error || 'Prüfung konnte nicht gestartet werden')
    }
  }

  const eigeneHinzu = (e) => {
    e.preventDefault()
    const t = eigenText.replace(/\s+/g, ' ').trim()
    if (t.length < 2) return
    setEigene((l) => [...l.filter((x) => x.text !== t), { text: t, art: eigenArt }])
    setEigenText('')
  }

  const gewaehlt = [
    ...funde.filter((f) => auswahl[f.text]).map((f) => ({ text: f.text, art: f.art })),
    ...eigene
  ]

  const uebernehmen = async () => {
    if (!gewaehlt.length) return
    setLaeuft(true)
    setFehler('')
    try {
      const res = await axios.post(`/api/auftraege/${id}/restrisiko/uebernehmen`, { auswahl: gewaehlt }, { headers: authHeader() })
      setEigene([])
      melde(`✓ ${res.data.ersetzt} Stelle${res.data.ersetzt === 1 ? '' : 'n'} ersetzt${res.data.verworfen ? ` · ${res.data.verworfen} nicht im Text gefunden` : ''}`)
      onGeaendert()
    } catch (err) {
      setFehler(err.response?.data?.error || 'Übernehmen fehlgeschlagen')
    } finally {
      setLaeuft(false)
    }
  }

  const randfarbe = status === 'offen' && funde.length ? 'border-amber-500' : 'border-blue-400'
  return (
    <div className={`card border-l-4 ${randfarbe}`}>
      <div className="flex flex-wrap gap-2 justify-between items-start">
        <div>
          <h3 className="text-lg font-bold text-gray-900">🔎 Rest-Risiko-Prüfung</h3>
          <p className="text-sm text-gray-600 mt-1">
            Die lokale KI sucht nach Stellen, über die man trotz Platzhaltern auf Personen oder Betriebe schließen könnte
            (Funktionen, Familienverhältnisse, Ereignisse, vertrauliche Zahlen). Nur Vorschläge – Sie entscheiden. Läuft nur lokal.
          </p>
        </div>
        {!['wartet', 'laeuft'].includes(status) && (
          <button className="btn-secondary text-sm" onClick={pruefen}>{status ? '↻ Erneut prüfen' : '▶︎ Jetzt prüfen'}</button>
        )}
      </div>

      {fehler && <p className="text-red-700 text-sm mt-2">{fehler}</p>}
      {r?.hinweis && <div className="mt-3 px-3 py-2 rounded-lg border bg-amber-50 border-amber-400 text-amber-900 text-sm">⚠️ {r.hinweis}</div>}

      {!status && <p className="text-sm text-gray-700 mt-3">Dieser Auftrag wurde noch nicht geprüft.</p>}
      {['wartet', 'laeuft'].includes(status) && (
        <div className="mt-3 flex items-center gap-3 text-blue-800 bg-blue-50 border border-blue-200 rounded-lg p-3">
          <span className="animate-spin inline-block">⚙️</span>
          <span>{status === 'wartet' ? 'Wartet auf die lokale KI …' : 'Lokale KI prüft auf indirekte Merkmale …'}</span>
        </div>
      )}

      {status === 'offen' && funde.length === 0 && (
        <p className="text-sm text-green-800 mt-3">✓ Keine zusätzlichen Auffälligkeiten gefunden. Das ist keine Garantie – bitte vor der Weitergabe selbst lesen.</p>
      )}

      {status === 'offen' && funde.length > 0 && (
        <div className="mt-3 space-y-2">
          <div className="flex gap-3 text-sm">
            <button className="text-blue-700 hover:underline" onClick={() => setAuswahl(Object.fromEntries(funde.map((f) => [f.text, true])))}>Alle auswählen</button>
            <button className="text-blue-700 hover:underline" onClick={() => setAuswahl({})}>Keine</button>
          </div>
          <ul className="space-y-2">
            {funde.map((f) => (
              <li key={f.text}>
                <label className="flex gap-3 items-start p-3 rounded-lg border border-gray-200 hover:bg-gray-50 cursor-pointer">
                  <input type="checkbox" className="mt-1" checked={Boolean(auswahl[f.text])} onChange={(e) => setAuswahl((x) => ({ ...x, [f.text]: e.target.checked }))} />
                  <span className="min-w-0">
                    <span className="font-mono text-sm break-words text-gray-900">„{f.text}“</span>
                    <span className="block text-xs text-gray-600 mt-1">
                      <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 mr-2">{f.artText}</span>
                      {f.grund ? `${f.grund} · ` : ''}{f.anzahl}× in {f.dateien.join(', ')}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(status === 'offen' || status === 'erledigt') && (
        <div className="mt-4">
          <form className="flex flex-wrap gap-2 items-end" onSubmit={eigeneHinzu}>
            <div className="flex-1 min-w-[14rem]">
              <label className="block text-sm text-gray-700 mb-1">Eigene Stelle ersetzen (wörtlich aus dem Text)</label>
              <input className="input-field" value={eigenText} onChange={(e) => setEigenText(e.target.value)} placeholder="z. B. alleiniger Geschäftsführer" maxLength={300} />
            </div>
            <select className="input-field w-auto" value={eigenArt} onChange={(e) => setEigenArt(e.target.value)} aria-label="Art">
              {RISIKO_ARTEN.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
            <button className="btn-secondary" type="submit">+ Hinzufügen</button>
          </form>
          {eigene.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2">
              {eigene.map((e) => (
                <li key={e.text} className="text-sm px-2 py-1 rounded bg-gray-100 text-gray-800">
                  „{e.text}“ <button className="ml-1 text-red-700" onClick={() => setEigene((l) => l.filter((x) => x.text !== e.text))} aria-label="Entfernen">✕</button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button className="btn-primary" onClick={uebernehmen} disabled={laeuft || !gewaehlt.length}>
              {laeuft ? 'Ersetze …' : `Ausgewählte ersetzen (${gewaehlt.length})`}
            </button>
            <span className="text-xs text-gray-600">Neue Platzhalter wie [BEZIEHUNG_1] kommen in die Ersetzungsliste; die Rückübersetzung funktioniert weiter.</span>
          </div>
        </div>
      )}

      {status === 'erledigt' && funde.length > 0 && (
        <div className="mt-3 text-sm text-gray-700">
          <button className="text-blue-700 hover:underline" onClick={() => setZeigeBelassen(!zeigeBelassen)}>
            {zeigeBelassen ? '▾' : '▸'} {funde.length} Vorschlag{funde.length === 1 ? '' : 'e'} bewusst belassen
          </button>
          {zeigeBelassen && <ul className="mt-2 list-disc ml-6">{funde.map((f) => <li key={f.text}>„{f.text}“ <span className="text-gray-500">({f.artText})</span></li>)}</ul>}
        </div>
      )}
      {status === 'erledigt' && funde.length === 0 && <p className="text-sm text-green-800 mt-3">✓ Alle Vorschläge übernommen.</p>}
    </div>
  )
}

function KategorieFeld({ id, wert, onGespeichert }) {
  const [text, setText] = useState(wert)
  const [vorschlaege, setVorschlaege] = useState([])
  const [status, setStatus] = useState('')
  useEffect(() => { setText(wert) }, [wert])
  useEffect(() => {
    axios.get('/api/auftraege/kategorien', { headers: authHeader() }).then((r) => setVorschlaege(r.data.map((k) => k.kategorie))).catch(() => {})
  }, [])
  const geaendert = text.trim() !== (wert || '')
  const speichern = async (e) => {
    e.preventDefault()
    setStatus('⏳ Wird gespeichert …')
    try {
      const r = await axios.patch(`/api/auftraege/${id}/kategorie`, { kategorie: text.trim() }, { headers: authHeader() })
      onGespeichert(r.data.kategorie || '')
      setStatus(r.data.kategorie ? `✓ Kategorie „${r.data.kategorie}“ gespeichert` : '✓ Kategorie entfernt')
      setTimeout(() => setStatus(''), 3500)
    } catch (err) {
      setStatus('Fehler: ' + (err.response?.data?.error || err.message))
    }
  }
  return (
    <form onSubmit={speichern} className="mt-3 flex flex-wrap items-center gap-2">
      <label htmlFor={`kat-${id}`} className="text-sm text-gray-700">🏷️ Kategorie:</label>
      <input id={`kat-${id}`} className="input-field max-w-xs" value={text} maxLength={80} list={`kat-liste-${id}`}
        onChange={(e) => setText(e.target.value)} placeholder="z. B. Gemeinderat" />
      <datalist id={`kat-liste-${id}`}>{vorschlaege.map((k) => <option key={k} value={k} />)}</datalist>
      <button type="submit" className="btn-primary text-sm" disabled={!geaendert}>Speichern</button>
      {status && <span role="status" className={`text-sm ${status.startsWith('Fehler') ? 'text-red-700' : 'text-green-700'}`}>{status}</span>}
    </form>
  )
}
