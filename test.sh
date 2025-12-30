#!/bin/bash

echo "==========================================="
echo "WebRTC 1v1投屏应用测试"
echo "==========================================="

echo "1. 检查服务器状态..."

# 检查信令服务器
if curl -s http://localhost:8080 > /dev/null 2>&1; then
    echo "✅ 信令服务器 (8080端口): 正在运行"
else
    echo "❌ 信令服务器 (8080端口): 未运行"
    echo "请运行: node signaling-server.js"
fi

# 检查HTTP服务器
if curl -s http://localhost:8000 > /dev/null 2>&1; then
    echo "✅ HTTP服务器 (8000端口): 正在运行"
else
    echo "❌ HTTP服务器 (8000端口): 未运行"
    echo "请运行: python3 -m http.server 8000"
fi

echo ""
echo "2. 检查必要文件..."

files=("index.html" "client.js" "signaling-server.js" "package.json" "README.md")
for file in "${files[@]}"; do
    if [ -f "$file" ]; then
        echo "✅ $file: 存在"
    else
        echo "❌ $file: 不存在"
    fi
done

echo ""
echo "3. 测试WebRTC功能..."

echo "请在Chrome浏览器中打开以下地址进行测试:"
echo "🌐 http://localhost:8000"

echo ""
echo "测试步骤:"
echo "1. 打开两个Chrome浏览器窗口"
echo "2. 第一个窗口选择'发送方（投屏）'"
echo "3. 第二个窗口选择'接收方（观看）'"
echo "4. 输入相同的房间ID"
echo "5. 发送方点击'开始屏幕捕获'和'建立连接'"
echo "6. 接收方点击'加入房间'"

echo ""
echo "==========================================="
echo "如果一切正常，你就可以享受WebRTC投屏了！"
echo "==========================================="