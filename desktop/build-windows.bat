@echo off
setlocal enabledelayedexpansion
echo ===================================================
echo   ShellCast Studio - Offline Windows .exe Builder
echo ===================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is required to build the installer.
  echo Download LTS from https://nodejs.org/ and run this script again.
  pause
  exit /b 1
)

cd /d "%~dp0.."
if exist "package.json" (
  echo [1/4] Building web app bundle (includes local MediaPipe WASM)...
  call npm install
  call npm run build
  if errorlevel 1 (
    echo [ERROR] Web build failed.
    pause
    exit /b 1
  )
  echo [2/4] Copying built files into desktop\app-dist...
  if exist "desktop\app-dist" rmdir /s /q "desktop\app-dist"
  xcopy /E /I /Y "dist" "desktop\app-dist" >nul
) else (
  echo [INFO] Running standalone inside desktop folder; checking app-dist...
  if not exist "%~dp0app-dist\index.html" (
    echo [ERROR] app-dist\index.html not found. Run from the full project repo.
    pause
    exit /b 1
  )
)

cd /d "%~dp0"
echo [3/4] Installing Electron packager dependencies...
call npm install
if errorlevel 1 (
  echo [ERROR] Electron install failed.
  pause
  exit /b 1
)

echo [4/4] Packaging offline Windows installer (.exe)...
call npx electron-builder --win nsis
if errorlevel 1 (
  echo [ERROR] electron-builder failed.
  pause
  exit /b 1
)

echo.
echo [DONE] Your offline installer is ready at:
echo   %~dp0release\ShellCast-Studio-Setup.exe
echo.
pause
