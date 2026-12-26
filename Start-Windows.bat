@echo off
cd /d "%~dp0"
docker compose up --build -d
if errorlevel 1 (
 echo Open Docker Desktop and wait for the engine to start before trying again.
 pause
 exit /b 1
)
start "" http://localhost:8080
pause
