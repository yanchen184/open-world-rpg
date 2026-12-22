# Handover: Boundless Atlas, line-art map

尊上 picked the PR #10 (7a40fdf) line-art look: beige paper, dark outlines, flat colour, dotted region borders. All art is drawn in code; there are no image assets.

## Where things are
| What | File |
|---|---|
| Terrain, roads, props | `src/render/chunkArt.ts` |
| Town ground, stations, station labels | `src/render/townArt.ts` |
| Label placement (labels avoid characters and each other) | `src/render/labels.ts` |
| Hero / monsters | `src/render/heroArt.ts`, `src/render/monsterArt.ts` |
| Area name (majority land biome over a screen-sized area) | `regionAt` in `src/world/terrain.ts` |

## Checks
1. `npx tsc --noEmit` and `npx vitest run`.
2. `bash crazygames/boundless-atlas/build.sh` (builds and packs the zip).
3. `CG_CHANNEL=chrome node crazygames/boundless-atlas/test/verify.mjs`, then `CG_CHANNEL=msedge`.
4. `node crazygames/boundless-atlas/test/layout-shot.mjs` (6 sizes, expect 0 HUD overlaps).
5. Covers: `node crazygames/boundless-atlas/test/cover-shot.mjs <dir>` then `python crazygames/tools/make_covers.py <dir> boundless-atlas`.
6. Compare two builds at the same seed: `node crazygames/boundless-atlas/test/compare-shot.mjs <distA> <distB> <outDir> [seed] [w] [h]`.
