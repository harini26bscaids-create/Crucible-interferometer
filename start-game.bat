@echo off
title G0514: Crucible Interferometer
where node >nul 2>nul
if %errorlevel%==0 (
  echo Starting local server on http://127.0.0.1:8051 ...
  start "" "http://127.0.0.1:8051"
  node "%~dp0server.js" 8051
) else (
  echo Node.js not found. Opening index.html directly in your browser...
  start "" "%~dp0index.html"
)
