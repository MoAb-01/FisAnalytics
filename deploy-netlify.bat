@echo off
setlocal EnableExtensions
chcp 65001 >nul
title FisAnalytics - Netlify Deploy

echo.
echo ============================================================
echo   FisAnalytics - Netlify Deployment Script
echo ============================================================
echo.

:: 1. Verify Node.js / npx availability
where npx >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js / npx was not found on PATH.
    echo Please install Node.js LTS from https://nodejs.org/ and re-run this script.
    echo.
    pause
    exit /b 1
)

:: 2. Choose which folder to deploy
echo Select which site to upload to Netlify:
echo   [1] Layer 1 Web App        (frontend\)
echo   [2] Static Preview Site    (previewSite\)
echo.
set "SITE_CHOICE="
set /p "SITE_CHOICE=Enter choice [1 or 2, default=1]: "
if "%SITE_CHOICE%"=="" set "SITE_CHOICE=1"

if "%SITE_CHOICE%"=="1" (
    set "TARGET_DIR=%~dp0frontend"
    set "SITE_LABEL=Layer 1 Web App (frontend)"
) else if "%SITE_CHOICE%"=="2" (
    set "TARGET_DIR=%~dp0previewSite"
    set "SITE_LABEL=Static Preview Site (previewSite)"
) else (
    echo [ERROR] Invalid selection: %SITE_CHOICE%
    pause
    exit /b 1
)

if not exist "%TARGET_DIR%\index.html" (
    echo [ERROR] Could not find index.html inside "%TARGET_DIR%".
    pause
    exit /b 1
)

:: 3. Choose Draft Preview vs Production Deploy
echo.
echo Select deployment mode for %SITE_LABEL%:
echo   [1] Draft Preview Deploy   (safe unique preview URL)
echo   [2] Production Deploy      (--prod live site)
echo.
set "MODE_CHOICE="
set /p "MODE_CHOICE=Enter choice [1 or 2, default=1]: "
if "%MODE_CHOICE%"=="" set "MODE_CHOICE=1"

if "%MODE_CHOICE%"=="2" (
    set "DEPLOY_FLAGS=--prod"
    set "MODE_LABEL=PRODUCTION (--prod)"
) else if "%MODE_CHOICE%"=="1" (
    set "DEPLOY_FLAGS="
    set "MODE_LABEL=DRAFT PREVIEW"
) else (
    echo [ERROR] Invalid selection: %MODE_CHOICE%
    pause
    exit /b 1
)

pushd "%TARGET_DIR%" >nul

:: 4. Ensure authenticated with Netlify (opens browser automatically if needed)
echo.
echo [1/2] Checking Netlify login status...
call npx --yes netlify-cli status >nul 2>&1
if errorlevel 1 (
    echo Not signed in to Netlify yet. Opening browser to sign in...
    call npx --yes netlify-cli login
    if errorlevel 1 (
        echo [ERROR] Netlify login cancelled or failed.
        popd >nul
        pause
        exit /b 1
    )
)

:: 5. Upload / Deploy static directory (automatically prompts to link or create a site on first run)
echo.
if exist ".netlify\state.json" (
    echo [2/2] Existing Netlify site link detected (.netlify\state.json).
) else (
    echo [2/2] First-time deploy: Netlify will ask whether to link an existing site or create a new one.
)
echo       Deploying %SITE_LABEL% [%MODE_LABEL%]...
echo.
call npx --yes netlify-cli deploy %DEPLOY_FLAGS% --dir="."
set "EXIT_CODE=%ERRORLEVEL%"

popd >nul

echo.
if "%EXIT_CODE%"=="0" (
    echo ============================================================
    echo   Deployment completed successfully!
    echo ============================================================
    if "%SITE_CHOICE%"=="1" (
        echo.
        echo   Reminder for Layer 1 App in Production:
        echo     1. Add your live https://*.netlify.app origin to CORS_ALLOWED_ORIGINS in .env
        echo     2. Set COOKIE_SECURE=true and COOKIE_SAMESITE=none in .env for cross-site HTTPS
    )
) else (
    echo ============================================================
    echo   Deployment failed with exit code %EXIT_CODE%.
    echo ============================================================
)
echo.
pause
exit /b %EXIT_CODE%
