# 專案記憶檔 (PROJECT_NOTES)

## 1. 專案概述與當前版本
- **核心目標**：《三界御劍行》是一款古卷水墨風格、純前端零後端的 3D 第三人稱御劍斬妖網頁遊戲，包含直向《三界九天圖》9 層推進「九天登仙」與街機靜止掩體「秘境伏魔」雙模式，支援 Windows 雙擊單一離線 HTML 檔遊玩。
- **當前最新版本**：`v1.4.1`（`package.json` `"version": "1.4.1"`）
- **使用技術與套件**：
  - 核心框架：`react` `^19.0.1`、`react-dom` `^19.0.1`、`typescript` `^7.0.2`、`vite` `^8.3.0`、`@vitejs/plugin-react` `^6.1.1`
  - 3D 繪圖與音效：`three` `^0.187.0`、`@types/three` `^0.187.0`、零依賴原生 Web Audio API 合成器（17 組音效）
  - 樣式與圖示：`tailwindcss` `^4.3.3`、`@tailwindcss/vite` `^4.3.3`、`lucide-react` `^0.546.0`、`motion` `^12.23.24`
  - 打包／執行工具：`esbuild` `^0.28.0`（維持相容 Vite 8 與 `tsx`）、`tsx` `^4.21.0`

## 2. 關鍵檔案與架構說明
- `GAME_SPEC.md`：單一事實來源（Single Source of Truth）遊戲規格書，標註 `[LOCKED]` / `[TUNABLE]` / `[EXTENSIBLE]` 與高風險防回退清單。
- `package.json`：專案版本號（`1.4.1`）與指令（`dev`、`build`、`build:offline`、`lint`）。
- `metadata.json`：AI Studio Applet 名稱與描述（《三界御劍行》，鎖定不可更名）。
- `src/App.tsx`：七態狀態機（`MAP_SCREEN`、`BUNKER_MENU`、`CHARACTER_HUB`、`BATTLE_SCREEN`、`STAGE_CLEAR`、`GAME_OVER`、`ALL_CLEAR`）、全域存檔／音效同步、戰鬥中 `ESC` 暫停切換與各面板事件串接。
- `src/data/stages.ts`：9 層關卡設定、界域主題與 AI 行為定義。
- `src/data/rpg.ts`：武器／裝甲／丹藥表、1.5× 登塔成長公式、飛空與移速分檔、秘境伏魔動態裸裝公式、6 種劍氣色彩（`SWORD_QI_COLORS`）、9 關高對比敵人色盤（`STAGE_ENEMY_PALETTES`）、妖氣彈霓虹配色，以及跳躍／連擊暴擊／魔核破綻／全破陣／洗點常數。
- `src/data/bunkerBackdrops.ts`：雙模式通用九關背景圖對照表（`STAGE_BACKGROUNDS`）、外框自動裁切參數與統一壓暗係數（`STAGE_BACKDROP_BRIGHTNESS = 0.85`）。
- `src/game/saveManager.ts`：`SaveManager` v2 持久化（`three_realms_sword_progress_v2`、自動遷移 v1）、`SaveStorageAdapter` 擴充介面、NG+ 單模式重置、徹底洗髓與 `SJYJ2:<fnv1a>:<base64>` 跨裝置引魂玉簡碼。
- `src/game/audio.ts`：純 Web Audio API 合成音效引擎（17 組音效，含 `playJump`、`playCritHit`、`playCoreBreak`、`playAllCoversBroken`）。
- `src/game/models.ts`：主角 3D 實握仙劍與 Socket 裝備外觀套用、九關高對比敵人模型／雙向 `BackSide` 描邊／妖陣光環、魔王胸口魔核、高對比霓虹拖尾妖氣彈，以及 `mountStageBackdropPlane`。
- `src/game/bunkerModels.ts`：秘境伏魔 9 處可逐步破壞古風建築／酒桶／道具與 4 階段剝落／爆炸廢墟模型。
- `src/game/heroSprite.ts` / `src/game/textures.ts`：程式化手繪水墨主角關節 Alpha 貼圖與場景 Canvas 貼圖。
- `src/game/mapPainter.ts`：程式化手繪水墨備援古卷繪製器。
- `src/game/battleEngine.ts`：「九天登仙」3D 推進戰鬥引擎（跟隨鏡頭、10 怪、地面＋飛空、跳躍鎖定拋物線、自動連發、連擊暴擊、魔核破綻、暫停與即時設定熱更新）。
- `src/game/bunkerBattleEngine.ts`：「秘境伏魔」獨立靜止戰場引擎（30 怪 6 波、9 處可破壞掩體與連鎖傾塌、跳躍越過矮掩體射擊、全破陣 3 秒 +20% 易傷）。
- `src/game/offlineDownload.ts`：線上預覽一鍵下載離線單檔 HTML 工具（離線版自動隱藏按鈕）。
- `src/components/ScrollMap.tsx`：540×2360 直向長卷《三界九天圖》、嚴格垂直中軸 9 層節點、雙底圖切換與 1.22s 攀升動畫。
- `src/components/BunkerStageMenu.tsx`：秘境九重關選單面板與雙向同步掩體設定。
- `src/components/CharacterHub.tsx`：洞府整備三頁籤（屬性含 50 靈石洗髓重修／3D 可旋轉預覽裝備欄／仙坊商店）。
- `src/components/BattleView.tsx`：WebGL 掛載層、2D `hud-canvas`（`20px` 八卦準星＋浮動傷害／暴擊／弱點字）、主角頭頂血條、深墨丹藥快捷列、連擊暴擊面板與行動端「躍」鍵。
- `src/components/SettingsModal.tsx`：古卷「仙府設定」統一面板（音效與震動／單擊自動連發／6 色劍氣／秘境掩體雙向設定）。
- `src/components/TransferModal.tsx`：跨裝置「引魂玉簡碼」匯出／匯入介面。
- `scripts/build-offline.mjs` & `打包離線版.bat`：Windows 單檔離線 HTML 打包腳本（同步輸出至 `dist-offline/三界御劍行-離線單檔版.html` 與 `public/sanjie-yujian-offline.html`，約 12.26 MB）。
- `.github/workflows/build-offline.yml`：推送 `main` / `master` 時以 Node.js 24 自動打包，更新固定標籤 `latest-offline` 之 Release 附件並保留 30 天 Artifacts。

