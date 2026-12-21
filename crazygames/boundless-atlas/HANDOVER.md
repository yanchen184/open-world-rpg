# 交接（到 token 預算，2026-12-22）

分支 `yanchen184/crazygames`，尚未 rebase main、尚未開 PR、尚未部署。

## 已完成
- `npm run build:crazygames` → `dist-crazygames/`；`bash crazygames/boundless-atlas/build.sh` 產 zip。
- `test/verify.mjs`：msedge 60/60 通過（手機 fps 因 Edge 在本機被鎖軟體繪圖，只記錄不判定）；chrome 60/61。
- `npx tsc --noEmit` 通過、`npx vitest run` 77 通過（含 `tests/refreshRate.test.ts`）。
- `listing.md`（英文文案、留存設計表、技術對照）。

## 未完成
1. chrome 手機 fps（390、CPU×4、GPU）最近三次 21–25 avg，之前一次通過；量測當時其他工作區在跑大量 Playwright。需在機器空閒時重跑；若仍低，先比對 `src/cg/cg.css` 的 `body:has(...)` 規則是否造成每格樣式重算。
2. 封面：`node crazygames/boundless-atlas/test/cover-shot.mjs <hires>` → `python crazygames/tools/make_covers.py <hires> boundless-atlas`，產出後開圖檢查。
3. rebase 最新 main（衝突照 main）、`npm run build` 確認正式站 bundle 無 CG 程式碼、開 PR、合併、`npm run deploy`、讀回 game.yanchen.app。
4. worker_done 回報 task_0cb17b45b7c1 / ctx_303696ec7822。

## 待決定（回報時列出）
- 名稱 Boundless Atlas、slug boundless-atlas；觸控鈕英文 Hit / Roll。
- CG 版新增自動存檔（退出、切背景、打倒頭目時）；第一次 midgame 在遊玩 3 分鐘後。
