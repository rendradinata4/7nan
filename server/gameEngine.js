const crypto = require('crypto');

const SUITS = ['S', 'H', 'D', 'C'];
const SUIT_META = {
  S: { symbol: '♠', name: 'Spades', color: 'dark' },
  H: { symbol: '♥', name: 'Hearts', color: 'red' },
  D: { symbol: '♦', name: 'Diamonds', color: 'red' },
  C: { symbol: '♣', name: 'Clubs', color: 'dark' },
};

const RANK_LABELS = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
};

const STARTING_CARD = '7S';
const PROTECTED_RANKS = new Set([6, 7, 8]);
const ALLOWED_TIMEOUTS = [0, 10, 15, 20, 30];
const BOT_NAMES = ['JOKER', 'VIPER', 'ROOK', 'PHANTOM', 'ACE', 'CROW'];
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({
        id: `${rank}${suit}`,
        suit,
        rank,
        label: RANK_LABELS[rank],
      });
    }
  }
  return deck;
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sortHand(hand) {
  const suitOrder = { S: 0, H: 1, D: 2, C: 3 };
  return [...hand].sort((a, b) => {
    if (suitOrder[a.suit] !== suitOrder[b.suit]) {
      return suitOrder[a.suit] - suitOrder[b.suit];
    }
    return a.rank - b.rank;
  });
}

function generateCode(existingCodes) {
  let code = '';
  for (let attempt = 0; attempt < 100; attempt++) {
    code = '';
    for (let i = 0; i < 5; i++) {
      code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    }
    if (!existingCodes.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 7).toUpperCase();
}

function createEmptyBoard() {
  return {
    S: { low: null, high: null, cards: [], closed: false, closedAt: null, closedBy: null },
    H: { low: null, high: null, cards: [], closed: false, closedAt: null, closedBy: null },
    D: { low: null, high: null, cards: [], closed: false, closedAt: null, closedBy: null },
    C: { low: null, high: null, cards: [], closed: false, closedAt: null, closedBy: null },
  };
}

function sanitizeName(name) {
  const cleaned = String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 16)
    .toUpperCase();
  return cleaned || 'PLAYER';
}

function getCardValue(card, aceValue = 1) {
  if (!card) return 0;
  if (card.rank === 1) return aceValue;
  return card.rank; // 2..10 = face, J=11, Q=12, K=13
}

function getFoldTotal(foldedCards, aceValue = 1) {
  return (foldedCards || []).reduce((sum, c) => sum + getCardValue(c, aceValue), 0);
}

function isFoldableCard(room, player, card) {
  if (!card) return false;
  // Cards from a CLOSED suit are dead forever — ALWAYS foldable (even 6, 7, 8)!
  if (room && room.board && room.board[card.suit] && room.board[card.suit].closed) {
    return true;
  }
  if (!PROTECTED_RANKS.has(card.rank)) return true;
  // If the player ONLY has protected (6/7/8) cards left, unlock them so the game never deadlocks
  if (player && player.hand.every((c) => PROTECTED_RANKS.has(c.rank))) {
    return true;
  }
  return false;
}

function createRoom(hostSocketId, nickname, existingCodes) {
  const code = generateCode(existingCodes);
  const playerId = crypto.randomUUID();
  const room = {
    code,
    phase: 'lobby', // 'lobby' | 'playing' | 'finished'
    hostId: playerId,
    settings: {
      turnTimeout: 0, // 0 = off, or 10 | 15 | 20 | 30 seconds
    },
    players: [
      {
        id: playerId,
        socketId: hostSocketId,
        name: sanitizeName(nickname),
        isBot: false,
        connected: true,
        avatarIndex: 0,
        hand: [],
        folded: [],
        totalLosses: 0,
      },
    ],
    board: createEmptyBoard(),
    aceValue: 1, // becomes 15 when an Ace closes on King
    aceCloseSide: null, // null | 'low' (at 2) | 'high' (at K) — locked once first Ace closes!
    turnIndex: 0,
    turnDeadline: null,
    firstMovePending: true,
    results: [],
    lastAction: null,
    history: [],
    roundNumber: 0,
    createdAt: Date.now(),
  };
  return { room, playerId };
}

