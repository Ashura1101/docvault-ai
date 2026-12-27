@echo off
setlocal
chcp 65001 >nul
set PYTHONIOENCODING=utf-8

set "ROOT=%~dp0.."
set "VENV_PY=%ROOT%\backend\.venv\Scripts\python.exe"

if exist "%VENV_PY%" (
    "%VENV_PY%" "%~dp0extract_local.py" %*
) else (
    python "%~dp0extract_local.py" %*
)

echo.
pause
