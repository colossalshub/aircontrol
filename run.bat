@echo off
setlocal
cd /d "%~dp0"
title AirControl Server

where python >nul 2>nul
if %errorlevel% neq 0 (
    echo [AirControl] Error: Python was not found on your PATH.
    pause
    exit /b 1
)

python server\main.py
pause
