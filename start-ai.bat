@echo off
echo ========================================
echo   棋子传说 - 启动服务
echo ========================================
echo.

cd /d %~dp0

echo [1/2] 启动前端 (端口 8080)...
start "棋子传说-前端" cmd /c "node -e "const http=require('http'),fs=require('fs'),path=require('path');const M={'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.png':'image/png'};http.createServer((req,res)=>{let fp=req.url==='/'?'/index.html':req.url.split('?')[0];fp=path.join(__dirname,fp);try{const d=fs.readFileSync(fp);res.writeHead(200,{'Content-Type':M[path.extname(fp)]||'text/plain'});res.end(d)}catch{res.writeHead(404);res.end('Not Found')}}).listen(8080,()=>console.log('前端: http://localhost:8080'))""

echo [2/2] 启动 KataGo AI (端口 3456)...
start "棋子传说-KataGo" cmd /c "node server\server.js"

echo.
echo ========================================
echo   启动完成！
echo   前端: http://localhost:8080
echo   平板(同WiFi): http://192.168.3.175:8080
echo ========================================
echo.
echo 关闭此窗口不会停止服务。
echo 各服务在独立窗口运行，关闭对应窗口即可停止。
pause
