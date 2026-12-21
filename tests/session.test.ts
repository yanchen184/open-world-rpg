import { describe, expect, it } from 'vitest';
import { addSession, digest, isLiveSession, MAX_SESSIONS, newSecret, parseBearer, SESSION_TTL_MS } from '../worker/session';

const NOW = 1_800_000_000_000;

describe('save session token', () => {
  it('parses a bearer token made of account id and secret', () => {
    const secret = newSecret();
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(parseBearer(`Bearer acc-1.${secret}`)).toEqual({ accountId: 'acc-1', secret });
  });

  it('rejects missing or malformed headers', () => {
    const secret = newSecret();
    expect(parseBearer(null)).toBeNull();
    expect(parseBearer(secret)).toBeNull();
    expect(parseBearer(`Bearer ${secret}`)).toBeNull();
    expect(parseBearer(`Bearer acc/1.${secret}`)).toBeNull();
    expect(parseBearer(`Bearer acc-1.${secret}x`)).toBeNull();
    expect(parseBearer(`Basic acc-1.${secret}`)).toBeNull();
  });

  it('digests are stable and differ per secret', async () => {
    const a = newSecret();
    expect(await digest(a)).toBe(await digest(a));
    expect(await digest(a)).not.toBe(await digest(newSecret()));
  });

  it('a new session is live until it expires', () => {
    const s = addSession({}, 'k1', NOW);
    expect(isLiveSession(s, 'k1', NOW + 1000)).toBe(true);
    expect(isLiveSession(s, 'k1', NOW + SESSION_TTL_MS + 1)).toBe(false);
    expect(isLiveSession(s, 'other', NOW)).toBe(false);
    expect(isLiveSession(s, 'constructor', NOW)).toBe(false);
  });

  it('drops expired sessions and keeps only the newest ones', () => {
    let s: Record<string, number> = { old: NOW - 1 };
    for (let i = 0; i < MAX_SESSIONS + 3; i++) s = addSession(s, `k${i}`, NOW + i);
    expect(Object.keys(s)).toHaveLength(MAX_SESSIONS);
    expect(s.old).toBeUndefined();
    expect(isLiveSession(s, `k${MAX_SESSIONS + 2}`, NOW + 100)).toBe(true);
    expect(isLiveSession(s, 'k0', NOW + 100)).toBe(false);
  });
});
