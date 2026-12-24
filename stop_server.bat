@echo off
title HYPERION STOP LOCAL SERVER
echo Stopping HYPERION local server on port 8765...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":8765 " ^| findstr "LISTENING"') do (
  taskkill /F /PID %%a >nul 2>&1
)
echo Done.
timeout /t 1 /nobreak >nul
exit /b 0
