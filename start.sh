#!/bin/bash

echo "🚀 启动叶片颤振模拟平台..."

echo "📦 安装依赖..."
npm install

echo "🔧 构建生产版本..."
npm run build

echo "🗄️  启动API服务器 (端口 3001)..."
node server/api-server.js &
API_PID=$!

sleep 2

echo "🌐 启动SSR服务器 (端口 3000)..."
NODE_ENV=production node server/ssr-server.js &
SSR_PID=$!

echo "✅ 服务已启动！"
echo "   - 前端: http://localhost:3000"
echo "   - API:  http://localhost:3001/api"
echo ""
echo "按 Ctrl+C 停止所有服务"

trap "echo '🛑 正在停止服务...'; kill $API_PID $SSR_PID; exit" INT

wait