function addPlayerToRoom(room, socketId, nickname) {
  if (room.phase !== 'lobby') {
    return { error: 'Game sudah dimulai di room ini.' };
  }
  if (room.players.length >= 6) {
    return { error: 'Room sudah penuh (maksimal 6 pemain).' };
  }
  const usedAvatars = new Set(room.players.map((p) => p.avatarIndex));
  let avatarIndex = 0;
  for (let i = 0; i < 6; i++) {
    if (!usedAvatars.has(i)) {
      avatarIndex = i;
      break;
    }
  }
  const playerId = crypto.randomUUID();
  const player = {
    id: playerId,
    socketId,
    name: sanitizeName(nickname),
    isBot: false,
    connected: true,
    avatarIndex,
    hand: [],
    folded: [],
    totalLosses: 0,
  };
  room.players.push(player);
  pushHistory(room, 'join', `${player.name} bergabung ke meja.`);
  return { playerId, player };
}

function addBotToRoom(room) {
  if (room.phase !== 'lobby') {
    return { error: 'Hanya bisa menambah Bot saat di lobby.' };
  }
  if (room.players.length >= 6) {
    return { error: 'Room sudah penuh (maksimal 6 pemain).' };
  }
  const usedNames = new Set(room.players.map((p) => p.name.toUpperCase()));
  const baseName = BOT_NAMES.find((n) => !usedNames.has(n)) || `BOT-${room.players.length + 1}`;
  const usedAvatars = new Set(room.players.map((p) => p.avatarIndex));
  let avatarIndex = 0;
  for (let i = 0; i < 6; i++) {
    if (!usedAvatars.has(i)) {
      avatarIndex = i;
      break;
    }
  }
  const bot = {
    id: `bot-${crypto.randomUUID()}`,
    socketId: null,
    name: baseName,
    isBot: true,
    connected: true,
    avatarIndex,
    hand: [],
    folded: [],
    totalLosses: 0,
  };
  room.players.push(bot);
  pushHistory(room, 'join', `AI ${bot.name} duduk di meja.`);
  return { bot };
}

function removePlayerFromLobby(room, playerId) {
  const idx = room.players.findIndex((p) => p.id === playerId);
  if (idx === -1) return false;
  const [removed] = room.players.splice(idx, 1);
  if (room.hostId === playerId) {
    const nextHuman = room.players.find((p) => !p.isBot && p.connected) || room.players.find((p) => !p.isBot);
    room.hostId = nextHuman ? nextHuman.id : null;
  }
  pushHistory(room, 'leave', `${removed.name} meninggalkan lobby.`);
  return true;
}

function pushHistory(room, type, text, meta = {}) {
  room.history.unshift({
    id: crypto.randomUUID(),
    type,
    text,
    meta,
    at: Date.now(),
  });
  if (room.history.length > 30) room.history.length = 30;
}

/**
 * Returns array of valid placement targets for a card:
 * - [] if not playable
 * - ['center'] for 7
 * - ['low'] for lane.low - 1, OR Ace closing on 2
 * - ['high'] for lane.high + 1, OR Ace closing on K
 * - ['low', 'high'] if Ace can close on EITHER 2 or K!
 */
function getCardPlayTargets(room, card) {
  if (!card) return [];
  if (room.firstMovePending) {
    return card.id === STARTING_CARD ? ['center'] : [];
  }
  const lane = room.board[card.suit];
  if (!lane || lane.closed) return [];

  if (card.rank === 7) {
    return lane.low === null && lane.high === null ? ['center'] : [];
  }
  if (lane.low === null || lane.high === null) return [];

  // Special Ace closing rule: when suit reaches 2 (low) or K (high), Ace can close it!
  // Once ANY Ace closes on 'low' (2) or 'high' (K), all future Aces may ONLY close on that same side.
  if (card.rank === 1) {
    const targets = [];
    if (lane.low === 2 && (room.aceCloseSide === null || room.aceCloseSide === 'low')) {
      targets.push('low');
    }
    if (lane.high === 13 && (room.aceCloseSide === null || room.aceCloseSide === 'high')) {
      targets.push('high');
    }
    return targets;
  }

  if (card.rank === lane.low - 1) return ['low'];
  if (card.rank === lane.high + 1) return ['high'];
  return [];
}

function isCardPlayable(room, card) {
  return getCardPlayTargets(room, card).length > 0;
}

function getPlayableCards(room, player) {
  if (!player || player.hand.length === 0) return [];
  return player.hand.filter((c) => isCardPlayable(room, c));
}

