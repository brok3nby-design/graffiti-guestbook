@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
  echo Graffiti needs Node.js 24 or newer. Install it from https://nodejs.org/ and try again.
  pause
  exit /b 1
)
echo Starting a local guestbook. Keep this window open while using Graffiti.
node --env-file-if-exists=.env server.js --preview
if errorlevel 1 pause
