@echo off
cd /d "%~dp0"
node APPLY_SECTION3.mjs
if errorlevel 1 echo Apply failed. Review SECTION3_INSTALL_AND_VERIFICATION.txt.
pause
