@echo off
rem Fetches new offers without the panel (for Windows Task Scheduler) and checks whether
rem saved offers are still online. Output is appended to data\refresh.log.
chcp 65001 >nul
cd /d "%~dp0.."
call scripts\setup-env.bat || exit /b 1
if not exist data mkdir data
pushd backend
"..\%PY%" -m scraper.jobs.run >> "..\data\refresh.log" 2>&1
set RESULT=%ERRORLEVEL%
popd
exit /b %RESULT%
