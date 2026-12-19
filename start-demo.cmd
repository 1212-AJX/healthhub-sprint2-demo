@echo off
rem HealthHub Sprint 2 frontend demo - one-click local server
rem Double-click this file. Keep the black window open while testing.
cd /d "%~dp0"
netstat -ano | findstr /R ":8000 .*LISTENING" >nul 2>&1
if errorlevel 1 (
  start "" "http://localhost:8000/"
  python -m http.server 8000 --bind 127.0.0.1
) else (
  echo Port 8000 is already serving - opening the browser only.
  start "" "http://localhost:8000/"
  timeout /t 2 >nul
)
