@echo off
title ELI Boot Startup

echo ==============================================
echo [ELI] Initializing Core Background Services...
echo ==============================================

:: Start the Node.js backend
echo [ELI] Booting Node.js Backend Server...
start "ELI Backend Server" cmd /k "cd server && node index.js"

:: Start the Vite React Frontend
echo [ELI] Booting React Frontend System...
start "ELI Web Interface" cmd /k "cd client && npm run dev"

echo.
echo ==============================================
echo [ELI] All systems launched! 
echo [ELI] Your browser should be available at http://localhost:5173
echo ==============================================
timeout /t 5