## 3. 已定案的技術決策與鐵律（不可隨意更動）
- **純前端離線優先**：零後端、零外部 API 依賴；所有 JS 須編譯為非模組化經典腳本（IIFE），所有 CSS、古卷原圖（215.9 KB）與 9 關背景圖（8.09 MB，優先讀 `src/assets/stages/stage_N.*` 覆寫，否則回落 `public/assets/aistudio/`）全數轉 Base64 內嵌，並移除遠端 Google Fonts 確保 `file://` 雙擊零 CORS 錯誤。
- **視覺美學紅線**：延續古卷宣紙與暗金錦緞風格、統一使用方正邊角（禁用 `rounded-full` 膠囊按鈕）；**WebGL 上方嚴禁使用 `backdrop-filter` / `backdrop-blur`**；嚴禁原生 `window.alert` / `window.confirm` / `window.open`（所有確認皆採頁面內嵌古卷彈窗）；不放 FPS／系統日誌／遙測燈。
- **核心戰鬥與 UI 鎖定值**：
  - 主角戰鬥體積縮放 `HERO_SCALE = 2 / 3`（洞府 3D 預覽維持 `1.0`）。
  - 2D 八卦準星直徑 `20px`（原 10px 放大 2×）；長尖四面菱形劍氣（5 階寬度、6 色自訂、**純淨發射禁用劍旁藍色泡泡**）。
  - 操控分工：`A/D` 或 `←/→` 橫移、`Space`（與行動端「躍」鍵）**僅供地面起跳**（`JUMP_VEL_Y = 8.1`、`JUMP_GRAVITY = 28`、最高約 `1.17` 單位、微滯空 `|velY| < 1.2` / `0.12s`、**起跳鎖定拋物線軌跡，滯空禁用左右轉向**）、`ESC` 暫停並開關「仙府設定」。
  - 敵方妖氣彈碰撞半徑嚴格維持**普通 `0.18`、魔王 `0.28`**，外觀具白核 `#FFFFFF`＋粗黑雙圈 `#0A080C`＋霓虹外殼（亮關 `#FF1E7A`／第 4 關 `#00FFB3`／第 9 關與魔王 `#FFAE00`）＋`1.4` 單位漸層拖尾光軌。
  - 雙模式 9 關背景圖亮度統一壓暗至 `0.85`；敵人常駐滿格鮮紅 `#D6241C`／扣血純黑 `#050505` 血條；2×2「斬妖成功」硃砂方印橫向排字（上「斬妖」下「成功」）；左下丹藥欄採深墨高對比底 `rgba(26, 23, 20, 0.82)` 與暖米字 `#F5EBD4`。
