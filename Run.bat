@echo off

start "" /B caddy run

timeout /t 2 /nobreak >nul

start "" "https://localhost:8443/main-frontend/recipe-create.html"