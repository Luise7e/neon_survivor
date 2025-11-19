# Guía de Testing - Modo Multijugador

## 🧪 Testing Local (Mismo PC)

### Paso 1: Iniciar el Servidor
```bash
cd backend
npm install
npm run dev
```

El servidor debe mostrar:
```
🚀 Neon Survivor Server running on port 3000
📊 Match size: 10 players
⏱️  Matchmaking interval: 2000ms
🎯 Level range: ±5
```

### Paso 2: Abrir el Juego en Múltiples Navegadores

**Opción A: Dos ventanas de navegador diferentes**
1. Abre Chrome: `http://localhost/` o abre el archivo `index.html`
2. Abre Firefox: `http://localhost/` o abre el archivo `index.html`

**Opción B: Modo incógnito (Recomendado)**
1. Chrome normal: Abre `index.html`
2. Chrome incógnito (Ctrl+Shift+N): Abre `index.html` de nuevo
3. Esto simula dos usuarios diferentes

### Paso 3: Probar el Flujo de Matchmaking

#### En la Ventana 1:
1. Inicia sesión con Google o como invitado
2. Haz clic en **"🌐 PLAY ONLINE"**
3. Deberías ver la pantalla "🔍 SEARCHING FOR MATCH..."
4. El contador mostrará "Players in queue: 1"

#### En la Ventana 2:
1. Inicia sesión con una cuenta diferente o como invitado
2. Haz clic en **"🌐 PLAY ONLINE"**
3. Deberías ver la pantalla "🔍 SEARCHING FOR MATCH..."

#### Resultado Esperado:
- Ambas ventanas deberían mostrar **"🎯 MATCH FOUND!"**
- Lista de jugadores con nombres y avatares
- Countdown de 3 segundos
- Inicio automático del juego

### Paso 4: Durante el Juego

#### Verificar Sincronización:
1. **Movimiento**: Mueve tu personaje en la Ventana 1
   - El personaje remoto en la Ventana 2 debe moverse suavemente
   
2. **Indicadores HUD**: 
   - Verifica que aparezca el indicador de red (arriba a la derecha en el HUD)
   - Ping: 🟢 <número>ms
   - Jugadores: 👥 2/10

3. **Colores**: Cada jugador debe tener un color diferente

4. **Nombres**: Los nombres deben aparecer sobre los personajes

---

## 🌐 Testing en Red Local (Múltiples Dispositivos)

### Configuración del Servidor

1. **Obtén tu IP local**:
   ```bash
   # Windows
   ipconfig
   
   # Linux/Mac
   ifconfig
   ```
   Busca algo como: `192.168.1.XXX`

2. **Inicia el servidor**:
   ```bash
   cd backend
   npm run dev
   ```

3. **Actualiza la URL en el cliente**:
   Abre `game.js` y busca:
   ```javascript
   const serverUrl = 'ws://localhost:3000';
   ```
   
   Cámbialo a:
   ```javascript
   const serverUrl = 'ws://TU_IP_LOCAL:3000'; // Ej: 'ws://192.168.1.100:3000'
   ```

### Testing desde Dispositivos Móviles

1. **PC como servidor**:
   - Asegúrate de que el servidor esté corriendo
   - Firewall: Permite conexiones en puerto 3000

2. **Móvil/Tablet**:
   - Conecta a la misma red WiFi que el PC
   - Abre el navegador móvil
   - Navega a: `http://TU_IP_LOCAL/ruta/al/index.html`
   
3. **Verifica conexión**:
   - Abre la consola del navegador móvil (usa herramientas remotas de Chrome)
   - Deberías ver: `✅ Connected to game server`

---

## 📊 Monitoreo del Servidor

### Logs en Tiempo Real
El servidor muestra información útil:
```
🔌 Client connected: abc123
🔐 Player authenticated: PlayerName (uid123)
🔍 Player PlayerName searching for match (level 5)
📊 Queue size: 2
🎯 Match created: match_1 with 2 players
🎮 Match started: match_1
```

