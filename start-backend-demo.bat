@echo off
title RailAI Backend (Demo)
cd /d "D:\projects\web code\rail_ai\backend"
set DEMO_MODE=true
echo [Backend] DEMO_MODE=%DEMO_MODE%
echo [Backend] Activating conda...
call conda activate rail_ai
echo [Backend] Conda activated, starting uvicorn...
uvicorn main:app --reload --host 0.0.0.0 --port 8000
pause
