@echo off
cd /d %~dp0
if not exist node_modules call npm install
if not exist library\instruments\manifest.json call npm run instrumentos
call npm run dev
