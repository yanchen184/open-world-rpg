import { angleDiff } from '../core/math';

export type Shape =
  | { readonly kind: 'circle'; readonly x: number; readonly y: number; readonly r: number }
  /** A lane starting at (x, y), pointing at `angle`, `length` long and `width` wide. */
  | { readonly kind: 'lane'; readonly x: number; readonly y: number; readonly angle: number; readonly length: number; readonly width: number }
  /** A wedge from (x, y) facing `angle`, `arc` wide, out to `r`. */
  | { readonly kind: 'sector'; readonly x: number; readonly y: number; readonly angle: number; readonly arc: number; readonly r: number };

/** True when a circle of radius `r` at (px, py) overlaps the shape. */
export function circleHitsShape(px: number, py: number, r: number, s: Shape): boolean {
  if (s.kind === 'circle') return Math.hypot(px - s.x, py - s.y) <= s.r + r;
  if (s.kind === 'sector') return inArc(s.x, s.y, s.angle, s.r, s.arc, px, py, r);
  const cos = Math.cos(s.angle);
  const sin = Math.sin(s.angle);
  const dx = px - s.x;
  const dy = py - s.y;
  const along = dx * cos + dy * sin;
  const across = -dx * sin + dy * cos;
  return along >= -r && along <= s.length + r && Math.abs(across) <= s.width / 2 + r;
}

/** True when a target circle is inside a swing arc (reach measured to the target's edge). */
export function inArc(ox: number, oy: number, facing: number, reach: number, arc: number, tx: number, ty: number, tr: number): boolean {
  const d = Math.hypot(tx - ox, ty - oy);
  if (d > reach + tr) return false;
  if (d < tr + 4) return true;
  const a = Math.atan2(ty - oy, tx - ox);
  // Widen the arc by the target's angular size so big monsters are easier to clip.
  const slack = Math.asin(Math.min(1, tr / d));
  return Math.abs(angleDiff(a, facing)) <= arc / 2 + slack;
}
