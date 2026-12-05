# Starts Placement OS 2027 locally on Windows:
# 1) Checks Ollama at http://127.0.0.1:11434 (starts it if installed & stopped)
# 2) Starts the Local AI Bridge on http://127.0.0.1:3001
# 3) Starts the Vite React dashboard on http://127.0.0.1:5173

$ErrorActionPreference = "Continue"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$OllamaExe = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"

Write-Host "=== Placement OS 2027 Local Startup ===" -ForegroundColor Cyan

if (Test-Path $OllamaExe) {
  try {
    Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 2 | Out-Null
    Write-Host "[OK] Ollama is already running at http://127.0.0.1:11434" -ForegroundColor Green
  } catch {
    Write-Host "[INFO] Starting Ollama background server..." -ForegroundColor Yellow
    Start-Process -FilePath $OllamaExe -ArgumentList "serve" -WindowStyle Hidden
    Start-Sleep -Seconds 2
  }
} else {
  Write-Host "[WARN] Ollama executable not found at $OllamaExe. Non-AI job discovery & matching will still work." -ForegroundColor Yellow
}

Write-Host "[INFO] Starting Local AI Bridge (http://127.0.0.1:3001)..." -ForegroundColor Cyan
Start-Process -FilePath "powershell" -ArgumentList "-NoExit", "-Command", "cd '$RepoRoot'; npm run bridge"

Write-Host "[INFO] Starting Placement OS Vite Dashboard (http://127.0.0.1:5173)..." -ForegroundColor Cyan
Set-Location $RepoRoot
npm run dev
