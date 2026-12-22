# Handover: Boundless Atlas round 2, painted art

Branch `yanchen184/boundless-atlas-art`, started from main 7a40fdf (PR #10 merged and deployed; rpg.yanchen.app/version.txt = 7a40fdf).

## Done (in main)
- HUD layout fix: 6 sizes, 0 overlaps (`crazygames/boundless-atlas/test/layout-shot.mjs`); seed line dev-only.
- Hit feel: arc damage numbers, sparks, boss-down flash + ring + 0.9 s slow motion.
- Painted-art pipeline: `src/render/artAssets.ts`, `src/render/paintedArt.ts`, ground overlay in `src/render/chunkArt.ts`, `tools/art/cut_sheets.py`. With no `src/art/*.webp`, the game draws the procedural art.
- verify.mjs chrome 61/61, msedge 60/60; package zip in `featherstar/crazygames/boundless-atlas/` rebuilt.

## Remaining
1. Generate art with Codex, one image per call, magenta #FF00FF background. Style text: `tools/art/prompts/style.txt`; example sheet prompt: `tools/art/prompts/f-baobo.txt`.

   | Output in `src/art/` | Source layout | Cut command |
   |---|---|---|
   | `hero-baobo/dada/jimmy/xiaobai.webp` | 4 rows (down, left, right, up) × 4 cols (idle, step A, step B, attack) | `python tools/art/cut_sheets.py sheet in.png src/art/hero-<id>.webp 4 4 192` |
   | `mon-thornback/shellcrab/mistcap/scorpion/frostwolf.webp` | 1 × 2 (idle, attack), facing right | `... sheet in.png src/art/mon-<kind>.webp 1 2 192` |
   | `mon-mossback/redclaw/rimehorn.webp` | 1 × 2, facing right | `... sheet in.png src/art/mon-<kind>.webp 1 2 256` |
   | `props.webp` | 1 × 4: tree, pine, cactus, rock | `... sheet in.png src/art/props.webp 1 4 192` |
   | `town.webp` | 1 × 3: spring, shop with trader, save stone | `... sheet in.png src/art/town.webp 1 3 256` |
   | `ground-meadow/dunes/frost/water.webp` | seamless top-down texture | `... tile in.png src/art/ground-<biome>.webp 512` |

   Hero/monster file names must match the ids in `src/game/defs.ts` (`hero-${p.hero}`, `mon-${e.kind}`).
2. Look at each result in game (`?debug=1`, `__rpg.debug.teleport`) and tune `HERO_CELL`, `MONSTER_CELL`, `BOSS_CELL`, `PROP_CELL`, `STATION_CELL` in `paintedArt.ts`, `GROUND_TILE` / `GROUND_COVER` in `chunkArt.ts`.
3. Road texture for town paths (`drawTownGround` in `src/render/townArt.ts`) is not implemented.
4. Covers: `crazygames/boundless-atlas/test/cover-shot.mjs` + `crazygames/tools/make_covers.py` (1920×1080, 800×1200, 800×800) with the new art.
5. `npm run build:crazygames`, verify.mjs with `CG_CHANNEL=chrome` and `msedge`, first download ≤ 20 MB, layout-shot, pack.py → zip, screenshots 1440 / 390.
6. PR → merge → `npm run deploy` → version.txt = merge commit → 0 open PRs.

## Notes
- Codex usage limit until 06:45 on 2026-12-22.
- ComfyUI on 127.0.0.1:8188 belonged to another workspace; it exited after one queued job at about 05:35 and was not restarted.
- The art direction (storybook watercolor, dark-brown ink outline, top-down 3/4, chibi) is not confirmed by 尊上.
