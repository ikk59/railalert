@echo off
title RailAI Demo Mode

echo ========================================
echo   RailAI Demo Mode
echo ========================================
echo.
echo Demo data: 1 event / 4 seconds
echo No MQTT Broker needed
echo.

echo [1/2] Starting Backend...
start "RailAI Backend" /D "%~dp0backend" cmd /c "set DEMO_MODE=true && call conda activate rail_ai && uvicorn main:app --reload --host 0.0.0.0 --port 8000"
timeout /t 5 /nobreak >nul

echo [2/2] Starting Frontend...
start "RailAI Frontend" /D "%~dp0frontend" cmd /c "npm run dev"
timeout /t 3 /nobreak >nul

echo.
echo ========================================
echo   Demo Mode started!
echo   Frontend:  http://localhost:3000
echo   Backend:   http://localhost:8000
echo ========================================
echo.
echo Close each window to stop services.
timeout /t 3
start http://localhost:3000
