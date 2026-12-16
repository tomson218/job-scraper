@echo off
rem Tests every job board with one search phrase; the report is saved to data\diagnostics.txt.
rem Runs inside the Docker backend container.
chcp 65001 >nul
cd /d "%~dp0.."
title Job offers - diagnostics
call scripts\in-docker.bat scraper.jobs.diagnose %*
pause
