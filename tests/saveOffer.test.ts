import { describe, expect, it } from 'vitest';
import type { SaveData } from '../src/game/save';
import { saveOffer } from '../src/game/saveOffer';

const save = (savedAt: number, level = 3): SaveData => ({
  v: 1, seed: 7, layout: 2, hero: 'baobo', level, xp: 0, gold: 0, potions: 0,
  equipment: { weapon: null, charm: null },
  bag: [], defeated: [], savedAt,
});

describe('guest save offer after lobby login', () => {
  it('asks to upload when only this browser has a save', () => {
    const local = save(100);
    expect(saveOffer(local, null, null)).toEqual({ kind: 'upload', local });
  });

  it('lets the player choose when both have different saves, never picking one itself', () => {
    const local = save(100, 5);
    const remote = save(200, 2);
    expect(saveOffer(local, remote, null)).toEqual({ kind: 'conflict', local, remote });
  });

  it('asks nothing without a local save, for the save the account already holds, or once answered', () => {
    expect(saveOffer(null, save(200), null).kind).toBe('none');
    expect(saveOffer(save(200), save(200), null).kind).toBe('none');
    expect(saveOffer(save(100), null, 100).kind).toBe('none');
    expect(saveOffer(save(100), save(200), 100).kind).toBe('none');
  });

  it('asks again for a newer guest save after an earlier answer', () => {
    expect(saveOffer(save(300), save(200), 100).kind).toBe('conflict');
  });
});
