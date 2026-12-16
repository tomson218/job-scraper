@echo off
rem Checks whether your starred (favourite) offers are still online and lists the ones that are gone.
rem Gone offers leave the starred / interesting lists (the note says why). Runs inside the Docker backend container.
chcp 65001 >nul
cd /d "%~dp0.."
title Job offers - check starred offers
call scripts\in-docker.bat scraper.jobs.check_offers starred
pause
