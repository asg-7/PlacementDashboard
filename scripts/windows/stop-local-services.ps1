# Safely stops the Local AI Bridge (port 3001) if running
$conns = Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue
if ($conns) {
  foreach ($c in $conns) {
    Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
    Write-Host "[OK] Stopped Local AI Bridge process $($c.OwningProcess) on port 3001." -ForegroundColor Green
  }
} else {
  Write-Host "[INFO] No Local AI Bridge process listening on port 3001."
}
