@echo off
rem Tests every job board with one search phrase; the report is saved to data\diagnostics.txt.
chcp 65001 >nul
cd /d "%~dp0.."
title Job offers - diagnostics
call scripts\setup-env.bat || (pause & exit /b 1)
pushd backend
"..\%PY%" -m scraper.jobs.diagnose %*
popd
pause
