@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo ============================================================
echo   FisAnalytics - One-Click Stack Launcher
echo ============================================================
echo.

:: 1. Ensure Docker Engine is running (launch Docker Desktop if needed)
docker info >nul 2>&1
if errorlevel 1 (
    echo [1/4] Docker Engine is not running. Starting Docker Desktop...
    if exist "C:\Program Files\Docker\Docker\Docker Desktop.exe" (
        start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    ) else (
        echo ERROR: Could not find Docker Desktop. Please open Docker Desktop manually and re-run this script.
        pause
        exit /b 1
    )
    :wait_docker
    timeout /t 3 /nobreak >nul
    docker info >nul 2>&1
    if errorlevel 1 goto wait_docker
    echo       Docker Engine is ready.
) else (
    echo [1/4] Docker Engine is already running.
)

:: 2. Start all Docker services (uses cached images & ai_models volume)
echo.
echo [2/4] Starting Docker Compose stack (postgres, minio, ai-engine, api)...
docker compose up -d
if errorlevel 1 (
    echo ERROR: 'docker compose up -d' failed.
    pause
    exit /b 1
)

:: 3. Wait for API Gateway health endpoint on port 8000
echo.
echo [3/4] Waiting for API Gateway at http://127.0.0.1:8000/health ...
set /a TRIES=0
:wait_api
set /a TRIES+=1
curl -sf http://127.0.0.1:8000/health >nul 2>&1
if not errorlevel 1 goto api_ready
if %TRIES% GEQ 40 (
    echo WARNING: API did not respond yet. Opening frontend anyway...
    goto start_web
)
timeout /t 2 /nobreak >nul
goto wait_api

:api_ready
echo       API health response:
curl -s http://127.0.0.1:8000/health
echo.

:: 4. Start Layer 1 Frontend on port 8080 and open browser
:start_web
echo.
echo [4/4] Starting Layer 1 Frontend at http://localhost:8080 ...
echo       API Gateway:  http://localhost:8000  (Swagger docs: http://localhost:8000/docs)
echo       Frontend App: http://localhost:8080
echo       Keep this window open while using the site. Press Ctrl+C to stop the web server.
echo.
start "" http://localhost:8080
cd /d "%~dp0frontend"
python -m http.server 8080 --bind 127.0.0.1
