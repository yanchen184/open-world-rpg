/**
 * Host platform. The web build (game.yanchen.app) uses localStorage and has no ads;
 * the CrazyGames build goes through window.CGBridge (crazygames/shared/cg-bridge.js).
 */

export type Lang = 'zh' | 'en';
export type DeviceType = 'desktop' | 'mobile' | 'tablet';

export interface AdHooks {
  readonly onPause?: () => void;
  readonly onResume?: () => void;
}

interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface CGBridgeApi {
  init(): Promise<unknown>;
  readonly available: boolean;
  readonly lang: Lang;
  readonly isMuted: boolean;
  readonly adActive: boolean;
  readonly deviceType: DeviceType;
  onMuteChange(fn: (muted: boolean) => void): void;
  loadingStart(): void;
  loadingStop(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  happytime(): void;
  midgame(hooks?: AdHooks): Promise<boolean>;
  rewarded(hooks?: AdHooks): Promise<boolean>;
  readonly storage: KeyValueStore;
}

declare global {
  interface Window {
    CGBridge?: CGBridgeApi;
  }
}

export const IS_CRAZYGAMES = __CRAZYGAMES__;

const bridge = (): CGBridgeApi | null => (IS_CRAZYGAMES ? window.CGBridge ?? null : null);

const webStorage: KeyValueStore = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
};

/** Save data, settings and progress go here: CrazyGames Data module in the CG build, localStorage on the web. */
export function storage(): KeyValueStore {
  return bridge()?.storage ?? webStorage;
}

/** Waits for the SDK (CG build only). Safe to call more than once. */
export async function initPlatform(): Promise<void> {
  const b = bridge();
  if (b) await b.init();
}

export const platformLang = (): Lang => bridge()?.lang ?? (IS_CRAZYGAMES ? 'en' : 'zh');
export const deviceType = (): DeviceType | null => bridge()?.deviceType ?? null;
export const adsAvailable = (): boolean => bridge()?.available ?? false;
export const adActive = (): boolean => bridge()?.adActive ?? false;

export function onPlatformMute(fn: (muted: boolean) => void): void {
  bridge()?.onMuteChange(fn);
}

export const loadingStart = (): void => bridge()?.loadingStart();
export const loadingStop = (): void => bridge()?.loadingStop();
export const happytime = (): void => bridge()?.happytime();

let inGameplay = false;
/** Reports gameplay start/stop only on changes. */
export function setGameplay(active: boolean): void {
  if (active === inGameplay) return;
  inGameplay = active;
  const b = bridge();
  if (!b) return;
  if (active) b.gameplayStart();
  else b.gameplayStop();
}

export async function showMidgame(hooks?: AdHooks): Promise<boolean> {
  const b = bridge();
  return b ? b.midgame(hooks) : false;
}

export async function showRewarded(hooks?: AdHooks): Promise<boolean> {
  const b = bridge();
  return b ? b.rewarded(hooks) : false;
}
