@echo off
REM Double-click to start the badge print agent. Keep this window open during the event.
cd /d %~dp0
node agent.mjs
pause
