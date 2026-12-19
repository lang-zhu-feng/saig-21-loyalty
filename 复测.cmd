@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONDONTWRITEBYTECODE=1
set "NODE=node.exe"
"%NODE%" test.cjs
if errorlevel 1 exit /b 1
"%NODE%" 角色操作复测.cjs
if errorlevel 1 exit /b 1
"%NODE%" 实用改进复测.cjs
if errorlevel 1 exit /b 1
"%NODE%" 独立工程复测.cjs
if errorlevel 1 exit /b 1
if not defined SAIG_HEADLESS pause
