@echo off
chcp 65001 >nul
title BAANELLE - website and admin server
cd /d "%~dp0"

echo Starting BAANELLE server...
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 4173 -Open

echo.
echo Server stopped. Press any key to close this window.
pause >nul