- **雙模式存檔相容**：`SaveManager` v2 共用角色等級、屬性、靈石、裝備、丹藥與偏好設定，僅分開記錄登塔與秘境關卡進度；NG+「重頭再戰」只重置當前模式關卡。
- **地圖嚴格中軸**：`540 × 2360` 邏輯畫布，`AXIS_X = 270` 垂直等距 9 節點（`Y: 1718 -> 505`），攀升動畫 `1220ms` 僅改動 Y 座標。
- **GitHub 慣例**：所有 commit message 一律使用繁體中文；`devDependencies.esbuild` 維持 `^0.28.0`；Release 固定標籤 `latest-offline`，附件檔名 `三界御劍行-離線單檔版.html`。

## 4. 踩坑紀錄與已解決的 Bug（避免重蹈覆轍）
- **[離線單檔開啟黑畫面（jsxDEV 洩漏）]**：Vite 開發環境下 `@vitejs/plugin-react` 會引入 `react/jsx-dev-runtime`（`jsxDEV`），於生產 IIFE 離線檔匯出為空導致黑屏 → **[解決方案]**：在 `scripts/build-offline.mjs` 最頂端**先設定 `process.env.NODE_ENV = 'production'`** 再動態 `import` Vite 外掛，並於建置後以正則驗證不含 `jsxDEV`。
- **[內嵌 JS 被 HTML 解析器截斷或 `$&` 展開毀損]**：壓縮後 JS 內含 `</script`、`<!--` 或 `$&`/`$1` 序列，直接用字串 `replace` 插入 `index.html` 會破壞腳本 → **[解決方案]**：跳脫 `</script` 為 `<\/script`、`<!--` 為 `\x3c!--`，改用 `replace(tag, () => ...)` 函式回呼插入，並用 `new Function(safeJs)` 驗證經典腳本語法與恰有 1 個 `</script>`。
- **[切換設定導致 WebGL 場景重建閃爍／掉進度]**：若將 `runtimeSettings` 放入 `BattleView.tsx` 建立 Three.js 引擎的 `useEffect` 依賴陣列，改劍氣顏色或開關震動會重開整場戰鬥 → **[解決方案]**：改用獨立輕量 `useEffect` 呼叫 `engineRef.current?.updateSettings(...)` 與 `setPaused(...)` 進行即時熱更新，並以 `ref` 提供開戰初始快照。
- **[妖氣彈拖尾方向顛倒]**：拖尾面片若沿本地 `+Z` 繪製會跑到子彈前方 → **[解決方案]**：在 `createEnemyProjectile` 中固定寬頭位於 `z = -0.04`、漸層透明尖尾延伸至 `z = -1.44`（本地 `-Z`），雙引擎每幀呼叫 `mesh.lookAt(pos + vel)` 使 `+Z` 朝向飛行方向。
- **[跳躍高度減半後秘境難以越過前景矮掩體]**：原跳躍最高 `2.35` 單位時越障門檻為 `playerY > 0.85`，高度減半至 `1.17` 單位後視窗過窄 → **[解決方案]**：將 `bunkerBattleEngine.ts` 三處越過低矮掩體（`y <= 0.1 && height <= 2.65`）的判定門檻等比調降至 `playerY > 0.55`。
- **[原地立定跳受水平阻尼殘值影響微飄移]**：放開方向鍵瞬間 `playerVelX` 可能仍留有極小阻尼尾數，若直接鎖入 `airborneVelX` 會導致原地跳緩慢側移 → **[解決方案]**：地面狀態當 `input === 0 && Math.abs(playerVelX) < 0.12` 時立即歸零，再進行起跳速度鎖定。
- **[工作區無 `.git` 目錄]**：AI Studio 容器內未初始化 git repository → **[解決方案]**：切勿於終端執行 `git` 指令，改由使用者透過 Sync to GitHub 介面搭配提供的中文 Commit Message 推送。

