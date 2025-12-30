const WebSocket = require('ws');
const http = require('http');

class SignalingServer {
    constructor(port = 8080) {
        this.port = port;
        this.rooms = new Map();
        this.clients = new Map();
        this.server = null;
        this.wss = null;
    }

    start() {
        this.server = http.createServer();
        this.wss = new WebSocket.Server({ server: this.server });

        this.wss.on('connection', (ws) => {
            console.log('新的客户端连接');
            
            ws.on('message', (message) => {
                try {
                    const data = JSON.parse(message);
                    this.handleMessage(ws, data);
                } catch (error) {
                    console.error('消息解析错误:', error);
                }
            });

            ws.on('close', () => {
                console.log('客户端断开连接');
                this.handleDisconnect(ws);
            });

            ws.on('error', (error) => {
                console.error('WebSocket错误:', error);
            });
        });

        this.server.listen(this.port, () => {
            console.log(`信令服务器已启动，监听端口: ${this.port}`);
        });

        setInterval(() => {
            this.cleanupRooms();
        }, 30000);
    }

    handleMessage(ws, data) {
        console.log('收到消息:', data);

        switch (data.type) {
            case 'join-room':
                this.handleJoinRoom(ws, data);
                break;
            case 'leave-room':
                this.handleLeaveRoom(ws, data);
                break;
            case 'offer':
                this.handleOffer(ws, data);
                break;
            case 'answer':
                this.handleAnswer(ws, data);
                break;
            case 'candidate':
                this.handleCandidate(ws, data);
                break;
        }
    }

    handleJoinRoom(ws, data) {
        const { roomId, clientId } = data;
        
        if (!roomId || !clientId) {
            ws.send(JSON.stringify({
                type: 'error',
                message: '房间ID和客户端ID不能为空'
            }));
            return;
        }

        if (!this.rooms.has(roomId)) {
            this.rooms.set(roomId, new Set());
        }

        const room = this.rooms.get(roomId);
        
        if (room.size >= 2) {
            ws.send(JSON.stringify({
                type: 'room-full',
                message: '房间已满'
            }));
            return;
        }

        room.add(ws);
        this.clients.set(ws, { roomId, clientId });
        
        const isInitiator = room.size === 1;

        ws.send(JSON.stringify({
            type: 'room-joined',
            roomId: roomId,
            isInitiator: isInitiator,
            message: isInitiator ? '你是第一个加入的，将等待对端' : '已有对端在线'
        }));

        console.log(`客户端 ${clientId} 加入房间 ${roomId}，房间人数: ${room.size}`);

        if (room.size === 2 && isInitiator) {
            const otherClient = Array.from(room)[0];
            if (otherClient !== ws && otherClient.readyState === WebSocket.OPEN) {
                this.sendToClient(otherClient, {
                    type: 'ready',
                    message: '对端已准备就绪，可以开始连接'
                });
            }
        }
    }

    handleLeaveRoom(ws, data) {
        this.removeFromRoom(ws, data.roomId);
    }

    handleOffer(ws, data) {
        const roomId = data.roomId;
        if (!roomId || !this.rooms.has(roomId)) {
            return;
        }

        const room = this.rooms.get(roomId);
        for (const client of room) {
            if (client !== ws && client.readyState === WebSocket.OPEN) {
                this.sendToClient(client, {
                    type: 'offer',
                    offer: data.offer,
                    roomId: roomId
                });
                break;
            }
        }
    }

    handleAnswer(ws, data) {
        const roomId = data.roomId;
        if (!roomId || !this.rooms.has(roomId)) {
            return;
        }

        const room = this.rooms.get(roomId);
        for (const client of room) {
            if (client !== ws && client.readyState === WebSocket.OPEN) {
                this.sendToClient(client, {
                    type: 'answer',
                    answer: data.answer,
                    roomId: roomId
                });
                break;
            }
        }
    }

    handleCandidate(ws, data) {
        const roomId = data.roomId;
        if (!roomId || !this.rooms.has(roomId)) {
            return;
        }

        const room = this.rooms.get(roomId);
        for (const client of room) {
            if (client !== ws && client.readyState === WebSocket.OPEN) {
                this.sendToClient(client, {
                    type: 'candidate',
                    candidate: data.candidate,
                    roomId: roomId
                });
                break;
            }
        }
    }

    handleDisconnect(ws) {
        const clientInfo = this.clients.get(ws);
        if (clientInfo) {
            this.removeFromRoom(ws, clientInfo.roomId);
        }
    }

    removeFromRoom(ws, roomId) {
        if (roomId && this.rooms.has(roomId)) {
            const room = this.rooms.get(roomId);
            room.delete(ws);
            
            for (const client of room) {
                if (client.readyState === WebSocket.OPEN) {
                    this.sendToClient(client, {
                        type: 'peer-left',
                        message: '对端已离开'
                    });
                }
            }
            
            if (room.size === 0) {
                this.rooms.delete(roomId);
                console.log(`房间 ${roomId} 已删除`);
            }
        }
        
        this.clients.delete(ws);
    }

    sendToClient(ws, message) {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(message));
        }
    }

    cleanupRooms() {
        for (const [roomId, clients] of this.rooms) {
            for (const client of clients) {
                if (client.readyState !== WebSocket.OPEN) {
                    this.removeFromRoom(client, roomId);
                }
            }
        }
    }

    stop() {
        if (this.wss) {
            this.wss.close();
        }
        if (this.server) {
            this.server.close();
        }
        console.log('信令服务器已停止');
    }
}

if (require.main === module) {
    const server = new SignalingServer(8080);
    server.start();

    process.on('SIGINT', () => {
        console.log('正在停止信令服务器...');
        server.stop();
        process.exit(0);
    });
}

module.exports = SignalingServer;