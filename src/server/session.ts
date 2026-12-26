import { randomId } from './crypto'
import type { ApiEnv } from './guards'
import {
  cookieSameSite,
  cookieSecure,
  readBearerToken,
  readCookie,
  SESSION_COOKIE,
  SESSION_TTL_SEC,
  sessionCookie,
  sessionSecret,
  signSessionId,
  verifySessionToken,
} from './http'
import type { AppStore, UserRecord } from './store'

export function readSessionToken(request: Request): string | null {
  return readCookie(request.headers.get('cookie'), SESSION_COOKIE) ?? readBearerToken(request)
}

export async function readUser(request: Request, env: ApiEnv, store: AppStore, now: number): Promise<UserRecord | null> {
  const secret = sessionSecret(env)
  if (!secret) return null
  const token = readSessionToken(request)
  if (!token) return null
  const id = await verifySessionToken(token, secret)
  if (!id) return null
  const session = await store.findSession(id)
  if (!session) return null
  if (Date.parse(session.expiresAt) <= now) {
    await store.deleteSession(id)
    return null
  }
  return store.findUserById(session.userId)
}

export async function issueSession(
  userId: string,
  request: Request,
  env: ApiEnv,
  store: AppStore,
  now: number,
): Promise<{ cookie: string; token: string } | null> {
  const secret = sessionSecret(env)
  if (!secret) return null
  const id = randomId('ses')
  const createdAt = new Date(now).toISOString()
  await store.createSession({
    id,
    userId,
    createdAt,
    expiresAt: new Date(now + SESSION_TTL_SEC * 1000).toISOString(),
  })
  const token = await signSessionId(id, secret)
  return {
    cookie: sessionCookie(token, cookieSecure(request, env), SESSION_TTL_SEC, cookieSameSite(request)),
    token,
  }
}

const SLIDE_WITHIN_MS = 7 * 24 * 60 * 60 * 1000

export async function slideSession(request: Request, env: ApiEnv, store: AppStore, now: number): Promise<string | null> {
  const secret = sessionSecret(env)
  if (!secret) return null
  const token = readSessionToken(request)
  if (!token) return null
  const id = await verifySessionToken(token, secret)
  if (!id) return null
  const session = await store.findSession(id)
  if (!session) return null
  const remaining = Date.parse(session.expiresAt) - now
  if (remaining <= 0 || remaining > SLIDE_WITHIN_MS) return null
  await store.touchSession(id, new Date(now + SESSION_TTL_SEC * 1000).toISOString())
  return sessionCookie(token, cookieSecure(request, env), SESSION_TTL_SEC, cookieSameSite(request))
}
