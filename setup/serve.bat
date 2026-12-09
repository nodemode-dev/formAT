@echo off
setlocal
cd /d "%~dp0.."
if not exist frontend\dist\index.html ( echo [format] error: no frontend build, run .\format.bat build & exit /b 1 )
cd backend
if not exist venv\Scripts\python.exe ( echo [format] engine venv missing, run .\format.bat install & exit /b 1 )
if "%FORMAT_PORT%"=="" set "FORMAT_PORT=8490"
set "FORMAT_SERVE_DIST=1"
for /f %%i in ('venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(24))"') do set "FORMAT_WINDOW_CLAIM=%%i"
echo [format] open the window: http://127.0.0.1:%FORMAT_PORT%/#claim=%FORMAT_WINDOW_CLAIM% (the link works once per engine start; keep it to yourself)
venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port %FORMAT_PORT%
