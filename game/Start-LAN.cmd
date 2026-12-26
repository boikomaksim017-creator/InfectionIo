@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 20 or newer to start the LAN server.
  pause
  exit /b 1
)
node server/start.js
if errorlevel 1 pause
