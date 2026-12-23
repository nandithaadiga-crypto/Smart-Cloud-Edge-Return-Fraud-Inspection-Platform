# ===========================================================================
# ReturnGuard — Full Setup Script for Windows
# Run this in PowerShell as Administrator:
#   Right-click PowerShell → "Run as Administrator"
#   Then paste: Set-ExecutionPolicy Bypass -Scope Process -Force; .\setup.ps1
# ===========================================================================

param(
    [switch]$SkipWSL,
    [switch]$SkipDocker,
    [switch]$SkipDeps
)

$ErrorActionPreference = "Continue"
$ProjectRoot = "c:\Users\nandi\Desktop\Smart Cloud-Edge Return Fraud & Inspection Platform\returnguard"

function Write-Step($msg) { Write-Host "`n>>> $msg" -ForegroundColor Cyan }
function Write-OK($msg)   { Write-Host "  [OK] $msg" -ForegroundColor Green }
function Write-WARN($msg) { Write-Host "  [!!] $msg" -ForegroundColor Yellow }
function Write-ERR($msg)  { Write-Host "  [ERR] $msg" -ForegroundColor Red }

# ---------------------------------------------------------------------------
# STEP 1 — Enable WSL2
# ---------------------------------------------------------------------------
if (-not $SkipWSL) {
    Write-Step "Installing WSL2 (Windows Subsystem for Linux)..."

    $wslFeature = Get-WindowsOptionalFeature -Online -FeatureName "Microsoft-Windows-Subsystem-Linux" -ErrorAction SilentlyContinue
    if ($wslFeature.State -eq "Enabled") {
        Write-OK "WSL feature already enabled"
    } else {
        Enable-WindowsOptionalFeature -Online -FeatureName "Microsoft-Windows-Subsystem-Linux" -NoRestart | Out-Null
        Enable-WindowsOptionalFeature -Online -FeatureName "VirtualMachinePlatform" -NoRestart | Out-Null
        Write-OK "WSL feature enabled"
    }

    # Install/update WSL2 kernel
    wsl --install --no-distribution 2>&1 | Out-Null
    wsl --set-default-version 2 2>&1 | Out-Null
    Write-OK "WSL2 kernel installed and set as default"
} else {
    Write-WARN "Skipping WSL2 (--SkipWSL flag)"
}

