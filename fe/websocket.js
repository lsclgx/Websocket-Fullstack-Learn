class EnterpriseWebSocket {
    constructor(options = {}) {
        this.url = options.url || 'ws://localhost:8000/ws';
        this.clientId = options.clientId || this.generateClientId();
        this.reconnectInterval = options.reconnectInterval || 3000;
        this.reconnectJitter = options.reconnectJitter || 0.5;
        this.maxReconnectAttempts = options.maxReconnectAttempts || 10;
        this.heartbeatInterval = options.heartbeatInterval || 30000;
        this.heartbeatTimeout = options.heartbeatTimeout || 5000;
        
        this.ws = null;
        this.reconnectAttempts = 0;
        this.isManualClose = false;
        this.heartbeatTimer = null;
        this.heartbeatTimeoutTimer = null;
        this.isConnecting = false;
        
        this.onOpen = options.onOpen || (() => {});
        this.onMessage = options.onMessage || (() => {});
        this.onClose = options.onClose || (() => {});
        this.onError = options.onError || (() => {});
        this.onReconnect = options.onReconnect || (() => {});
        
        this.messageQueue = [];
        this.connect();
    }

    generateClientId() {
        return 'client_' + Math.random().toString(36).substring(2, 12) + '_' + Date.now();
    }

    connect() {
        if (this.isConnecting || (this.ws && this.ws.readyState === WebSocket.OPEN)) {
            return;
        }

        this.isConnecting = true;
        this.isManualClose = false;

        try {
            this.ws = new WebSocket(`${this.url}/${this.clientId}`);
            
            this.ws.onopen = (event) => {
                this.isConnecting = false;
                this.reconnectAttempts = 0;
                console.log(`[WebSocket] Connected to server. Client ID: ${this.clientId}`);
                this.startHeartbeat();
                this.flushMessageQueue();
                this.onOpen(event);
            };

            this.ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    this.handleMessage(data);
                } catch (e) {
                    console.error('[WebSocket] Error parsing message:', e);
                }
                this.onMessage(event);
            };

            this.ws.onclose = (event) => {
                this.isConnecting = false;
                this.stopHeartbeat();
                console.log(`[WebSocket] Connection closed. Code: ${event.code}, Reason: ${event.reason}`);
                
                if (!this.isManualClose) {
                    this.scheduleReconnect();
                }
                
                this.onClose(event);
            };

            this.ws.onerror = (error) => {
                this.isConnecting = false;
                console.error('[WebSocket] Error occurred:', error);
                this.onError(error);
            };

        } catch (error) {
            this.isConnecting = false;
            console.error('[WebSocket] Connection error:', error);
            this.onError(error);
            this.scheduleReconnect();
        }
    }

    handleMessage(data) {
        switch (data.type) {
            case 'heartbeat_ack':
                this.clearHeartbeatTimeout();
                break;
            case 'connection':
                console.log('[WebSocket] Server confirmed connection:', data.message);
                break;
            case 'chat':
                console.log('[WebSocket] Chat message received:', data);
                break;
            case 'private_message':
                console.log('[WebSocket] Private message received:', data);
                break;
            case 'user_left':
                console.log('[WebSocket] User left:', data.client_id);
                break;
            case 'server_time':
                console.log('[WebSocket] Server time:', data.time, 'Active users:', data.active_users);
                break;
            case 'error':
                console.error('[WebSocket] Server error:', data.message);
                break;
            default:
                console.log('[WebSocket] Unknown message type:', data.type);
        }
    }

    startHeartbeat() {
        this.stopHeartbeat();
        this.sendHeartbeat();
        this.heartbeatTimer = setInterval(() => {
            this.sendHeartbeat();
        }, this.heartbeatInterval);
    }

    stopHeartbeat() {
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
        if (this.heartbeatTimeoutTimer) {
            clearTimeout(this.heartbeatTimeoutTimer);
            this.heartbeatTimeoutTimer = null;
        }
    }

    sendHeartbeat() {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.send({
                type: 'heartbeat',
                timestamp: new Date().toISOString()
            });
            this.startHeartbeatTimeout();
        }
    }

    clearHeartbeatTimeout() {
        if (this.heartbeatTimeoutTimer) {
            clearTimeout(this.heartbeatTimeoutTimer);
            this.heartbeatTimeoutTimer = null;
        }
    }

    startHeartbeatTimeout() {
        this.clearHeartbeatTimeout();
        this.heartbeatTimeoutTimer = setTimeout(() => {
            console.warn('[WebSocket] Heartbeat timeout, closing connection...');
            if (this.ws) {
                this.ws.close();
            }
        }, this.heartbeatTimeout);
    }

    scheduleReconnect() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            console.error('[WebSocket] Max reconnection attempts reached. Giving up.');
            return;
        }

        const baseDelay = this.reconnectInterval * Math.pow(1.5, this.reconnectAttempts);
        const jitter = baseDelay * this.reconnectJitter * (Math.random() * 2 - 1);
        const delay = Math.max(1000, baseDelay + jitter);
        this.reconnectAttempts++;
        
        console.log(`[WebSocket] Scheduling reconnection attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${Math.round(delay)}ms (base: ${Math.round(baseDelay)}ms, jitter: ${Math.round(jitter)}ms)`);
        
        setTimeout(() => {
            if (!this.isManualClose) {
                console.log(`[WebSocket] Attempting to reconnect...`);
                this.connect();
                this.onReconnect(this.reconnectAttempts);
            }
        }, delay);
    }

    send(data) {
        const message = typeof data === 'string' ? data : JSON.stringify(data);
        
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(message);
            return true;
        } else {
            console.warn('[WebSocket] Connection not ready, queuing message');
            this.messageQueue.push(message);
            if (this.messageQueue.length > 100) {
                this.messageQueue.shift();
            }
            return false;
        }
    }

    flushMessageQueue() {
        while (this.messageQueue.length > 0 && this.ws && this.ws.readyState === WebSocket.OPEN) {
            const message = this.messageQueue.shift();
            this.ws.send(message);
        }
    }

    sendChatMessage(content) {
        return this.send({
            type: 'chat',
            content: content,
            timestamp: new Date().toISOString()
        });
    }

    sendPrivateMessage(targetClient, content) {
        return this.send({
            type: 'private_message',
            target_client: targetClient,
            content: content,
            timestamp: new Date().toISOString()
        });
    }

    getUsers() {
        return this.send({
            type: 'get_users',
            timestamp: new Date().toISOString()
        });
    }

    ping() {
        return this.send({
            type: 'ping',
            timestamp: new Date().toISOString()
        });
    }

    close() {
        this.isManualClose = true;
        this.stopHeartbeat();
        if (this.ws) {
            this.ws.close(1000, 'Client closing connection');
        }
    }

    getReadyState() {
        if (!this.ws) return WebSocket.CLOSED;
        return this.ws.readyState;
    }

    isConnected() {
        return this.ws && this.ws.readyState === WebSocket.OPEN;
    }

    isConnecting() {
        return this.isConnecting;
    }

    getReconnectAttempts() {
        return this.reconnectAttempts;
    }

    getClientId() {
        return this.clientId;
    }
}