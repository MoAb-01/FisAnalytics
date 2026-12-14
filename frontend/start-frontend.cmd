@echo off
cd /d "%~dp0"
echo Starting FişAnalytics Layer 1 Frontend at http://localhost:8080 ...
python -m http.server 8080 --bind 127.0.0.1
