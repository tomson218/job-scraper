@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONUTF8=1
if not exist ".venv\Scripts\python.exe" (
  echo Pierwsze uruchomienie - tworze srodowisko Pythona, to potrwa 1-3 minuty...
  where py >nul 2>nul
  if not errorlevel 1 (
    py -3 -m venv .venv
  ) else (
    python -m venv .venv
  )
)
if not exist ".venv\Scripts\python.exe" (
  echo.
  echo Nie znaleziono Pythona. Zainstaluj Python 3.10 lub nowszy ze strony python.org
  echo i przy instalacji zaznacz opcje "Add python.exe to PATH". Potem uruchom ten plik ponownie.
  pause
  exit /b 1
)
if not exist ".venv\.zainstalowane" (
  echo Instaluje biblioteki...
  ".venv\Scripts\python.exe" -m pip install --upgrade pip >nul
  ".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt
  if errorlevel 1 (
    echo Instalacja bibliotek nie powiodla sie - sprawdz polaczenie z internetem.
    pause
    exit /b 1
  )
  echo Instaluje przegladarke Chromium dla Playwright...
  ".venv\Scripts\python.exe" -m playwright install chromium
  echo ok> ".venv\.zainstalowane"
)
if not exist "frontend\dist\index.html" (
  where npm >nul 2>nul
  if errorlevel 1 (
    echo.
    echo Brak zbudowanego panelu ^(frontend\dist^). Zainstaluj Node.js LTS ze strony nodejs.org
    echo i uruchom ten plik ponownie - panel zbuduje sie sam.
    pause
    exit /b 1
  )
  echo Buduje panel ^(React^) - tylko za pierwszym razem...
  pushd frontend
  call npm ci
  call npm run build
  popd
)
title Oferty pracy - panel
".venv\Scripts\python.exe" backend\app.py
pause
