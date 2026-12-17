import React, { useState } from 'react'

/** Passwortfeld mit eingebettetem Auge-Symbol: Klick zeigt das Passwort, erneuter Klick verbirgt es (Standard: verborgen). */
export default function PasswortFeld({ className = 'input-field', ...rest }) {
  const [sichtbar, setSichtbar] = useState(false)
  return (
    <div className="relative">
      <input {...rest} type={sichtbar ? 'text' : 'password'} className={`${className} pr-11`} />
      <button
        type="button"
        onClick={() => setSichtbar(!sichtbar)}
        aria-label={sichtbar ? 'Passwort verbergen' : 'Passwort anzeigen'}
        aria-pressed={sichtbar}
        title={sichtbar ? 'Passwort verbergen' : 'Passwort anzeigen'}
        disabled={rest.disabled}
        className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-r-lg"
      >
        {sichtbar ? (
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
            <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
        ) : (
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  )
}
