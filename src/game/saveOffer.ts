import type { SaveData } from './save';

/** What to ask a lobby player about the guest save left in this browser. */
export type SaveOffer =
  | { readonly kind: 'none' }
  | { readonly kind: 'upload'; readonly local: SaveData }
  | { readonly kind: 'conflict'; readonly local: SaveData; readonly remote: SaveData };

const NONE: SaveOffer = { kind: 'none' };

/**
 * `settledAt` is the `savedAt` of the local save the player already answered for.
 * A local save the account already holds needs no question.
 */
export function saveOffer(local: SaveData | null, remote: SaveData | null, settledAt: number | null): SaveOffer {
  if (!local || local.savedAt === settledAt) return NONE;
  if (!remote) return { kind: 'upload', local };
  if (remote.savedAt === local.savedAt) return NONE;
  return { kind: 'conflict', local, remote };
}
