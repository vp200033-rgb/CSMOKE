@echo off
title CS2 Lineups Server
cd /d "%~dp0"
echo Uruchamianie serwera CS2 Lineups (http://localhost:3000)...
node server.js --open
if errorlevel 1 pause
