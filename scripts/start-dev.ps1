# Jalankan layanan Python ML lokal (port 8001) + server Next.js (port 3000) secara bersamaan
$root = Split-Path -Parent $PSScriptRoot
$pyExe = Join-Path $root "ml-service\.venv\Scripts\python.exe"
$mlDir = Join-Path $root "ml-service"

Write-Host "Menyalakan Python ML Service (http://127.0.0.1:8001)..." -ForegroundColor Cyan
$mlProc = Start-Process -FilePath $pyExe `
    -ArgumentList "-m uvicorn main:app --host 127.0.0.1 --port 8001" `
    -WorkingDirectory $mlDir `
    -PassThru

try {
    Write-Host "Menyalakan Aplikasi Web Next.js (http://localhost:3000)..." -ForegroundColor Green
    Set-Location $root
    npm run dev
} finally {
    if ($mlProc -and !$mlProc.HasExited) {
        Stop-Process -Id $mlProc.Id -Force
    }
}
