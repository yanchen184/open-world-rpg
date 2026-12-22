# boundless-atlas (chrome) verification

Run at: 2026-12-22T06:45:32.232Z
Result: 62/62 passed

- PASS zip has index.html at its root
- PASS zip within CrazyGames limits (<=1500 files, <=250 MB) — 7 files, 0.14 MB
- PASS SDK runs in local mode
- PASS title in English — Boundless Atlas / An endless hand-drawn world. Pick a hero, cross the meadow, dunes and highlands, light campfires and d
- PASS no login, lobby or external links on the title
- PASS no gameplay start before the player clicks Play
- PASS Play is the first big button
- PASS one click starts play
- PASS initial download before first gameplay start <= 20 MB — 0.14 MB in 7 requests
- PASS tutorial shows in play, in English, with a skip button — Move with WASD or the arrow keys
- PASS tutorial advances to the attack step after walking — Attack with J or left click · keep pressing for a combo
- PASS Skip tutorial closes the tip
- PASS HUD in English — Baobo Lv 1 / 110 / 110 / 0 / 25 / 0 / Bluewind Meadow / ♪ / Ⅱ / Bluewind Meadow / WASD move · J / left click attack · K 
- PASS station labels never overlap the hero, monsters or each other — 0 overlaps, at least 3/3 labels shown
- PASS death offers "Revive here (ad)" and "Respawn at campfire"
- PASS gameplay stop while the revive choice is open
- PASS game frozen while the revive choice is open
- PASS revive requests a rewarded ad
- PASS rewarded: SDK reported adStarted
- PASS rewarded: UI blocked during ad
- PASS rewarded: game paused during ad
- PASS rewarded: audio silent during ad — {"contexts":["suspended"],"media":[]}
- PASS rewarded: UI unblocked after ad
- PASS revived where the hero fell at full HP — moved 0.0, hp 110/110
- PASS gameplay start after the revive
- PASS happytime on a boss kill
- PASS boss offer shows the gold amount — Watch ad: +120 gold
- PASS boss offer requests a rewarded ad
- PASS rewarded: SDK reported adStarted
- PASS rewarded: UI blocked during ad
- PASS rewarded: game paused during ad
- PASS rewarded: audio silent during ad — {"contexts":["suspended"],"media":[]}
- PASS rewarded: UI unblocked after ad
- PASS boss gold paid again after the ad — 120 -> 240 (+120 offered)
- PASS second death in a row gets no revive offer
- PASS campfire respawn requests a midgame ad
- PASS midgame: SDK reported adStarted
- PASS midgame: UI blocked during ad
- PASS midgame: game paused during ad
- PASS midgame: audio silent during ad — {"contexts":["suspended"],"media":[]}
- PASS midgame: UI unblocked after ad
- PASS no second midgame within 3 minutes (respawn at campfire again)
- PASS pause sheet shows atlas progress and daily goals in English — Paused / Atlas: lords 1/3 · campfires 0 / Today's goals / Travel 400 tiles / 172/400 / Rest at 2 campfires / 0/2 / Gain 2 levels / 0/2 / Fin
- PASS gameplay stop while paused
- PASS quitting saves: Continue is offered on the title
- PASS after a reload Continue restores the journey (boss stays defeated) — mossback
- PASS tutorial does not come back for a saved journey
- PASS SDK event order — game loading start > game loading stop > gameplay start > gameplay stop > rewarded ad > gameplay start > happytime > gameplay stop > rewarded ad > gameplay start > gameplay stop > midgame ad > gameplay start > gameplay stop > game loading start > game loading stop > gameplay start
- PASS exactly two rewarded and one midgame ad
- PASS gameplay start/stop never repeat back to back
- PASS no 404 or other failed responses
- PASS no page errors
- PASS SDK muteAudio setting silences the game
- PASS Play visible inside 800x450 — bottom 186px
- PASS title text >= 11px at 800x450 — 12px div.cg-daily-foot "Finish all three for +40"
- PASS in-play text >= 11px at 800x450 (HUD, tutorial) — 11px span#hud-xp-text "0 / 25"
- PASS pause sheet text >= 11px and Resume inside 800x450 — 11px span#hud-xp-text "0 / 25"; resume bottom 330
- PASS SDK reports a mobile device — mobile
- PASS touch controls shown on the phone
- PASS phone tutorial uses touch wording — Drag on the left half of the screen to move
- PASS phone at 4x CPU slowdown: avg >= 45 fps, every 1 s sample >= 30 fps — last samples 93,87,80,62,76,72,68,50 avg 73.3; renderer ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)
- PASS no page errors on the phone

Blocked external requests: 0
Page errors: 0
Console errors: 0
Initial download before first gameplay start: game files 0.14 MB in 7 requests, SDK 29.4 KB
SDK events (desktop run):
  - 0.5s game loading start
  - 0.9s game loading stop
  - 2.8s gameplay start
  - 6.3s gameplay stop
  - 7.2s rewarded ad
  - 12.2s gameplay start
  - 12.4s happytime
  - 13.0s gameplay stop
  - 13.0s rewarded ad
  - 18.1s gameplay start
  - 21.1s gameplay stop
  - 21.1s midgame ad
  - 26.2s gameplay start
  - 30.7s gameplay stop
  - 31.7s game loading start
  - 31.8s game loading stop
  - 32.1s gameplay start
