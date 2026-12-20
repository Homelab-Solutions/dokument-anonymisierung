/* Design (Hell / Dunkel / Blaugrau / Sand / Automatisch + Primärfarbe). Gilt für alle Benutzer; gespeichert in den Admin-Einstellungen,
 * im Browser zwischengespeichert, damit beim Laden nichts flackert. */
export const MODI = ['light', 'dark', 'blueGray', 'sand', 'auto']
// Tatsächliche CSS-Klassen ('auto' folgt der Einstellung des Geräts: Hell oder Dunkel)
const KLASSEN = ['light', 'dark', 'blueGray', 'sand']
const dunkelBevorzugt = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
const aufloesen = (m) => (m === 'auto' ? (dunkelBevorzugt() ? 'dark' : 'light') : m)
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
  const aktiv = aufloesen(eigenerModus() || d.modus)
  KLASSEN.forEach((m) => html.classList.remove(m))
  html.classList.add(aktiv)
  html.style.setProperty('--akzent', d.primaer)
  html.style.setProperty('--akzent-text', textFarbe(d.primaer))
  localStorage.setItem('docshade-design', JSON.stringify(d))
  return { ...d, aktiv }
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

/** Ruft `fn` auf, wenn das Gerät zwischen Hell und Dunkel wechselt (nur relevant für „Automatisch“). */
export function beobachteGeraet(fn) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const h = () => fn(wendeDesignAn(gespeichertesDesign()))
  mq.addEventListener?.('change', h)
  return () => mq.removeEventListener?.('change', h)
}
