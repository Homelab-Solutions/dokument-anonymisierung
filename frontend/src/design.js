/* Design (Hell / Dunkel / Blaugrau + Primärfarbe). Gilt für alle Benutzer; gespeichert in den Admin-Einstellungen,
 * im Browser zwischengespeichert, damit beim Laden nichts flackert. */
export const MODI = ['light', 'dark', 'blueGray']
const STANDARD = { modus: 'light', primaer: '#2563EB' }

function textFarbe(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '')
  if (!m) return '#ffffff'
  const n = parseInt(m[1], 16)
  const kanal = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
  const L = 0.2126 * kanal((n >> 16) & 255) + 0.7152 * kanal((n >> 8) & 255) + 0.0722 * kanal(n & 255)
  // Weiß, wenn der Kontrast zu Weiß mindestens so gut ist wie zu Schwarz
  return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) ? '#ffffff' : '#111827'
}

/** Eigene Wahl des Benutzers ('' = Standard der Administration). */
export function eigenerModus() {
  const m = localStorage.getItem('docshade-design-eigen') || ''
  return MODI.includes(m) ? m : ''
}

export function setzeEigenenModus(modus) {
  if (MODI.includes(modus)) localStorage.setItem('docshade-design-eigen', modus)
  else localStorage.removeItem('docshade-design-eigen')
  return wendeDesignAn(gespeichertesDesign())
}

/** Wendet das Design an. `modus` ist der Standard der Administration; eine eigene Wahl des Benutzers hat Vorrang. */
export function wendeDesignAn({ modus, primaer } = {}) {
  const d = {
    modus: MODI.includes(modus) ? modus : STANDARD.modus,
    primaer: /^#[0-9a-f]{6}$/i.test(primaer || '') ? primaer : STANDARD.primaer
  }
  const html = document.documentElement
  MODI.forEach((m) => html.classList.remove(m))
  html.classList.add(eigenerModus() || d.modus)
  html.style.setProperty('--akzent', d.primaer)
  html.style.setProperty('--akzent-text', textFarbe(d.primaer))
  localStorage.setItem('docshade-design', JSON.stringify(d))
  return { ...d, aktiv: eigenerModus() || d.modus }
}

export function gespeichertesDesign() {
  try { return { ...STANDARD, ...JSON.parse(localStorage.getItem('docshade-design') || '{}') } } catch { return { ...STANDARD } }
}

/** Lädt das Design vom Server (ohne Anmeldung abrufbar) und wendet es an. */
export async function ladeDesign() {
  wendeDesignAn(gespeichertesDesign())
  try {
    const r = await fetch('/api/design')
    if (r.ok) {
      const d = await r.json()
      return wendeDesignAn({ modus: d.theme_modus, primaer: d.theme_primary_color })
    }
  } catch {}
  return gespeichertesDesign()
}
