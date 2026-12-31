import { biomeAt, findSpawn, TOWN_LAYOUT, type TownLayout } from '../world/terrain';

/** Monsters do not chase or hurt the hero inside this radius of the town centre. */
export const TOWN_RADIUS = 230;
/** How close the hero must stand to use a station. */
export const STATION_REACH = 58;
const STATION_RING = 118;

export type StationKind = 'spring' | 'shop' | 'stone';

export interface Station {
  readonly kind: StationKind;
  readonly x: number;
  readonly y: number;
}

export interface Town {
  readonly x: number;
  readonly y: number;
  readonly stations: readonly Station[];
}

export const STATION_NAME: Readonly<Record<StationKind, string>> = {
  spring: '清泉',
  shop: '行商攤',
  stone: '記錄石',
};

const LAYOUT: readonly (readonly [StationKind, number])[] = [
  ['spring', -Math.PI / 2],
  ['shop', Math.PI * 0.8],
  ['stone', Math.PI * 0.2],
];

const FOOTPRINT: readonly (readonly [number, number])[] = [[0, 0], [24, 0], [-24, 0], [0, 24], [0, -24]];
const dry = (x: number, y: number, seed: number): boolean => FOOTPRINT.every(([dx, dy]) => biomeAt(x + dx, y + dy, seed) !== 'water');

/** Places each station on dry land around the spawn point, turning from its preferred angle until it fits. */
function placeStation(kind: StationKind, angle: number, cx: number, cy: number, seed: number, taken: readonly Station[]): Station {
  for (let i = 0; i < 24; i++) {
    const a = angle + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.26;
    for (const ring of [STATION_RING, STATION_RING * 0.75, STATION_RING * 1.25]) {
      const x = Math.round(cx + Math.cos(a) * ring);
      const y = Math.round(cy + Math.sin(a) * ring);
      if (dry(x, y, seed) && taken.every((s) => Math.hypot(s.x - x, s.y - y) > STATION_REACH * 1.6)) return { kind, x, y };
    }
  }
  return { kind, x: Math.round(cx + Math.cos(angle) * 60), y: Math.round(cy + Math.sin(angle) * 60) };
}

export function townFor(seed: number, layout: TownLayout = TOWN_LAYOUT): Town {
  const { x, y } = findSpawn(seed, layout);
  const stations: Station[] = [];
  for (const [kind, angle] of LAYOUT) stations.push(placeStation(kind, angle, x, y, seed, stations));
  return { x, y, stations };
}

export const inTown = (t: Town, x: number, y: number): boolean => Math.hypot(x - t.x, y - t.y) < TOWN_RADIUS;

export function stationNear(t: Town, x: number, y: number): Station | null {
  return t.stations.find((s) => Math.hypot(s.x - x, s.y - y) < STATION_REACH) ?? null;
}
