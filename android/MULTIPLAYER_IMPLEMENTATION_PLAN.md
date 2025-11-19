# Plan de Implementación - Modo Multijugador

**Fecha:** 19 de Noviembre, 2025  
**Proyecto:** Neon Survivor - Multiplayer Integration  
**Estado:** Fase 1 y 2 Completadas ✅

---

## ✅ Fases Completadas

### Fase 1: Firebase - Gestión de Usuarios y Matchmaking
- [x] Firebase Auth configurado (Google, invitado)
- [x] Métodos de matchmaking añadidos a `firebase-handler.js`:
  - `setUserStatus(status, userLevel)` - Actualiza estado del jugador
  - `getUserLevel()` - Obtiene nivel del jugador
  - `getUserStats()` - Obtiene estadísticas
  - `listenForMatch(callback)` - Escucha asignación de partida
  - `cancelMatchmaking()` - Cancela búsqueda
- [x] Estructura Firestore para matchmaking (`matchmaking_queue` collection)

### Fase 2: WebSockets - Comunicación en Tiempo Real
- [x] Módulo `network-handler.js` creado con:
  - Conexión WebSocket con Socket.io
  - Sistema de autenticación
  - Matchmaking y gestión de salas
  - Sincronización de estado del juego
  - Gestión de jugadores remotos
  - Sistema de ping/latency
  - Reconexión automática
- [x] Backend Node.js con Socket.io (`backend/server.js`):
  - Sistema de matchmaking automático por nivel
  - Gestión de partidas activas (hasta 10 jugadores)
  - Sincronización de estados en tiempo real
  - Eventos de jugadores (join, leave, actions)
  - Endpoints de health check y estadísticas
- [x] Socket.io client añadido a `index.html`
- [x] Referencia a `network-handler.js` añadida a `index.html`

---

## 🚧 Fase 3: Lógica de Juego Multijugador (Próximos Pasos)

### 3.1. Adaptar `game.js` para Multijugador

**Objetivos:**
- Separar jugador local de jugadores remotos
- Sincronizar posiciones, acciones y estado
- Mantener lógica de juego local, validar en servidor

**Tareas:**

#### A. Crear estructura de jugadores
```javascript
// En game.js
const localPlayer = {
    id: null,
    x: 0, y: 0,
    vx: 0, vy: 0,
    health: 100,
    angle: 0,
    action: 'idle'
};

const remotePlayers = new Map(); // Map<playerId, playerState>
```

#### B. Integrar Network Handler
```javascript
// Al iniciar el juego
async function initMultiplayer() {
    // Conectar al servidor
    await networkHandler.connect('ws://localhost:3000');
    
    // Registrar eventos
    networkHandler.on('matchFound', onMatchFound);
    networkHandler.on('matchStart', onMatchStart);
    networkHandler.on('gameState', onRemoteGameState);
    networkHandler.on('playerJoined', onPlayerJoined);
    networkHandler.on('playerLeft', onPlayerLeft);
    networkHandler.on('matchEnd', onMatchEnd);
}

function onMatchFound(data) {
    // Mostrar pantalla de "Match Found"
    console.log(`Match found! ${data.players.length} players`);
}

function onMatchStart(data) {
    // Inicializar jugadores remotos
    data.players.forEach(player => {
        if (player.id !== networkHandler.localPlayerId) {
            remotePlayers.set(player.id, player);
        }
    });
    
    // Comenzar partida
    startGame();
}

function onRemoteGameState(data) {
    // Actualizar estado de jugador remoto
    const remotePlayer = remotePlayers.get(data.playerId);
    if (remotePlayer) {
        // Interpolar posición para suavidad
        remotePlayer.targetX = data.state.x;
        remotePlayer.targetY = data.state.y;
        remotePlayer.health = data.state.health;
        remotePlayer.angle = data.state.angle;
        remotePlayer.action = data.state.action;
    }
}
```

#### C. Enviar estado del jugador local
```javascript
// En el game loop
function updateMultiplayer() {
    if (!networkHandler.isConnected) return;
    
    // Enviar estado del jugador local
    networkHandler.sendGameState({
        x: localPlayer.x,
        y: localPlayer.y,
        vx: localPlayer.vx,
        vy: localPlayer.vy,
        health: localPlayer.health,
        angle: localPlayer.angle,
        action: localPlayer.action
    });
}

// Llamar cada frame
function gameLoop() {
    // ... lógica existente ...
    
    updateMultiplayer();
    
    requestAnimationFrame(gameLoop);
}
```

