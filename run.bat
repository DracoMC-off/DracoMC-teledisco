@echo off
cd /d "%~dp0"
if exist "C:\Users\Admin\AppData\Local\Author Software\nvm\installs\v22.24.0\node.exe" set "PATH=C:\Users\Admin\AppData\Local\Author Software\nvm\installs\v22.24.0;%PATH%"
if not exist node_modules\electron call npm install
start "" npx electron .
