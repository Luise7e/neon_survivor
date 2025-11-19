/* ===================================
   NEON SURVIVOR - GAME SERVER
   WebSocket Server for Multiplayer
   ================================== */

const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const cors = require('cors');
const admin = require('firebase-admin');

// ===================================
// CONFIGURATION
// ===================================

const PORT = process.env.PORT || 3000;
const MATCH_SIZE = 10; // Maximum players per match
const MATCHMAKING_INTERVAL = 2000; // Check for matches every 2 seconds
const LEVEL_RANGE = 5; // ±5 levels for matchmaking

// ===================================
// FIREBASE ADMIN INITIALIZATION
// ===================================

// TODO: Add your Firebase service account key here
// Download from Firebase Console -> Project Settings -> Service Accounts
// admin.initializeApp({
//   credential: admin.credential.cert(require('./serviceAccountKey.json')),
//   databaseURL: 'https://your-project-id.firebaseio.com'
// });

// const db = admin.firestore();

// ===================================
// EXPRESS & SOCKET.IO SETUP
// ===================================

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = socketIO(server, {
    cors: {
        origin: "*", // In production, restrict to your domain
        methods: ["GET", "POST"]
    },
    pingTimeout: 60000,
    pingInterval: 25000
});

// ===================================
// DATA STRUCTURES
// ===================================

const players = new Map(); // Map<socketId, PlayerData>
const matchmakingQueue = []; // Array of players waiting for match
const activeMatches = new Map(); // Map<matchId, MatchData>

let matchIdCounter = 1;

// ===================================
// PLAYER & MATCH STRUCTURES
// ===================================

class Player {
    constructor(socketId, userData) {
        this.socketId = socketId;
        this.playerId = userData.uid;
        this.displayName = userData.displayName;
        this.photoURL = userData.photoURL;
        this.level = userData.level || 1;
        this.matchId = null;
        this.state = {
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            health: 100,
            angle: 0,
            action: 'idle'
        };
        this.lastUpdate = Date.now();
    }
}

class Match {
    constructor(matchId, players) {
        this.matchId = matchId;
        this.players = players; // Array of Player objects
        this.state = 'waiting'; // 'waiting', 'starting', 'active', 'finished'
        this.startTime = null;
        this.gameState = {};
        this.maxPlayers = MATCH_SIZE;
    }

    addPlayer(player) {
        if (this.players.length < this.maxPlayers) {
            this.players.push(player);
            player.matchId = this.matchId;
            return true;
        }
        return false;
    }

    removePlayer(player) {
        const index = this.players.findIndex(p => p.socketId === player.socketId);
        if (index !== -1) {
            this.players.splice(index, 1);
            player.matchId = null;
            return true;
        }
        return false;
    }

    isFull() {
        return this.players.length >= this.maxPlayers;
    }

    isEmpty() {
        return this.players.length === 0;
    }

    getPlayerStates() {
        const states = {};
        this.players.forEach(player => {
            states[player.playerId] = player.state;
        });
        return states;
    }
}

// ===================================
// MAP GENERATION FOR MULTIPLAYER
// ===================================

const MAP_WIDTH = 35;
const MAP_HEIGHT = 35;
const TILE_SIZE = 64;

const TILE_TYPES = {
    EMPTY: 0,
    FLOOR: 1,
    WALL: 2,
    WALL_DESTRUCTIBLE: 3,
    BUSH: 4,
    SPAWN_PLAYER: 5,
    SPAWN_ENEMY: 6,
    SPAWN_POWERUP: 7,
    DECORATION: 8,
    OBJECTIVE: 9
};

/**
 * Generate a synchronized map for multiplayer match
 */
