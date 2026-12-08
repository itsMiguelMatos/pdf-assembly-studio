@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (
  echo Run setup.bat first.
  pause
  exit /b 1
)
set "FOLIO_PYTHON=%CD%\.venv\Scripts\python.exe"
java -jar dist\app.jar
if errorlevel 1 pause
