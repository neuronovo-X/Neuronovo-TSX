@echo off
setlocal EnableExtensions
title Render TSX Video
cd /d "%~dp0"

set "TRX_TSX_INPUT=%~1"

where powershell >nul 2>nul
if errorlevel 1 (
  echo PowerShell is required.
  pause
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -Command "$scriptPath = Join-Path (Get-Location) 'render-tsx.ps1'; $script = [System.IO.File]::ReadAllText($scriptPath, [System.Text.Encoding]::UTF8); Invoke-Expression $script"
set "EXIT_CODE=%ERRORLEVEL%"
set "TRX_TSX_INPUT="
endlocal
exit /b %EXIT_CODE%
