// A random id persisted in localStorage so "one vote per device" can be
// enforced both client-side (hide the form once we see it) and server-side
// (a unique constraint on (tournament_id, device_id) in the predictions
// table). This is not a hard security boundary — clearing localStorage or
// using a different browser/incognito window resets it — but it stops
// casual repeat-voting without requiring guests to sign in.
const KEY = 'skf_device_id'

export function getDeviceId() {
  try {
    let id = localStorage.getItem(KEY)
    if (!id) {
      id = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
      localStorage.setItem(KEY, id)
    }
    return id
  } catch {
    // localStorage unavailable (private browsing, disabled storage, etc.) —
    // fall back to an id that's stable for this tab's lifetime so voting
    // still works, though the one-vote guarantee only lasts the session.
    if (!getDeviceId._fallback) {
      getDeviceId._fallback = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
    }
    return getDeviceId._fallback
  }
}