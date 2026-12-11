# Panduan 1-Langkah: Deploy ke Hugging Face Spaces (Gratis 16 GB RAM, Docker SDK)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "=== Deploy Asisten Tata Tulis KTIS ke Hugging Face Spaces ===" -ForegroundColor Cyan

if (-not (Get-Command huggingface-cli -ErrorAction SilentlyContinue)) {
    Write-Host "ERROR: huggingface-cli tidak ditemukan. Install dengan: pip install huggingface_hub" -ForegroundColor Red
    exit 1
}

# Cek status login Hugging Face
$who = huggingface-cli whoami 2>&1 | Out-String
if ($LASTEXITCODE -ne 0 -or $who -match "Not logged in") {
    Write-Host ""
    Write-Host "Kamu belum login ke Hugging Face CLI." -ForegroundColor Yellow
    Write-Host "1. Buka https://huggingface.co/settings/tokens (buat token dengan akses WRITE)" -ForegroundColor Yellow
    Write-Host "2. Paste token tersebut di bawah saat diminta:" -ForegroundColor Yellow
    huggingface-cli login
    $who = huggingface-cli whoami 2>&1 | Out-String
}

$hfUser = ($who -split "`r?`n" | Where-Object { $_.Trim() -ne "" } | Select-Object -First 1).Trim()
if (-not $hfUser -or $hfUser -match "Not logged in") {
    Write-Host "Login Hugging Face dibatalkan atau gagal." -ForegroundColor Red
    exit 1
}

$spaceName = Read-Host "Nama Space (tekan Enter untuk default: ktis-ooxml-ml-generator)"
if ([string]::IsNullOrWhiteSpace($spaceName)) {
    $spaceName = "ktis-ooxml-ml-generator"
}

$repoId = "$hfUser/$spaceName"
Write-Host ""
Write-Host "Membuat / memastikan Space Docker '$repoId'..." -ForegroundColor Cyan
huggingface-cli repo create $spaceName --type space --space_sdk docker -y 2>&1 | Out-Null

Write-Host "Mengunggah kode proyek, template KTIS, & model ML ke Hugging Face Space..." -ForegroundColor Green
huggingface-cli upload $repoId . `
  --repo-type=space `
  --commit-message="Deploy Asisten Tata Tulis KTIS (Docker All-in-One)" `
  --exclude=".git/**" `
  --exclude="node_modules/**" `
  --exclude=".next/**" `
  --exclude="ml-service/.venv/**" `
  --exclude="**/__pycache__/**" `
  --exclude="outputs/**" `
  --exclude=".env" `
  --exclude=".env.*" `
  --exclude="prisma/dev.db*" `
  --exclude="storage/uploads/*.docx" `
  --exclude="storage/generated/*.docx" `
  --exclude="fix_jszip2.js"

Write-Host ""
Write-Host "SELESAI! Website kamu sedang dibuild oleh Hugging Face:" -ForegroundColor Green
Write-Host "Halaman Space : https://huggingface.co/spaces/$repoId" -ForegroundColor Cyan
Write-Host "Direct App URL: https://$($hfUser.ToLower())-$($spaceName.ToLower()).hf.space" -ForegroundColor Cyan