function getFoldableCards(room, player) {
  if (!player || player.hand.length === 0) return [];
  return player.hand.filter((c) => isFoldableCard(room, player, c));
}

function placeCardOnBoard(room, card, position = null) {
  const lane = room.board[card.suit];
  if (card.rank === 7 || (lane.low === null && lane.high === null)) {
    lane.low = card.rank;
    lane.high = card.rank;
    lane.cards.push({ ...card, edge: 'center' });
    return { closed: false, closedAt: null };
  }

  // Special Ace closing placement (respects global aceCloseSide lock)
  if (card.rank === 1) {
    const canLow = lane.low === 2 && (room.aceCloseSide === null || room.aceCloseSide === 'low');
    const canHigh = lane.high === 13 && (room.aceCloseSide === null || room.aceCloseSide === 'high');
    const chosen =
      room.aceCloseSide !== null
        ? room.aceCloseSide
        : position === 'low' && canLow
          ? 'low'
          : position === 'high' && canHigh
            ? 'high'
            : canHigh
              ? 'high'
              : 'low';

    // Lock global close side for the rest of the round!
    if (room.aceCloseSide === null) {
      room.aceCloseSide = chosen;
    }

    if (chosen === 'low') {
      lane.cards.unshift({ ...card, edge: 'low' });
      lane.closed = true;
      lane.closedAt = '2';
      room.aceValue = 1;
      return { closed: true, closedAt: '2' };
    } else {
      lane.cards.push({ ...card, edge: 'high' });
      lane.closed = true;
      lane.closedAt = 'K';
      room.aceValue = 15;
      return { closed: true, closedAt: 'K' };
    }
  }

  if (card.rank < lane.low) {
    lane.low = card.rank;
    lane.cards.unshift({ ...card, edge: 'low' });
  } else if (card.rank > lane.high) {
    lane.high = card.rank;
    lane.cards.push({ ...card, edge: 'high' });
  }
  return { closed: false, closedAt: null };
}

function startGame(room) {
  if (room.players.length < 2) {
    return { error: 'Minimal 2 pemain untuk memulai permainan.' };
  }
  room.phase = 'playing';
  room.roundNumber += 1;
  room.board = createEmptyBoard();
  room.aceValue = 1;
  room.aceCloseSide = null;
  room.results = [];
  room.firstMovePending = true;
  room.history = [];
  room.lastAction = null;
  room.blockLog = [];
  room.report = null;

  for (const p of room.players) {
    p.held = [];
    p.streak = 0;
    p.cheatLog = []; // satu catatan per curang: { card, caught }
    p.hand = [];
    p.folded = [];
  }

  const deck = shuffle(createDeck());
  deck.forEach((card, i) => {
    room.players[i % room.players.length].hand.push(card);
  });

  room.players.forEach((p) => {
    p.hand = sortHand(p.hand);
  });

  // Always start with the player holding 7♠
  let starterIndex = room.players.findIndex((p) =>
    p.hand.some((c) => c.id === STARTING_CARD)
  );
  if (starterIndex === -1) starterIndex = 0;
  room.turnIndex = starterIndex;

  const starter = room.players[starterIndex];
  pushHistory(
    room,
    'start',
    `RONDE ${room.roundNumber} DIMULAI! ${starter.name} membuka dengan 7♠.`,
    { playerId: starter.id }
  );
  room.lastAction = {
    type: 'start',
    playerId: starter.id,
    playerName: starter.name,
    text: `${starter.name} MULAI (7♠)`,
    timestamp: Date.now(),
  };
  return { ok: true };
}

// Penahan = pemain yang menyimpan kartu pembuka jalur korban, padahal tadi bisa memainkannya
function findBlocks(room, victim) {
  const gates = new Set();
  for (const c of victim.hand) {
    const lane = room.board[c.suit];
    if (lane.closed || c.rank === 1) continue;
    if (lane.low === null) { if (c.rank !== 7) gates.add(`7${c.suit}`); }
    else if (c.rank < lane.low - 1) gates.add(`${lane.low - 1}${c.suit}`);
    else if (c.rank > lane.high + 1) gates.add(`${lane.high + 1}${c.suit}`);
  }
  const blocks = [];
  for (const p of room.players) {
    if (p === victim) continue;
    const cards = p.hand
      .filter((c) => gates.has(c.id) && (p.held || []).includes(c.id))
      .map((c) => `${c.label}${SUIT_META[c.suit].symbol}`);
    if (!cards.length) { p.streak = 0; continue; }
    p.streak += 1;
    blocks.push({ blockerId: p.id, blockerName: p.name, victimId: victim.id, victimName: victim.name, cards, streak: p.streak });
  }
  return blocks;
}