#### D. Renderizar jugadores remotos
```javascript
function renderRemotePlayers() {
    remotePlayers.forEach((player, playerId) => {
        // Interpolar posición para suavidad
        player.x = lerp(player.x, player.targetX, 0.3);
        player.y = lerp(player.y, player.targetY, 0.3);
        
        // Renderizar jugador remoto
        drawPlayer(player);
        
        // Mostrar nombre del jugador
        ctx.fillStyle = '#fff';
        ctx.fillText(player.displayName, player.x, player.y - 50);
    });
}

function lerp(start, end, t) {
    return start + (end - start) * t;
}
```

---

### 3.2. Actualizar UI para Multijugador

**Objetivos:**
- Añadir botón "Find Match" / "Play Online"
- Mostrar lobby con lista de jugadores
- Indicadores de conexión y ping
- Feedback visual durante matchmaking

**Tareas:**

#### A. Añadir botón en menú principal
```html
<!-- En index.html -->
<div class="menu-buttons">
    <button id="btnPlayOnline" class="menu-btn">
        <span>🌐 PLAY ONLINE</span>
    </button>
    <button id="btnPlayOffline" class="menu-btn">
        <span>🎮 PLAY OFFLINE</span>
    </button>
</div>
```

#### B. Pantalla de Matchmaking
```html
<div id="matchmakingScreen" class="screen" style="display: none;">
    <div class="matchmaking-container">
        <h2>🔍 SEARCHING FOR MATCH...</h2>
        <div class="loading-spinner"></div>
        <p>Players in queue: <span id="queueCount">0</span></p>
        <button id="btnCancelMatchmaking" class="menu-btn">CANCEL</button>
    </div>
</div>
```

#### C. Pantalla de Lobby
```html
<div id="lobbyScreen" class="screen" style="display: none;">
    <div class="lobby-container">
        <h2>🎯 MATCH FOUND!</h2>
        <div id="playersList" class="players-list">
            <!-- Jugadores se añaden dinámicamente -->
        </div>
        <p class="lobby-status">Starting in <span id="countdown">3</span>...</p>
    </div>
</div>
```

#### D. Indicadores de red en HUD
```html
<div id="networkStatus" class="network-status">
    <span id="pingIndicator">🟢 <span id="pingValue">0</span>ms</span>
    <span id="playersCount">👥 <span id="playerCountValue">1</span>/10</span>
</div>
```

#### E. JavaScript para UI
```javascript
// Botón Play Online
document.getElementById('btnPlayOnline').addEventListener('click', async () => {
    // Verificar autenticación
    if (!firebaseHandler.currentUser && !window.isGuestMode) {
        alert('Please log in first');
        return;
    }
    
    // Conectar al servidor
    await networkHandler.connect('ws://localhost:3000');
    
    // Mostrar pantalla de matchmaking
    showMatchmakingScreen();
    
    // Buscar partida
    const userLevel = firebaseHandler.getUserLevel();
    networkHandler.findMatch(userLevel);
});

// Cancelar matchmaking
document.getElementById('btnCancelMatchmaking').addEventListener('click', () => {
    networkHandler.cancelMatchmaking();
    showMainMenu();
});

// Actualizar ping
setInterval(() => {
    if (networkHandler.isConnected) {
        networkHandler.sendPing();
        document.getElementById('pingValue').textContent = networkHandler.getPing();
        
        // Cambiar color según ping
        const pingIndicator = document.getElementById('pingIndicator');
        const ping = networkHandler.getPing();
        if (ping < 50) pingIndicator.innerHTML = '🟢';
        else if (ping < 100) pingIndicator.innerHTML = '🟡';
        else pingIndicator.innerHTML = '🔴';
    }
}, 1000);

// Actualizar contador de jugadores
networkHandler.on('gameState', () => {
    const playerCount = networkHandler.remotePlayers.size + 1; // +1 para jugador local
    document.getElementById('playerCountValue').textContent = playerCount;
});
```

---

### 3.3. Estilos CSS para UI Multijugador

