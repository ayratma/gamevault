@echo off
setlocal
cd /d "%~dp0"
set GV_PORT=8090
if not exist "node.exe" (
  echo [!] node.exe bulunamadi. Zip dosyasini eksiksiz cikardiginizdan emin olun.
  pause
  exit /b 1
)
echo GAMEVAULT baslatiliyor... http://127.0.0.1:8090
start "" /b "%~dp0node.exe" "%~dp0server\server.js"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8090/"
echo.
echo GAMEVAULT calisiyor: http://127.0.0.1:8090
echo Bu pencereyi kapatirsaniz sunucu durur. Verileriniz server\data klasorunde saklanir.
pause
