# Registers a daily Windows Task Scheduler job at 09:00 AM to run scripts\windows\run-daily-scan.ps1
# Note: Windows Task Scheduler runs only when the PC is switched on (or wakes if configured).

param(
  [string]$Time = "09:00"
)

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$ScriptPath = Join-Path $RepoRoot "scripts\windows\run-daily-scan.ps1"
$TaskName = "PlacementOS2027-DailyJobScan"

$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$ScriptPath`""
$Trigger = New-ScheduledTaskTrigger -Daily -At $Time
$Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Description "Daily local job discovery scan for Placement OS 2027 (runs when PC is on)" -Force
Write-Host "[OK] Registered Windows Scheduled Task '$TaskName' daily at $Time." -ForegroundColor Green
