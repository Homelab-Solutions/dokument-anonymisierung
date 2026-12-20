#!/usr/bin/env node
/* Sicherung der Datenbank auf der Kommandozeile.
 *   node scripts/sicherung.js erstellen
 *   node scripts/sicherung.js liste
 *   node scripts/sicherung.js wiederherstellen <dateiname> --ja
 * Im Container: docker exec <container> node scripts/sicherung.js erstellen
 * Ablage: <DATA_DIR>/sicherungen/ (Modus 600). Den Datenordner (mit jwt_secret) zusammen sichern. */
const path = require('path')
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') })
const s = require('../utils/sicherung')

async function main() {
  const [befehl, name, ...rest] = process.argv.slice(2)
  if (befehl === 'erstellen') {
    const r = await s.erstelle()
    console.log(`Sicherung erstellt: ${r.datei}`)
    for (const [t, n] of Object.entries(r.tabellen)) console.log(`  ${t}: ${n}`)
  } else if (befehl === 'liste') {
    const l = s.liste()
    if (!l.length) console.log(`Keine Sicherungen in ${s.ordner()}`)
    for (const e of l) console.log(`${e.name}  ${(e.groesse / 1024).toFixed(1)} KB  ${e.zeit}`)
  } else if (befehl === 'wiederherstellen') {
    if (!name || !rest.includes('--ja')) {
      console.error('Aufruf: node scripts/sicherung.js wiederherstellen <dateiname> --ja\nErsetzt ALLE Daten der Datenbank durch die Sicherung (vorher wird der jetzige Stand gesichert).')
      process.exit(2)
    }
    const r = await s.stelleWiederHer(name)
    console.log(`Wiederhergestellt. Vorheriger Stand gesichert als ${r.vorher}`)
    for (const [t, n] of Object.entries(r.tabellen)) console.log(`  ${t}: ${n}`)
    if (r.uebersprungen.length) console.log(`Übersprungen (Tabelle fehlt): ${r.uebersprungen.join(', ')}`)
    if (r.andererSchluessel) console.log('HINWEIS: Die Sicherung stammt von einem anderen JWT_SECRET. Ersetzungslisten und SMTP-Passwort sind erst mit dem alten Schlüssel (Datei jwt_secret) wieder lesbar; Anmeldungen müssen neu erfolgen.')
    console.log('Bitte den Container neu starten.')
  } else {
    console.log('Befehle: erstellen | liste | wiederherstellen <dateiname> --ja')
    process.exit(befehl ? 2 : 0)
  }
}

main().then(() => process.exit(0), (err) => { console.error(`Fehler: ${err.message}`); process.exit(1) })