## 5. 版本更迭與中文 Commit 紀錄 (Version History)
- **v1.4.1**（2026-12-08）：`調整跳躍高度減半並鎖定空中拋物線軌跡，更新規格書與專案記憶檔` — 將 `JUMP_VEL_Y` 由 `11.5` 調降為 `8.1`（最高約 `1.17` 單位）、微滯空改為 `|velY| < 1.2` / `0.12s`；雙戰鬥引擎新增 `airborneVelX` 起跳鎖定水平慣性（滯空忽略左右輸入、觸邊歸零、落地恢復操控）；下修秘境越矮掩體門檻至 `0.55`；更新 `package.json` 版本號、`GAME_SPEC.md`、重建離線單檔並建立 `PROJECT_NOTES.md`。
- **v1.4.0**（2026-12-07）：`新增仙府設定頁與ESC暫停、九關降亮背景、高對比敵彈分離、空白鍵跳躍與戰鬥體驗優化` — 新增 `SettingsModal`（統一收納全站靜音鈕、音效／震動／單擊自動連發／6 色劍氣／秘境掩體雙向設定）與 `ESC` 戰鬥自動暫停；雙模式掛載九關降亮（`0.85`）背景圖；實作敵人九關互補色盤、雙向描邊、妖陣光環與霓虹拖尾妖氣彈；新增 `Space`／行動端「躍」鍵跳躍、連擊暴擊（每 10 擊 +15%、1.8× 傷）、第 9 關魔王魔核破綻（3× 傷）、秘境全破陣 3 秒 +20% 易傷、洞府 50 靈石洗髓重修與深墨丹藥快捷列；擴充 `SaveManager` v2 設定欄位與 4 組合成音效。
- **v1.3.0**（2026-12-06）：`新增秘境伏魔靜止戰場模式與九關專屬手繪水墨背景圖內嵌` — 新增獨立 `BUNKER_MENU` 與 `BunkerBattleEngine`（30 怪 6 波、9 處可逐步破壞街機樓閣與酒桶、連鎖傾塌、可自訂 1～99 受打擊次數或 1.2× 動態血量、動態裸裝相對公式）；內嵌 9 張關卡專屬水墨背景圖至離線單檔 HTML 並確保下載按鈕正常顯示。
- **v1.2.0**（2026-12-06）：`優化純淨劍氣、飛空敵人與移速曲線，縮小主角體積並放大八卦準星` — 移除劍旁藍色發射泡泡；新增地面＋飛空混合刷怪與移速調整（降速 2 倍、每關 +10%、同關 5 檔 10%～50% 差異）；主角戰鬥體積縮小 1/3（`HERO_SCALE = 2/3`）；八卦準星放大 2 倍至 `20px`。
- **v1.1.0**（2026-12-06）：`實作洞府整備系統、1.5倍指數成長、主角頭頂血條與跨裝置引魂玉簡碼` — 新增 `CHARACTER_HUB`（修為屬性加點／3D 預覽 Socket 換裝／仙坊商店）、5 階寬度劍氣、1.5× 敵人指數成長、頭頂投影數值血條（移除舊版左上三綠珠）、靈石噴灑吸取結算與 `SaveManager` v2 / `SJYJ2:` 跨裝置引繼。
- **v1.0.0**（2026-12-06）：`初始化三界御劍行古卷地圖、3D御劍戰鬥與離線單檔自動打包` — 完成 540×2360 直向《三界九天圖》9 層中軸攀升、關節化水墨劍修與 9 關 3D 推進戰鬥、2×2「斬妖成功」硃砂方印、Web Audio 基礎音效、Windows 單檔離線 HTML 打包腳本與 GitHub Actions 自動發佈。

## 6. 目前進度與待辦事項 (Next Steps)
- [x] 九天登仙（9 層直向長卷攀升＋3D 推進戰鬥＋1.5× 指數成長＋飛空混合刷怪）
- [x] 秘境伏魔（靜止街機戰場＋30 怪 6 波＋9 處可逐步破壞建築／連鎖傾塌＋雙向掩體設定）
- [x] 洞府整備（屬性加點／50 靈石洗髓重修／3D 預覽 Socket 換裝／仙坊商店）
- [x] 古卷「仙府設定」統一面板、`ESC` 戰鬥自動暫停、單擊自動連發與 6 種即時劍氣色彩
- [x] 雙模式九關專屬降亮（`0.85`）手繪背景圖與敵人／妖氣彈高對比視覺分離系統
- [x] `Space`／行動端「躍」鍵跳躍（半高 `1.17` 單位＋起跳鎖定拋物線、空中禁用轉向）
- [x] 連擊暴擊、第 9 關魔王魔核破綻（3× 弱點）與秘境九掩體全破陣易傷提示
- [x] `SaveManager` v2 自動存檔、`SJYJ2:` 跨裝置引魂玉簡碼與 Windows 離線單檔 HTML（12.26 MB）
- [x] 同步更新 `GAME_SPEC.md` 與建立 `PROJECT_NOTES.md`（`v1.4.1`）
- [ ] 同步更新 `README.md` 與 `.github/workflows/build-offline.yml` 內的遊戲操作說明（補上 `Space` 跳躍、`Q/E` 丹藥與 `ESC` 暫停設定）
- [ ] （可選擴充）通關評級（甲／乙／丙）與最高連擊／無傷紀錄顯示
- [ ] （可選擴充）妖魔圖鑑卷軸、難度選擇（凡境／靈境／劫境）或主動劍訣技能
