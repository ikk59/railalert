@echo off
title RailAI MQTT Broker
net start mosquitto
if %errorlevel% neq 0 (
    echo Mosquitto already running or failed to start
) else (
    echo Mosquitto started successfully
)
pause
