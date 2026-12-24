const path = require('path');
const os = require('os');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const {
  ALLOWED_TIMEOUTS,
  createRoom,
  addPlayerToRoom,
  addBotToRoom,
  removePlayerFromLobby,
  startGame,
  playCard,
  foldCard,
  forceSkipTurn,
  chooseBotMove,
  chooseRandomTimeoutMove,
  serializeRoomForPlayer,
  sanitizeName,
} = require('./gameEngine');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
});

const PORT = process.env.PORT || 3000;
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

const rooms = new Map(); // code -> room
const socketMeta = new Map(); // socketId -> { roomCode, playerId }
const botTimers = new Map(); // roomCode -> Timeout
const turnTimers = new Map(); // roomCode -> Timeout

function clearBotTimer(code) {
  const t = botTimers.get(code);
  if (t) {
    clearTimeout(t);
    botTimers.delete(code);
  }
}

function clearTurnTimer(code) {
  const t = turnTimers.get(code);
  if (t) {
    clearTimeout(t);
    turnTimers.delete(code);
  }
}

function clearAllTimers(code) {
  clearBotTimer(code);
  clearTurnTimer(code);
}

function broadcastRoom(room, extraEvent = null) {
  for (const player of room.players) {
    if (!player.isBot && player.connected && player.socketId) {
      const state = serializeRoomForPlayer(room, player.id);
      io.to(player.socketId).emit('room:state', state);
      if (extraEvent) {
        io.to(player.socketId).emit(extraEvent.name, extraEvent.payload);
      }
    }
  }
}

function executeAutoMove(room, move, isTimeout = false) {
  const active = room.players[room.turnIndex];
  if (!active || !move) return null;

  let result;
  if (move.action === 'play') {
    result = playCard(room, active.id, move.cardId, move.position);
  } else if (move.action === 'fold') {
    result = foldCard(room, active.id, move.cardId);
  } else {
    result = forceSkipTurn(room, active.id);
  }

  if (result && result.ok) {
    broadcastRoom(room, {
      name: 'game:fx',
      payload: {
        type: result.eventType,
        playerName: result.playerName,
        playerId: result.playerId,
        displayCard: result.displayCard || null,
        closedAt: result.closedAt || null,
        isTimeout,
        finished: result.finished,
      },
    });
    const isDramatic = ['seven', 'close', 'fold', 'finish'].includes(result.eventType);
    scheduleNextTurn(room, isDramatic ? 900 : 0);
  }
  return result;
}

function scheduleNextTurn(room, extraDelay = 0) {
  clearAllTimers(room.code);
  if (room.phase !== 'playing') {
    room.turnDeadline = null;
    return;
  }

  const current = room.players[room.turnIndex];
  if (!current) return;

  if (current.isBot) {
    room.turnDeadline = null;
    const baseDelay = room.firstMovePending ? 2000 : 1650 + Math.floor(Math.random() * 850);
    const delay = baseDelay + extraDelay;
    const timer = setTimeout(() => {
      botTimers.delete(room.code);
      const liveRoom = rooms.get(room.code);
      if (!liveRoom || liveRoom.phase !== 'playing') return;
      const active = liveRoom.players[liveRoom.turnIndex];
      if (!active || !active.isBot) return;
      executeAutoMove(liveRoom, chooseBotMove(liveRoom), false);
    }, delay);
    botTimers.set(room.code, timer);
    return;
  }

  // Human player turn timeout
  const secs = Number(room.settings.turnTimeout || 0);
  if (secs > 0) {
    const ms = secs * 1000;
    room.turnDeadline = Date.now() + ms;
    // Sync updated deadline immediately
    broadcastRoom(room);
    const timer = setTimeout(() => {
      turnTimers.delete(room.code);
      const liveRoom = rooms.get(room.code);
      if (!liveRoom || liveRoom.phase !== 'playing') return;
      const active = liveRoom.players[liveRoom.turnIndex];
      if (!active || active.isBot) return;
      executeAutoMove(liveRoom, chooseRandomTimeoutMove(liveRoom), true);
    }, ms);
    turnTimers.set(room.code, timer);
  } else {
    room.turnDeadline = null;
  }
}

