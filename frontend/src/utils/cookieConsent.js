// Cookie Consent Utilities

export function getCookiePreferences() {
  try {
    const prefs = localStorage.getItem('cookiePreferences');
    return prefs ? JSON.parse(prefs) : {};
  } catch {
    return {};
  }
}

export function hasCookieConsent(category) {
  const prefs = getCookiePreferences();
  return prefs[category] === true;
}

export function hasAIConsent() {
  return hasCookieConsent('ai_features');
}

export function requireAIConsent() {
  if (!hasAIConsent()) {
    return {
      allowed: false,
      message: 'KI-Funktionen erfordern Ihre Zustimmung. Bitte aktivieren Sie "KI & Datenverarbeitung" in den Cookie-Einstellungen.'
    };
  }
  return { allowed: true };
}

export function onCookiePreferencesChanged(callback) {
  window.addEventListener('cookiePreferencesChanged', (event) => {
    callback(event.detail);
  });
}
