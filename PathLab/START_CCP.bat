@echo off
cd /d "%~dp0"
title Visual Shortest Path Finder - CS332
where py >nul 2>&1
if %errorlevel% equ 0 (
    py -3 server.py
) else (
    python server.py
)
echo.
pause
