@echo off
rem Starts the panel: http://127.0.0.1:5055
chcp 65001 >nul
cd /d "%~dp0.."
title Job offers - panel
call scripts\setup-env.bat || (pause & exit /b 1)

if not exist "frontend\dist\index.html" (
  where npm >nul 2>nul
  if errorlevel 1 (
    echo.
    echo The panel is not built yet ^(frontend\dist is missing^). Install Node.js LTS from https://nodejs.org
    echo and run this file again - the panel will be built automatically.
    pause
    exit /b 1
  )
  echo Building the panel ^(React^) - first run only...
  pushd frontend
  call npm ci
  if errorlevel 1 (
    popd
    echo Installing frontend packages failed - check your internet connection and try again.
    pause
    exit /b 1
  )
  call npm run build
  if errorlevel 1 (
    popd
    echo Building the panel failed - see the messages above.
    pause
    exit /b 1
  )
  popd
)

"%PY%" backend\app.py
pause
