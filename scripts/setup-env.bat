@echo off
rem Setup for refresh.bat (fetching without Docker, e.g. from Windows Task Scheduler):
rem creates .venv, installs Python packages and Chromium (first run only).
rem Usage: call scripts\setup-env.bat   (from the project root). Sets ERRORLEVEL 1 on failure.
set PYTHONUTF8=1
set "PY=.venv\Scripts\python.exe"

if not exist "%PY%" (
  echo First run - creating the Python environment, this takes 1-3 minutes...
  rem The project uses Python 3.13 (the same version as the Docker image).
  where py >nul 2>nul
  if not errorlevel 1 (
    py -3.13 -m venv .venv
  ) else (
    python -m venv .venv
  )
)
if not exist "%PY%" (
  echo.
  echo Python was not found. Install Python 3.13 from https://www.python.org
  echo and tick "Add python.exe to PATH" during installation. Then run this file again.
  exit /b 1
)

rem .venv\.installed holds a copy of requirements.txt from the last install, so new dependencies
rem (e.g. after an update) are installed automatically.
if exist ".venv\.installed" (
  "%SystemRoot%\System32\fc.exe" /b backend\requirements.txt ".venv\.installed" >nul 2>nul
  if not errorlevel 1 exit /b 0
  echo Requirements changed - updating Python packages...
)
echo Installing Python packages...
"%PY%" -m pip install --upgrade pip >nul
"%PY%" -m pip install -r backend\requirements.txt
if errorlevel 1 (
  echo.
  echo Installing Python packages failed - check your internet connection and try again.
  exit /b 1
)
echo Installing the Chromium browser for Playwright...
"%PY%" -m playwright install chromium
if errorlevel 1 (
  echo.
  echo Installing Chromium failed - check your internet connection and try again.
  exit /b 1
)
copy /y backend\requirements.txt ".venv\.installed" >nul
exit /b 0
