@echo off
cd /d %~dp0
if not exist node_modules call npm install
if not exist library\instruments\manifest.json call npm run instrumentos
rem Se o servidor ja esta no ar, so abre o navegador (evita o erro de "outro Vite em execucao").
powershell -NoProfile -Command "try { Invoke-WebRequest http://localhost:5178 -UseBasicParsing -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }"
if %errorlevel%==0 (
  start "" http://localhost:5178
  exit /b
)
rem Porta fixa: o progresso das aulas fica guardado por endereco.
call npx vite --port 5178 --strictPort --open
echo.
echo O servidor parou. Se houve erro, ele aparece acima.
pause