### Endpoints de Estadísticas

**Health Check**:
```bash
curl http://localhost:3000/health
```

Respuesta:
```json
{
  "status": "ok",
  "players": 2,
  "queue": 0,
  "matches": 1,
  "uptime": 123.45
}
```

**Stats detallados**:
```bash
curl http://localhost:3000/stats
```

Respuesta:
```json
{
  "players": 2,
  "matchmakingQueue": 0,
  "activeMatches": [
    {
      "matchId": "match_1",
      "players": 2,
      "state": "active"
    }
  ]
}
```

---

## 🐛 Troubleshooting

### Error: "Socket.io not defined"
**Causa**: El CDN de Socket.io no está cargando
**Solución**: 
- Verifica conexión a internet
- O descarga `socket.io.min.js` localmente

### Error: "Connection refused"
**Causa**: El servidor no está corriendo
**Solución**:
```bash
cd backend
npm run dev
```

### Los jugadores no se ven
**Causa**: Problema de sincronización o renderizado
**Solución**:
1. Abre la consola del navegador (F12)
2. Busca errores de JavaScript
3. Verifica que `renderRemotePlayers()` se esté llamando

### Latencia muy alta (ping > 200ms)
**Causa**: Conexión lenta o servidor sobrecargado
**Solución**:
- Prueba en red local primero
- Reduce el `syncInterval` en `game.js` (cuidado: más tráfico)

### Los jugadores se "teleportan"
**Causa**: Poca interpolación o pérdida de paquetes
**Solución**:
- Ajusta `interpolationSpeed` en `updateRemotePlayers()` (aumentar = más suave pero más lag)
- Verifica estabilidad de red

---

## ✅ Checklist de Testing

### Funcionalidad Básica
- [ ] Servidor inicia correctamente
- [ ] Cliente se conecta al servidor
- [ ] Matchmaking encuentra partidas
- [ ] Lobby muestra jugadores correctamente
- [ ] Countdown funciona (3, 2, 1)
- [ ] Juego inicia automáticamente

### Sincronización
- [ ] Movimiento del jugador se sincroniza
- [ ] Posiciones de jugadores remotos son correctas
- [ ] Interpolación es suave (no hay teletransporte)
- [ ] Nombres aparecen sobre jugadores
- [ ] Colores diferentes para cada jugador

### UI/UX
- [ ] Botón "Play Online" funciona
- [ ] Pantalla de matchmaking muestra cola
- [ ] Botón "Cancel" funciona
- [ ] HUD muestra ping y jugadores
- [ ] Indicador de ping cambia de color (verde/amarillo/rojo)

### Edge Cases
- [ ] Desconexión de un jugador (el otro sigue jugando)
- [ ] Reconexión funciona
- [ ] Matchmaking con más de 2 jugadores (probar con 3-10)
- [ ] Cancelar matchmaking antes de encontrar partida

---

## 📝 Notas de Performance

### FPS Objetivo
- **Cliente**: 60 FPS
- **Red**: 20 actualizaciones/seg (configurable en `syncInterval`)

### Bandwidth Estimado
- **Por jugador**: ~5-10 KB/s
- **Match de 10 jugadores**: ~50-100 KB/s total

### Latencia Aceptable
- 🟢 **Excelente**: < 50ms
- 🟡 **Buena**: 50-100ms
- 🔴 **Jugable**: 100-200ms
- ❌ **Problemática**: > 200ms

---

## 🚀 Siguiente Paso: Producción

Cuando estés listo para desplegar:
1. Sigue la guía en `backend/README.md`
2. Despliega el servidor en Heroku/Railway/GCP
3. Actualiza la URL del servidor en `game.js`
4. Habilita WSS (WebSocket Secure) para producción

¡Buen testing! 🎮
