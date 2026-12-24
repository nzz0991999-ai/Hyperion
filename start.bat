@echo off
setlocal
title HYPERION QUANTUM NANITE CORE
cd /d "%~dp0"

netstat -ano | findstr ":8765 " | findstr "LISTENING" >nul 2>&1
if not errorlevel 1 goto open_app

py -c "import sys" >nul 2>&1
if not errorlevel 1 (
  start /min "HYPERION Server" py "%~dp0server.py" 8765
  goto wait_app
)
python -c "import sys" >nul 2>&1
if not errorlevel 1 (
  start /min "HYPERION Server" python "%~dp0server.py" 8765
  goto wait_app
)
start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0server.ps1" -Port 8765

:wait_app
timeout /t 1 /nobreak >nul

:open_app
start "" "http://127.0.0.1:8765"
exit /b 0
