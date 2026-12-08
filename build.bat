@echo off
cd /d "%~dp0"
if not exist build mkdir build
if not exist dist mkdir dist
javac --release 17 -encoding UTF-8 -d build src\main\java\*.java
if errorlevel 1 goto fail
jar cfe dist\app.jar Main -C build .
if errorlevel 1 goto fail
exit /b 0
:fail
pause
exit /b 1
