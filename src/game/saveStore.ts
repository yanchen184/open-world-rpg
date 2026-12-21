import { parseSave, type SaveData } from './save';
import { storage } from '../platform';

/** Where saves go: lobby players save on the server, guests in this browser's localStorage. */

const LOCAL_KEY = 'owr.save';
const SESSION_KEY = 'owr.session';
const SETTLED_KEY = 'owr.save.settled';

export interface SaveSession {
  readonly accountId: string;
  readonly token: string;
}

export class SessionExpired extends Error {
  override name = 'SessionExpired';
}

export function saveLocal(s: SaveData): boolean {
  try {
    storage().setItem(LOCAL_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function loadLocal(): SaveData | null {
  try {
    const text = storage().getItem(LOCAL_KEY);
    return text ? parseSave(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

/** `savedAt` of the local save the player already chose to upload or keep apart from the account. */
export function settledLocal(): number | null {
  try {
    const n = Number(localStorage.getItem(SETTLED_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function settleLocal(savedAt: number): void {
  try {
    localStorage.setItem(SETTLED_KEY, String(savedAt));
  } catch { /* storage may be blocked; the question then comes back next visit */ }
}

/** The stored save session, only if it belongs to `accountId`. */
export function storedSession(accountId: string): SaveSession | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
    if (typeof raw !== 'object' || raw === null) return null;
    const r = raw as Record<string, unknown>;
    return r.accountId === accountId && typeof r.token === 'string' ? { accountId, token: r.token } : null;
  } catch {
    return null;
  }
}

export function storeSession(session: SaveSession | null): void {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch { /* storage may be blocked; the session then lasts until reload */ }
}

async function call(session: SaveSession, init: RequestInit): Promise<SaveData | null> {
  const res = await fetch('/api/save', {
    ...init,
    cache: 'no-store',
    headers: { ...init.headers, authorization: `Bearer ${session.token}` },
  });
  const body: unknown = await res.json().catch(() => null);
  const error = typeof body === 'object' && body !== null ? (body as { error?: unknown }).error : null;
  if (res.status === 401) throw new SessionExpired(typeof error === 'string' ? error : '登入已過期');
  if (!res.ok) throw new Error(typeof error === 'string' ? error : `伺服器錯誤 ${res.status}`);
  const save = typeof body === 'object' && body !== null ? (body as { save?: unknown }).save : null;
  return save === null || save === undefined ? null : parseSave(save);
}

export function loadRemote(session: SaveSession): Promise<SaveData | null> {
  return call(session, { method: 'GET' });
}

export async function saveRemote(session: SaveSession, data: SaveData): Promise<void> {
  await call(session, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
}
