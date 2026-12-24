@echo off
chcp 65001 >nul
echo Construction de STARPIT telemetrie...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0construire.ps1"
echo.
pause
