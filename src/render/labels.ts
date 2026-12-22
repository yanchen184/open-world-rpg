/** Axis-aligned box in world units. */
export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface LabelRequest {
  readonly text: string;
  /** Point the label belongs to (station centre). */
  readonly x: number;
  readonly y: number;
  /** Preferred distance of the label baseline above the point. */
  readonly lift: number;
  readonly width: number;
}

export interface PlacedLabel {
  readonly text: string;
  /** Centre x and baseline y. */
  readonly x: number;
  readonly y: number;
  readonly box: Box;
}

const TEXT_HEIGHT = 14;
const PAD = 3;

function overlaps(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

function boxAt(x: number, y: number, width: number): Box {
  return { x0: x - width / 2 - PAD, y0: y - TEXT_HEIGHT - PAD, x1: x + width / 2 + PAD, y1: y + PAD };
}

/** Baseline positions tried in order: above the point, raised further, below it, then to either side. */
function candidates(r: LabelRequest): readonly (readonly [number, number])[] {
  const side = r.width / 2 + 34;
  return [
    [r.x, r.y - r.lift],
    [r.x, r.y - r.lift - 22],
    [r.x, r.y + 30],
    [r.x + side, r.y - r.lift / 2],
    [r.x - side, r.y - r.lift / 2],
    [r.x, r.y - r.lift - 44],
  ];
}

/**
 * Picks a spot for each label that touches no obstacle (characters) and no label placed before it.
 * When every spot is blocked the label is left out for this frame rather than drawn over something.
 */
export function placeLabels(requests: readonly LabelRequest[], obstacles: readonly Box[]): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  for (const r of requests) {
    for (const [x, y] of candidates(r)) {
      const box = boxAt(x, y, r.width);
      if (obstacles.some((o) => overlaps(o, box)) || placed.some((p) => overlaps(p.box, box))) continue;
      placed.push({ text: r.text, x, y, box });
      break;
    }
  }
  return placed;
}

/** Screen box of a standing character whose feet are at (x, y). */
export function characterBox(x: number, y: number, radius: number): Box {
  const half = Math.max(14, radius * 1.3);
  return { x0: x - half, y0: y - Math.max(46, radius * 3), x1: x + half, y1: y + 6 };
}
