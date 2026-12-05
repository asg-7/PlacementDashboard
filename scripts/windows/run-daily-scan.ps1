# Runs a single daily local job discovery scan and writes results to private/local-scans/
# Note: Local scheduled scans run only when this Windows computer is powered on.

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Set-Location $RepoRoot

Write-Host "Running Placement OS local daily scan..." -ForegroundColor Cyan
node scripts/scan-jobs-local.mjs
