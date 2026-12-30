@echo off
title Elemental Arena
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 22 or later is needed: https://nodejs.org & pause & exit /b 1)
node play.mjs %*
if errorlevel 1 pause
