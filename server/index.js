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
  cheatFold,
  forceSkipTurn,
  chooseBotMove,
  chooseRandomTimeoutMove,
  serializeRoomForPlayer,
  sanitizeName,
} = require('./gameEngine');
const punishRules = require('../public/js/punishRules');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
});

const PORT = process.env.PORT || 3000;
const CHEAT_REVEAL_MS = 2500; // cap KETAHUAN di public/js/cheat.js muncul sekitar 2,1 detik
const publicDir = path.join(__dirname, '..', 'public');
// Kompresi file teks (opsional: jalankan "npm install compression")
try {
  app.use(require('compression')());
} catch (_) {
  console.log('Paket "compression" belum terpasang, file dikirim tanpa kompresi.');
}
// Audio dan gambar disimpan browser 7 hari; HTML, JS, dan CSS selalu dicek ulang
app.use(express.static(publicDir, {
  setHeaders(res, file) {
    if (/\.(mp3|wav|svg|png|jpe?g|webp|woff2?)$/i.test(file)) res.setHeader('Cache-Control', 'public, max-age=604800');
  },
}));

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

// ===== Hukuman: yang kalah jadi tukang kocok =====
function sendPunish(room) {
  const p = room.punish;
  io.to(room.code).emit('punish:state', p ? { ...p, timer: undefined } : null);
}

function endPunish(room) {
  if (!room.punish) return;
  clearInterval(room.punish.timer);
  room.punish.phase = 'done';
  sendPunish(room);
}

function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Bots complete the same card gestures automatically; human challenges have no timer.
function watchPunish(room, bot) {
  if (!bot) return;
  const p = room.punish;
  clearInterval(p.timer);
  p.timer = setInterval(() => {
    if (p.phase === 'done') return clearInterval(p.timer);
    p.done += 1;
    if (p.done >= p.sequence.length) return endPunish(room);
    sendPunish(room);
  }, 80);
}

function ensurePunish(room) {
  if (room.phase !== 'finished' || (room.punish && room.punish.round === room.roundNumber)) return;
  const loser = (room.results || []).find((r) => r.isLoser);
  if (!loser) return;
  if (room.punish) clearInterval(room.punish.timer);
  room.punish = {
    round: room.roundNumber,
    version: 2,
    loserId: loser.id,
    name: loser.name,
    phase: loser.isBot ? 'shuffle' : 'pending',
    done: 0,
    sequence: punishRules.makeSequence(loser.totalPoints),
    need: 0,
    penalties: 0,
  };
  room.punish.need = room.punish.sequence.length;
  if (loser.isBot) watchPunish(room, true);
}

function broadcastRoom(room, extraEvent = null) {
  ensurePunish(room);
  for (const player of room.players) {
    if (!player.isBot && player.connected && player.socketId) {
      const state = serializeRoomForPlayer(room, player.id);
      io.to(player.socketId).emit('room:state', state);
      if (room.punish) io.to(player.socketId).emit('punish:state', { ...room.punish, timer: undefined });
      if (extraEvent) {
        io.to(player.socketId).emit(extraEvent.name, extraEvent.payload);
      }
    }
  }
}

// Rahasia: hanya dikirim ke si penahan
function notifyBlocks(room, blocks) {
  for (const b of blocks || []) {
    const p = room.players.find((x) => x.id === b.blockerId);
    if (p && !p.isBot && p.connected) io.to(p.socketId).emit('game:block', b);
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
    notifyBlocks(room, result.blocks);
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

  socket.on('punish:start', () => {
    const meta = socketMeta.get(socket.id);
    const room = meta && rooms.get(meta.roomCode);
    const p = room && room.punish;
    if (!p || room.phase !== 'finished' || p.phase !== 'pending' || meta.playerId !== p.loserId) return;
    p.phase = 'shuffle';
    sendPunish(room);
  });

  socket.on('punish:finish', () => {
    const meta = socketMeta.get(socket.id);
    const room = meta && rooms.get(meta.roomCode);
    const p = room && room.punish;
    if (!p || room.phase !== 'finished' || meta.playerId !== p.loserId || p.phase !== 'shuffle') return;
    if (p.done >= p.sequence.length) endPunish(room);
  });

  // step: 'shuffle' dari si kalah, 'taunt' dari pemain lain
  socket.on('punish:act', ({ step, direction } = {}) => {
    const meta = socketMeta.get(socket.id);
    const room = meta && rooms.get(meta.roomCode);
    const p = room && room.punish;
    if (!p || p.phase === 'done') return;
    if (step === 'taunt') {
      if (meta.playerId !== p.loserId) io.to(room.code).emit('punish:taunt');
      return;
    }
    if (meta.playerId !== p.loserId || p.phase !== 'shuffle' || step !== 'shuffle') return;
    const action = punishRules.applyShuffle(p, direction);
    if (!action.accepted) return;
    if (action.complete) return endPunish(room);
    sendPunish(room);
  });

  socket.on('game:start', (_payload, ack) => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room || room.hostId !== meta.playerId) {
      return typeof ack === 'function' && ack({ error: 'Hanya host yang bisa memulai game.' });
    }
    if (room.punish && room.punish.phase !== 'done') {
      return typeof ack === 'function' && ack({ error: `${room.punish.name} masih dihukum ngocok kartu!` });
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
    if (room.punish && room.punish.phase !== 'done') return;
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

    notifyBlocks(room, res.blocks);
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

  socket.on('game:cheatFold', ({ cardId } = {}, ack) => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;

    const res = cheatFold(room, meta.playerId, cardId);
    if (res.error) {
      return typeof ack === 'function' && ack({ error: res.error });
    }

    // Hasil undian HANYA dikirim ke si pencurang
    if (typeof ack === 'function') {
      ack({ ok: true, caught: res.caught, count: res.count, caughtCount: res.caughtCount });
    }
    const fx = {
      name: 'game:fx',
      payload: {
        type: res.caught ? 'cheat' : 'fold',
        playerName: res.playerName,
        playerId: res.playerId,
        count: res.caught ? res.caughtCount : undefined,
        finished: res.finished,
      },
    };

    // Lolos maupun ketahuan: tunggu animasi undian selesai, baru disiarkan.
    // Jedanya sama supaya hasilnya tidak bisa ditebak dari lama menunggu.
    clearAllTimers(room.code);
    room.turnDeadline = null;
    const round = room.roundNumber;
    setTimeout(() => {
      if (rooms.get(room.code) !== room || room.roundNumber !== round || room.phase === 'lobby') return;
      broadcastRoom(room, fx);
      scheduleNextTurn(room, 900);
    }, CHEAT_REVEAL_MS);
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