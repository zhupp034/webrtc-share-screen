const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');

class HTTPSignalingServer {
    constructor(port = 8080) {
        this.port = port;
        this.clients = new Map();
        this.rooms = new Map();
        this.server = null;
    }

    start() {
        this.server = http.createServer((req, res) => {
            this.handleRequest(req, res);
        });

        this.server.listen(this.port, () => {
            console.log(`HTTP信令服务器已启动，监听端口: ${this.port}`);
        });

        setInterval(() => {
            this.cleanupClients();
        }, 30000);
    }

    handleRequest(req, res) {
        const parsedUrl = url.parse(req.url, true);
        const pathname = parsedUrl.pathname;

        if (req.method === 'OPTIONS') {
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.writeHead(200);
            res.end();
            return;
        }

        try {
            if (pathname === '/' || pathname.startsWith('/static/') || pathname.endsWith('.html') || pathname.endsWith('.js') || pathname.endsWith('.css')) {
                this.handleStaticFile(req, res, pathname);
            } else {
                this.handleAPIRequest(req, res, pathname);
            }
        } catch (error) {
            console.error('处理请求错误:', error);
            this.sendResponse(res, 500, { error: '服务器内部错误' });
        }
    }

    handleAPIRequest(req, res, pathname) {
        // 设置CORS头 (仅API请求)
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Content-Type', 'application/json');

        switch (pathname) {
            case '/register':
                this.handleRegister(req, res);
                break;
            case '/poll':
                this.handlePoll(req, res);
                break;
            case '/send':
                this.handleSend(req, res);
                break;
            case '/leave':
                this.handleLeave(req, res);
                break;
            default:
                this.handleDefault(req, res);
        }
    }

    handleStaticFile(req, res, pathname) {
        let filePath;

        if (pathname === '/') {
            filePath = path.join(__dirname, 'index.html');
        } else if (pathname.startsWith('/static/')) {
            filePath = path.join(__dirname, pathname.substring(8));
        } else {
            filePath = path.join(__dirname, pathname);
        }

        const extname = path.extname(filePath);
        let contentType = 'text/html';

        switch (extname) {
            case '.html':
                contentType = 'text/html';
                break;
            case '.js':
                contentType = 'application/javascript';
                break;
            case '.css':
                contentType = 'text/css';
                break;
            case '.json':
                contentType = 'application/json';
                break;
            case '.png':
                contentType = 'image/png';
                break;
            case '.jpg':
                contentType = 'image/jpeg';
                break;
            case '.gif':
                contentType = 'image/gif';
                break;
            case '.ico':
                contentType = 'image/x-icon';
                break;
        }

        fs.readFile(filePath, (error, content) => {
            if (error) {
                if (error.code === 'ENOENT') {
                    res.writeHead(404);
                    res.end('文件未找到');
                } else {
                    res.writeHead(500);
                    res.end('服务器内部错误');
                }
            } else {
                res.writeHead(200, { 'Content-Type': contentType });
                res.end(content, 'utf-8');
            }
        });
    }

    handleRegister(req, res) {
        let body = '';
        req.on('data', chunk => {
            body += chunk.toString();
        });

        req.on('end', () => {
            try {
                const data = JSON.parse(body);
                const { roomId, clientId, role } = data;

                console.log(`注册请求: roomId=${roomId}, clientId=${clientId}, role=${role}`);

                if (!roomId || !clientId) {
                    this.sendResponse(res, 400, { error: '房间ID和客户端ID不能为空' });
                    return;
                }

                // 清理房间中不活跃的客户端
                this.cleanupClients();

                // 检查房间ID格式（4位数字）
                if (!/^\d{4}$/.test(roomId)) {
                    this.sendResponse(res, 400, { error: '房间ID必须是4位数字' });
                    return;
                }

                if (!this.rooms.has(roomId)) {
                    this.rooms.set(roomId, new Set());
                }

                const room = this.rooms.get(roomId);
                
                // 清理房间中的不活跃客户端
                for (const existingClientId of Array.from(room)) {
                    if (!this.clients.has(existingClientId)) {
                        console.log(`清理房间 ${roomId} 中的不活跃客户端: ${existingClientId}`);
                        room.delete(existingClientId);
                    }
                }
                
                // 房间ID冲突检测和提醒机制
                const roomClients = Array.from(room).map(id => this.clients.get(id)).filter(Boolean);
                const sameRoleClients = roomClients.filter(client => client.role === role);
                
                if (sameRoleClients.length > 0) {
                    // 如果房间中已有相同角色的客户端，记录警告但不阻止
                    console.warn(`房间 ${roomId} 中已存在 ${role} 角色客户端，可能存在房间ID冲突`);
                }
                
                // 允许重复加入房间，不再限制房间大小
                // 如果客户端已经在这个房间中，则更新其信息
                if (room.has(clientId)) {
                    console.log(`客户端 ${clientId} 重新加入房间 ${roomId}`);
                } else {
                    room.add(clientId);
                    console.log(`新客户端 ${clientId} 加入房间 ${roomId}`);
                }
                this.clients.set(clientId, { 
                    roomId, 
                    role: role || 'receiver',
                    messages: [], 
                    lastSeen: Date.now(),
                    connected: true 
                });

                // 修复逻辑：根据角色确定发起方
                // 发送方（屏幕共享方）始终是发起方
                // 接收方（观看方）始终不是发起方
                const isInitiator = role === 'sender';

                console.log(`客户端 ${clientId} 加入房间 ${roomId}，角色: ${role}，发起方: ${isInitiator}，房间人数: ${room.size}`);

                this.sendResponse(res, 200, {
                    type: 'room-joined',
                    roomId: roomId,
                    isInitiator: isInitiator,
                    message: isInitiator ? '屏幕共享方已就绪，等待接收方...' : '已加入房间，等待屏幕共享方创建连接...'
                });

                // 通知房间中的所有客户端，对端已准备就绪
                this.sendMessageToRoom(roomId, {
                    type: 'ready',
                    message: '对端已准备就绪，可以开始连接'
                });

            } catch (error) {
                console.error('注册错误:', error);
                this.sendResponse(res, 500, { error: '服务器内部错误' });
            }
        });
    }