function buildReport(room, results) {
  const log = room.blockLog;
  const pairs = {};
  for (const b of log) {
    const k = b.blockerId + b.victimId;
    pairs[k] = pairs[k] || { blockerName: b.blockerName, victimName: b.victimName, cards: new Set(), points: 0 };
    b.cards.forEach((c) => pairs[k].cards.add(c));
    pairs[k].points += getCardValue(b.card, room.aceValue);
  }
  const secrets = Object.values(pairs)
    .map((s) => ({ ...s, cards: [...s.cards] }))
    .sort((a, b) => b.points - a.points);

  const made = (id) => log.filter((b) => b.blockerId === id);
  const got = (id) => new Set(log.filter((b) => b.victimId === id).map((b) => b.card.id)).size;
  const top = (fn) => Math.max(...results.map((r) => fn(r)));
  const maxMade = top((r) => made(r.id).length);
  const maxGot = top((r) => got(r.id));
  const maxPts = results[0].totalPoints;
  const maxFold = top((r) => r.foldedCount);
  const biggest = Math.max(0, ...log.map((b) => getCardValue(b.card, room.aceValue)));
  room.stats = room.stats || {};
  const maxCheat = top((r) => r.cheats.length);
  const cheaters = results
    .filter((r) => r.cheats.length)
    .map((r) => ({ name: r.name, cheats: r.cheats, caughtCount: r.caughtCount, basePoints: r.basePoints, multiplier: r.multiplier, totalPoints: r.totalPoints }));

  const titles = results.map((r) => {
    const mine = made(r.id);
    const st = (room.stats[r.id] = room.stats[r.id] || { win: 0, loss: 0, block: 0, lastLost: false });
    const list = [
      [r.caughtCount >= 2, 'Apes Total'],
      [r.cheats.length > 0 && r.caughtCount === 0, 'Licin Banget'],
      [maxCheat > 0 && r.cheats.length === maxCheat, 'Tukang Curang'],
      [maxMade > 0 && mine.length === maxMade, 'Raja Blok'],
      [mine.some((b) => b.streak >= 3), 'Tembok Berjalan'],
      [mine.some((b) => getCardValue(b.card, room.aceValue) === biggest), 'Penjagal'],
      [st.lastLost && !r.isLoser, 'Bangkit dari Kubur'],
      [maxPts > 0 && r.totalPoints === maxPts, 'Paling Sengsara'],
      [maxGot > 0 && got(r.id) === maxGot, 'Samsak Meja'],
      [!r.isLoser && maxPts - r.totalPoints <= 3 && maxPts > 0, 'Selamat Tipis'],
      [r.totalPoints === 0, 'Mulus Tanpa Lecet'],
      [r.foldedCards.filter((c) => c.rank === 1).length >= 2, 'Kolektor As'],
      [maxFold > 0 && r.foldedCount === maxFold, 'Tukang Lipat'],
      [got(r.id) === 0, 'Hoki Parah'],
      [mine.length === 0, 'Anak Baik'],
    ].filter(([ok]) => ok).map(([, t]) => t).slice(0, 3);
    st[r.isLoser ? 'loss' : 'win'] += 1;
    st.block += mine.length;
    st.lastLost = r.isLoser;
    return { name: r.name, list };
  });

  const standings = results
    .map((r) => ({ name: r.name, ...room.stats[r.id] }))
    .sort((a, b) => b.win - a.win || a.loss - b.loss || b.block - a.block);
  return { secrets, titles, standings, cheaters };
}

