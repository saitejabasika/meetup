@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" goto local
py -3 -c "import sys; sys.exit(sys.version_info < (3,11))" >nul 2>&1
if not errorlevel 1 goto registered
if exist "%APPDATA%\uv\python\cpython-3.12-windows-x86_64-none\python.exe" goto managed
python launch.py %*
goto done
:local
".venv\Scripts\python.exe" launch.py %*
goto done
:registered
py -3 launch.py %*
goto done
:managed
"%APPDATA%\uv\python\cpython-3.12-windows-x86_64-none\python.exe" launch.py %*
:done
if errorlevel 1 (
  echo Please see README.md for the Python and Node.js requirements.
  pause
  exit /b 1
)
