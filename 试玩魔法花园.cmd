@echo off
setlocal
cd /d "%~dp0"
if not exist "build\web-mobile\index.html" (
    echo Please build Web Mobile in Cocos Creator 3.8.8 first.
    pause
    exit /b 1
)
node -e "fetch('http://127.0.0.1:7539/').then(async r=>process.exit((await r.text()).includes('GameCanvas')?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
    start "" "http://127.0.0.1:7539/"
    exit /b 0
)
set PORT=7539
start "" "http://127.0.0.1:7539/"
node tools\preview.mjs
if errorlevel 1 pause
