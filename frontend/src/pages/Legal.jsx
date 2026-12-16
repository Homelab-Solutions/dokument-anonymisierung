import React from 'react'
import { Link } from 'react-router-dom'

export default function Legal({ page }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <Link to="/login" className="text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-2">
            ← Zurück zur Anmeldung
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-12">
        {page === 'datenschutz' ? (
          <>
            <h1 className="text-4xl font-bold text-gray-900 mb-8">Datenschutzerklärung</h1>

            <article className="prose prose-lg max-w-none text-gray-700 space-y-6">
              <section>
                <h2 className="text-2xl font-bold text-gray-900">1. Verantwortlicher</h2>
                <p>DocShade - Sichere Dokumentenanonymisierung</p>
                <p>Kontakt: info@docshade.de</p>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">2. Umfang der Datenverarbeitung</h2>
                <p>Wir verarbeiten folgende Kategorien personenbezogener Daten:</p>
                <ul className="list-disc ml-6 space-y-2">
                  <li><strong>Nutzerkonto:</strong> Name, E-Mail-Adresse, Passwort (gehashed)</li>
                  <li><strong>KI-Anfragen:</strong> Anonymisierte Dokumentinhalte, Prompts</li>
                  <li><strong>Technische Daten:</strong> IP-Adresse, Zugriffszeitpunkte, Browser-Informationen</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">3. Rechtsgrundlagen</h2>
                <p>Die Verarbeitung erfolgt auf Grundlage von:</p>
                <ul className="list-disc ml-6 space-y-2">
                  <li>Art. 6 Abs. 1 a) DSGVO (Einwilligung)</li>
                  <li>Art. 6 Abs. 1 b) DSGVO (Vertragserfüllung)</li>
                  <li>Art. 6 Abs. 1 f) DSGVO (berechtigte Interessen)</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">4. Speicherdauer</h2>
                <ul className="list-disc ml-6 space-y-2">
                  <li>Hochgeladene Originalzusammendokumente: sofort nach Verarbeitung gelöscht</li>
                  <li>Anonymisierte Daten: max. 90 Tage, dann automatisch archiviert</li>
                  <li>Benutzerkonto-Daten: bis Kontolöschung</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">5. Benutzerrechte</h2>
                <p>Sie haben das Recht auf:</p>
                <ul className="list-disc ml-6 space-y-2">
                  <li>Auskunft über ihre Daten (Art. 15 DSGVO)</li>
                  <li>Berichtigung unrichtiger Daten (Art. 16 DSGVO)</li>
                  <li>Löschung ihrer Daten (Art. 17 DSGVO) - "Recht auf Vergessenwerden"</li>
                  <li>Einschränkung der Verarbeitung (Art. 18 DSGVO)</li>
                  <li>Datenportabilität (Art. 20 DSGVO)</li>
                  <li>Widerspruch gegen Verarbeitung (Art. 21 DSGVO)</li>
                </ul>
                <p className="mt-4">Zur Ausübung dieser Rechte kontaktieren Sie bitte: info@docshade.de</p>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">6. Sicherheit</h2>
                <ul className="list-disc ml-6 space-y-2">
                  <li>HTTPS-Verschlüsselung für alle Datenübertragungen</li>
                  <li>Passwörter werden mit bcrypt gehashed</li>
                  <li>API-Schlüssel werden verschlüsselt gespeichert</li>
                  <li>Regelmäßige Sicherheitsupdates und Patches</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">7. Kontakt zum Datenschutzbeauftragten</h2>
                <p>Datenschutzbeauftragte: datenschutz@docshade.de</p>
              </section>
            </article>
          </>
        ) : (
          <>
            <h1 className="text-4xl font-bold text-gray-900 mb-8">Impressum</h1>

            <article className="prose prose-lg max-w-none text-gray-700 space-y-6">
              <section>
                <h2 className="text-2xl font-bold text-gray-900">Verantwortlich für den Inhalt</h2>
                <p>
                  <strong>DocShade - Sichere Dokumentenanonymisierung</strong><br />
                  Musterstraße 123<br />
                  12345 Musterhausen<br />
                  Deutschland
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">Kontaktdaten</h2>
                <p>
                  <strong>E-Mail:</strong> info@docshade.de<br />
                  <strong>Telefon:</strong> +49 (0) 123 456789<br />
                  <strong>Website:</strong> www.docshade.de
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">Geschäftsführer</h2>
                <p>Max Mustermann</p>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">Registrierung</h2>
                <p>
                  Handelsregister: HRB 123456<br />
                  Amtsgericht: Musterstadt<br />
                  Umsatzsteuer-ID: DE123456789
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">Haftungsausschluss</h2>
                <p>
                  Der Inhalt dieser Website wird mit größter Sorgfalt erstellt. Wir können aber keine Haftung für die Vollständigkeit, Richtigkeit und Genauigkeit der Inhalte übernehmen. Die Nutzung unserer Website erfolgt auf eigenes Risiko. Für Schäden, die durch die Nutzung dieser Website entstehen, haften wir nicht (ausgenommen bei Vorsatz und grober Fahrlässigkeit).
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">Externe Links</h2>
                <p>
                  Diese Website enthält Links zu externen Websites Dritter. Wir sind nicht verantwortlich für den Inhalt solcher externen Websites. Für die Inhalte der verlinkten Seiten sind ausschließlich deren Betreiber verantwortlich.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-gray-900">Urheberrecht</h2>
                <p>
                  Die Inhalte dieser Website sind urheberrechtlich geschützt. Jede Vervielfältigung, Bearbeitung, Verbreitung und jede Art der Verwertung außerhalb der Grenzen des Urheberrechtes bedürfen der schriftlichen Zustimmung des Autors oder Erstellers.
                </p>
              </section>
            </article>
          </>
        )}

        <div className="mt-12 pt-6 border-t border-gray-200">
          <div className="flex gap-4">
            <Link to="/datenschutz" className="text-blue-600 hover:text-blue-700 font-semibold">
              Datenschutzerklärung
            </Link>
            <span className="text-gray-400">•</span>
            <Link to="/impressum" className="text-blue-600 hover:text-blue-700 font-semibold">
              Impressum
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
