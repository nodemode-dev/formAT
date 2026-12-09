@echo off
setlocal
cd /d "%~dp0"
if not exist venv\Scripts\activate.bat ( echo [format] engine venv missing, run .\format.bat install & exit /b 1 )
call venv\Scripts\activate.bat
if "%FORMAT_PORT%"=="" set "FORMAT_PORT=8490"
for /f %%i in ('python -c "import secrets; print(secrets.token_hex(24))"') do set "FORMAT_WINDOW_CLAIM=%%i"
echo [format] open the window: http://localhost:5490/#claim=%FORMAT_WINDOW_CLAIM% (the link works once per engine start; keep it to yourself)
uvicorn app.main:app --reload --reload-dir app --host 127.0.0.1 --port %FORMAT_PORT%
