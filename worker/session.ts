/** Save-session tokens: `<lobby account id>.<secret>`. The account's ledger keeps only SHA-256 digests of live secrets. */

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_SESSIONS = 8;

const TOKEN_PATTERN = /^([A-Za-z0-9-]{1,64})\.([A-Za-z0-9_-]{43})$/;

export interface ParsedToken {
  readonly accountId: string;
  readonly secret: string;
}

/** Splits an `Authorization: Bearer <token>` header; null when absent or malformed. */
export function parseBearer(header: string | null): ParsedToken | null {
  const match = /^Bearer (\S+)$/.exec(header ?? '');
  const parts = match ? TOKEN_PATTERN.exec(match[1] ?? '') : null;
  return parts ? { accountId: parts[1] ?? '', secret: parts[2] ?? '' } : null;
}

export function newSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function digest(secret: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Adds a session digest, dropping expired ones and keeping only the newest MAX_SESSIONS. */
export function addSession(sessions: Readonly<Record<string, number>>, key: string, nowMs: number): Record<string, number> {
  const live = Object.entries(sessions).filter(([, exp]) => exp > nowMs).sort((a, b) => b[1] - a[1]);
  return Object.fromEntries([[key, nowMs + SESSION_TTL_MS], ...live.slice(0, MAX_SESSIONS - 1)]);
}

export function isLiveSession(sessions: Readonly<Record<string, number>>, key: string, nowMs: number): boolean {
  return Object.hasOwn(sessions, key) && (sessions[key] ?? 0) > nowMs;
}
