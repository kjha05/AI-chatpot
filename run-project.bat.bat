
@echo off
title MediGuard AI Launcher

echo ============================
echo Starting MediGuard AI
echo ============================

cd /d "%~dp0"

echo Current folder:
cd

echo Checking backend...
if not exist "backend\.venv\Scripts\python.exe" (
    echo ERROR: Backend virtual environment not found!
    pause
    exit /b
)

echo Checking frontend...
if not exist "frontend\package.json" (
    echo ERROR: Frontend folder not found!
    pause
    exit /b
)

echo Starting Backend...
start "MediGuard Backend" cmd /k "cd /d backend && .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"

timeout /t 3 /nobreak

echo Starting Frontend...
start "MediGuard Frontend" cmd /k "cd /d frontend && npm.cmd run dev"

timeout /t 5 /nobreak

start http://localhost:5173/

echo Launcher completed.
pause
