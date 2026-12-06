@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ==================================================
echo   《三界御劍行》Windows 離線單檔 HTML 打包工具
echo ==================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [錯誤] 尚未安裝 Node.js！
  echo 請先至 https://nodejs.org/ 下載並安裝 LTS 版本後再執行此檔。
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/2] 首次執行，正在安裝必要套件，請稍候...
  call npm install
  if errorlevel 1 (
    echo [錯誤] 套件安裝失敗，請確認網路連線後重試。
    pause
    exit /b 1
  )
) else (
  echo [1/2] 已偵測到 node_modules，略過安裝。
)

echo [2/2] 正在打包完全離線單檔 HTML...
call npm run build:offline
if errorlevel 1 (
  echo [錯誤] 離線打包失敗，請查看上方訊息。
  pause
  exit /b 1
)

echo.
echo [完成] 已產生離線單檔：dist-offline\三界御劍行-離線單檔版.html
echo 直接雙擊該 HTML 檔即可在瀏覽器離線遊玩！
echo.
explorer "dist-offline"
pause
