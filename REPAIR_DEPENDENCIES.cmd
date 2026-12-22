@echo off
setlocal
pushd "%~dp0"
where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo npm.cmd not found. Install Node.js first.
  pause
  popd
  exit /b 1
)
echo Reinstalling dependencies from package-lock.json. Internet access is required.
call npm.cmd ci --include=dev
if errorlevel 1 (
  echo Installation failed. Review the messages above.
  pause
  popd
  exit /b 1
)
echo Dependencies installed. Run START_NCDTL.cmd to launch the dashboard.
pause
popd