    handlePoll(req, res) {
        const clientId = req.url.split('?')[1]?.split('=')[1];
        
        if (!clientId || !this.clients.has(clientId)) {
            this.sendResponse(res, 400, { error: '无效的客户端ID' });
            return;
        }

        const clientInfo = this.clients.get(clientId);
        clientInfo.lastSeen = Date.now();

        const messages = clientInfo.messages;
        clientInfo.messages = [];

        this.sendResponse(res, 200, { messages });
    }

    handleSend(req, res) {
        let body = '';
        req.on('data', chunk => {
            body += chunk.toString();
        });

        req.on('end', () => {
            try {
                const data = JSON.parse(body);
                const { senderId, roomId, type, payload } = data;

                if (!senderId || !roomId || !type) {
                    this.sendResponse(res, 400, { error: '缺少必要参数' });
                    return;
                }

                const room = this.rooms.get(roomId);
                if (!room) {
                    this.sendResponse(res, 404, { error: '房间不存在' });
                    return;
                }

                const message = {
                    type,
                    senderId,
                    ...payload
                };

                this.sendMessageToRoom(roomId, message, senderId);

                this.sendResponse(res, 200, { success: true });

            } catch (error) {
                console.error('发送消息错误:', error);
                this.sendResponse(res, 400, { error: '请求格式错误' });
            }
        });
    }

    handleLeave(req, res) {
        let body = '';
        req.on('data', chunk => {
            body += chunk.toString();
        });

        req.on('end', () => {
            try {
                const data = JSON.parse(body);
                const { clientId, roomId } = data;

                if (!clientId || !roomId) {
                    this.sendResponse(res, 400, { error: '缺少必要参数' });
                    return;
                }

                this.removeFromRoom(clientId, roomId);

                this.sendResponse(res, 200, { success: true });

            } catch (error) {
                console.error('离开房间错误:', error);
                this.sendResponse(res, 400, { error: '请求格式错误' });
            }
        });
    }

    handleDefault(req, res) {
        this.sendResponse(res, 404, { 
            error: '未找到端点',
            availableEndpoints: [
                '/register - 注册客户端到房间',
                '/poll - 轮询消息',
                '/send - 发送消息',
                '/leave - 离开房间'
            ]
        });
    }

    sendMessageToRoom(roomId, message, excludeClientId = null) {
        const room = this.rooms.get(roomId);
        if (!room) return;

        for (const clientId of room) {
            if (clientId !== excludeClientId && this.clients.has(clientId)) {
                const clientInfo = this.clients.get(clientId);
                clientInfo.messages.push(message);
            }
        }
    }

    removeFromRoom(clientId, roomId) {
        if (roomId && this.rooms.has(roomId)) {
            const room = this.rooms.get(roomId);
            room.delete(clientId);
            
            this.sendMessageToRoom(roomId, {
                type: 'peer-left',
                message: '对端已离开'
            }, clientId);
            
            if (room.size === 0) {
                this.rooms.delete(roomId);
                console.log(`房间 ${roomId} 已删除`);
            }
        }
        
        if (this.clients.has(clientId)) {
            this.clients.delete(clientId);
        }
    }

    sendResponse(res, statusCode, data) {
        res.writeHead(statusCode);
        res.end(JSON.stringify(data));
    }

    cleanupClients() {
        const now = Date.now();
        const TIMEOUT = 60000; // 60秒超时

        for (const [clientId, clientInfo] of this.clients) {
            if (now - clientInfo.lastSeen > TIMEOUT) {
                console.log(`清理超时客户端: ${clientId}`);
                this.removeFromRoom(clientId, clientInfo.roomId);
            }
        }
    }

    stop() {
        if (this.server) {
            this.server.close();
        }
        console.log('HTTP信令服务器已停止');
    }
}

if (require.main === module) {
    const server = new HTTPSignalingServer(8080);
    server.start();

    process.on('SIGINT', () => {
        console.log('正在停止HTTP信令服务器...');
        server.stop();
        process.exit(0);
    });
}

module.exports = HTTPSignalingServer;