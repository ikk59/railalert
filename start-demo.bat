@echo off
title RailAI Demo Mode
echo ========================================
echo   RailAI Demo Mode - 无需硬件启动
echo ========================================
echo.
echo 模拟数据流：每 4 秒生成一条检测事件
echo MQTT Broker：不启动（使用模拟数据）
echo.

cd /d "D:\projects\web code\rail_ai"

REM 启动后端（Demo Mode）
echo [1/2] Starting Backend (Demo Mode)...
start "RailAI Backend (Demo)" cmd /c "cd /d D:\projects\web code\rail_ai\backend && set DEMO_MODE=true && conda activate rail_ai && uvicorn main:app --reload --host 0.0.0.0 --port 8000"
timeout /t 3 /nobreak >nul

REM 启动前端
echo [2/2] Starting Frontend...
start "RailAI Frontend" cmd /c "cd /d D:\projects\web code\rail_ai\frontend && npm run dev"
timeout /t 3 /nobreak >nul

echo.
echo ========================================
echo   Demo Mode 已启动！
echo.
echo   Frontend:  http://localhost:3000
echo   Backend:   http://localhost:8000
echo   API Docs:  http://localhost:8000/docs
echo ========================================
echo.
echo 关闭各命令窗口即可停止服务。
timeout /t 3
start http://localhost:3000
