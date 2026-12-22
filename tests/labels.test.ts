import { describe, expect, it } from 'vitest';
import { characterBox, placeLabels, type Box, type LabelRequest } from '../src/render/labels';

const overlap = (a: Box, b: Box): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

describe('station labels', () => {
  const stone: LabelRequest = { text: 'Save Stone', x: 100, y: 100, lift: 60, width: 80 };

  it('sits above the station when nothing is in the way', () => {
    const [l] = placeLabels([stone], []);
    expect(l).toMatchObject({ x: 100, y: 40 });
  });

  it('moves off a hero standing where the label would go', () => {
    for (let dx = -60; dx <= 60; dx += 6) {
      for (let dy = -90; dy <= 40; dy += 6) {
        const hero = characterBox(100 + dx, 100 + dy, 0);
        for (const l of placeLabels([stone], [hero])) expect(overlap(l.box, hero)).toBe(false);
      }
    }
  });

  it('never stacks two labels on each other', () => {
    const labels: LabelRequest[] = [stone, { text: 'Spring', x: 110, y: 90, lift: 34, width: 50 }, { text: 'Trader', x: 95, y: 110, lift: 62, width: 50 }];
    const placed = placeLabels(labels, [characterBox(100, 60, 0)]);
    expect(placed.length).toBe(3);
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) expect(overlap(placed[i]!.box, placed[j]!.box)).toBe(false);
  });
});
