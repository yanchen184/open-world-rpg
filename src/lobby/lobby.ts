/** Login through the game.yanchen.app lobby SDK. The SDK is loaded from the lobby origin the Worker reports. */

export interface LobbyConfig {
  readonly lobbyOrigin: string;
  readonly gameId: string;
}

export interface LobbyUser {
  readonly id: string;
  readonly name: string;
}

interface LobbySdk {
  session(): Promise<{ user: { id: string; name: string } | null }>;
  ticket(gameId: string): Promise<{ ticket: string }>;
  loginUrl(returnTo?: string): string;
  logout(): Promise<unknown>;
}

const isConfig = (x: unknown): x is LobbyConfig => {
  if (typeof x !== 'object' || x === null) return false;
  const c = x as Record<string, unknown>;
  return typeof c.lobbyOrigin === 'string' && typeof c.gameId === 'string';
};

/** A lobby account verified by this game's server, with its save-session token. */
export interface VerifiedUser extends LobbyUser {
  readonly token: string;
}

const isUser = (x: unknown): x is LobbyUser => {
  if (typeof x !== 'object' || x === null) return false;
  const u = x as Record<string, unknown>;
  return typeof u.id === 'string' && typeof u.name === 'string';
};

const isVerified = (x: unknown): x is VerifiedUser => isUser(x) && typeof (x as { token?: unknown }).token === 'string';

export class Lobby {
  private constructor(
    readonly config: LobbyConfig,
    private readonly sdk: LobbySdk,
  ) {}

  static async connect(): Promise<Lobby> {
    const res = await fetch('/api/config', { cache: 'no-store' });
    if (!res.ok) throw new Error('連不上遊戲伺服器');
    const config: unknown = await res.json();
    if (!isConfig(config)) throw new Error('伺服器設定格式錯誤');
    const origin = new URL(config.lobbyOrigin).origin;
    const sdk = (await import(/* @vite-ignore */ `${origin}/sdk/yc-game-auth.js`)) as LobbySdk;
    return new Lobby(config, sdk);
  }

  /** The lobby account the browser is signed into, or null. */
  async user(): Promise<LobbyUser | null> {
    const { user } = await this.sdk.session();
    return user ? { id: user.id, name: user.name } : null;
  }

  /** Redeems a one-time ticket with this game's server; returns the verified account. */
  async signIn(): Promise<VerifiedUser> {
    const { ticket } = await this.sdk.ticket(this.config.gameId);
    if (typeof ticket !== 'string' || ticket.length === 0) throw new Error('取不到登入票證');
    const res = await fetch('/api/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ticket }),
    });
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok || !isVerified(body)) {
      const error = typeof body === 'object' && body !== null ? (body as { error?: unknown }).error : null;
      throw new Error(typeof error === 'string' ? error : '登入驗證失敗');
    }
    return body;
  }

  loginUrl(returnTo: string): string {
    return this.sdk.loginUrl(returnTo);
  }

  async logout(): Promise<void> {
    await this.sdk.logout();
  }
}
