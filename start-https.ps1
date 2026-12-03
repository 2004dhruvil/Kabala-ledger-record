# Starts Broker Ledger in fast production mode + secures it with an HTTPS tunnel for mobile/desktop.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "Checking production build..." -ForegroundColor Cyan
if (-not (Test-Path ".next\BUILD_ID")) {
    npm run build
}

# Stop any existing Node server on port 3000 so production server can bind cleanly
$existing = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($existing) {
    Write-Host "Stopping existing server on port 3000..." -ForegroundColor Yellow
    $existing | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 1
}

Write-Host "Starting Broker Ledger production server on http://localhost:3000 ..." -ForegroundColor Green
$server = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "start" -PassThru -WindowStyle Minimized

Start-Sleep -Seconds 2

$cf = Get-Command cloudflared -ErrorAction SilentlyContinue
if (-not $cf) {
    $cfPath = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
    if (Test-Path $cfPath) { $cf = $cfPath }
} else {
    $cf = $cf.Source
}

if (-not $cf) {
    Write-Host "cloudflared not found. Running on LAN HTTP: http://192.168.29.70:3000" -ForegroundColor Yellow
    Wait-Process -Id $server.Id
    exit 0
}

Write-Host "Opening secure HTTPS tunnel (look for https://...trycloudflare.com below)..." -ForegroundColor Cyan
try {
    & $cf tunnel --url http://localhost:3000
} finally {
    if ($server -and -not $server.HasExited) {
        Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
    }
}

