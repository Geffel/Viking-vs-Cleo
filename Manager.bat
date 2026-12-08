@echo off
rem Opens the control panel without starting the game server.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ServerManager.ps1" -NoStart
