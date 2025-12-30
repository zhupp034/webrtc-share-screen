class WebRTCScreenShare {
    constructor() {
        this.pc = null;
        this.localStream = null;
        this.roomId = null;
        this.isInitiator = false;
        this.clientId = this.generateClientId();
        this.pollInterval = null;
        this.isConnected = false;
        this.isReceiver = false; // 新增属性，标识是否为接收方模式
        
        this.signalingUrl = 'http://192.168.148.52:8080';
        this.initSignaling();
    }

    generateClientId() {
        return 'client_' + Math.random().toString(36).substr(2, 9);
    }

    async initSignaling() {
        try {
            // 只测试服务器连接，不注册到房间
            const response = await fetch(`${this.signalingUrl}/poll`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    clientId: this.clientId,
                    roomId: 'test-connection'
                })
            });

            console.log('服务器连接测试:', response.status);
            if (response.ok || response.status === 404) {
                console.log('信令服务器连接成功');
                log('信令服务器连接成功');
                // 不启动轮询，等待用户加入房间
            } else {
                throw new Error('连接失败');
            }
        } catch (error) {
            console.error('初始化信令服务器失败:', error);
            log('初始化信令服务器失败 - 请确保HTTP信令服务器正在运行');
            showStatus('信令服务器连接失败', true);
        }
    }

    startPolling() {
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
        }

        this.pollInterval = setInterval(async () => {
            if (this.isConnected) {
                await this.pollMessages();
            }
        }, 1000); // 每秒轮询一次
    }

    stopPolling() {
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
            this.pollInterval = null;
        }
    }

    async pollMessages() {
        try {
            const response = await fetch(`${this.signalingUrl}/poll?clientId=${this.clientId}`);
            
            if (response.ok) {
                const data = await response.json();
                const messages = data.messages || [];
                
                for (const message of messages) {
                    this.handleSignalingMessage(message);
                }
            }
        } catch (error) {
            console.error('轮询消息失败:', error);
        }
    }

    async sendMessage(type, payload) {
        if (!this.roomId) {
            console.warn('未加入房间，无法发送消息');
            return;
        }

        try {
            const response = await fetch(`${this.signalingUrl}/send`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    senderId: this.clientId,
                    roomId: this.roomId,
                    type: type,
                    payload: payload
                })
            });

            if (!response.ok) {
                throw new Error('发送消息失败');
            }
        } catch (error) {
            console.error('发送消息错误:', error);
        }
    }

    handleSignalingMessage(data) {
        console.log('收到信令消息:', data);
        
        switch (data.type) {
            case 'ready':
                this.handleReady(data);
                break;
            case 'room-joined':
                this.handleRoomJoined(data);
                break;
            case 'offer':
                this.handleOffer(data);
                break;
            case 'answer':
                this.handleAnswer(data);
                break;
            case 'candidate':
                this.handleCandidate(data);
                break;
            case 'room-full':
                this.handleRoomFull();
                break;
            case 'peer-left':
                this.handlePeerLeft();
                break;
        }
    }

    async handleReady(data) {
        log('对端已准备好，可以开始连接');
        showStatus('对端已准备好，可以开始连接');
        
        // 只有发起者才需要创建和发送 offer
        if (this.isInitiator && this.pc) {
            try {
                // 检查是否已经设置了本地描述
                if (!this.pc.localDescription) {
                    const offer = await this.pc.createOffer();
                    await this.pc.setLocalDescription(offer);
                    await this.sendMessage('offer', {
                        offer: offer
                    });
                    log('✅ 已发送连接邀请');
                } else {
                    log('连接邀请已发送，等待回应');
                }
            } catch (error) {
                console.error('创建offer失败:', error);
                log('❌ 创建连接邀请失败');
            }
        } else if (!this.isInitiator) {
            log('👁️ 接收方已准备就绪，等待发送方连接...');
        }
        // 注意：轮询机制在 handleRoomJoined 中启动
    }

    async handleRoomJoined(data) {
        log(`成功加入房间: ${data.roomId}`);
        this.roomId = data.roomId;
        this.isInitiator = data.isInitiator;
        this.isConnected = true;
        
        // 重要：加入房间后立即启动轮询机制
        console.log('启动消息轮询...');
        this.startPolling();
        
        console.log(`角色确认: ${this.isInitiator ? '发送方(发起方)' : '接收方(非发起方)'}`);
        
        if (this.isInitiator) {
            log('你是屏幕共享方，已启动连接...');
            
            // 重要：只有同时满足以下条件才创建offer
            // 1. 有对等连接
            // 2. 有本地流（屏幕捕获）
            // 3. 还没有设置本地描述
            if (this.pc && this.localStream && !this.pc.localDescription) {
                try {
                    console.log('发送方创建offer...');
                    console.log('对等连接状态:', this.pc.connectionState);
                    console.log('本地流状态:', this.localStream ? '有流' : '无流');
                    console.log('轨道数量:', this.localStream ? this.localStream.getTracks().length : 0);
                    
                    const offer = await this.pc.createOffer();
                    await this.pc.setLocalDescription(offer);
                    
                    console.log('Offer创建成功，发送到服务器...');
                    await this.sendMessage('offer', {
                        offer: offer
                    });
                    log('✅ 已发送连接邀请');
                } catch (error) {
                    console.error('创建offer失败:', error);
                    log('❌ 创建连接邀请失败');
                }
            } else {
                console.log('条件不满足，无法创建offer');
                console.log('pc:', this.pc ? '存在' : '不存在');
                console.log('localStream:', this.localStream ? '存在' : '不存在');
                console.log('localDescription:', this.pc && this.pc.localDescription ? '已设置' : '未设置');
                log('⚠️ 等待屏幕捕获启动后将自动创建连接');
            }
        } else {
            log('👁️ 接收方已准备就绪，等待屏幕共享方连接...');
            
            // 重要：接收方需要确保有对等连接来处理可能的 offer
            if (!this.pc) {
                console.log('接收方创建对等连接以处理可能的 offer...');
                await this.createPeerConnection();
                console.log('接收方对等连接创建完成');
            }
            
            // 立即检查是否有待处理的消息（可能包含 offer）
            setTimeout(async () => {
                console.log('立即检查待处理消息...');
                await this.pollMessages();
            }, 100);
        }
    }

    handleRoomFull() {
        log('房间已满，请使用其他房间ID');
        showStatus('房间已满，请使用其他房间ID', true);
    }

    handlePeerLeft() {
        log('对端已离开房间');
        showStatus('对端已离开房间');
        this.cleanup();
    }

    async handleOffer(data) {
        console.log('收到offer消息');
        console.log('检查对等连接状态:', this.pc ? '已创建' : '未创建');
        console.log('远程描述设置状态:', this.pc && this.pc.remoteDescription ? '已设置' : '未设置');
        
        if (this.pc) {
            try {
                console.log('设置远程描述...');
                await this.pc.setRemoteDescription(new RTCSessionDescription(data.offer));
                console.log('远程描述设置成功');
                
                console.log('创建answer...');
                const answer = await this.pc.createAnswer();
                await this.pc.setLocalDescription(answer);
                console.log('Answer创建成功');
                
                console.log('发送answer...');
                await this.sendMessage('answer', {
                    answer: answer
                });
                console.log('Answer已发送');
                log('已处理屏幕共享方的连接邀请');
            } catch (error) {
                console.error('处理offer时出错:', error);
                log('处理连接邀请失败: ' + error.message);
            }
        } else {
            console.error('对等连接不存在，无法处理offer');
            log('对等连接不存在，无法处理连接邀请');
        }
    }

    async handleAnswer(data) {
        if (this.pc) {
            await this.pc.setRemoteDescription(new RTCSessionDescription(data.answer));
        }
    }

    async handleCandidate(data) {
        console.log('收到ICE候选:', data.candidate);
        if (this.pc && data.candidate) {
            try {
                await this.pc.addIceCandidate(new RTCIceCandidate(data.candidate));
                console.log('ICE候选添加成功');
            } catch (error) {
                console.error('添加ICE候选失败:', error);
            }
        }
    }

    async createPeerConnection() {
        // 局域网环境优化配置，禁用STUN服务器
        // 直接连接局域网内的设备，无需通过STUN服务器
        const configuration = {
            iceServers: [
                // { urls: 'stun:stun.l.google.com:19302' },
                // { urls: 'stun:stun1.l.google.com:19302' }
            ],
            // 添加更直接的候选地址
            iceCandidatePoolSize: 10,
            // 设置候选类型优先级（mDNS可能优先于公网IP）
            bundlePolicy: 'max-bundle',
            rtcpMuxPolicy: 'require',
            // 减少连接时间，避免长时间等待
            iceTransportPolicy: 'all'
        };

        console.log('创建对等连接，使用配置:', configuration);
        this.pc = new RTCPeerConnection(configuration);

        this.pc.onicecandidate = (event) => {
            if (event.candidate) {
                console.log('发送 ICE 候选:', event.candidate.candidate);
                this.sendMessage('candidate', {
                    candidate: event.candidate
                }).then(() => {
                    console.log('ICE 候选发送成功');
                }).catch(error => {
                    console.error('发送 ICE 候选失败:', error);
                });
            } else {
                console.log('ICE 候选收集完成');
            }
        };

        this.pc.ontrack = (event) => {
            console.log('收到远程流');
            console.log('Track类型:', event.track.kind);
            console.log('轨道数:', event.streams.length);
            console.log('连接状态:', this.pc.connectionState);
            
            const remoteVideo = document.getElementById('remoteVideo');
            if (remoteVideo) {
                remoteVideo.srcObject = event.streams[0];
                log('远程视频流已接收');
                
                // 添加事件监听以跟踪播放状态
                remoteVideo.onloadedmetadata = () => {
                    console.log('视频元数据已加载');
                    console.log('视频尺寸:', remoteVideo.videoWidth, 'x', remoteVideo.videoHeight);
                };
                
                remoteVideo.oncanplay = () => {
                    console.log('视频可以播放');
                };
                
                remoteVideo.onplaying = () => {
                    console.log('视频正在播放');
                    log('视频流正在播放！');
                };
                
                remoteVideo.onerror = (e) => {
                    console.error('视频播放错误:', e);
                    log('视频播放错误');
                };
            } else {
                console.error('无法找到远程视频元素');
            }
        };

        this.pc.onconnectionstatechange = () => {
            console.log('连接状态:', this.pc.connectionState);
            log(`连接状态: ${this.pc.connectionState}`);
            
            if (this.pc.connectionState === 'connected') {
                showStatus('WebRTC连接成功！');
            } else if (this.pc.connectionState === 'failed' || this.pc.connectionState === 'disconnected') {
                showStatus('WebRTC连接失败', true);
            }
        };

        this.pc.oniceconnectionstatechange = () => {
            console.log('ICE连接状态:', this.pc.iceConnectionState);
        };
    }

    async startScreenCapture() {
        try {
            log('开始屏幕捕获...');
            
            const constraints = {
                video: {
                    mediaSource: 'screen',
                       width: { ideal: 1920, max: 1920 },
                        height: { ideal: 1080, max: 1080 },
                        frameRate: { ideal: 40, max: 60 }
                },
                audio: true
            };

            this.localStream = await navigator.mediaDevices.getDisplayMedia(constraints);
            
            const localVideo = document.getElementById('localVideo');
            if (localVideo) {
                localVideo.srcObject = this.localStream;
                log('屏幕捕获成功');
            }

            this.localStream.getVideoTracks()[0].onended = () => {
                log('屏幕分享已停止');
                this.stopScreenCapture();
            };

            // 重要：如果已经在房间中且是发起方，立即创建offer
            if (this.isConnected && this.isInitiator && this.pc && !this.pc.localDescription) {
                try {
                    console.log('屏幕捕获完成，创建offer...');
                    const offer = await this.pc.createOffer();
                    await this.pc.setLocalDescription(offer);
                    
                    await this.sendMessage('offer', {
                        offer: offer
                    });
                    log('✅ 屏幕捕获完成，已发送连接邀请');
                } catch (error) {
                    console.error('创建offer失败:', error);
                    log('❌ 创建连接邀请失败');
                }
            }

            return true;
        } catch (error) {
            console.error('屏幕捕获失败:', error);
            log('屏幕捕获失败: ' + error.message);
            showStatus('屏幕捕获失败，请检查浏览器权限', true);
            return false;
        }
    }

    stopScreenCapture() {
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => track.stop());
            this.localStream = null;
            
            const localVideo = document.getElementById('localVideo');
            if (localVideo) {
                localVideo.srcObject = null;
            }
            
            log('屏幕捕获已停止');
        }
    }

    async startConnection() {
        try {
            if (!this.localStream) {
                log('请先开始屏幕捕获');
                showStatus('请先开始屏幕捕获', true);
                return;
            }

            const roomIdInput = document.getElementById('sender-room-id');
            if (!roomIdInput || !roomIdInput.value.trim()) {
                log('请输入房间ID');
                showStatus('请输入房间ID', true);
                return;
            }

            // 验证房间ID格式（4位数字）
            const roomId = roomIdInput.value.trim();
            if (!/^\d{4}$/.test(roomId)) {
                log('房间ID必须是4位数字');
                showStatus('房间ID必须是4位数字（例如：1234）', true);
                return;
            }

            await this.createPeerConnection();

            this.localStream.getTracks().forEach(track => {
                this.pc.addTrack(track, this.localStream);
            });

            this.roomId = roomIdInput.value.trim();

            await this.registerToRoom('sender');

        } catch (error) {
            console.error('建立连接失败:', error);
            log('建立连接失败: ' + error.message);
            showStatus('建立连接失败', true);
        }
    }

    async joinRoom() {
        console.log('WebRTCScreenShare.joinRoom() called (receiver joining)');
        try {
            const roomIdInput = document.getElementById('receiver-room-id');
            console.log('Room ID input element:', roomIdInput);
            
            if (!roomIdInput || !roomIdInput.value.trim()) {
                console.log('Room ID input empty or invalid');
                log('请输入房间ID');
                showStatus('请输入房间ID', true);
                return;
            }

            // 验证房间ID格式（4位数字）
            const roomId = roomIdInput.value.trim();
            if (!/^\d{4}$/.test(roomId)) {
                log('房间ID必须是4位数字');
                showStatus('房间ID必须是4位数字（例如：1234）', true);
                return;
            }

            this.roomId = roomId;
            console.log('Room ID set to:', this.roomId);
            
            // 接收方需要先创建对等连接
            console.log('Creating peer connection...');
            await this.createPeerConnection();
            console.log('Peer connection created');

            console.log('Registering to room as RECEIVER...');
            await this.registerToRoom('receiver');
            console.log('Registered to room successfully');

        } catch (error) {
            console.error('加入房间失败:', error);
            log('加入房间失败: ' + error.message);
            showStatus('加入房间失败', true);
        }
    }

    async registerToRoom(role = 'receiver') {
        try {
            console.log('Making register request to:', `${this.signalingUrl}/register`);
            console.log('Request body:', {
                roomId: this.roomId,
                clientId: this.clientId,
                role: role
            });
            
            const response = await fetch(`${this.signalingUrl}/register`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    roomId: this.roomId,
                    clientId: this.clientId,
                    role: role
                })
            });

            console.log('Register response status:', response.status);
            console.log('Register response ok:', response.ok);

            const data = await response.json();
            console.log('Register response data:', data);
            
            if (response.ok) {
                console.log('Calling handleRoomJoined...');
                await this.handleRoomJoined(data);
            } else {
                console.log('Register failed with error:', data);
                if (data.type === 'room-full') {
                    this.handleRoomFull();
                } else {
                    throw new Error(data.error || '注册失败');
                }
            }
        } catch (error) {
            console.error('注册到房间失败:', error);
            log('注册到房间失败: ' + error.message);
            showStatus('注册到房间失败', true);
        }
    }

    stopConnection() {
        this.leaveRoom();
        this.cleanup();
        log('连接已断开');
        showStatus('连接已断开');
    }

    async leaveRoom() {
        if (this.roomId && this.clientId) {
            try {
                await fetch(`${this.signalingUrl}/leave`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        clientId: this.clientId,
                        roomId: this.roomId
                    })
                });
            } catch (error) {
                console.error('离开房间请求失败:', error);
            }
        }
        
        this.cleanup();
        log('已离开房间');
        showStatus('已离开房间');
    }

    cleanup() {
        this.stopPolling();
        
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => track.stop());
            this.localStream = null;
        }

        if (this.pc) {
            this.pc.close();
            this.pc = null;
        }

        // 只清理存在的视频元素
        const localVideo = document.getElementById('localVideo');
        const remoteVideo = document.getElementById('remoteVideo');
        
        if (localVideo) localVideo.srcObject = null;
        if (remoteVideo) remoteVideo.srcObject = null;

        this.roomId = null;
        this.isInitiator = false;
        this.isConnected = false;
        
        // 如果是接收方模式，重置按钮状态
        if (this.isReceiver) {
            const joinBtn = document.getElementById('join-btn');
            const leaveBtn = document.getElementById('leave-btn');
            
            if (joinBtn) joinBtn.disabled = false;
            if (leaveBtn) leaveBtn.disabled = true;
        }
    }
}