function finalizeGame(room) {
  room.phase = 'finished';
  room.turnDeadline = null;

  // Special rule: if NO Ace was played to close any lane during the entire match, Ace = 20 points!
  if (room.aceCloseSide === null) {
    room.aceValue = 20;
  }

  const computed = room.players.map((p) => {
    const log = p.cheatLog || [];
    const caughtCount = log.filter((x) => x.caught).length;
    const basePoints = getFoldTotal(p.folded, room.aceValue);
    return {
    id: p.id,
    name: p.name,
    avatarIndex: p.avatarIndex,
    isBot: p.isBot,
    foldedCards: p.folded.map((c) => ({
      ...c,
      points: getCardValue(c, room.aceValue),
    })),
    foldedCount: p.folded.length,
    cheats: log.map((x) => ({ card: `${x.card.label}${SUIT_META[x.card.suit].symbol}`, caught: x.caught })),
    caughtCount,
    basePoints,
    multiplier: 1 + caughtCount, // tiap ketahuan menambah 1 pengali
    totalPoints: basePoints * (1 + caughtCount),
    };
  });

  // Sort HIGHEST total points first (most points = KALAH / LOSER!)
  computed.sort((a, b) => b.totalPoints - a.totalPoints || b.foldedCount - a.foldedCount);
  const maxPoints = computed.length > 0 ? computed[0].totalPoints : 0;

  computed.forEach((r, idx) => {
    r.rank = idx + 1; // #1 = highest penalty (LOSER)
    r.isLoser = maxPoints > 0 && r.totalPoints === maxPoints;
    if (r.isLoser) {
      const pObj = room.players.find((pl) => pl.id === r.id);
      if (pObj) pObj.totalLosses += 1;
    }
  });

  room.results = computed;
  room.report = buildReport(room, computed);
  const loser = computed[0];
  if (loser) {
    pushHistory(room, 'finish', `GAME SELESAI! ${loser.name} KALAH (${loser.totalPoints} poin).`);
  }
}

function advanceTurnOrFinish(room) {
  const playersWithCards = room.players.filter((p) => p.hand.length > 0);
  if (playersWithCards.length === 0) {
    finalizeGame(room);
    return { finished: true };
  }

  const n = room.players.length;
  for (let step = 1; step <= n; step++) {
    const nextIdx = (room.turnIndex + step) % n;
    if (room.players[nextIdx].hand.length > 0) {
      room.turnIndex = nextIdx;
      break;
    }
  }
  return { finished: false };
}

function playCard(room, playerId, cardId, position = null) {
  if (room.phase !== 'playing') return { error: 'Game belum berlangsung.' };
  const current = room.players[room.turnIndex];
  if (!current || current.id !== playerId) {
    return { error: 'Bukan giliran kamu.' };
  }
  const cardIdx = current.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    return { error: 'Kartu tidak ditemukan di tangan.' };
  }
  const card = current.hand[cardIdx];
  const targets = getCardPlayTargets(room, card);
  if (targets.length === 0) {
    return { error: 'Kartu itu tidak bisa dimainkan sekarang.' };
  }

  current.held = getPlayableCards(room, current).map((c) => c.id).filter((id) => id !== cardId);
  current.hand.splice(cardIdx, 1);
  const placed = placeCardOnBoard(room, card, position);
  if (placed.closed) {
    room.board[card.suit].closedBy = current.name;
  }

  const wasOpening = room.firstMovePending;
  if (room.firstMovePending) room.firstMovePending = false;

  const displayCard = `${card.label}${SUIT_META[card.suit].symbol}`;
  let eventType = 'play';
  let text = `${current.name} memainkan ${displayCard}`;

  if (placed.closed) {
    eventType = 'close';
    text =
      placed.closedAt === 'K'
        ? `${current.name} MENUTUP ${SUIT_META[card.suit].symbol} DI KING! (A = 15)`
        : `${current.name} MENUTUP ${SUIT_META[card.suit].symbol} DI 2! (A = 1)`;
  } else if (wasOpening) {
    eventType = 'seven';
    text = `${current.name} MEMBUKA DENGAN ${displayCard}!`;
  } else if (card.rank === 7) {
    eventType = 'seven';
    text = `${current.name} MEMBUKA ${displayCard}!`;
  }

  room.lastAction = {
    type: eventType,
    playerId: current.id,
    playerName: current.name,
    card,
    displayCard,
    closedAt: placed.closedAt,
    text,
    timestamp: Date.now(),
  };
  pushHistory(room, eventType, text, { playerId: current.id, card });

  const { finished } = advanceTurnOrFinish(room);
  return {
    ok: true,
    finished,
    eventType,
    card,
    displayCard,
    closedAt: placed.closedAt,
    playerName: current.name,
    playerId: current.id,
  };
}

