import { adminApi, isUnauthorized } from './api'
import type { AdminSession } from './api'

const SESSION_KEY = 'product-knowledge.admin-session'
export const ADMIN_ACTIVE_CHAT = 'product-knowledge.admin-active-chat'
export const ADMIN_EXPIRED_NOTICE = 'Sesi admin berakhir. Masuk kembali untuk melanjutkan.'

export function readAdminSession(): { session: AdminSession | null; expired: boolean } {
  const stored = sessionStorage.getItem(SESSION_KEY)
  if (!stored) return { session: null, expired: false }
  try {
    const session = JSON.parse(stored) as AdminSession | null
    if (session?.role === 'admin' && session.token_type === 'bearer' && typeof session.access_token === 'string'
      && session.access_token && Date.parse(session.expires_at) > Date.now()) return { session, expired: false }
  } catch {
    // A stale session is cleared below.
  }
  clearAdminSession()
  return { session: null, expired: true }
}

export function saveAdminSession(session: AdminSession) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearAdminSession() {
  sessionStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(ADMIN_ACTIVE_CHAT)
}

export async function revokeAdminSession(token: string, signal: AbortSignal) {
  try {
    await adminApi.logout(token, signal)
  } catch (cause) {
    if (!isUnauthorized(cause)) throw cause
  }
  clearAdminSession()
}
