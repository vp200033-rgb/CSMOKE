@echo off
title CS2 Tactical Lineups - Local Server
cd /d "%~dp0"
echo ========================================================
echo   Uruchamianie serwera CS2 Lineups Database...
echo   Strona + baza danych SQLite: http://localhost:8000
echo ========================================================
where node >nul 2>nul
if %ERRORLEVEL% equ 0 (
  node server.js
  goto end
)
where python >nul 2>nul
if %ERRORLEVEL% equ 0 (
  echo [UWAGA] Brak Node.js - uruchamiam sam serwer plikow. Baza danych NIE zadziala,
  echo         strona bedzie w trybie lokalnym. Zainstaluj Node.js 22+ aby uzyc bazy.
  python server.py
  goto end
)
echo [BLAD] Nie znaleziono Node.js ani Pythona. Mozesz otworzyc index.html bezposrednio!
:end
pause