function foldCard(room, playerId, cardId) {
  if (room.phase !== 'playing') return { error: 'Game belum berlangsung.' };
  const current = room.players[room.turnIndex];
  if (!current || current.id !== playerId) {
    return { error: 'Bukan giliran kamu.' };
  }
  if (room.firstMovePending) {
    return { error: 'Kamu harus membuka permainan dengan 7♠.' };
  }

  const playable = getPlayableCards(room, current);
  if (playable.length > 0) {
    return { error: 'Kamu masih punya kartu yang bisa dimainkan!' };
  }

  const cardIdx = current.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    return { error: 'Kartu tidak ditemukan di tangan.' };
  }
  const card = current.hand[cardIdx];
  if (!isFoldableCard(room, current, card)) {
    return { error: 'Kartu 6, 7, dan 8 tidak boleh di-fold selama jalur masih terbuka!' };
  }

  const blocks = findBlocks(room, current);
  current.hand.splice(cardIdx, 1);
  current.folded.push(card);
  for (const b of blocks) room.blockLog.push({ ...b, card });

  const text = `${current.name} melakukan FOLD (kartu tertutup)`;
  room.lastAction = {
    type: 'fold',
    playerId: current.id,
    playerName: current.name,
    card: null, // NEVER broadcast folded card identity to other players!
    text,
    timestamp: Date.now(),
  };
  pushHistory(room, 'fold', text, { playerId: current.id });

  const { finished } = advanceTurnOrFinish(room);
  return {
    ok: true,
    finished,
    eventType: 'fold',
    blocks,
    playerName: current.name,
    playerId: current.id,
  };
}

// Curang = fold padahal masih punya kartu yang bisa jalan
function getCheatCards(room, player) {
  if (room.firstMovePending || getPlayableCards(room, player).length === 0) return [];
  return getFoldableCards(room, player);
}

function cheatFold(room, playerId, cardId) {
  if (room.phase !== 'playing') return { error: 'Game belum berlangsung.' };
  const current = room.players[room.turnIndex];
  if (!current || current.id !== playerId) return { error: 'Bukan giliran kamu.' };
  const card = getCheatCards(room, current).find((c) => c.id === cardId);
  if (!card) return { error: 'Kartu ini tidak bisa dipakai curang.' };

  const caught = crypto.randomInt(2) === 1; // undian 50:50, hanya di server
  // Kartu yang sengaja ditahan tetap dihitung untuk KENA BLOK
  current.held = getPlayableCards(room, current).map((c) => c.id).filter((id) => id !== cardId);
  current.hand.splice(current.hand.indexOf(card), 1);
  current.folded.push(card);
  current.cheatLog = current.cheatLog || [];
  current.cheatLog.push({ card, caught });

  const count = current.cheatLog.length;
  const caughtCount = current.cheatLog.filter((x) => x.caught).length;
  // Yang lolos harus terlihat persis seperti fold biasa bagi pemain lain
  const text = caught
    ? `${current.name} KETAHUAN CURANG! (ke-${caughtCount})`
    : `${current.name} melakukan FOLD (kartu tertutup)`;
  room.lastAction = {
    type: 'fold',
    playerId: current.id,
    playerName: current.name,
    card: null,
    text,
    timestamp: Date.now(),
  };
  pushHistory(room, caught ? 'cheat' : 'fold', text, { playerId: current.id });

  const { finished } = advanceTurnOrFinish(room);
  return {
    ok: true,
    finished,
    caught,
    count,
    caughtCount,
    playerName: current.name,
    playerId: current.id,
  };
}

// Safety skip only if a player somehow has 0 playable AND 0 foldable cards
function forceSkipTurn(room, playerId) {
  const current = room.players[room.turnIndex];
  if (!current || current.id !== playerId) return { error: 'Bukan giliran kamu.' };
  room.lastAction = {
    type: 'fold',
    playerId: current.id,
    playerName: current.name,
    text: `${current.name} melewati giliran`,
    timestamp: Date.now(),
  };
  const { finished } = advanceTurnOrFinish(room);
  return { ok: true, finished, eventType: 'fold', playerName: current.name, playerId: current.id };
}

