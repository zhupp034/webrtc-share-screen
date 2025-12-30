#!/bin/bash

echo "🚀 启动WebRTC 1v1投屏应用..."

# 检查Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js未安装，请先安装Node.js"
    exit 1
fi

# 检查npm
if ! command -v npm &> /dev/null; then
    echo "❌ npm未安装，请先安装npm"
    exit 1
fi

# 检查Python
if ! command -v python3 &> /dev/null; then
    echo "❌ Python3未安装，请先安装Python3"
    exit 1
fi

echo "✅ 依赖检查完成"

# 安装依赖
echo "📦 安装依赖..."
npm install

# 启动合并的HTTP信令服务器（包含静态文件服务）
echo "🔧 启动合并的HTTP信令服务器..."
node http-signaling-server.js &
SIGNALING_PID=$!

# 等待服务器启动
sleep 3

echo ""
echo "🎉 应用启动成功！"
echo "======================================"
echo "📱 Web界面: http://localhost:8080"
echo "🔌 HTTP信令服务器: http://localhost:8080"
echo "======================================"
echo ""
echo "使用说明："
echo "1. 在Chrome浏览器中打开 http://localhost:8080"
echo "2. 第一个窗口选择'发送方（投屏）'"
echo "3. 第二个窗口选择'接收方（观看）'"
echo "4. 输入相同的房间ID"
echo "5. 按照界面提示操作"
echo ""
echo "按 Ctrl+C 停止服务"

# 等待用户中断
trap 'echo ""; echo "🛑 正在停止服务..."; kill $SIGNALING_PID 2>/dev/null; echo "✅ 服务已停止"; exit 0' INT

# 保持脚本运行
while true; do
    sleep 1
done