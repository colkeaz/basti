@echo off
cd /d "%~dp0"
"runtime\node.exe" launch.cjs
if errorlevel 1 pause
