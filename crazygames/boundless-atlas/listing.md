# Boundless Atlas — CrazyGames listing

照表格逐欄貼到 CrazyGames 開發者後台的上傳表單。文案是英文，遊戲本身依瀏覽器語系自動切英文／繁中（其他語系一律英文）。

| 欄位 | 內容 |
|---|---|
| Game name | Boundless Atlas |
| Upload | `crazygames/boundless-atlas/boundless-atlas-crazygames.zip`（HTML5，index.html 在根目錄；7 個檔，所有畫面都是程式即時繪製，沒有圖檔或音檔） |
| Category | Action（備選 Adventure） |
| Tags | `action`, `rpg`, `open-world`, `adventure`, `hack-and-slash`, `exploration`, `boss`, `mobile` |
| Orientation | Landscape（直向手機也可玩） |
| Devices | Desktop + Mobile（鍵盤、滑鼠或觸控） |
| Languages | English, Chinese (Traditional) |
| Ads | rewarded：倒下時「Revive here (ad)」原地滿血復活（自願看；隔一次死亡才再出現，且離上一次 rewarded 至少 90 秒）；打倒頭目後「Watch ad: +N gold」把頭目金幣再給一次。midgame：在營火重生時，每 3 分鐘遊玩最多一次。happytime：打倒頭目時 |
| Covers | `covers/cover-1920x1080.png`、`covers/cover-800x1200.png`、`covers/cover-800x800.png` |
| Age rating | PEGI 12 等級內容：卡通化怪物戰鬥，無血腥、無文字暴力描寫 |

## Short description

Walk off the edge of the map and draw it as you go. Fight the monsters that grow in the blank spaces and topple the lords of three lands.

## Description

Boundless Atlas is an open-world action RPG drawn like a hand-inked contour map. The paper fills in wherever you walk — grassland, red sand dunes and frozen highlands — and monsters crawl out of the blank spaces. Every attack is telegraphed on the ground: step out of the red zone or roll through it at the last moment.

- One click and you are in: the tutorial runs inside play and can be skipped.
- A seamless world with three regions, each ruled by a lord in its lair.
- Five monster types with their own attacks and ground warnings.
- Light campfires to set your respawn point, level up, buy potions and gear in town.
- Three daily goals with gold rewards and a streak bonus for coming back each day.
- Progress is saved automatically.

## Controls

- Move: WASD / arrow keys, or drag on the left half of the screen
- Attack: J / Enter / left click, or tap Hit (keep pressing for a combo)
- Roll (dodge, no damage mid-roll): K / Space / Shift / right click, or tap Roll
- Interact in town: E · Drink a potion: Q
- Pause: Esc / P

## 為什麼玩超過 10 分鐘、為什麼明天回來

| 目的 | 做了什麼 | 為什麼 |
|---|---|---|
| 前 30 秒就在玩 | 標題按 Play 直接用預設旅人開始；教學是玩法中的提示列（移動→攻擊→翻滾→探索），可略過 | 一般玩家不會在第一畫面讀說明或選角；選角保留在之後的標題畫面 |
| 玩 10 分鐘以上 | 三個地區各一位頭目，暫停畫面顯示圖誌進度（頭目 x/3、營火數）；升級、商店裝備、營火據點 | 有看得見的長目標（三位頭目）和一路上的短目標（下一個營火、下一級） |
| 不因一次死亡就離開 | 倒下時可看廣告原地滿血復活；不看就回最後點亮的營火，保留 60% 經驗 | 死亡懲罰輕，最常見的離開點變成選擇 |
| 明天回來 | 每日三個目標（同一天所有玩家相同），完成給金幣；連續完成的天數給加成（每天 +40，最多 5 天） | 每天有新的、短而明確的事可做，連續天數有累積價值 |
| 回來時接得上 | CrazyGames Data 自動存檔（退出、切到背景、打倒頭目時），標題出現 Continue | 不需要帳號，回來就從原處接著玩 |

## 技術對照

| 要求 | 做法 |
|---|---|
| SDK 事件 | loading start/stop、gameplay start/stop（暫停、商店、復活選擇、廣告時停）、happytime、muteAudio 優先於遊戲音量 |
| 存檔 | `CrazyGames.SDK.data`，SDK 不可用時退回 localStorage |
| 登入 | CrazyGames 版沒有大廳／Google／email 登入，訪客直接玩 |
| 更新率 | 遊戲以固定上限 1/30 秒的子步進推進；`tests/refreshRate.test.ts` 驗證 60／120／144Hz 移動距離一致 |
| 手機判斷 | 用 SDK `user.systemInfo.device.type`，不用觸控偵測 |
| 驗證 | `node crazygames/boundless-atlas/test/verify.mjs`（`CG_CHANNEL=chrome` 或 `msedge`），結果在 `test/<channel>/result.md` |
