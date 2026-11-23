@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" -I -S -B launch.py
) else if exist "D:\Anaconda\python.exe" (
  "D:\Anaconda\python.exe" -I -S -B launch.py
) else (
  echo Buat environment proyek sesuai README.md terlebih dahulu.
  exit /b 1
)
