/* ===================================
   NETWORK HANDLER - WEBSOCKET MULTIPLAYER
   ================================== */

class NetworkHandler {
    constructor() {
    this.socket = null;
    this.isConnected = false;
    this.isAuthenticated = false;
    this.currentMatchId = null;
    this.serverUrl = null;
    this.localPlayerId = null;
    this.remotePlayers = new Map(); // Map<playerId, playerData>
    this.lastSentState = null;
    this.messageHandlers = new Map();
    // Network stats
    this.ping = 0;
    this.lastPingTime = 0;
    // Reconnection settings
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
    }

    /**
     * Initialize connection to game server
     * @param {string} serverUrl - WebSocket server URL
     */
    async connect(serverUrl) {
        if (this.isConnected) {
            console.log('⚠️ Already connected to server');
            return;
        }

        this.serverUrl = serverUrl || 'ws://localhost:3000'; // Default for development
        
        try {
            console.log(`🔌 Connecting to game server: ${this.serverUrl}`);
            
            // For production, use Socket.io client library
            // Make sure to include socket.io-client in your HTML:
            // <script src="https://cdn.socket.io/4.5.4/socket.io.min.js"></script>
            if (typeof io === 'undefined') {
                throw new Error('Socket.io client not loaded. Add socket.io-client script to HTML.');
            }
            
            this.socket = io(this.serverUrl, {
                transports: ['websocket'],
                reconnection: true,
                reconnectionAttempts: this.maxReconnectAttempts,
                reconnectionDelay: this.reconnectDelay
            });

            this.setupEventHandlers();
            
        } catch (error) {
            console.error('❌ Connection error:', error);
            throw error;
        }
    }

    /**
     * Setup Socket.io event handlers
     */
    setupEventHandlers() {
        // Connection events
        this.socket.on('connect', () => {
            this.isConnected = true;
            this.reconnectAttempts = 0;
            console.log('✅ Connected to game server');
            
            // Authenticate with Firebase user data
            this.authenticate();
        });

        this.socket.on('disconnect', (reason) => {
            this.isConnected = false;
            console.log('🔌 Disconnected from server:', reason);
            
            // Notify game of disconnection
            if (this.messageHandlers.has('disconnect')) {
                this.messageHandlers.get('disconnect')(reason);
            }
        });

        this.socket.on('connect_error', (error) => {
            console.error('❌ Connection error:', error);
            this.reconnectAttempts++;
            
            if (this.reconnectAttempts >= this.maxReconnectAttempts) {
                console.error('❌ Max reconnection attempts reached');
                if (this.messageHandlers.has('connectionFailed')) {
                    this.messageHandlers.get('connectionFailed')(error);
                }
            }
        });

        // Authentication response
        this.socket.on('authenticated', (data) => {
            this.localPlayerId = data.playerId;
            this.isAuthenticated = true;
            console.log(`🔐 Authenticated as player: ${this.localPlayerId}`);
        });

        // Match events
        this.socket.on('matchFound', (data) => {
            this.currentMatchId = data.matchId;
            console.log(`🎯 Match found! ID: ${this.currentMatchId}`);
            console.log(`👥 Players: ${data.players.length}/${data.maxPlayers}`);
            
            if (this.messageHandlers.has('matchFound')) {
                this.messageHandlers.get('matchFound')(data);
            }
        });

        this.socket.on('matchStart', (data) => {
            console.log(`🎮 Match starting! Players: ${data.players.length}`);
            
            // Initialize remote players
            data.players.forEach(player => {
                if (player.id !== this.localPlayerId) {
                    this.remotePlayers.set(player.id, player);
                }
            });
            
            if (this.messageHandlers.has('matchStart')) {
                this.messageHandlers.get('matchStart')(data);
            }
        });

        // Game state synchronization
        this.socket.on('gameState', (data) => {
            // Server sends: {playerId, state}
            // Update internal remote players map
            if (data.playerId && data.playerId !== this.localPlayerId) {
                this.remotePlayers.set(data.playerId, data.state);
                console.log(`[NH] Received gameState from ${data.playerId}:`, data.state);
            }
            
            // Call registered handler with complete data
            if (this.messageHandlers.has('gameState')) {
                this.messageHandlers.get('gameState')(data);
            }
        });

        // Player events
        this.socket.on('playerJoined', (data) => {
            console.log(`👋 Player joined: ${data.displayName}`);
            this.remotePlayers.set(data.playerId, data);
            
            if (this.messageHandlers.has('playerJoined')) {
                this.messageHandlers.get('playerJoined')(data);
            }
        });

        this.socket.on('playerLeft', (data) => {
            console.log(`👋 Player left: ${data.playerId}`);
            this.remotePlayers.delete(data.playerId);
            
            if (this.messageHandlers.has('playerLeft')) {
                this.messageHandlers.get('playerLeft')(data);
            }
        });

        // Ping/Latency
        this.socket.on('pong', () => {
            this.ping = Date.now() - this.lastPingTime;
        });

        // Match end
        this.socket.on('matchEnd', (data) => {
            console.log('🏁 Match ended:', data);
            this.currentMatchId = null;
            this.remotePlayers.clear();
            
            if (this.messageHandlers.has('matchEnd')) {
                this.messageHandlers.get('matchEnd')(data);
            }
        });
    }

