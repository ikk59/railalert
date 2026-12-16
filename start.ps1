# RailAI System - One-click Start Script (Single Window)

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  RailAI System - One-click Start" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: Start MQTT Broker
Write-Host "[1/3] Starting MQTT Broker (Mosquitto)..." -ForegroundColor Yellow
try {
    $mosquitto = Start-Process -FilePath "net" -ArgumentList "start mosquitto" -PassThru -WindowStyle Hidden
    Start-Sleep -Seconds 1
    Write-Host "  + Mosquitto started" -ForegroundColor Green
} catch {
    Write-Host "  ! Mosquitto already running or failed" -ForegroundColor Red
}
Write-Host ""

# Step 2: Start Backend
Write-Host "[2/3] Starting Backend (FastAPI)..." -ForegroundColor Yellow
$backendPath = Join-Path $PSScriptRoot "backend"
$venvActivate = Join-Path $PSScriptRoot ".venv\Scripts\Activate.ps1"
$backendJob = Start-Job -ScriptBlock {
    param($path, $activate)
    Set-Location $path
    if (Test-Path -LiteralPath $activate) { & $activate }
    uvicorn main:app --reload --host 0.0.0.0 --port 8000
} -ArgumentList $backendPath, $venvActivate
Start-Sleep -Seconds 3
Write-Host "  + Backend started (Job ID: $($backendJob.Id))" -ForegroundColor Green
Write-Host ""

# Step 3: Start Frontend
Write-Host "[3/3] Starting Frontend (Vite)..." -ForegroundColor Yellow
$frontendPath = Join-Path $PSScriptRoot "frontend"
$frontendJob = Start-Job -ScriptBlock {
    param($path)
    Set-Location $path
    npm run dev
} -ArgumentList $frontendPath
Start-Sleep -Seconds 3
Write-Host "  + Frontend started (Job ID: $($frontendJob.Id))" -ForegroundColor Green
Write-Host ""

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  All services started!" -ForegroundColor Green
Write-Host ""
Write-Host "  Frontend:  http://localhost:3000" -ForegroundColor White
Write-Host "  Backend:   http://localhost:8000" -ForegroundColor White
Write-Host "  API Docs:  http://localhost:8000/docs" -ForegroundColor White
Write-Host ""
Write-Host "  Backend Job ID: $($backendJob.Id)" -ForegroundColor Gray
Write-Host "  Frontend Job ID: $($frontendJob.Id)" -ForegroundColor Gray
Write-Host ""
Write-Host "  To stop: Run 'Stop-Process -Id <job_id>' or close this window" -ForegroundColor Gray
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Open browser
Start-Process "http://localhost:3000"

# Keep window open and show logs
Write-Host "Press Ctrl+C to stop all services and exit..." -ForegroundColor Yellow
Write-Host ""

try {
    while ($true) {
        Start-Sleep -Seconds 5
        $backendOutput = Receive-Job $backendJob -ErrorAction SilentlyContinue
        $frontendOutput = Receive-Job $frontendJob -ErrorAction SilentlyContinue
        if ($backendOutput) { Write-Host "[Backend] $backendOutput" -ForegroundColor DarkGray }
        if ($frontendOutput) { Write-Host "[Frontend] $frontendOutput" -ForegroundColor DarkGray }
    }
} finally {
    Write-Host ""
    Write-Host "Stopping services..." -ForegroundColor Yellow
    Stop-Job $backendJob -ErrorAction SilentlyContinue
    Stop-Job $frontendJob -ErrorAction SilentlyContinue
    Remove-Job $backendJob -ErrorAction SilentlyContinue
    Remove-Job $frontendJob -ErrorAction SilentlyContinue
    Write-Host "All services stopped." -ForegroundColor Green
}
