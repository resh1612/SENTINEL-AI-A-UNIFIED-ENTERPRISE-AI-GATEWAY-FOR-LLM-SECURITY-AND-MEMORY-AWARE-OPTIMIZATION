$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RootDir "Backend\sentinelai"
$FrontendDir = Join-Path $RootDir "Frontend"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  SentinelAI - Starting Application" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 1. Determine Python executable
$VenvPython = Join-Path $BackendDir "env\Scripts\python.exe"
if (Test-Path $VenvPython) {
    $PythonExe = $VenvPython
} else {
    $PythonExe = "python"
}

# 2. Ensure Backend .env exists with a valid FERNET_ENCRYPTION_KEY
$EnvFile = Join-Path $BackendDir ".env"
if (-not (Test-Path $EnvFile)) {
    Write-Host "[1/4] Creating Backend/.env with generated encryption key..." -ForegroundColor Yellow
    $FernetKey = & $PythonExe -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
    $SecretKey = & $PythonExe -c "import secrets; print(secrets.token_urlsafe(48))"
    @"
DJANGO_ENV=development
DEBUG=True
SECRET_KEY=$SecretKey
FERNET_ENCRYPTION_KEY=$FernetKey
ALLOWED_HOSTS=localhost,127.0.0.1
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
CORS_ALLOW_ALL_ORIGINS=False
OPENAI_API_KEY=
GEMINI_API_KEY=
ANTHROPIC_API_KEY=
NVIDIA_API_KEY=
"@ | Set-Content -Path $EnvFile -Encoding UTF8
}

# 3. Ensure Frontend dependencies exist
$NodeModules = Join-Path $FrontendDir "node_modules"
if (-not (Test-Path $NodeModules)) {
    Write-Host "[2/4] Installing Frontend dependencies..." -ForegroundColor Yellow
    Push-Location $FrontendDir
    try { npm install } finally { Pop-Location }
}

# 4. Run database migrations & seed sample data if DB is empty
Write-Host "[2/4] Checking database migrations..." -ForegroundColor Gray
Push-Location $BackendDir
try {
    & $PythonExe manage.py migrate --noinput | Out-Null
    $userCount = & $PythonExe -c "import os, django; os.environ.setdefault('DJANGO_SETTINGS_MODULE','sentinelai.settings'); django.setup(); from django.contrib.auth import get_user_model; print(get_user_model().objects.count())"
    if ($userCount -eq "0") {
        Write-Host "[2/4] Seeding initial sample data..." -ForegroundColor Gray
        & $PythonExe manage.py seed_memory | Out-Null
    }
} finally { Pop-Location }

# Helper to test if a local TCP port is listening
function Test-PortListening([int]$Port) {
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $iar = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        $ok = $iar.AsyncWaitHandle.WaitOne(250, $false)
        if ($ok -and $client.Connected) {
            $client.EndConnect($iar) | Out-Null
            $client.Close()
            return $true
        }
        $client.Close()
    } catch {}
    return $false
}

# 5. Start Backend server if not already running on port 8000
if (-not (Test-PortListening 8000)) {
    Write-Host "[3/4] Starting Django Backend (http://localhost:8000)..." -ForegroundColor Green
    Start-Process -FilePath $PythonExe `
        -ArgumentList "manage.py", "runserver", "8000" `
        -WorkingDirectory $BackendDir `
        -WindowStyle Minimized
} else {
    Write-Host "[3/4] Django Backend already running on port 8000." -ForegroundColor Gray
}

# 6. Start Frontend server if not already running on port 5173
if (-not (Test-PortListening 5173)) {
    Write-Host "[4/4] Starting Vite Frontend (http://localhost:5173)..." -ForegroundColor Green
    Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c", "npm run dev -- --port 5173" `
        -WorkingDirectory $FrontendDir `
        -WindowStyle Minimized
} else {
    Write-Host "[4/4] Vite Frontend already running on port 5173." -ForegroundColor Gray
}

# 7. Wait briefly for Vite and open browser
for ($i = 0; $i -lt 30; $i++) {
    if (Test-PortListening 5173) { break }
    Start-Sleep -Milliseconds 500
}

Write-Host "Opening http://localhost:5173/ in your browser..." -ForegroundColor Cyan
Start-Process "http://localhost:5173/"

