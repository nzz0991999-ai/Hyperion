@echo off
setlocal
title HYPERION MINI WIDGET
cd /d "%~dp0"

set "WIDGET_URL=http://127.0.0.1:8765/?widget=1&auto=1&eco=1&fps=30&input=1"
set "PROFILE_DIR=%LOCALAPPDATA%\HYPERION_Widget_Profile"
set "WIN_SIZE=400,256"
set "ANTI_OCCLUSION=--disable-features=CalculateNativeWinOcclusion --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --autoplay-policy=no-user-gesture-required"

REM 1. Start local static server if port 8765 is not already listening
netstat -ano | findstr ":8765 " | findstr "LISTENING" >nul 2>&1
if not errorlevel 1 goto launch_browser

py -c "import sys" >nul 2>&1
if not errorlevel 1 goto start_py
python -c "import sys" >nul 2>&1
if not errorlevel 1 goto start_python
start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0server.ps1" -Port 8765
goto wait_server

:start_py
start /min "HYPERION Server" py "%~dp0server.py" 8765
goto wait_server

:start_python
start /min "HYPERION Server" python "%~dp0server.py" 8765
goto wait_server

:wait_server
timeout /t 1 /nobreak >nul

:launch_browser
set "BROWSER_EXE="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER_EXE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER_EXE if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER_EXE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER_EXE if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER_EXE=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER_EXE if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "BROWSER_EXE=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"

if defined BROWSER_EXE goto open_app
start "" "%WIDGET_URL%"
exit /b 0

:open_app
start "" "%BROWSER_EXE%" "--app=%WIDGET_URL%" "--window-size=%WIN_SIZE%" "--user-data-dir=%PROFILE_DIR%" %ANTI_OCCLUSION%
exit /b 0
