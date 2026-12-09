# 專案記憶檔 (PROJECT_NOTES)

## 1. 專案概述與當前版本
- **核心目標**：《三界御劍行》是一款古卷水墨風格、純前端零後端的 3D 第三人稱御劍斬妖網頁遊戲，包含直向《三界九天圖》9 層推進「九天登仙」與街機靜止掩體「秘境伏魔」雙模式，支援 Windows 雙擊單一離線 HTML 檔遊玩。
- **當前最新版本**：`v1.5.4`（`package.json` `"version": "1.5.4"`）
- **使用技術與套件**：
  - 核心框架：`react` `^19.0.1`、`react-dom` `^19.0.1`、`typescript` `^7.0.2`、`vite` `^8.3.0`、`@vitejs/plugin-react` `^6.1.1`
  - 3D 繪圖與音效：`three` `^0.187.0`、`@types/three` `^0.187.0`、零依賴原生 Web Audio API 合成器（22 組音效）
  - 樣式與圖示：`tailwindcss` `^4.3.3`、`@tailwindcss/vite` `^4.3.3`、`lucide-react` `^0.546.0`、`motion` `^12.23.24`
  - 打包／執行工具：`esbuild` `^0.28.0`（維持相容 Vite 8 與 `tsx`）、`tsx` `^4.21.0`

## 2. 關鍵檔案與架構說明
- `GAME_SPEC.md`：單一事實來源（Single Source of Truth）遊戲規格書，標註 `[LOCKED]` / `[TUNABLE]` / `[EXTENSIBLE]` 與高風險防回退清單。
- `package.json`：專案版本號（`1.5.4`）與指令（`dev`、`build`、`build:offline`、`lint`）。
- `metadata.json`：AI Studio Applet 名稱與描述（《三界御劍行》，鎖定不可更名）。
- `src/App.tsx`：七態狀態機（`MAP_SCREEN`、`BUNKER_MENU`、`CHARACTER_HUB`、`BATTLE_SCREEN`、`STAGE_CLEAR`、`GAME_OVER`、`ALL_CLEAR`）、全域存檔／音效／`doubleTapRoll`／`thunderTalismans` 同步、戰鬥中 `ESC` 暫停切換與 `ControlsGuideModal` 古卷操作說明串接。
- `src/data/stages.ts`：9 層關卡設定、界域主題與 AI 行為定義。
- `src/data/rpg.ts`：武器／裝甲／丹藥表、1.5× 登塔成長公式、飛空與移速分檔、雙模式靈石掉落（登塔 2~4／魔王 12；秘境 40% 噴 1~3）、秘境伏魔動態裸裝公式與三級耐久倍率（`BUNKER_COVER_TIER_MULT`: 0.4×/1.0×/2.0×）、五雷符（`200` 石單價／上限 `5`）／三才散射／禦風翻滾（`1.6s` 冷卻）／拆城破陣賞＋**夷為平地賞**（`BUNKER_FULL_CLEAR_STONE_BONUS_BASE = 20`）／過關折半自動拆靈石常數（`BUNKER_AUTO_CLEAR_STONES_BY_TIER`）、6 種劍氣色彩與 `doubleTapRoll`。
- `src/data/bunkerBackdrops.ts`：九天登仙 9 關 `.jfif`（`0.85` 壓暗）與秘境伏魔 3 界留白底圖（`bg_human` / `bg_spirit` / `bg_immortal`，`BUNKER_BACKDROP_BRIGHTNESS = 0.92`）。
- `src/game/saveManager.ts`：`SaveManager` v2 持久化（`three_realms_sword_progress_v2`，含 `doubleTapRoll` 與 `thunderTalismans`）、`SJYJ2:` 跨裝置引魂玉簡碼。
- `src/game/audio.ts`：純 Web Audio API 合成音效引擎（22 組音效，含 `playThunderTalisman`、`playDodgeRoll`、`playBulletParry`、`playPickupCollect`、`playBuildingCollapse(tier)` 分級多層次轟隆崩塌聲，噪訊緩衝 `1.0s`）。
- `src/game/models.ts` / `src/game/heroSprite.ts`：**8 關節動態水墨「玄白交錯・勁裝劍修」**（`buildSwordsmanRig`、`animateSwordsmanRig`、3D Socket 換裝）、九關高對比敵人與霓虹拖尾妖氣彈。
- `src/game/bunkerModels.ts`：載入 `src/assets/bunker/` 7 張物件圖與四邊泛洪自動去背（`loadCutoutInkTexture`）、**每關隨機抽籤 `6～10` 座不重疊三層景深建築群**（支援可重複抽籤、`flipX` 水平鏡像、`±8%` 比例微調、`Z` 軸錯位、`assignRowNonOverlappingX` 防重疊排版、`2～3` 座金／翠「藏寶微光」裂紋發光、獨立 `384×384` CanvasTexture、地基水平裁切平面 `clipPlane`、蜘蛛網龜裂與 `destination-out` 透明破洞、地面雜物 `1.6s` 後 `.dispose()`）。
- `src/game/battleEngine.ts`：「九天登仙」3D 推進戰鬥引擎（原版玩法與背景 100% 保留，升級套用 8 關節主角與敵彈 `0.75×` 減速）。
- `src/game/bunkerBattleEngine.ts`：「秘境伏魔」《荒野大鏢客》街機引擎（`localClippingEnabled` 0.65s 切底震顫沉降、0.12s/0.24s 三段階梯連鎖倒塌、分級大地鏡頭搖晃、地基 10～16 朵滾滾塵煙、30 怪 6 波三兵種、敵彈 `0.75×`＋火罐 `0.80×` 減速、**建築動態狙擊綁定與塌樓即時轉 `runner` 衝刺**、**兩階段掉寶：半血噴甘露/三才散射、全毀噴靈石/天雷符**、過關剩餘建物自下而上連鎖震垮＋自動吸取折半靈石、五雷清場符、劍氣劈彈、禦風翻滾 3 殘影、`≥80%` 拆城破陣賞與 `100%` 夷為平地賞）。
- `src/components/ControlsGuideModal.tsx` & `src/components/SettingsModal.tsx`：古卷雙頁籤設定／操作說明面板（PC 鍵鼠／手機觸控／秘境街機圖文對照）與 `doubleTapRoll` 開關。
- `src/components/ScrollMap.tsx` / `src/components/BunkerStageMenu.tsx` / `src/components/CharacterHub.tsx` / `src/components/BattleView.tsx`：雙模式地圖與選單（含操作說明入口）、洞府 1.0× 8 關節預覽、戰鬥右鍵攔截與五雷符／禦風閃／觸控按鍵。
- `scripts/build-offline.mjs` & `打包離線版.bat`：Windows 單檔離線 HTML 打包腳本（自動將 `src/assets/bunker/` 等靜態資源轉 Data URI 內嵌，確保 `file://` 不破圖）。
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
- **[建築破洞受擊後會自行補回]**：原本 `paintCoverDamage` 每次重繪時皆以 `baseCanvas` 覆蓋並重新隨機生成暫時破洞座標，且異步載入去背完成時曾暫歸零 `damageTier`，導致先前的 `destination-out` 破洞消失 → **[解決方案]**：於 `CoverMeshBundle` 新增持久化 `holes: CoverDamageHole[]` 與 `cracks: CoverDamageCrack[]`，每次受擊寫入歷史座標，重繪必採「原圖 ➔ 全部歷史裂紋 (`source-atop`) ➔ 全部歷史焦墨洞緣與 `destination-out` 鏤空」，並透過 `flushPendingCoverDamage` 確保 0.06s 節流尾端亦完整上畫。
- **[工作區無 `.git` 目錄]**：AI Studio 容器內未初始化 git repository → **[解決方案]**：切勿於終端執行 `git` 指令，改由使用者透過 Sync to GitHub 介面搭配提供的中文 Commit Message 推送。