function chooseBotMove(room) {
  const bot = room.players[room.turnIndex];
  if (!bot || !bot.isBot || room.phase !== 'playing') return null;

  const playable = getPlayableCards(room, bot);
  if (playable.length > 0) {
    if (room.firstMovePending) {
      return { action: 'play', cardId: playable[0].id, position: 'center' };
    }

    let best = playable[0];
    let bestScore = -999;

    for (const card of playable) {
      const suitCount = bot.hand.filter((c) => c.suit === card.suit).length;
      const distFromSeven = Math.abs(card.rank - 7);
      let score = suitCount * 2.5 + distFromSeven * 0.7 + Math.random() * 1.5;

      if (card.rank === 7) score += suitCount >= 3 ? 4 : -2;
      if (card.rank === 1) score += 3; // closing with Ace is exciting!
      if (score > bestScore) {
        bestScore = score;
        best = card;
      }
    }

    let position = null;
    if (best.rank === 1) {
      const targets = getCardPlayTargets(room, best);
      // If both 2 and K are open, slightly prefer closing at K for drama
      if (targets.length === 2) position = Math.random() < 0.55 ? 'high' : 'low';
      else position = targets[0];
    }

    return { action: 'play', cardId: best.id, position };
  }

  // Must fold: pick lowest-value foldable card to minimize penalty
  const foldable = getFoldableCards(room, bot);
  if (foldable.length === 0) return { action: 'skip' };

  const sorted = [...foldable].sort(
    (a, b) => getCardValue(a, room.aceValue) - getCardValue(b, room.aceValue)
  );
  return { action: 'fold', cardId: sorted[0].id };
}

function chooseRandomTimeoutMove(room) {
  const player = room.players[room.turnIndex];
  if (!player || room.phase !== 'playing') return null;

  const playable = getPlayableCards(room, player);
  if (playable.length > 0) {
    const card = playable[Math.floor(Math.random() * playable.length)];
    const targets = getCardPlayTargets(room, card);
    const position =
      targets.length > 0 ? targets[Math.floor(Math.random() * targets.length)] : null;
    return { action: 'play', cardId: card.id, position };
  }

  const foldable = getFoldableCards(room, player);
  if (foldable.length > 0) {
    const card = foldable[Math.floor(Math.random() * foldable.length)];
    return { action: 'fold', cardId: card.id };
  }

  return { action: 'skip' };
}

function serializeRoomForPlayer(room, viewerPlayerId) {
  const viewer = room.players.find((p) => p.id === viewerPlayerId);
  const currentTurnPlayer = room.phase === 'playing' ? room.players[room.turnIndex] : null;
  const isViewerTurn =
    room.phase === 'playing' && viewer && currentTurnPlayer && currentTurnPlayer.id === viewer.id;

  const playableMap = {};
  let playableIds = [];
  let mustFold = false;
  let foldableIds = [];

  if (isViewerTurn) {
    const playable = getPlayableCards(room, viewer);
    playableIds = playable.map((c) => c.id);
    playable.forEach((c) => {
      playableMap[c.id] = getCardPlayTargets(room, c);
    });
    if (playable.length === 0 && !room.firstMovePending) {
      mustFold = true;
      foldableIds = getFoldableCards(room, viewer).map((c) => c.id);
    }
  }

  const cheatIds = isViewerTurn ? getCheatCards(room, viewer).map((c) => c.id) : [];

  return {
    cheatIds,
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    roundNumber: room.roundNumber,
    settings: { ...room.settings },
    board: room.board,
    aceValue: room.aceValue,
    aceCloseSide: room.aceCloseSide,
    turnDeadline: room.turnDeadline,
    serverNow: Date.now(),
    firstMovePending: room.firstMovePending,
    turnPlayerId: currentTurnPlayer ? currentTurnPlayer.id : null,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      connected: p.connected,
      avatarIndex: p.avatarIndex,
      cardCount: p.hand.length,
      foldedCount: p.folded.length,
      caughtCount: (p.cheatLog || []).filter((x) => x.caught).length, // publik: hanya yang ketahuan
      totalLosses: p.totalLosses,
      isHost: p.id === room.hostId,
    })),
    myPlayerId: viewerPlayerId || null,
    myHand: viewer ? viewer.hand : [],
    // Private: only the owner sees which cards they folded!
    myFolded: viewer
      ? viewer.folded.map((c) => ({ ...c, points: getCardValue(c, room.aceValue) }))
      : [],
    myFoldPoints: viewer ? getFoldTotal(viewer.folded, room.aceValue) : 0,
    playableIds,
    playableMap,
    mustFold,
    foldableIds,
    results: room.phase === 'finished' ? room.results : [],
    report: room.phase === 'finished' ? room.report : null,
    lastAction: room.lastAction,
    history: room.history.slice(0, 12),
  };
}

module.exports = {
  SUITS,
  SUIT_META,
  RANK_LABELS,
  STARTING_CARD,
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
};