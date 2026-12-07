# 《三界御劍行》

古卷水墨風格直向《三界九天圖》與 3D 第三人稱御劍斬妖網頁遊戲，純前端運作、無須後端或 API 金鑰，可直接於 Windows 電腦完全離線遊玩。

## 如何在 Windows 電腦上執行（免安裝）

### 方式一：從預覽畫面一鍵下載（最快速）
1. 開啟遊戲《三界九天圖》主畫面（包含 Google AI Studio 預覽視窗）。
2. 點擊左下角（或窄螢幕上方）工具列的「**下載離線版**」按鈕。
3. 到 Windows「下載」資料夾找到 `三界御劍行-離線單檔版.html`，**雙擊左鍵**以 Chrome 或 Edge 開啟即可完全離線遊玩。

> 離線單檔版已完整內嵌 Three.js 3D 引擎、樣式表與古卷原圖，開啟後會自動隱藏「下載離線版」按鈕，並使用 Windows 內建的標楷體／新細明體確保斷網時即時顯示。

### 方式二：透過 GitHub 自動打包下載最新版（推薦用於持續更新與分享）
本專案已內建 GitHub Actions 自動化流程，每次將更新推送到 `main` 或 `master` 分支（或手動在 **Actions** 分頁觸發），約 1 分鐘內會自動完成打包：

1. 前往您的 GitHub 倉庫首頁，點擊右側 **Releases**。
2. 點開「**三界御劍行 — 最新 Windows 離線單檔版**」。
3. 直接點擊附件 **`三界御劍行-離線單檔版.html`** 即可下載雙擊遊玩（免解壓縮）。
4. 若需要舊版本，可前往 **Actions** 分頁點選該次建置紀錄，下載保留 30 天的歷史產物（Artifacts）。

#### 若 GitHub 自動發佈出現權限錯誤（首次設定檢查）
進入 GitHub 倉庫的 **Settings ➔ Actions ➔ General ➔ Workflow permissions**，勾選 **Read and write permissions** 並按 **Save**，再重新執行一次工作流程即可。

### 方式三：下載專案 ZIP 或本機自行重新打包
- **直接開玩**：解壓縮專案後，直接雙擊 `public/sanjie-yujian-offline.html` 即可離線開啟。
- **修改程式後重新打包**：安裝 [Node.js LTS](https://nodejs.org/) 後，直接雙擊根目錄的 **`打包離線版.bat`**，完成後會自動開啟 `dist-offline` 資料夾並產出最新的 `三界御劍行-離線單檔版.html`。
- **開發模式啟動**：
  ```bash
  npm install
  npm run dev
  ```
  啟動後於瀏覽器開啟 `http://localhost:3000`。

## 遊戲操作
- **`A / D` 或 `← / →`**：左右橫移閃避妖魔與遠程妖氣彈
- **滑鼠游標**：移動八卦準星瞄準（靠近妖魔提供輕微鎖定）
- **滑鼠左鍵（點擊或按住）**：連發長尖青金劍氣

## 開發備註
- **AI 交接／企劃擴充規格書**：請見 [`GAME_SPEC.md`](./GAME_SPEC.md)（完整記錄現行實作數值、已鎖定不可改動紅線、歷次定案微調與增量提示詞範本）。
- 上傳至 GitHub 時，commit message 請使用繁體中文註解。
- 常用指令：
  - `npm run build:offline`：打包單一離線 HTML（同步更新 `dist-offline/` 與 `public/sanjie-yujian-offline.html`）
  - `npm run build`：建置線上網頁版
  - `npm run lint`：執行 TypeScript 型別檢查
