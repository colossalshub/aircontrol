@echo off
setlocal
cd /d "%~dp0"
title AirControl

set "PYW_CMD="
where pythonw >nul 2>nul && set "PYW_CMD=pythonw"
if not defined PYW_CMD (
    if exist "%LOCALAPPDATA%\Programs\Python\Python314\pythonw.exe" (
        set "PYW_CMD=%LOCALAPPDATA%\Programs\Python\Python314\pythonw.exe"
    )
)

if defined PYW_CMD (
    start "" "%PYW_CMD%" "%~dp0desktop.py"
    exit /b 0
)

set "PY_CMD="
where python >nul 2>nul && set "PY_CMD=python"
if not defined PY_CMD (
    where py >nul 2>nul && set "PY_CMD=py"
)
if not defined PY_CMD (
    if exist "%LOCALAPPDATA%\Programs\Python\Python314\python.exe" (
        set "PY_CMD=%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
    )
)

if not defined PY_CMD (
    echo [AirControl] Error: Python was not found on your PATH.
    pause
    exit /b 1
)

"%PY_CMD%" "%~dp0desktop.py"
if errorlevel 1 pause
