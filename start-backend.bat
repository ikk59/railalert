@echo off
title RailAI Backend
cd /d "%~dp0backend"
if exist "%~dp0.venv\Scripts\activate.bat" call "%~dp0.venv\Scripts\activate.bat"
uvicorn main:app --reload --host 0.0.0.0 --port 8000
pause
