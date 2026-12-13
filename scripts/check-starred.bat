@echo off
rem Checks whether your starred (favourite) offers are still online and lists the ones that are gone.
rem The result is also saved in the panel (a gone offer is marked "probably expired").
chcp 65001 >nul
cd /d "%~dp0.."
title Job offers - check starred offers
call scripts\setup-env.bat || (pause & exit /b 1)
pushd backend
"..\%PY%" -m scraper.jobs.check_offers starred
popd
pause