## 5. 版本更迭與中文 Commit 紀錄 (Version History)
- **v1.5.4**（2026-12-09）：`下修雙模式敵彈飛速、實作秘境每關隨機 6～10 座建築與藏寶微光、兩階段掉寶、過關連鎖崩塌噴石及夷為平地賞` — 雙模式敵方妖氣彈飛速統一降為 `0.75×`（減慢 25%，壽命延至 `6.5s`）且秘境妖火罐飛行同步減速 20%（`0.80×`）；重構 `buildDestructibleLayout` 為三層景深抽籤（每關隨機 6～10 座不重疊建築，支援重複抽取、水平鏡像 `flipX`、`±8%` 尺寸微調與 `2～3` 座金翠「藏寶微光」微粒閃爍）；狙擊怪改為依現存建物動態綁定座標，建物倒塌或全毀瞬間即時解除定點並轉為 `runner` 衝刺怪；實作兩階段打物掉寶（半血 `≤ 50%` 掉落 `甘露果`／`三才散射訣`，藏寶微光 100% 必掉；徹底崩塌僅以 18% 掉 `靈石袋`／`天雷符卷`）；過關瞬間剩餘建物自下而上每層 `0.10s`（上界 `1.15s`）連鎖震垮並噴出折半靈石自動吸取（音效節流 `0.16s`），若戰中手動拆毀 100% 額外頒發「夷為平地賞」。
- **v1.5.3**（2026-12-09）：`強化秘境伏魔荒野大鏢客式建築切底沉降震顫、分級大地搖晃、地基塵煙幕與多層次崩塌音效` — 在 `BunkerBattleEngine` 開啟 `renderer.localClippingEnabled = true`，為每棟建築套用 `THREE.Plane(new THREE.Vector3(0, 1, 0), -baseY)` 水平裁切面並將倒塌動畫升級為 **`0.65 秒`** 高頻劇烈橫向震顫＋加速 `-Y` 切底沉降（修正高樓層地面雜物高度對齊）；客棧 1F 全毀觸發 `0.12s` 二樓陽台、`0.24s` 飛簷屋頂階梯式三段連鎖崩落；新增 `large`（`0.55s`）／`medium`（`0.35s`）／`small`（`0.15s`）分級指數衰減大地鏡頭搖晃（尊重 `screenShake` 設定）與 **`10～16` 朵**共用 `CanvasTexture` 地基滾滾塵煙幕；同步擴充 `audio.ts` 噪訊緩衝至 `1.0s` 並升級 `playBuildingCollapse(tier)` 為重低音 `90Hz→28Hz`＋動態低通 `180Hz→45Hz`＋多段木石斷裂聲之分級多層次崩塌音效。
- **v1.5.2**（2026-12-09）：`平衡雙模式靈石經濟與秘境難度，重構五雷轟頂符為比例削血制與全局持久化庫存並上架仙坊` — 「五雷轟頂符」保留 100% 清場消彈並改為固定削血（普通妖魔最大氣血 45%、第 9 關魔王 10%、未毀景物 1 次耐久），同時將持有限額納入 `SaveManager` v2（`thunderTalismans` 初始 2／上限 5，相容舊 `SJYJ2:` 玉簡碼，過關不再自動補滿）並於洞府仙坊以 `200 靈石/張` 上架；大幅下修靈石掉落（秘境小怪 40% 噴 1~3、登塔小怪 2~4／魔王 12）與景物掉寶率（降至 18%，天雷符卷 8%、靈石袋 +10 佔 32%、甘露果 30%、三才散射 30%）；調整禦風翻滾冷卻至 1.6 秒、三才散射左右側翼傷害 60% 且單次齊射同目標至多 +1 連擊、秘境第 4～6 波敵方冷卻縮短 15% 與狙擊手 0.22 秒快狙前搖。
- **v1.5.1**（2026-12-08）：`修正秘境伏魔空白鍵改為禦風翻滾、縮短翻滾距離與左下快捷欄、修復建築破洞永久保留機制` — 「秘境伏魔」模式移除跳躍機制，將 `Space` 改綁為「禦風翻滾」（行動端移除「躍」鈕改用「閃」鈕）並將翻滾位移縮短 `1/3`（`11.0 單位/秒` × `0.36s`）；將左下 5 格快捷欄大幅縮小並貼齊極左下邊緣（`bottom-2 left-2`）、桌機鍵位提示移至極右下角且上方改為「景物 X / 16（基準 5 擊）」，確保前景中央主角 100% 無遮擋；於 `bunkerModels.ts` 實作持久化 `holes` / `cracks` 陣列與 0.06s 節流尾端補繪，徹底修復建築破洞在壓垮前復原消失之 Bug，同步更新古卷操作說明與 `GAME_SPEC.md`。
- **v1.5.0**（2026-12-08）：`實作雙模式 8 關節動態水墨主角與秘境伏魔大鏢客街機破陣大改版（手繪去背、三級耐久壓垮、五雷符、禦風翻滾與操作說明古卷）` — 重塑雙模式＋洞府預覽共用「8 關節玄白勁裝劍修」並加入轉向衝刺、彈簧慣性擺動與登雲縱跳躍；載入 `src/assets/bunker/` 10 張手繪水墨圖與四邊泛洪去背，建立 16 處無血條可破壞街景建築（小 0.4×／中 1.0×／大 2.0× 三級耐久、蜘蛛網龜裂＋透明破洞＋1.6 秒壓垮移除）；實作打物掉寶（三才散射訣／靈石／甘露／天雷符）、五雷轟頂清場符（右鍵/F/3）、劍氣劈散敵彈、禦風翻滾（Shift/雙擊 `A/D`＋3 殘影）、3 類動態兵種（含拋物線火罐預警圈）與 `≥80%` 拆城破陣賞；新增古卷《操作說明》彈窗及設定頁雙頁籤，擴充 5 組音效並驗證離線單檔打包。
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
- [x] `SaveManager` v2 自動存檔、`SJYJ2:` 跨裝置引魂玉簡碼與 Windows 離線單檔 HTML
- [x] 雙模式共用 8 關節動態水墨「玄白勁裝劍修」與洞府 1.0× 預覽同步（`v1.5.0`）
- [x] 秘境 10 張手繪水墨去背素材、70%～80% 無血條三級耐久建築群＋1.6 秒壓垮清空（`v1.5.0`）
- [x] 秘境《荒野大鏢客》街機機制（打物掉寶、五雷清場符、劍氣劈彈、禦風翻滾、3 兵種與拆城破陣賞）（`v1.5.0`）
- [x] 古卷《操作說明》彈窗與仙府設定雙頁籤切換（`v1.5.0`）
- [ ] 同步更新 `README.md` 內的遊戲操作說明
- [ ] （可選擴充）通關評級（甲／乙／丙）與最高連擊／無傷紀錄顯示
- [ ] （可選擴充）妖魔圖鑑卷軸與難度選擇（凡境／靈境／劫境）
