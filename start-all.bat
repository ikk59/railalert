@echo off
echo Starting all RailAI services...
echo.
echo [1/3] Starting MQTT Broker...
net start mosquitto >nul 2>&1
if errorlevel 1 echo MQTT Broker may already be running, or start Mosquitto manually.
timeout /t 2 /nobreak >nul

echo [2/3] Starting Backend...
start "RailAI Backend" "%~dp0start-backend.bat"
timeout /t 3 /nobreak >nul

echo [3/3] Starting Frontend...
start "RailAI Frontend" "%~dp0start-frontend.bat"
timeout /t 3 /nobreak >nul

echo.
echo All services started!
echo.
echo Frontend:  http://localhost:3000
echo Backend:   http://localhost:8000
echo API Docs:  http://localhost:8000/docs
echo.
echo Close each command window to stop services.
timeout /t 5
start http://localhost:3000
