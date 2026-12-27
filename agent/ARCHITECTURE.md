# ARCHITECTURE.md

<!--
寫法依據 matklad〈ARCHITECTURE.md〉慣例:
- 只寫「不常變動」的東西,一年更新幾次即可,不用跟程式碼同步。
- codemap 刻意不放行號連結,避免過時;寫模組名、責任、關鍵型別名即可。
- 「架構不變量」專門記「容易誤以為有、其實沒有」的東西——這是 agent 最容易做白工的地方。
-->

## 鳥瞰

<!-- TODO: 一段話:這個系統解決什麼問題?資料/請求從哪進、經過什麼、從哪出? -->
叫墩撲克：局數從每人 1 張爬到 11 張再降回 1 張，共 21 局；用骰子叫墩，叫中才有分。線上多人、Google 登入、平面／立體牌桌。

```
(輸入) → [模組A] → [模組B] → (輸出)   ← TODO: 換成真實的 pipeline
```

## 技術棧

<!-- TODO: 語言、框架、資料庫、部署方式。寫明版本,不要只寫「Python 專案」。 -->

| 層 | 用什麼 | 備註 |
|---|---|---|
| 語言 | | |
| 框架 | | |
| 資料 | | |
| 部署 | | |

## Codemap(哪個模組管什麼)

<!-- TODO: 粗粒度就好——「一張國家地圖,不是各州地圖的合集」。 -->

| 模組 / 目錄 | 責任 | 關鍵型別 / 進入點 |
|---|---|---|
| `docs/mahjong/engine.js`、`veil.js`、`cast.js` | 麻將的規則、每個座位看得到什麼、角色代號。純函式；伺服器那份由 `scripts/mahjong_sync.py` 複製 | `startHand`／`act`／`think`；`cloakGame`／`fill`；`CAST` |
| `docs/mahjong/game.js` | 麻將的流程與介面：一個人打、連線共用。換頁只有 `toLobby`／`toRoom`／`toTable`／`toSolo` 四支 | `window.MJ` |
| `docs/mahjong/table.js`、`online.js`、`net.js` | 立體牌桌；照伺服器說的一件一件演；請求與推播 | `play(ev)`／`restore(G)`；`createOnline`；`createNet` |
| `docs/mahjong/show.js`、`show_kit.js`、`show_*.js` | 牌桌上的演出，一題一個檔。加東西、聽事件、蓋掉某一塊都經過工具箱 K，離開那一頁由它整個拆掉 | `SHOWS`；`K.hear`／`K.over`／`K.gate` |
| `docs/mahjong/actor*.js`、`people.js`、`people_store.js` | 桌邊立體的人；誰坐哪張椅子與鏡頭；名字、頭像、模型去哪拿 | `actor(id)`；`table(K)`；`BASE` |
| `docs/mahjong/fingers.js` | 每一根手指單獨控制（比中指、握拳、攤平）；手的模型沒有分五根的人是 `null` | `A.fingers.to(手, 手勢, 幾成, 毫秒)` |
| `docs/mahjong/show_emote.js`、`emote_*.js` | 做動作：自己冒出來演、桌邊三位演、道具與聲音、畫面上那顆鈕 | `K.bag.emote.act(r, 名字)`；`emote_acts.js` 的 `EMOTES` |
| `docs/mahjong/lian_*.js` | 連莊的旗子：三款布、站哪裡、連四以後掛什麼 | `show_lian.js` 的 `WAY`；`lian_more.js` 的 `MORE` |
| `docs/mahjong/rug.js` | 牌桌底下的地毯。換掉 11 那張長方的：麻將四面都是正面，房間會轉 | `squareRug(g)` |
| `docs/mahjong/lobby.js`、`room_*.js` | 大廳與房間的判斷、送出（`desk`）；桌邊那一版的房間與單機開場怎麼畫 | `createLobby`；`room_scene.js` |
| `supabase/functions/mahjong/index.ts` | 麻將伺服器：開房、入座、選角色、發牌、收每一手、電腦代打、聊天 | `create`／`pick`／`start`／`act`／`tick` |

## 架構不變量(⚠️ 動手前先看)

記錄「容易誤以為有、其實**沒有**」的功能與依賴,免做白工:

