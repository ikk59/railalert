@echo off
cd /d "%~dp0backend"
set DEMO_MODE=true
if exist "%~dp0.venv\Scripts\activate.bat" call "%~dp0.venv\Scripts\activate.bat"
uvicorn main:app --reload --host 0.0.0.0 --port 8000
pause
