// In die Zwischenablage kopieren. Die App läuft meist über http im LAN; dort gibt es navigator.clipboard nicht,
// daher Rückfall auf ein unsichtbares Textfeld + execCommand('copy').
export async function kopiere(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {}
  }
  const feld = document.createElement('textarea')
  feld.value = text
  feld.setAttribute('readonly', '')
  feld.style.position = 'fixed'
  feld.style.top = '-1000px'
  document.body.appendChild(feld)
  feld.select()
  feld.setSelectionRange(0, text.length)
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {}
  document.body.removeChild(feld)
  return ok
}

export const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` })
