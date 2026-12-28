const { session, home } = document.currentScript.dataset
let submitting = false

// Recheck the page's session when another tab signs out or changes accounts.
async function checkSession() {
  if (document.hidden || submitting) return
  try {
    const response = await fetch('/session', { cache: 'no-store' })
    if (response.ok && await response.text() !== session && !submitting) location.replace(home)
  } catch {
    // Retry on the next check if the network is unavailable.
  }
}

document.addEventListener('visibilitychange', checkSession)
document.addEventListener('submit', () => { submitting = true })
window.addEventListener('pageshow', () => {
  submitting = false
  checkSession()
})
setInterval(checkSession, 5000)
