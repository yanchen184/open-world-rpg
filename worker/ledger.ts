import { DurableObject } from 'cloudflare:workers';
import type { SaveData } from '../src/game/save';
import { addSession, digest, isLiveSession, newSecret } from './session';
import { consumeTicketId } from './ticket';

const USED_KEY = 'used';
const SESSIONS_KEY = 'sessions';
const SAVE_KEY = 'save';

/** One per lobby account: spent ticket ids, live save sessions, and the account's save. */
export class TicketLedger extends DurableObject {
  async consume(jti: string, exp: number): Promise<boolean> {
    const used = (await this.ctx.storage.get<Record<string, number>>(USED_KEY)) ?? {};
    const next = consumeTicketId(used, jti, exp, Math.floor(Date.now() / 1000));
    if (!next) return false;
    await this.ctx.storage.put(USED_KEY, next);
    return true;
  }

  /** Starts a save session and returns its secret. */
  async openSession(): Promise<string> {
    const secret = newSecret();
    const sessions = (await this.ctx.storage.get<Record<string, number>>(SESSIONS_KEY)) ?? {};
    await this.ctx.storage.put(SESSIONS_KEY, addSession(sessions, await digest(secret), Date.now()));
    return secret;
  }

  private async authorized(secret: string): Promise<boolean> {
    const sessions = (await this.ctx.storage.get<Record<string, number>>(SESSIONS_KEY)) ?? {};
    return isLiveSession(sessions, await digest(secret), Date.now());
  }

  /** undefined when the session is not valid; null when there is no save yet. */
  async readSave(secret: string): Promise<SaveData | null | undefined> {
    if (!(await this.authorized(secret))) return undefined;
    return (await this.ctx.storage.get<SaveData>(SAVE_KEY)) ?? null;
  }

  async writeSave(secret: string, save: SaveData): Promise<boolean> {
    if (!(await this.authorized(secret))) return false;
    await this.ctx.storage.put(SAVE_KEY, save);
    return true;
  }
}
