@echo off
cd /d "%~dp0"
if not exist node_modules (echo Installing backend dependencies... & npm install)
if not exist frontend\node_modules (echo Installing frontend dependencies... & npm --prefix frontend install)
npm run dev
