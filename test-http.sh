#!/bin/bash

echo "==========================================="
echo "HTTP轮询信令服务器功能测试"
echo "==========================================="

echo "1. 检查HTTP信令服务器状态..."

# 测试注册端点
echo "测试客户端注册..."
REGISTER_RESPONSE=$(curl -s -X POST http://localhost:8080/register \
  -H "Content-Type: application/json" \
  -d '{"roomId":"test123","clientId":"client1"}')

echo "注册响应: $REGISTER_RESPONSE"

if [[ $REGISTER_RESPONSE == *"room-joined"* ]]; then
    echo "✅ 注册功能正常"
else
    echo "❌ 注册功能异常"
fi

echo ""
echo "2. 测试轮询功能..."

# 测试轮询端点
POLL_RESPONSE=$(curl -s "http://localhost:8080/poll?clientId=client1")
echo "轮询响应: $POLL_RESPONSE"

if [[ $POLL_RESPONSE == *"messages"* ]]; then
    echo "✅ 轮询功能正常"
else
    echo "❌ 轮询功能异常"
fi

echo ""
echo "3. 测试消息发送..."

# 测试发送消息
SEND_RESPONSE=$(curl -s -X POST http://localhost:8080/send \
  -H "Content-Type: application/json" \
  -d '{"senderId":"client1","roomId":"test123","type":"test","payload":{"message":"Hello"}}')

echo "发送响应: $SEND_RESPONSE"

if [[ $SEND_RESPONSE == *"success"* ]]; then
    echo "✅ 消息发送功能正常"
else
    echo "❌ 消息发送功能异常"
fi

echo ""
echo "4. 测试离开房间功能..."

# 测试离开房间
LEAVE_RESPONSE=$(curl -s -X POST http://localhost:8080/leave \
  -H "Content-Type: application/json" \
  -d '{"clientId":"client1","roomId":"test123"}')

echo "离开响应: $LEAVE_RESPONSE"

if [[ $LEAVE_RESPONSE == *"success"* ]]; then
    echo "✅ 离开房间功能正常"
else
    echo "❌ 离开房间功能异常"
fi

echo ""
echo "==========================================="
echo "HTTP轮询信令服务器测试完成"
echo "==========================================="

echo ""
echo "Web界面地址: http://localhost:8000"
echo "HTTP信令服务器: http://localhost:8080"
echo ""
echo "使用说明："
echo "1. 打开Chrome浏览器访问 http://localhost:8000"
echo "2. 选择发送方和接收方角色"
echo "3. 输入相同的房间ID"
echo "4. 按照界面提示进行操作"