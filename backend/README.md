# Neon Survivor - Game Server

WebSocket multiplayer game server para Neon Survivor usando Socket.io y Node.js.

## 🚀 Instalación

```bash
cd backend
npm install
```

## ⚙️ Configuración

### Firebase Admin (Opcional)
Para usar Firebase Admin SDK para validación de usuarios:

1. Ve a Firebase Console → Project Settings → Service Accounts
2. Genera una nueva clave privada
3. Guarda el archivo como `serviceAccountKey.json` en la carpeta `backend/`
4. Descomenta las líneas de inicialización de Firebase en `server.js`

### Variables de entorno

Crea un archivo `.env` (opcional):

```env
PORT=3000
MATCH_SIZE=10
MATCHMAKING_INTERVAL=2000
LEVEL_RANGE=5
```

## 🎮 Ejecución

### Desarrollo
```bash
npm run dev
```

### Producción
```bash
npm start
```

El servidor estará disponible en `http://localhost:3000`

## 📊 Endpoints

### Health Check
```
GET /health
```
Retorna el estado del servidor.

### Estadísticas
```
GET /stats
```
Retorna estadísticas de jugadores, cola de matchmaking y partidas activas.

## 🔌 Eventos Socket.io

### Cliente → Servidor

| Evento | Datos | Descripción |
|--------|-------|-------------|
| `authenticate` | `{ uid, displayName, photoURL, level }` | Autentica al jugador |
| `findMatch` | `{ level }` | Busca una partida |
| `cancelMatchmaking` | - | Cancela la búsqueda |
| `joinMatch` | `{ matchId }` | Une a una partida específica |
| `leaveMatch` | `{ matchId }` | Sale de la partida |
| `gameState` | `{ matchId, state }` | Envía estado del jugador |
| `playerAction` | `{ matchId, action, data }` | Envía acción del jugador |
| `ping` | - | Mide latencia |

### Servidor → Cliente

| Evento | Datos | Descripción |
|--------|-------|-------------|
| `authenticated` | `{ playerId }` | Confirmación de autenticación |
| `matchFound` | `{ matchId, players, maxPlayers }` | Partida encontrada |
| `matchStart` | `{ matchId, players }` | Partida iniciada |
| `gameState` | `{ playerId, state }` | Estado de jugador remoto |
| `playerAction` | `{ playerId, action, data }` | Acción de jugador remoto |
| `playerJoined` | `{ playerId, displayName, ... }` | Jugador se unió |
| `playerLeft` | `{ playerId, displayName }` | Jugador se fue |
| `matchEnd` | `{ ... }` | Partida terminada |
| `pong` | - | Respuesta de ping |
| `error` | `{ message }` | Error |

## 🎯 Matchmaking

El servidor agrupa jugadores por nivel de habilidad:
- Rango de nivel: ±5 niveles
- Tamaño de partida: 2-10 jugadores
- Intervalo de búsqueda: cada 2 segundos
- Sistema aleatorio similar a Brawl Stars / League of Legends

## 📦 Estructura

```
backend/
├── server.js           # Servidor principal
├── package.json        # Dependencias
├── README.md          # Esta documentación
└── serviceAccountKey.json  # (Opcional) Clave de Firebase Admin
```

## 🔧 Configuración del Cliente

En el cliente, asegúrate de:

1. Incluir Socket.io client en tu HTML:
```html
<script src="https://cdn.socket.io/4.5.4/socket.io.min.js"></script>
```

2. Incluir `network-handler.js` después de `firebase-handler.js`:
```html
<script src="js/firebase-handler.js"></script>
<script src="js/network-handler.js"></script>
```

3. Conectar al servidor:
```javascript
await networkHandler.connect('ws://localhost:3000');
```

## 🚀 Despliegue

Para producción, considera usar:
- **Heroku**: Simple deployment con `heroku create`
- **Railway**: Deploy automático desde GitHub
- **Google Cloud Run**: Escalable y serverless
- **DigitalOcean**: VPS con control total

### Ejemplo Heroku

```bash
# Instalar Heroku CLI
heroku create neon-survivor-server
git push heroku main
```

## 📝 Notas

- El servidor mantiene la lógica de juego en el cliente (solo sincroniza estados)
- La validación de eventos críticos se debe implementar en el servidor para evitar cheating
- En producción, configura CORS para aceptar solo tu dominio
- Considera añadir rate limiting para prevenir spam

## 🐛 Debugging

Ver logs en tiempo real:
```bash
npm run dev
```

Monitorear estadísticas:
```bash
curl http://localhost:3000/stats
```