function cleanupRoomIfEmpty(code) {
  const room = rooms.get(code);
  if (!room) return;
  const hasConnectedHuman = room.players.some((p) => !p.isBot && p.connected);
  if (!hasConnectedHuman) {
    setTimeout(() => {
      const check = rooms.get(code);
      if (!check) return;
      const stillAny = check.players.some((p) => !p.isBot && p.connected);
      if (!stillAny) {
        clearAllTimers(code);
        rooms.delete(code);
      }
    }, 10 * 60 * 1000);
  }
}

io.on('connection', (socket) => {
  socket.on('room:create', ({ name } = {}, ack) => {
    const existing = new Set(rooms.keys());
    const { room, playerId } = createRoom(socket.id, name, existing);
    rooms.set(room.code, room);
    socketMeta.set(socket.id, { roomCode: room.code, playerId });
    socket.join(room.code);

    const state = serializeRoomForPlayer(room, playerId);
    if (typeof ack === 'function') {
      ack({ ok: true, code: room.code, playerId, state });
    }
    broadcastRoom(room);
  });

  socket.on('room:join', ({ code, name } = {}, ack) => {
    const normalized = String(code || '').trim().toUpperCase();
    const room = rooms.get(normalized);
    if (!room) {
      return typeof ack === 'function' && ack({ error: `Room "${normalized}" tidak ditemukan.` });
    }

    const res = addPlayerToRoom(room, socket.id, name);
    if (res.error) {
      return typeof ack === 'function' && ack({ error: res.error });
    }

    socketMeta.set(socket.id, { roomCode: room.code, playerId: res.playerId });
    socket.join(room.code);

    const state = serializeRoomForPlayer(room, res.playerId);
    if (typeof ack === 'function') {
      ack({ ok: true, code: room.code, playerId: res.playerId, state });
    }
    broadcastRoom(room);
  });

  socket.on('room:reconnect', ({ code, playerId } = {}, ack) => {
    const normalized = String(code || '').trim().toUpperCase();
    const room = rooms.get(normalized);
    if (!room) {
      return typeof ack === 'function' && ack({ error: 'Room sudah tidak aktif.' });
    }
    const player = room.players.find((p) => p.id === playerId && !p.isBot);
    if (!player) {
      return typeof ack === 'function' && ack({ error: 'Sesi pemain tidak ditemukan.' });
    }

    player.socketId = socket.id;
    player.connected = true;
    socketMeta.set(socket.id, { roomCode: room.code, playerId: player.id });
    socket.join(room.code);

    const state = serializeRoomForPlayer(room, player.id);
    if (typeof ack === 'function') {
      ack({ ok: true, code: room.code, playerId: player.id, state });
    }
    broadcastRoom(room);
  });

  socket.on('room:rename', ({ name } = {}) => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room || room.phase !== 'lobby') return;
    const player = room.players.find((p) => p.id === meta.playerId);
    if (!player) return;
    player.name = sanitizeName(name);
    broadcastRoom(room);
  });

  // Host updates ONLY turn timeout
  socket.on('room:settings', (patch = {}) => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room || room.hostId !== meta.playerId || room.phase !== 'lobby') return;

    const val = Number(patch.turnTimeout);
    if (ALLOWED_TIMEOUTS.includes(val)) {
      room.settings.turnTimeout = val;
    }
    broadcastRoom(room);
  });

  // Host mengganti / menjeda lagu untuk semua pemain (boleh kapan saja)
  socket.on('room:music', ({ track, paused } = {}) => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room || room.hostId !== meta.playerId) return;
    if (typeof track === 'string' && /^[a-z0-9-]{1,30}$/.test(track)) {
      room.settings.musicTrack = track;
    }
    if (typeof paused === 'boolean') room.settings.musicPaused = paused;
    broadcastRoom(room);
  });

  socket.on('room:addBot', (_payload, ack) => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room || room.hostId !== meta.playerId) {
      return typeof ack === 'function' && ack({ error: 'Hanya host yang bisa menambah bot.' });
    }
    const res = addBotToRoom(room);
    if (res.error) return typeof ack === 'function' && ack({ error: res.error });
    broadcastRoom(room);
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('room:kick', ({ targetId } = {}) => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room || room.hostId !== meta.playerId || room.phase !== 'lobby') return;
    if (targetId === meta.playerId) return;

    const target = room.players.find((p) => p.id === targetId);
    if (!target) return;

    if (!target.isBot && target.socketId) {
      io.to(target.socketId).emit('room:kicked', { reason: 'Kamu dikeluarkan oleh host.' });
      socketMeta.delete(target.socketId);
    }
    removePlayerFromLobby(room, targetId);
    broadcastRoom(room);
  });

  socket.on('room:leave', () => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    socketMeta.delete(socket.id);
    socket.leave(meta.roomCode);
    if (!room) return;

    if (room.phase === 'lobby') {
      removePlayerFromLobby(room, meta.playerId);
      broadcastRoom(room);
    } else {
      const p = room.players.find((pl) => pl.id === meta.playerId);
      if (p) {
        p.connected = false;
        p.socketId = null;
        if (room.hostId === p.id) {
          const nextHuman = room.players.find((pl) => !pl.isBot && pl.connected);
          if (nextHuman) room.hostId = nextHuman.id;
        }
        broadcastRoom(room);
      }
    }
    cleanupRoomIfEmpty(meta.roomCode);
  });

  socket.on('game:start', (_payload, ack) => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room || room.hostId !== meta.playerId) {
      return typeof ack === 'function' && ack({ error: 'Hanya host yang bisa memulai game.' });
    }
    const res = startGame(room);
    if (res.error) return typeof ack === 'function' && ack({ error: res.error });

    broadcastRoom(room, {
      name: 'game:fx',
      payload: { type: 'start', text: `ROUND ${room.roundNumber}` },
    });
    scheduleNextTurn(room, 1100);
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('game:toLobby', () => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room || room.hostId !== meta.playerId) return;
    clearAllTimers(room.code);
    room.phase = 'lobby';
    room.turnDeadline = null;
    broadcastRoom(room);
  });

  socket.on('game:playCard', ({ cardId, position } = {}, ack) => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;

    const res = playCard(room, meta.playerId, cardId, position);
    if (res.error) {
      return typeof ack === 'function' && ack({ error: res.error });
    }

    broadcastRoom(room, {
      name: 'game:fx',
      payload: {
        type: res.eventType,
        playerName: res.playerName,
        playerId: res.playerId,
        displayCard: res.displayCard,
        closedAt: res.closedAt || null,
        finished: res.finished,
      },
    });
    const isDramatic = ['seven', 'close', 'finish'].includes(res.eventType);
    scheduleNextTurn(room, isDramatic ? 950 : 0);
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('game:foldCard', ({ cardId } = {}, ack) => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;

    const res = foldCard(room, meta.playerId, cardId);
    if (res.error) {
      return typeof ack === 'function' && ack({ error: res.error });
    }

    broadcastRoom(room, {
      name: 'game:fx',
      payload: {
        type: 'fold',
        playerName: res.playerName,
        playerId: res.playerId,
        finished: res.finished,
      },
    });
    scheduleNextTurn(room, 900);
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('disconnect', () => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    socketMeta.delete(socket.id);
    const room = rooms.get(meta.roomCode);
    if (!room) return;

    const player = room.players.find((p) => p.id === meta.playerId);
    if (player && player.socketId === socket.id) {
      player.connected = false;
      player.socketId = null;
      if (room.hostId === player.id) {
        const nextHuman = room.players.find((p) => !p.isBot && p.connected);
        if (nextHuman) room.hostId = nextHuman.id;
      }
      broadcastRoom(room);
      cleanupRoomIfEmpty(meta.roomCode);
    }
  });
});

function getLocalIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('===============================================');
  console.log('   7NAN // SEVENS (FOLD EDITION)');
  console.log('===============================================');
  console.log(`   Local : http://localhost:${PORT}`);
  for (const ip of getLocalIPs()) {
    console.log(`   LAN   : http://${ip}:${PORT}`);
  }
  console.log('===============================================');
  console.log('');
});