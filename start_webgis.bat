
@echo off
title Drone WebGIS Launcher

cd /d "%~dp0"

echo =====================================
echo       DRONE WEBGIS - STARTING
echo =====================================

echo.
echo [1/3] Checking Docker...

docker info >nul 2>&1
if errorlevel 1 (
    echo Docker Desktop is not running!
    echo Please open Docker Desktop first.
    pause
    exit /b 1
)

echo [2/3] Starting TiTiler Docker...

docker rm -f drone-titiler >nul 2>&1

start "Drone TiTiler" docker run --name drone-titiler -p 8000:8000 ^
-v "%CD%\data\processed:/data" ^
-v "%CD%\data\analysis:/analysis" ^
ghcr.io/developmentseed/titiler:latest ^
uvicorn titiler.application.main:app --host 0.0.0.0 --port 8000 --workers 1

echo.
echo [3/3] Starting WebGIS server...

timeout /t 5 /nobreak >nul

start "Drone WebGIS Server" cmd /k python server.py

timeout /t 2 /nobreak >nul

echo.
echo WebGIS is starting...
start http://localhost:5500

echo.
echo =====================================
echo       DRONE WEBGIS STARTED
echo =====================================
echo.
pause

