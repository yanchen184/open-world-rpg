import type { TicketLedger } from './ledger';

export interface Env {
  readonly ASSETS: Fetcher;
  readonly LEDGER: DurableObjectNamespace<TicketLedger>;
  /** Lobby that issues tickets, e.g. https://game.yanchen.app. */
  readonly LOBBY_ORIGIN: string;
}
