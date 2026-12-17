@echo off
rem Shared by check-starred.bat / check-interesting.bat / diagnostics.bat: runs a backend module inside the
rem running Docker backend container, on the same data as the panel.
rem Usage: call scripts\in-docker.bat scraper.jobs.check_offers starred   (from the project root)
where docker >nul 2>nul
if errorlevel 1 (
  echo Docker was not found. Install Docker Desktop and start the app with:  docker compose up -d --build
  exit /b 1
)
docker compose exec backend python -m %*
if errorlevel 1 (
  echo.
  echo The command failed. Is the app running? Start it with:  docker compose up -d
  exit /b 1
)
exit /b 0