const webrtcApp = new WebRTCScreenShare();

async function startScreenCapture() {
    await webrtcApp.startScreenCapture();
}

async function startScreenShare() {
    try {
        console.log('开始屏幕共享流程...');
        
        // 第一步：开始屏幕捕获
        log('🚀 开始屏幕捕获...');
        const captureSuccess = await webrtcApp.startScreenCapture();
        
        if (!captureSuccess) {
            log('❌ 屏幕捕获失败，无法开始投屏');
            return;
        }
        
        // 第二步：建立连接
        log('🔗 建立连接...');
        await webrtcApp.startConnection();
        
        log('✅ 屏幕投屏已启动，等待接收方连接...');
    } catch (error) {
        console.error('启动屏幕共享失败:', error);
        log('❌ 启动屏幕共享失败: ' + error.message);
        showStatus('启动屏幕共享失败', true);
    }
}

async function startConnection() {
    await webrtcApp.startConnection();
}

async function stopConnection() {
    await webrtcApp.stopConnection();
}

async function joinRoom() {
    console.log('Global joinRoom function called');
    try {
        await webrtcApp.joinRoom();
    } catch (error) {
        console.error('Global joinRoom error:', error);
    }
}

async function leaveRoom() {
    await webrtcApp.leaveRoom();
}

if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    console.error('浏览器不支持屏幕捕获API');
    showStatus('浏览器不支持屏幕捕获功能，请使用Chrome或Firefox浏览器', true);
}