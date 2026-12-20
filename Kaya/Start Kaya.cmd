@echo off
cd /d "%~dp0"
echo KAYA at http://localhost:3000/
echo Press Ctrl+C to stop this server.
python kaya-server.py
if errorlevel 1 pause