function generateMultiplayerMap(numPlayers) {
    console.log(`🗺️ Generating map for ${numPlayers} players...`);
    
    // Initialize empty grid
    const grid = Array(MAP_HEIGHT).fill(null).map(() =>
        Array(MAP_WIDTH).fill(TILE_TYPES.FLOOR)
    );

    // Add border walls
    for (let y = 0; y < MAP_HEIGHT; y++) {
        for (let x = 0; x < MAP_WIDTH; x++) {
            if (x === 0 || x === MAP_WIDTH - 1 || y === 0 || y === MAP_HEIGHT - 1) {
                grid[y][x] = TILE_TYPES.WALL;
            }
        }
    }

    // Generate simple maze with random walls
    for (let i = 0; i < Math.floor(MAP_WIDTH * MAP_HEIGHT * 0.15); i++) {
        const rx = 1 + Math.floor(Math.random() * (MAP_WIDTH - 2));
        const ry = 1 + Math.floor(Math.random() * (MAP_HEIGHT - 2));
        if (grid[ry] && grid[ry][rx]) {
            grid[ry][rx] = TILE_TYPES.WALL;
        }
    }

    // Place spawn zones
    const zones = placeSpawnZones(grid, numPlayers);

    const mapData = {
        width: MAP_WIDTH,
        height: MAP_HEIGHT,
        tileSize: TILE_SIZE,
        grid: grid,
        zones: zones
    };

    console.log(`✅ Map generated: ${numPlayers} player spawns, ${zones.enemySpawns.length} enemy spawns`);
    
    return mapData;
}

/**
 * Place spawn zones across map
 */
function placeSpawnZones(grid, numPlayers) {
    const zones = {
        playerSpawns: [],
        enemySpawns: [],
        powerupSpawns: [],
        bushes: [],
        objectives: [],
        decorations: []
    };

    // Distribute player spawns evenly
    const centerX = Math.floor(MAP_WIDTH / 2);
    const centerY = Math.floor(MAP_HEIGHT / 2);
    const radius = Math.min(MAP_WIDTH, MAP_HEIGHT) / 3;

    for (let i = 0; i < numPlayers; i++) {
        const angle = (i / numPlayers) * Math.PI * 2;
        const spawnX = Math.floor(centerX + Math.cos(angle) * radius);
        const spawnY = Math.floor(centerY + Math.sin(angle) * radius);

        // Ensure spawn is on floor
        if (grid[spawnY] && grid[spawnY][spawnX] === TILE_TYPES.FLOOR) {
            zones.playerSpawns.push({
                x: spawnX,
                y: spawnY,
                worldX: spawnX * TILE_SIZE,
                worldY: spawnY * TILE_SIZE
            });
        }
    }

    // Add enemy spawns (opposite side from player spawns)
    for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2 + Math.PI / 6; // Offset from player spawns
        const spawnX = Math.floor(centerX + Math.cos(angle) * (radius * 0.7));
        const spawnY = Math.floor(centerY + Math.sin(angle) * (radius * 0.7));

        if (grid[spawnY] && grid[spawnY][spawnX] === TILE_TYPES.FLOOR) {
            zones.enemySpawns.push({
                x: spawnX,
                y: spawnY,
                worldX: spawnX * TILE_SIZE,
                worldY: spawnY * TILE_SIZE
            });
        }
    }

    // Add power-up spawns
    for (let i = 0; i < 8; i++) {
        const px = 3 + Math.floor(Math.random() * (MAP_WIDTH - 6));
        const py = 3 + Math.floor(Math.random() * (MAP_HEIGHT - 6));
        if (grid[py] && grid[py][px] === TILE_TYPES.FLOOR) {
            zones.powerupSpawns.push({
                x: px,
                y: py,
                worldX: px * TILE_SIZE,
                worldY: py * TILE_SIZE
            });
        }
    }

    return zones;
}

// ===================================
// MATCHMAKING LOGIC
// ===================================

