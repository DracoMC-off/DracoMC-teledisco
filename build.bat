@echo off
cd /d "%~dp0"
if exist "C:\Users\Admin\AppData\Local\Author Software\nvm\installs\v22.24.0\node.exe" set "PATH=C:\Users\Admin\AppData\Local\Author Software\nvm\installs\v22.24.0;%PATH%"
call npm install
call npm run dist
echo.
echo Prêt : consultez le dossier dist\
pause