# ---------------------------------------------------------------------------
# STEP 2 — Install Docker Desktop
# ---------------------------------------------------------------------------
if (-not $SkipDocker) {
    Write-Step "Installing Docker Desktop..."

    $dockerInstalled = Get-Command docker -ErrorAction SilentlyContinue
    if ($dockerInstalled) {
        Write-OK "Docker already installed: $(docker --version)"
    } else {
        $installer = "$env:USERPROFILE\Downloads\DockerDesktopInstaller.exe"

        if (-not (Test-Path $installer) -or (Get-Item $installer).Length -lt 500MB) {
            Write-Host "  Downloading Docker Desktop installer (~600 MB)..." -ForegroundColor Yellow
            Invoke-WebRequest `
                -Uri "https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe" `
                -OutFile $installer `
                -UseBasicParsing
            Write-OK "Download complete: $([math]::Round((Get-Item $installer).Length/1MB,0)) MB"
        } else {
            Write-OK "Using existing installer: $([math]::Round((Get-Item $installer).Length/1MB,0)) MB"
        }

        Write-Host "  Running Docker Desktop installer (this takes 2-5 minutes)..." -ForegroundColor Yellow
        $proc = Start-Process -FilePath $installer `
            -ArgumentList "install","--quiet","--accept-license","--backend=wsl-2","--always-run-service" `
            -Wait -PassThru
        if ($proc.ExitCode -eq 0) {
            Write-OK "Docker Desktop installed successfully!"
        } else {
            Write-ERR "Docker Desktop installer exited with code $($proc.ExitCode)"
            Write-WARN "Try running the installer manually: $installer"
        }
    }

    # Refresh PATH
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" +
                [System.Environment]::GetEnvironmentVariable("Path","User")

    # Start Docker Desktop
    Write-Host "  Starting Docker Desktop..." -ForegroundColor Yellow
    $dockerDesktopPaths = @(
        "C:\Program Files\Docker\Docker\Docker Desktop.exe",
        "$env:LOCALAPPDATA\Programs\Docker\Docker\Docker Desktop.exe"
    )
    foreach ($p in $dockerDesktopPaths) {
        if (Test-Path $p) {
            Start-Process $p
            Write-OK "Docker Desktop launched from: $p"
            break
        }
    }

    # Wait for Docker daemon
    Write-Host "  Waiting for Docker daemon to start (up to 60s)..." -ForegroundColor Yellow
    $ready = $false
    for ($i = 0; $i -lt 12; $i++) {
        Start-Sleep -Seconds 5
        $result = docker info 2>&1
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Write-Host "    Still waiting... ($($($i+1)*5)s)" -ForegroundColor Gray
    }
    if ($ready) {
        Write-OK "Docker daemon is running!"
        docker --version
        docker compose version
    } else {
        Write-WARN "Docker daemon not ready yet. It may still be starting up."
        Write-WARN "Wait 30-60 seconds, then run: docker-compose up --build"
    }
} else {
    Write-WARN "Skipping Docker install (--SkipDocker flag)"
}

# ---------------------------------------------------------------------------
# STEP 3 — Verify all npm / pip deps are installed
# ---------------------------------------------------------------------------
if (-not $SkipDeps) {
    Write-Step "Verifying project dependencies..."

    $services = @("gateway", "verification-service", "audit-service", "frontend")
    foreach ($svc in $services) {
        $nmPath = Join-Path $ProjectRoot "$svc\node_modules"
        if (Test-Path $nmPath) {
            Write-OK "$svc node_modules present"
        } else {
            Write-Host "  Installing npm packages for $svc..." -ForegroundColor Yellow
            Push-Location (Join-Path $ProjectRoot $svc)
            npm install --silent
            Pop-Location
            Write-OK "$svc npm install done"
        }
    }

    # Vision service Python deps
    $visionPip = python -c "import fastapi" 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-OK "vision-service Python packages present"
    } else {
        Write-Host "  Installing vision-service pip packages..." -ForegroundColor Yellow
        Push-Location (Join-Path $ProjectRoot "vision-service")
        pip install -r requirements.txt -q
        Pop-Location
        Write-OK "vision-service pip install done"
    }
}

# ---------------------------------------------------------------------------
# STEP 4 — Copy .env files if not present
# ---------------------------------------------------------------------------
Write-Step "Setting up environment files..."

$envFiles = @{
    "gateway\.env"              = "gateway\.env.example"
    "verification-service\.env" = "verification-service\.env.example"
    "vision-service\.env"       = "vision-service\.env.example"
    "audit-service\.env"        = "audit-service\.env.example"
    "frontend\.env.local"       = "frontend\.env.local.example"
}
foreach ($dest in $envFiles.Keys) {
    $destPath = Join-Path $ProjectRoot $dest
    $srcPath  = Join-Path $ProjectRoot $envFiles[$dest]
    if (-not (Test-Path $destPath) -and (Test-Path $srcPath)) {
        Copy-Item $srcPath $destPath
        Write-OK "Created $dest from example"
    } elseif (Test-Path $destPath) {
        Write-OK "$dest already exists"
    }
}

# ---------------------------------------------------------------------------
# STEP 5 — Summary
# ---------------------------------------------------------------------------
Write-Host "`n" + "="*60 -ForegroundColor Cyan
Write-Host "  SETUP COMPLETE!" -ForegroundColor Green
Write-Host "="*60 -ForegroundColor Cyan
Write-Host @"

  Next Steps:
  -----------
  1. Make sure Docker Desktop is running (check system tray)
  2. Open a terminal in the project root:

     cd "$ProjectRoot"

  3. Launch all 7 services with one command:

     docker-compose up --build

  4. Open the dashboard:

     http://localhost:3003

  API Gateway:    http://localhost:3000
  Vision Docs:    http://localhost:8000/docs
  Audit Service:  http://localhost:3002

  Demo login:  agent001 / returnguard123

"@ -ForegroundColor White
