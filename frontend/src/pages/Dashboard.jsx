import React, { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import Header from '../components/Header'
import AuftragNeu from '../components/AuftragNeu'
import AuftragListe from '../components/AuftragListe'
import AuftragDetail from '../components/AuftragDetail'
import { authHeader } from '../utils/kopieren'

export default function Dashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('neu')
  const [auftraege, setAuftraege] = useState([])
  const [laden, setLaden] = useState(false)
  const [offen, setOffen] = useState(null)
  const [zeigeArchiv, setZeigeArchiv] = useState(false)
  const timer = useRef(null)

  const ladeAuftraege = async () => {
    setLaden(true)
    try {
      const r = await axios.get('/api/auftraege', { headers: authHeader() })
      setAuftraege(r.data)
      return r.data
    } catch (err) {
      console.error('Fehler beim Laden der Aufträge:', err)
      return []
    } finally {
      setLaden(false)
    }
  }

  // Liste regelmäßig auffrischen, solange Aufträge warten oder laufen
  useEffect(() => {
    let aktiv = true
    const schleife = async () => {
      const liste = await ladeAuftraege()
      if (aktiv && liste.some((a) => a.status === 'wartet' || a.status === 'laeuft')) timer.current = setTimeout(schleife, 4000)
    }
    if (activeTab === 'liste' && !offen) schleife()
    return () => { aktiv = false; clearTimeout(timer.current) }
  }, [activeTab, offen])

  useEffect(() => { ladeAuftraege() }, [])

  const laufend = auftraege.filter((a) => a.status === 'wartet' || a.status === 'laeuft').length

  const tab = (name, text) => (
    <button
      onClick={() => { setActiveTab(name); setOffen(null) }}
      className={`px-6 py-3 font-semibold border-b-2 transition-all ${activeTab === name ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-600 hover:text-gray-900'}`}
    >
      {text}
    </button>
  )

  return (
    <div className="min-h-screen bg-gray-50">
      <Header user={user} onLogout={onLogout} />

      <main className="max-w-6xl mx-auto px-4 py-8">
        <div className="flex flex-wrap gap-2 mb-6 border-b border-gray-200">
          {tab('neu', '📤 Neuer Auftrag')}
          {tab('liste', `📋 Aufträge (${auftraege.filter((a) => !a.archived).length})${laufend ? ` · ${laufend} in Arbeit` : ''}`)}
        </div>

        <div className="animate-fadeIn">
          {activeTab === 'neu' && (
            <AuftragNeu onErstellt={(id) => { setActiveTab('liste'); setOffen(id); ladeAuftraege() }} />
          )}
          {activeTab === 'liste' && !offen && (
            <AuftragListe auftraege={auftraege} laden={laden} zeigeArchiv={zeigeArchiv} setZeigeArchiv={setZeigeArchiv}
              onOeffnen={setOffen} onAktualisieren={ladeAuftraege} />
          )}
          {activeTab === 'liste' && offen && (
            <AuftragDetail id={offen} onZurueck={() => setOffen(null)} onGeaendert={ladeAuftraege} />
          )}
        </div>
      </main>
    </div>
  )
}
