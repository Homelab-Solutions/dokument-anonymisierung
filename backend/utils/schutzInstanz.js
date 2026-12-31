// Schutz gegen Suchläufe, Rateversuche und Massen-Registrierung (utils/schutz.js, Schutzstandard AppFactory).
// Interne Adressen (LAN, Docker, Tailscale) werden nie gesperrt. Entsperren: Adresse in entsperren.txt schreiben oder neu starten.
const path = require('path')
const { erzeugeSchutz, nichtGefunden } = require('./schutz')

// Seiten der Oberfläche (frontend/src/App.jsx). Alles andere gibt es nicht.
const SEITEN = new Set(['/', '/login', '/passwort-zuruecksetzen', '/register', '/email-bestaetigen', '/konto-sperren', '/zugang', '/dashboard', '/settings', '/admin', '/impressum', '/datenschutz'])
const istSeite = (pfad) => SEITEN.has(pfad.length > 1 ? pfad.replace(/\/+$/, '') : pfad)

function baueSchutz(app, { melde = meldeAdmins, ...optionen } = {}) {
  app.locals.registrierungMax = 10
  const schutz = erzeugeSchutz({
    hinterProxy: process.env.HINTER_PROXY !== '0',
    registrierungenJeStunde: () => app.locals.registrierungMax,
    entsperrDatei: path.join(process.env.DATA_DIR || path.join(__dirname, '../../data'), 'entsperren.txt'),
    melde,
    ...optionen
  })
  app.locals.schutz = schutz
  return schutz
}

// Sammelmeldung (höchstens eine je Stunde) ins Protokoll und per E-Mail an die Administratoren
async function meldeAdmins(eintraege) {
  const text = eintraege.map((e) => `${e.adresse}: ${e.grund}${e.bis ? ` (gesperrt bis ${e.bis})` : ''}`).join('\n')
  console.log('[schutz]\n' + text)
  await require('./sicherheit').mailAnAdmins('DocShade – Schutzmeldung', text)
}

module.exports = { baueSchutz, meldeAdmins, istSeite, nichtGefunden }