<!-- TODO: 範例寫法:
- 本專案「沒有」使用者帳號系統,不要假設有 login。
- 模組 X 「不會」直接讀資料庫,一律經過 Y。
-->
- 伺服器（`supabase/functions/game/index.ts`）**不會**在 `game_commit` 之外寫牌局：房間與手牌一律
  `game_load` 一句讀進來 → 只在記憶體裡套規則 → `game_commit` 一個交易寫回（`supabase/migrations/0007_one_step.sql`）。
  唯一的例外是 `create` 開新房那一句 insert。不要加 `from("hands")`、不要拿 `from("rooms")` 做 update——
  0007 之前手牌就是這樣寫在樂觀鎖外面，鎖屏補敲讓人少一張牌、整桌卡死（plan 0006）。`server_test` 十段會擋。
- 報到（`seen`）**不跟**牌局一起覆寫：`game_commit` 只合併「這一步是誰」那一格，心跳走 `game_seen`（不動 rev）。
- 狀態列**沒有**「房主不在就停」這回事：牌局由伺服器推，誰都推得動。房主只管開局與規則。
- 聊天（plan 0008）**不走** `api()` 那條隊伍、**不碰** `rooms`：網頁是 `chatCall()` 自己一條路、即時是自己一條頻道 `chat-<房號>`；
  函式的 `say`／`chat` 只叫 `chat_say`／`chat_since`（migration 0009），rev 不動。一句話卡住不准拖出牌（`chat_test` 十段、`server_test` 十二段）。

- 麻將的演出（`show_*.js`）**不參與**牌局：拿不到檔、丟例外、演太久（結算前最多等 6 秒），`show_kit.js` 只拆那一題，牌局照打。
- 麻將的抓位（`show_grab.js`、`grab_*.js`）結果是先抽好的：單機由 `game.js`、連線由伺服器（開桌時帶 `grab`）。演出只負責演，按哪一張、按跳過、演壞掉都不改結果，最多等 50 秒就照抽好的開打。
  網址加 `?show=0` 全部不掛，`?show=sit,act` 只掛那幾題。
- 朋友的名字、頭像、立體模型**不在** repo，也**不准**進 repo（公開的）。程式只認 `p01`～`p18`；素材在 Supabase Storage 的公開桶
  `mj-people/v1/`，執行時才拿，拿不到就退回原本的名牌、頭像與房間頁。
- 打牌中別人的手牌、牌牆、暗槓**不會**送到網頁（`veil.js` 的 `cloakGame`／`cloakEvent`，寫成 -1）；打完了四家才一起攤開。
  網頁上別家的牌是假編號，翻開那一刻 `table.js` 換成真的，並發 `swap` 事件：把編號記在手上的演出要跟著換。
- 麻將的做動作（`show_emote.js`）**不經過**伺服器、不存：直接在這桌的聊天頻道丟一則廣播（`net.js` 的 `N.emote`），收到的人自己演。它不參與牌局，掉了就掉了。
- 麻將桌邊的椅子位置與倍率**只有一張表**：`people.js` 的 `CHAIR`。牌桌、開房與開場、抓位、旗子都讀它；三家的臉一樣大是照這張表量出來的。
- 麻將選角色**沒有**自己的資料表欄位：在 `mj_rooms` 的 jsonb（`seats[].ch`）。
- 麻將的 `stage11.js`、`room11.css` **不是**手寫的：由 `scripts/mahjong_pull.py` 從 11 抄來。

## 去哪改 X

| 想改什麼 | 去哪改 |
|---|---|
| 麻將：關掉某一種演出 | `docs/mahjong/show.js` 拿掉那一行 |
| 麻將：關掉抓位 | `docs/mahjong/show_grab.js` 拿掉 `export const grab = true`（單機、連線一起關） |
| 麻將：連莊的旗換一款 | `docs/mahjong/show_lian.js` 的 `WAY` |
| 麻將：連四以上掛什麼 | `docs/mahjong/lian_more.js` 的 `MORE`（燈籠 `lamp`、令旗 `ling`、繡球 `ball`） |
| 麻將：比中指用自己的手還是泡棉大手 | `docs/mahjong/emote_acts.js` 的 `FINGER` |
| 麻將：人物素材的網址（換一批） | `docs/mahjong/people_store.js` 的 `BASE` |
| 麻將：台數、規則 | `docs/mahjong/engine.js`（改完跑 `scripts/mahjong_sync.py`，函式要重新部署） |

<!-- 每次 Claude 問過一次「這要改哪」之後,把答案沉澱成一列。 -->
