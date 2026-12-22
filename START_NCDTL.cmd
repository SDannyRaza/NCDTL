@echo off
setlocal
pushd "%~dp0"
title NCDTL - CubeSat Digital Twin Laboratory
 echo NCDTL - Starting the React dashboard
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 22 or a compatible LTS release.
  goto failed
)
node --version
if not exist "node_modules\vite\bin\vite.js" goto missing
:launch
echo The browser will open at the address shown by Vite.
echo Keep this window open while using NCDTL. Press Ctrl+C to stop.
node "node_modules\vite\bin\vite.js" --host 127.0.0.1 --port 5173 --open
if errorlevel 1 goto failed
popd
exit /b 0
:missing
echo Dependencies are missing. Run REPAIR_DEPENDENCIES.cmd, then try again.
:failed
echo.
echo If startup failed, read the error above. You may run REPAIR_DEPENDENCIES.cmd.
pause
popd
exit /b 1
