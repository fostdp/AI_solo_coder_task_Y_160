@echo off
echo 🚀 启动叶片颤振模拟平台...

echo 📦 安装依赖...
call npm install

echo 🔧 构建生产版本...
call npm run build

echo 🗄️  启动API服务器 (端口 3001)...
start "API Server" cmd /k "node server/api-server.js"

timeout /t 2 /nobreak >nul

echo 🌐 启动SSR服务器 (端口 3000)...
set NODE_ENV=production
start "SSR Server" cmd /k "node server/ssr-server.js"

echo ✅ 服务已启动！
echo    - 前端: http://localhost:3000
echo    - API:  http://localhost:3001/api
pause
