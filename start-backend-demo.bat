@echo off
title RailAI Backend (Demo)
cd /d "%~dp0"
set DEMO_MODE=true
call conda activate rail_ai
uvicorn main:app --reload --host 0.0.0.0 --port 8000
pause