function findMatches() {
    if (matchmakingQueue.length < 2) return;

    // Sort queue by level
    matchmakingQueue.sort((a, b) => a.level - b.level);

    const matchedPlayers = [];
    const remainingPlayers = [];

    for (let i = 0; i < matchmakingQueue.length; i++) {
        const currentPlayer = matchmakingQueue[i];
        
        if (matchedPlayers.length === 0) {
            matchedPlayers.push(currentPlayer);
            continue;
        }

        const firstPlayer = matchedPlayers[0];
        const levelDiff = Math.abs(currentPlayer.level - firstPlayer.level);

        // Check if player fits in current match
        if (levelDiff <= LEVEL_RANGE && matchedPlayers.length < MATCH_SIZE) {
            matchedPlayers.push(currentPlayer);
        } else if (matchedPlayers.length >= 2) {
            // Enough players for a match
            break;
        } else {
            remainingPlayers.push(currentPlayer);
        }
    }

    // Create match if we have enough players
    if (matchedPlayers.length >= 2) {
        createMatch(matchedPlayers);
        
        // Update queue
        matchmakingQueue.length = 0;
        matchmakingQueue.push(...remainingPlayers);
        
        // Continue searching for more matches
        if (matchmakingQueue.length >= 2) {
            setTimeout(findMatches, 100);
        }
    }
}

function createMatch(players) {
    const matchId = `match_${matchIdCounter++}`;
    const match = new Match(matchId, players);
    
    activeMatches.set(matchId, match);
    
    console.log(`🎯 Match created: ${matchId} with ${players.length} players`);

    // Notify all players
    players.forEach(player => {
        const socket = io.sockets.sockets.get(player.socketId);
        if (socket) {
            socket.emit('matchFound', {
                matchId: matchId,
                players: players.map(p => ({
                    id: p.playerId,
                    displayName: p.displayName,
                    photoURL: p.photoURL,
                    level: p.level
                })),
                maxPlayers: MATCH_SIZE
            });
        }
    });

    // Start match after brief delay
    setTimeout(() => startMatch(matchId), 3000);
}

function startMatch(matchId) {
    const match = activeMatches.get(matchId);
    if (!match) return;

    match.state = 'active';
    match.startTime = Date.now();

    console.log(`🎮 Match started: ${matchId}`);

    // Generate map once for all players
    const mapData = generateMultiplayerMap(match.players.length);
    match.mapData = mapData;

    // Notify all players with their spawn index and map data
    match.players.forEach((player, index) => {
        const socket = io.sockets.sockets.get(player.socketId);
        if (socket) {
            socket.emit('matchStart', {
                matchId: matchId,
                playerIndex: index, // Índice para asignar spawn único
                totalPlayers: match.players.length,
                players: match.players.map((p, i) => ({
                    id: p.playerId,
                    displayName: p.displayName,
                    photoURL: p.photoURL,
                    level: p.level,
                    playerIndex: i
                })),
                mapData: mapData // Send map data to all players
            });
        }
    });
}

// ===================================
// SOCKET.IO EVENT HANDLERS
// ===================================

