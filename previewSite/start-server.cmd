@echo off
setlocal
title FisAnalytics - Local Preview Server

cd /d "%~dp0"

set "PORT=8080"
if not "%~1"=="" set "PORT=%~1"

echo ============================================================
echo   FisAnalytics - Local Preview Server
echo ============================================================
echo   Directory : %CD%
echo   URL       : http://localhost:%PORT%
echo   404 Test  : http://localhost:%PORT%/invalid-route
echo   Stop      : Press Ctrl+C
echo ============================================================
echo.

:: Open browser automatically once server starts listening
start /b "" cmd /c "ping -n 2 127.0.0.1 >nul & start http://localhost:%PORT%"

:: 1. Prefer Node.js (zero dependencies, HTTP 206 video range streaming & 404.html)
node -v >nul 2>&1
if %errorlevel%==0 goto :run_node

:: 2. Fallback to Python 3 launcher (py -3)
py -3 --version >nul 2>&1
if %errorlevel%==0 goto :run_py

:: 3. Fallback to python on PATH
python --version >nul 2>&1
if %errorlevel%==0 goto :run_python

:: 4. Universal Windows fallback: Built-in PowerShell .NET HttpListener
goto :run_powershell

:run_node
echo [Runtime] Starting local server with Node.js...
node -e "const http=require('http'),fs=require('fs'),path=require('path');const port=Number(process.argv[1]);const root=process.cwd();const rootPrefix=root.endsWith(path.sep)?root:root+path.sep;const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4','.webm':'video/webm','.json':'application/json; charset=utf-8','.ico':'image/x-icon'};http.createServer((req,res)=>{let u='/';try{u=decodeURIComponent((req.url||'/').split('?')[0]);}catch(e){}if(u==='/')u='/index.html';let f=path.resolve(root,'.'+u);if((!fs.existsSync(f)||fs.statSync(f).isDirectory())&&!path.extname(u)&&fs.existsSync(f+'.html')){f=f+'.html';}if(!f.startsWith(rootPrefix)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){const e404=path.join(root,'404.html');res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'});console.log('404',req.url);return res.end(fs.existsSync(e404)?fs.readFileSync(e404):'404 Not Found');}const stat=fs.statSync(f);const ext=path.extname(f).toLowerCase();const ct=mime[ext]||'application/octet-stream';const range=req.headers.range;if(range){const p=range.replace(/bytes=/,'').split('-');const s=parseInt(p[0],10);const e=p[1]?parseInt(p[1],10):stat.size-1;if(s>=stat.size||e>=stat.size){res.writeHead(416,{'Content-Range':'bytes */'+stat.size});return res.end();}res.writeHead(206,{'Content-Range':'bytes '+s+'-'+e+'/'+stat.size,'Accept-Ranges':'bytes','Content-Length':(e-s)+1,'Content-Type':ct});console.log('206',req.url);return fs.createReadStream(f,{start:s,end:e}).pipe(res);}res.writeHead(200,{'Content-Type':ct,'Content-Length':stat.size,'Accept-Ranges':'bytes'});console.log('200',req.url);fs.createReadStream(f).pipe(res);}).listen(port,'127.0.0.1',()=>console.log('Listening on http://localhost:'+port));" %PORT%
goto :end

:run_py
echo [Runtime] Starting local server with Python (py -3)...
py -3 -c "import http.server,pathlib,sys; p=pathlib.Path('404.html'); m=dict(http.server.SimpleHTTPRequestHandler.extensions_map); m.update({'.svg':'image/svg+xml','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.mp4':'video/mp4','.webm':'video/webm'}); H=type('H',(http.server.SimpleHTTPRequestHandler,),{'extensions_map':m,'send_error':lambda s,c,msg=None,exp=None:(s.send_response(404),s.send_header('Content-Type','text/html; charset=utf-8'),s.end_headers(),s.wfile.write(p.read_bytes())) if c==404 and p.exists() else http.server.SimpleHTTPRequestHandler.send_error(s,c,msg,exp)}); print('Listening on http://localhost:'+sys.argv[1]); http.server.ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()" %PORT%
goto :end

:run_python
echo [Runtime] Starting local server with Python...
python -c "import http.server,pathlib,sys; p=pathlib.Path('404.html'); m=dict(http.server.SimpleHTTPRequestHandler.extensions_map); m.update({'.svg':'image/svg+xml','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.mp4':'video/mp4','.webm':'video/webm'}); H=type('H',(http.server.SimpleHTTPRequestHandler,),{'extensions_map':m,'send_error':lambda s,c,msg=None,exp=None:(s.send_response(404),s.send_header('Content-Type','text/html; charset=utf-8'),s.end_headers(),s.wfile.write(p.read_bytes())) if c==404 and p.exists() else http.server.SimpleHTTPRequestHandler.send_error(s,c,msg,exp)}); print('Listening on http://localhost:'+sys.argv[1]); http.server.ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()" %PORT%
goto :end

:run_powershell
echo [Runtime] Starting local server with built-in PowerShell...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p=%PORT%; $r=(Get-Location).Path; $rPrefix=$r.TrimEnd('\')+'\'; $m=@{'.html'='text/html; charset=utf-8';'.css'='text/css; charset=utf-8';'.js'='application/javascript; charset=utf-8';'.svg'='image/svg+xml';'.png'='image/png';'.jpg'='image/jpeg';'.jpeg'='image/jpeg';'.webp'='image/webp';'.mp4'='video/mp4';'.webm'='video/webm';'.json'='application/json; charset=utf-8';'.ico'='image/x-icon'}; $l=New-Object System.Net.HttpListener; $l.Prefixes.Add('http://localhost:'+$p+'/'); $l.Start(); Write-Host ('Listening on http://localhost:'+$p); try { while($l.IsListening) { $ctx=$l.GetContext(); $u=[Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath); if($u -eq '/'){$u='/index.html'}; $rel=$u.TrimStart('/').Replace('/','\'); $f=[IO.Path]::GetFullPath((Join-Path $r $rel)); if($f.StartsWith($rPrefix,[StringComparison]::OrdinalIgnoreCase) -and (Test-Path $f -PathType Leaf)){ $ext=[IO.Path]::GetExtension($f).ToLower(); $ct='application/octet-stream'; if($m.ContainsKey($ext)){$ct=$m[$ext]}; $ctx.Response.StatusCode=200; $ctx.Response.ContentType=$ct; $ctx.Response.AddHeader('Accept-Ranges','bytes'); $b=[IO.File]::ReadAllBytes($f); Write-Host ('200 '+$u) } else { $ctx.Response.StatusCode=404; $ctx.Response.ContentType='text/html; charset=utf-8'; $e404=Join-Path $r '404.html'; if(Test-Path $e404){$b=[IO.File]::ReadAllBytes($e404)}else{$b=[Text.Encoding]::UTF8.GetBytes('404 Not Found')}; Write-Host ('404 '+$u) }; $ctx.Response.ContentLength64=$b.Length; $ctx.Response.OutputStream.Write($b,0,$b.Length); $ctx.Response.Close() } } finally { $l.Stop() }"
goto :end

:end
echo.
echo Server stopped.
pause