    /**
     * Authenticate with server using Firebase user data
     */
    authenticate() {
        if (!window.firebaseHandler || !window.firebaseHandler.currentUser) {
            console.error('❌ No Firebase user available for authentication');
            return;
        }

        const user = window.firebaseHandler.currentUser;
        this.socket.emit('authenticate', {
            uid: user.uid,
            displayName: user.displayName || 'Player',
            photoURL: user.photoURL || null,
            level: window.firebaseHandler.maxLevelReached
        });
    }

    /**
     * Find a match (matchmaking)
     * @param {number} playerLevel - Player's level for matchmaking
     */
    findMatch(playerLevel) {
        if (!this.isConnected) {
            console.error('❌ Not connected to server');
            return;
        }
        if (!this.isAuthenticated) {
            console.error('❌ Not authenticated with server yet');
            return;
        }
        console.log(`🔍 Finding match for level ${playerLevel}...`);
        this.socket.emit('findMatch', {
            level: playerLevel || window.firebaseHandler.maxLevelReached
        });
    }

    /**
     * Cancel matchmaking
     */
    cancelMatchmaking() {
        if (!this.isConnected) return;
        
        console.log('❌ Cancelling matchmaking...');
        this.socket.emit('cancelMatchmaking');
    }

    /**
     * Join a specific room/match
     * @param {string} matchId - Match ID to join
     */
    joinRoom(matchId) {
        if (!this.isConnected) {
            console.error('❌ Not connected to server');
            return;
        }

        this.currentMatchId = matchId;
        this.socket.emit('joinMatch', { matchId });
        console.log(`🚪 Joining match: ${matchId}`);
    }

    /**
     * Leave current match
     */
    leaveMatch() {
        if (!this.isConnected || !this.currentMatchId) return;
        
        this.socket.emit('leaveMatch', { matchId: this.currentMatchId });
        this.currentMatchId = null;
        this.remotePlayers.clear();
        console.log('👋 Left match');
    }

    /**
     * Send game state to server
     * @param {Object} state - Player's current state (position, health, actions, etc.)
     */
    sendGameState(state) {
        if (!this.isConnected || !this.currentMatchId) return;

        // Only send essential data to minimize bandwidth
        const essentialState = {
            x: Math.round(state.x * 10) / 10, // Round to 1 decimal
            y: Math.round(state.y * 10) / 10,
            vx: Math.round(state.vx * 10) / 10,
            vy: Math.round(state.vy * 10) / 10,
            health: state.health,
            angle: Math.round(state.angle * 100) / 100,
            action: state.action, // 'idle', 'moving', 'shooting', 'using_super'
            timestamp: Date.now()
        };

        // Throttle updates - only send if state changed significantly
        if (this.shouldSendUpdate(essentialState)) {
            this.socket.emit('gameState', {
                matchId: this.currentMatchId,
                state: essentialState
            });
            this.lastSentState = essentialState;
        }
    }

    /**
     * Check if state update should be sent (throttling)
     */
    shouldSendUpdate(newState) {
        if (!this.lastSentState) return true;

        const positionChanged = 
            Math.abs(newState.x - this.lastSentState.x) > 0.5 ||
            Math.abs(newState.y - this.lastSentState.y) > 0.5;
        
        const velocityChanged =
            Math.abs(newState.vx - this.lastSentState.vx) > 0.1 ||
            Math.abs(newState.vy - this.lastSentState.vy) > 0.1;

        const actionChanged = newState.action !== this.lastSentState.action;
        const healthChanged = newState.health !== this.lastSentState.health;

        return positionChanged || velocityChanged || actionChanged || healthChanged;
    }

    /**
     * Send player action event (shooting, using super, etc.)
     * @param {string} action - Action type
     * @param {Object} data - Action data
     */
    sendAction(action, data) {
        if (!this.isConnected || !this.currentMatchId) return;

        this.socket.emit('playerAction', {
            matchId: this.currentMatchId,
            action: action,
            data: data,
            timestamp: Date.now()
        });
    }

    /**
     * Get all remote players
     */
    getRemotePlayers() {
        return Array.from(this.remotePlayers.values());
    }

    /**
     * Get specific remote player
     */
    getRemotePlayer(playerId) {
        return this.remotePlayers.get(playerId);
    }

    /**
     * Register event handler
     * @param {string} event - Event name
     * @param {Function} handler - Handler function
     */
    on(event, handler) {
        this.messageHandlers.set(event, handler);
    }

    /**
     * Unregister event handler
     */
    off(event) {
        this.messageHandlers.delete(event);
    }

    /**
     * Send ping to measure latency
     */
    sendPing() {
        if (!this.isConnected) return;
        
        this.lastPingTime = Date.now();
        this.socket.emit('ping');
    }

    /**
     * Get current ping/latency
     */
    getPing() {
        return this.ping;
    }

    /**
     * Disconnect from server
     */
    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
            this.isConnected = false;
            this.currentMatchId = null;
            this.remotePlayers.clear();
            console.log('🔌 Disconnected from game server');
        }
    }

    /**
     * Get connection status
     */
    getStatus() {
        return {
            connected: this.isConnected,
            matchId: this.currentMatchId,
            playerId: this.localPlayerId,
            remotePlayers: this.remotePlayers.size,
            ping: this.ping
        };
    }
}

// Create global instance
window.networkHandler = new NetworkHandler();

console.log('✅ Network Handler loaded');
