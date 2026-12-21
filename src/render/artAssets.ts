/**
 * Painted art in src/art/*.webp, loaded in the background.
 * Every draw call checks `art(name)` and falls back to the procedural drawing until the image has decoded,
 * so a missing or slow file never blocks play.
 */
const URLS = import.meta.glob<string>('../art/*.webp', { eager: true, query: '?url', import: 'default' });

const images = new Map<string, HTMLImageElement>();
const ready = new Set<string>();
const listeners: (() => void)[] = [];

function nameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1, -'.webp'.length);
}

/** Starts decoding every painted image; safe to call more than once. */
export function loadArt(): void {
  if (typeof Image === 'undefined' || images.size > 0) return;
  for (const [path, url] of Object.entries(URLS)) {
    const name = nameOf(path);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      ready.add(name);
      for (const fn of listeners) fn();
    };
    img.src = url;
    images.set(name, img);
  }
}

/** The decoded image, or null while it is loading or when no such file exists. */
export function art(name: string): HTMLImageElement | null {
  return ready.has(name) ? images.get(name)! : null;
}

/** Called each time another image finishes decoding (used to repaint cached ground chunks). */
export function onArtLoaded(fn: () => void): void {
  listeners.push(fn);
}

/** Names of every painted image bundled in this build. */
export function artNames(): string[] {
  return Object.keys(URLS).map(nameOf);
}
