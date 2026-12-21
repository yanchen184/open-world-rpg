# 無垠圖誌

網頁開放世界動作 RPG：在一張畫不完的手繪等高線地圖上邊走邊打，走到哪、地圖就畫到哪。

瀏覽器（Canvas 2D）→ Cloudflare Worker 靜態站 `rpg.yanchen.app` →（登入時）大廳 `game.yanchen.app` 取票 → Worker 驗票

![遊戲畫面](docs/images/desktop-play.png)

## 世界觀

「圖誌社」是一群替無人走過的土地畫地圖的旅人。地圖紙上的空白處會長出怪物，旅人邊畫邊清，點亮營火作為下一段旅程的據點。

開場先選一位旅人（選擇會記住）。四人數值都是 1–10 整數：

| 旅人 | 定位 | 速度 | 力量 | 準度 | 體力 | 連段 |
|------|------|------|------|------|------|------|
| 包柏 | 速度・雙短刃 | 9 | 4 | 5 | 6 | 疾風斬 → 迴風斬 → 破風三連 |
| 達達 | 全能・劍盾，正面受擊只吃四成 | 6 | 6 | 6 | 6 | 橫劍 → 回劍 → 盾擊（暈眩） |
| 吉米 | 控制・弩箭與陷阱 | 7 | 4 | 9 | 4 | 連弩 → 連弩 → 絆索陷阱（定身） |
| 小白 | 力量・巨錘 | 4 | 10 | 3 | 7 | 重錘 → 震地（全周擊退暈眩） |

| 地區 | 說明 |
|------|------|
| 青嵐草原 | 起點一帶 |
| 赤砂荒原 | 沙丘地帶 |
| 霜脊高地 | 高地雪原 |
| 靜水 | 不能走 |

| 怪物 | 出沒 | 出招 | 地上預告 |
|------|------|------|---------|
| 棘背獸 | 草原、荒原 | 直線衝撞 | 紅色斜線長條 |
| 岩殼蟹 | 荒原、高地 | 原地重砸 | 紅色圓圈 |
| 霧菇巫 | 草原、高地 | 在旅人腳下標出落點後爆裂 | 落點紅圈 |
| 沙鞭蠍 | 荒原 | 尾鞭橫掃前方扇形 | 紅色扇形 |
| 霜鬃狼 | 高地 | 撲跳到旅人腳下的落點 | 落點紅圈 |

預告出現後走出紅色範圍，或在命中瞬間閃避（無敵幀），都能躲掉。

## 操作

![標題畫面：四位旅人的數值卡、種子、大廳登入](docs/images/title.png)

| 動作 | 鍵鼠 | 觸控 |
|------|------|------|
| 移動 | WASD／方向鍵 | 螢幕左側拖曳（浮動搖桿） |
| 攻擊 | J／Enter／滑鼠左鍵 | 「攻」鈕，或點畫面右側 |
| 閃避 | K／Space／Shift／滑鼠右鍵 | 「閃」鈕 |
| 暫停 | Esc／P | 右上暫停鈕 |

- 種子：網址 `?seed=數字或文字`，同一個種子地圖與怪物配置相同。
- 死亡後 2.4 秒在最後點亮的營火重生，保留 60% 經驗。

## 開發

1. `npm install`
2. `npm run dev`（Vite，http://localhost:4519/）
3. `npm test`（Vitest：世界可重現、怪物預告與閃避、升級與死亡重生、大廳票證）
4. `npm run playtest -- <網址> <輸出資料夾> <寬> <高> <秒數> [video]`（Playwright 機器人試玩，輸出截圖與 report.json）

## 部署

```bash
npm run deploy
curl https://rpg.yanchen.app/version.txt
```

`version.txt` 是部署當下的 commit sha。

## 大廳登入

| 項目 | 值 |
|------|----|
| 大廳 | `LOBBY_ORIGIN`（wrangler.toml，`https://game.yanchen.app`） |
| 遊戲 ID（票證 aud） | `open-world-rpg`（worker/ticket.ts） |
| 驗票 | ES256，公鑰取自大廳 `/.well-known/jwks.json` |
| 防重放 | Durable Object `TicketLedger`，每張票的 jti 只能用一次 |

沒登入也能以訪客身分遊玩。

## 東西放哪

| 路徑 | 內容 |
|------|------|
| `src/world/` | 地形雜訊、生態區、區塊與擺設 |
| `src/game/` | 角色、怪物 AI、生成器、遊戲迴圈 |
| `src/render/` | 紙地圖繪製、角色與特效（`heroArt.ts` 旅人造型、`monsterArt.ts` 怪物造型） |
| `src/heroSelect.ts` | 開場選角卡片 |
| `src/input/` | 鍵鼠與觸控輸入 |
| `src/lobby/` | 前端大廳登入 |
| `worker/` | 驗票 API 與 Durable Object |
| `scripts/playtest.mjs` | 試玩機器人 |
| `tests/balanceBot.ts` | 平衡量測機器人（`BALANCE_REPORT=1 npx vitest run tests/balance.test.ts` 印出對照表） |
| `art-samples/` | 美術風格小樣 |
