@echo off
cd /d "%~dp0"
set "runtime=node"
where node >nul 2>nul || set "runtime=C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_arm64__3k8sg7r9htsxt\dependencies\node\bin\node.exe"
"%runtime%" node_modules/vite/bin/vite.js preview --mode quest --host 0.0.0.0
pause
