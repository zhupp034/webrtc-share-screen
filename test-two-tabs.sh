#!/bin/bash

echo "🧪 测试两个tab的WebRTC连接流程"
echo "================================"

# 清理之前的测试数据
echo "🧹 清理测试数据..."

# 测试房间1：模拟发送方
echo "📱 测试发送方注册..."
curl -s -X POST http://localhost:8080/register \
  -H "Content-Type: application/json" \
  -d '{"roomId": "two-tabs-test", "clientId": "sender-tab"}'

echo ""

# 测试房间2：模拟接收方加入
echo "📺 测试接收方注册..."
sleep 1
curl -s -X POST http://localhost:8080/register \
  -H "Content-Type: application/json" \
  -d '{"roomId": "two-tabs-test", "clientId": "receiver-tab"}'

echo ""

# 测试消息轮询
echo "📡 测试消息轮询..."
sleep 1
curl -s "http://localhost:8080/poll?clientId=sender-tab"
echo ""

echo ""
echo "✅ 测试完成！"
echo ""
echo "💡 浏览器测试步骤："
echo "1. 打开 http://localhost:8080"
echo "2. Tab 1: 选择'发送方'，输入房间ID 'two-tabs-test'"
echo "3. Tab 1: 点击'开始屏幕捕获' -> '建立连接'"
echo "4. Tab 2: 选择'接收方'，输入房间ID 'two-tabs-test'"
echo "5. Tab 2: 点击'加入房间'"
echo ""
echo "📋 预期结果："
echo "- Tab 1: 显示本地屏幕，开始连接流程"
echo "- Tab 2: 显示远程屏幕，接收投屏内容"