io.on('connection', (socket) => {
    console.log(`🔌 Client connected: ${socket.id}`);

    // ===== AUTHENTICATION =====
    socket.on('authenticate', (userData) => {
        const player = new Player(socket.id, userData);
        players.set(socket.id, player);
        
        socket.emit('authenticated', { playerId: player.playerId });
        console.log(`🔐 Player authenticated: ${player.displayName} (${player.playerId})`);
    });

    // ===== MATCHMAKING =====
    socket.on('findMatch', (data) => {
        const player = players.get(socket.id);
        if (!player) {
            socket.emit('error', { message: 'Not authenticated' });
            return;
        }

        // Update player level
        if (data.level) player.level = data.level;

        // Add to matchmaking queue
        if (!matchmakingQueue.includes(player)) {
            matchmakingQueue.push(player);
            console.log(`🔍 Player ${player.displayName} searching for match (level ${player.level})`);
            console.log(`📊 Queue size: ${matchmakingQueue.length}`);
        }
    });

    socket.on('cancelMatchmaking', () => {
        const player = players.get(socket.id);
        if (!player) return;

        const index = matchmakingQueue.indexOf(player);
        if (index !== -1) {
            matchmakingQueue.splice(index, 1);
            console.log(`❌ Player ${player.displayName} cancelled matchmaking`);
        }
    });

    // ===== MATCH EVENTS =====
    socket.on('joinMatch', (data) => {
        const player = players.get(socket.id);
        if (!player) return;

        const match = activeMatches.get(data.matchId);
        if (!match) {
            socket.emit('error', { message: 'Match not found' });
            return;
        }

        socket.join(data.matchId);
        console.log(`🚪 Player ${player.displayName} joined match ${data.matchId}`);
    });

    socket.on('leaveMatch', (data) => {
        const player = players.get(socket.id);
        if (!player || !player.matchId) return;

        const match = activeMatches.get(player.matchId);
        if (match) {
            match.removePlayer(player);
            socket.leave(player.matchId);
            
            // Notify other players
            socket.to(player.matchId).emit('playerLeft', {
                playerId: player.playerId,
                displayName: player.displayName
            });

            console.log(`👋 Player ${player.displayName} left match ${player.matchId}`);

            // End match if empty
            if (match.isEmpty()) {
                activeMatches.delete(player.matchId);
                console.log(`🏁 Match ${player.matchId} ended (no players)`);
            }
        }
    });

    // ===== GAME STATE SYNC =====
    socket.on('gameState', (data) => {
        const player = players.get(socket.id);
        if (!player || !player.matchId) return;

        // Update player state
        player.state = { ...player.state, ...data.state };
        player.lastUpdate = Date.now();
        console.log(`[SERVER] Recibido gameState de ${player.playerId}:`, data.state);

        const match = activeMatches.get(player.matchId);
        if (!match) return;

        // Broadcast to other players in match
        socket.to(player.matchId).emit('gameState', {
            playerId: player.playerId,
            state: player.state
        });
        console.log(`[SERVER] Reenviado gameState de ${player.playerId} a match ${player.matchId}`);
    });

    socket.on('playerAction', (data) => {
        const player = players.get(socket.id);
        if (!player || !player.matchId) return;

        // Broadcast action to other players
        socket.to(player.matchId).emit('playerAction', {
            playerId: player.playerId,
            action: data.action,
            data: data.data,
            timestamp: data.timestamp
        });
    });

    // ===== PING/PONG =====
    socket.on('ping', () => {
        socket.emit('pong');
    });

    // ===== DISCONNECT =====
    socket.on('disconnect', () => {
        const player = players.get(socket.id);
        if (!player) {
            console.log(`🔌 Client disconnected: ${socket.id}`);
            return;
        }

        console.log(`🔌 Player disconnected: ${player.displayName}`);

        // Remove from matchmaking queue
        const queueIndex = matchmakingQueue.indexOf(player);
        if (queueIndex !== -1) {
            matchmakingQueue.splice(queueIndex, 1);
        }

        // Remove from active match
        if (player.matchId) {
            const match = activeMatches.get(player.matchId);
            if (match) {
                match.removePlayer(player);
                
                // Notify other players
                socket.to(player.matchId).emit('playerLeft', {
                    playerId: player.playerId,
                    displayName: player.displayName
                });

                // End match if empty
                if (match.isEmpty()) {
                    activeMatches.delete(player.matchId);
                    console.log(`🏁 Match ${player.matchId} ended (no players)`);
                }
            }
        }

        players.delete(socket.id);
    });
});

// ===================================
// MATCHMAKING LOOP
// ===================================

setInterval(() => {
    findMatches();
}, MATCHMAKING_INTERVAL);

// ===================================
// HEALTH CHECK ENDPOINT
// ===================================

app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        players: players.size,
        queue: matchmakingQueue.length,
        matches: activeMatches.size,
        uptime: process.uptime()
    });
});

app.get('/stats', (req, res) => {
    res.json({
        players: players.size,
        matchmakingQueue: matchmakingQueue.length,
        activeMatches: Array.from(activeMatches.values()).map(match => ({
            matchId: match.matchId,
            players: match.players.length,
            state: match.state
        }))
    });
});

// ===================================
// START SERVER
// ===================================

server.listen(PORT, () => {
    console.log(`🚀 Neon Survivor Server running on port ${PORT}`);
    console.log(`📊 Match size: ${MATCH_SIZE} players`);
    console.log(`⏱️  Matchmaking interval: ${MATCHMAKING_INTERVAL}ms`);
    console.log(`🎯 Level range: ±${LEVEL_RANGE}`);
});
