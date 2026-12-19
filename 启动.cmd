@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "PYTHONUTF8=1"
if defined PYTHON_EXE (
  "%PYTHON_EXE%" -B launch.py
) else (
  where py >nul 2>&1
  if errorlevel 1 (python -B launch.py) else (py -3 -B launch.py)
)
if errorlevel 1 if not defined SAIG_HEADLESS pause
