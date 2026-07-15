@echo off
title RailAI Backend
cd /d "D:\projects\web code\rail_ai\backend"
call conda activate rail_ai
uvicorn main:app --reload --host 0.0.0.0 --port 8000
pause