```css
/* En game-ui.css */

.matchmaking-container {
    text-align: center;
    padding: 40px;
    background: rgba(0, 0, 0, 0.9);
    border: 2px solid var(--neon-cyan);
    border-radius: 10px;
    box-shadow: 0 0 20px var(--neon-cyan);
}

.loading-spinner {
    width: 50px;
    height: 50px;
    border: 5px solid rgba(0, 255, 255, 0.3);
    border-top: 5px solid var(--neon-cyan);
    border-radius: 50%;
    animation: spin 1s linear infinite;
    margin: 20px auto;
}

@keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
}

.lobby-container {
    text-align: center;
    padding: 40px;
    background: rgba(0, 0, 0, 0.9);
    border: 2px solid var(--neon-green);
    border-radius: 10px;
}

.players-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 20px 0;
    max-height: 400px;
    overflow-y: auto;
}

.player-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px;
    background: rgba(0, 255, 255, 0.1);
    border: 1px solid var(--neon-cyan);
    border-radius: 5px;
}

.network-status {
    position: absolute;
    top: 10px;
    right: 10px;
    display: flex;
    gap: 15px;
    font-size: 14px;
    color: white;
    background: rgba(0, 0, 0, 0.7);
    padding: 5px 10px;
    border-radius: 5px;
    z-index: 1000;
}
```

---

## 🔧 Configuración y Testing

### Iniciar el Servidor

```bash
cd backend
npm install
npm run dev
```

El servidor estará en `http://localhost:3000`

### Probar en Navegador

1. Abre `index.html` en dos navegadores diferentes (o pestañas de incógnito)
2. Inicia sesión en ambos
3. Haz clic en "Play Online" en ambos
4. El servidor los emparejará automáticamente

### Probar en Android

1. Actualiza la URL del servidor en `network-handler.js`:
```javascript
this.serverUrl = serverUrl || 'ws://TU_IP_LOCAL:3000';
```

2. Asegúrate de que el dispositivo Android esté en la misma red WiFi

3. Compila y ejecuta la app

---

## 📋 Checklist de Implementación

### Código Base
- [x] Firebase Handler extendido
- [x] Network Handler creado
- [x] Backend servidor creado
- [x] Socket.io client añadido
- [ ] game.js adaptado para multijugador
- [ ] UI multijugador implementada
- [ ] Estilos CSS añadidos

### Testing
- [ ] Test de matchmaking local
- [ ] Test de sincronización de estado
- [ ] Test de reconexión
- [ ] Test de latencia
- [ ] Test multi-dispositivo
- [ ] Test en Android nativo

### Optimizaciones
- [ ] Throttling de mensajes
- [ ] Interpolación de movimiento
- [ ] Predicción del lado del cliente
- [ ] Validación del lado del servidor
- [ ] Anti-cheat básico

### Documentación
- [x] README del servidor
- [x] Plan de implementación
- [ ] Guía de testing
- [ ] Documentación de API

---

## 🚀 Despliegue a Producción

### Backend
1. Configurar Firebase Admin SDK
2. Desplegar en Heroku/Railway/Google Cloud
3. Configurar variables de entorno
4. Habilitar HTTPS/WSS

### Cliente
1. Actualizar URL del servidor a producción
2. Compilar app Android con release key
3. Subir a Google Play Console

---

## 📝 Notas Importantes

- **Seguridad:** Validar todas las acciones críticas en el servidor
- **Performance:** Sincronizar solo datos esenciales, throttle updates
- **UX:** Añadir feedback visual para estados de red (conectando, error, etc.)
- **Escalabilidad:** Considerar múltiples instancias del servidor para más jugadores
- **Testing:** Probar con diferentes condiciones de red (WiFi, 4G, latencia alta)

---

## 🆘 Troubleshooting

### "Socket.io not defined"
→ Verifica que el CDN de Socket.io esté incluido en `index.html`

### "Connection refused"
→ Asegúrate de que el servidor esté corriendo en `localhost:3000`

### Latencia alta
→ Implementa interpolación y predicción del lado del cliente

### Jugadores no se sincronizan
→ Verifica que `networkHandler.sendGameState()` se llame en cada frame

---

**Estado Actual:** Infraestructura completa (Firebase + WebSockets + Servidor)  
**Siguiente Paso:** Adaptar `game.js` para soportar jugadores remotos  
**ETA:** ~4-6 horas de desarrollo + testing
