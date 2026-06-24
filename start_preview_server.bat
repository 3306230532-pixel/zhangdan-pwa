@echo off
cd /d "%~dp0"
echo Zhangdan PWA V3.0 phone standalone preview
echo.
echo Open this URL on this computer:
echo   http://127.0.0.1:8131/index.html
echo.
echo This preview server is only for testing on PC. For phone standalone use, deploy this folder to HTTPS static hosting.
echo.
start "" "http://127.0.0.1:8131/index.html"
py -m http.server 8131
if errorlevel 1 python -m http.server 8131
pause
