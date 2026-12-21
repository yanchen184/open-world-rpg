import { describe, expect, it } from 'vitest';
import { consumeTicketId, GAME_ID, verifyTicket, type PublicJwk } from '../worker/ticket';

const ISSUER = 'https://game.yanchen.app';
const NOW = 1_800_000_000;

function b64url(bytes: Uint8Array | string): string {
  const raw = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  return btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function issuer(): Promise<{ sign: (claims: Record<string, unknown>) => Promise<string>; keys: () => Promise<readonly PublicJwk[]> }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' } as PublicJwk;
  return {
    keys: async () => [jwk],
    sign: async (claims) => {
      const signed = `${b64url(JSON.stringify({ alg: 'ES256', kid: 'k1', typ: 'JWT' }))}.${b64url(JSON.stringify(claims))}`;
      const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new TextEncoder().encode(signed));
      return `${signed}.${b64url(new Uint8Array(sig))}`;
    },
  };
}

const claims = (aud: string, extra: Record<string, unknown> = {}) => ({ iss: ISSUER, aud, sub: 'acc-1', name: '旅人A', jti: 'j1', iat: NOW, exp: NOW + 60, ...extra });
const opts = (keys: () => Promise<readonly PublicJwk[]>) => ({ issuer: ISSUER, audience: GAME_ID, keys, nowSeconds: () => NOW });

describe('lobby ticket', () => {
  it('accepts a ticket issued for this game', async () => {
    const lobby = await issuer();
    const account = await verifyTicket(await lobby.sign(claims(GAME_ID)), opts(lobby.keys));
    expect(account).toEqual({ id: 'acc-1', name: '旅人A', jti: 'j1', exp: NOW + 60 });
  });

  it('rejects a ticket issued for another game', async () => {
    const lobby = await issuer();
    await expect(verifyTicket(await lobby.sign(claims('squash-online')), opts(lobby.keys))).rejects.toThrow('票證不是給這款遊戲的');
  });

  it('rejects an expired ticket', async () => {
    const lobby = await issuer();
    await expect(verifyTicket(await lobby.sign(claims(GAME_ID, { exp: NOW - 600 })), opts(lobby.keys))).rejects.toThrow('票證已過期');
  });

  it('rejects a ticket signed by another key', async () => {
    const lobby = await issuer();
    const forger = await issuer();
    await expect(verifyTicket(await forger.sign(claims(GAME_ID)), opts(lobby.keys))).rejects.toThrow('票證簽章無效');
  });

  it('rejects a ticket from another issuer', async () => {
    const lobby = await issuer();
    await expect(verifyTicket(await lobby.sign(claims(GAME_ID, { iss: 'https://evil.example' })), opts(lobby.keys))).rejects.toThrow('票證簽發者不符');
  });

  it('rejects malformed input', async () => {
    const lobby = await issuer();
    await expect(verifyTicket('not-a-ticket', opts(lobby.keys))).rejects.toThrow('票證格式錯誤');
    await expect(verifyTicket(42, opts(lobby.keys))).rejects.toThrow('票證格式錯誤');
  });
});

describe('consumeTicketId', () => {
  it('lets a ticket id through once', () => {
    const first = consumeTicketId({}, 'j1', NOW + 60, NOW);
    expect(first).toEqual({ j1: NOW + 60 });
    expect(consumeTicketId(first!, 'j1', NOW + 60, NOW)).toBeNull();
  });

  it('drops expired entries without mutating the input', () => {
    const used = Object.freeze({ old: NOW - 3600, live: NOW + 30 });
    expect(consumeTicketId(used, 'j2', NOW + 60, NOW)).toEqual({ live: NOW + 30, j2: NOW + 60 });
    expect(used).toEqual({ old: NOW - 3600, live: NOW + 30 });
  });
});
