(function () {
  const socket = io();
  window.gameSocket = socket;

  const SUITS = ['S', 'H', 'D', 'C'];
  const SUIT_SYMBOL = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RANK_LABEL = {
    1: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7',
    8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K',
  };
  const AVATAR_STYLES = [
    { bg: '#d90416', fg: '#ffffff' },
    { bg: '#0a0a0a', fg: '#ffffff' },
    { bg: '#ffe100', fg: '#0a0a0a' },
    { bg: '#ffffff', fg: '#0a0a0a' },
    { bg: '#3a3a3a', fg: '#ffffff' },
    { bg: '#9e000e', fg: '#ffffff' },
  ];

  const SESSION_KEY = '7nan_session_v1';
  const NAME_KEY = '7nan_name_v1';

  let state = null;
  let lastTurnPlayerId = null;
  let lastRoundNumber = 0;
  let lastPlacedCardId = null;
  let shouldDealAnimate = false;
  let cutinTimer = null;

  const $ = (id) => document.getElementById(id);
  const screens = {
    home: $('screen-home'),
    lobby: $('screen-lobby'),
    game: $('screen-game'),
    result: $('screen-result'),
  };

  // ==================== HAND-DRAWN COMIC CARD SVG (Ref 4) ====================
  const SUIT_PATHS = {
    S: 'M50 18 C46 31 24 46 24 62 C24 73 33 78 41 75 C44 74 46 71 47 68 C46 75 43 81 36 85 L64 85 C57 81 54 75 53 68 C54 71 56 74 59 75 C67 78 76 73 76 62 C76 46 54 31 50 18 Z',
    H: 'M50 82 C44 76 20 57 20 39 C20 26 30 19 40 21 C46 22 49 27 50 32 C51 27 54 22 60 21 C70 19 80 26 80 39 C80 57 56 76 50 82 Z',
    D: 'M50 14 L77 50 L50 86 L23 50 Z',
    C: 'M50 17 C39 17 34 25 36 35 C37 39 39 42 42 44 C32 42 21 48 21 59 C21 69 30 75 39 73 C44 72 47 69 48 66 C47 73 43 80 36 85 L64 85 C57 80 53 73 52 66 C53 69 56 72 61 73 C70 75 79 69 79 59 C79 48 68 42 58 44 C61 42 63 39 64 35 C66 25 61 17 50 17 Z',
  };

  // Slight organic hand-drawn notched outline variations per card ID
  const CARD_OUTLINES = [
    'M9 4 L40 5 L46 9 L51 5 L91 4 C95 5 96 9 96 14 L95 45 L91 50 L96 54 L96 126 C96 132 94 136 88 136 L58 135 L52 132 L47 136 L11 136 C6 136 4 131 4 126 L5 88 L8 82 L4 77 L4 12 C4 7 6 4 9 4 Z',
    'M10 4 L28 4 L32 8 L37 4 L90 5 C95 5 96 9 96 14 L96 68 L92 73 L96 78 L95 127 C95 132 92 136 87 136 L22 135 L18 132 L14 136 L10 135 C5 135 4 130 4 125 L4 36 L8 31 L4 27 L4 11 C4 6 6 4 10 4 Z',
    'M10 5 L64 4 L69 8 L74 4 L90 4 C95 5 96 9 96 13 L95 96 L91 101 L96 106 L95 127 C95 132 92 136 87 136 L44 136 L39 132 L34 136 L10 135 C5 135 4 130 4 126 L4 62 L8 57 L4 52 L5 11 C5 6 7 5 10 5 Z',
  ];

  function createComicCardSVG(suit, rank, compact = false) {
    const label = RANK_LABEL[rank] || rank;
    const isRed = suit === 'H' || suit === 'D';
    const ink = isRed ? '#e60012' : '#0b0b0e';
    const variant = (rank + suit.charCodeAt(0)) % CARD_OUTLINES.length;
    const outline = CARD_OUTLINES[variant];
    const isSeven = Number(rank) === 7;
    const suitPath = SUIT_PATHS[suit];

    // Subtle hatch lines matching Ref 4 comic ink scratches
    const hatches = compact
      ? ''
      : `
        <path d="M12 126 L18 118 M17 128 L22 121" stroke="#09090b" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>
        <path d="M84 14 L79 21 M88 18 L84 24" stroke="#09090b" stroke-width="1.6" stroke-linecap="round" opacity="0.45"/>
        <path d="M82 129 L88 122" stroke="#09090b" stroke-width="1.5" stroke-linecap="round" opacity="0.4"/>
      `;

    const sevenBadge = isSeven
      ? `<polygon points="82,4 86,12 95,12 88,18 90,27 82,22 74,27 76,18 69,12 78,12" fill="#ffd600" stroke="#09090b" stroke-width="2.2"/>`
      : '';

    const rankFontSize = compact
      ? (label === '10' ? 26 : 32)
      : (label === '10' ? 19 : 22);
    const cornerSuitScale = compact ? 0.31 : 0.21;
    const cornerSuitPos = compact ? 'translate(8, 34)' : 'translate(10, 29)';
    const cornerTextY = compact ? 33 : 27;

    return `
      <svg class="comic-card-svg" viewBox="0 0 100 140" xmlns="http://www.w3.org/2000/svg">
        <path d="${outline}" fill="#09090b" transform="translate(2.2, 2.6)" opacity="0.92"/>
        <path d="${outline}" fill="#fdfcf8" stroke="#09090b" stroke-width="3.6" stroke-linejoin="round"/>
        ${isSeven ? `<path d="${outline}" fill="none" stroke="#e60012" stroke-width="2" transform="translate(0,0) scale(0.92)" style="transform-origin:50% 50%" opacity="0.35"/>` : ''}
        ${hatches}
        <!-- Top-left corner -->
        <text x="${compact ? 11 : 14}" y="${cornerTextY}" font-family="Bangers, Anton, Impact, sans-serif" font-size="${rankFontSize}" fill="${ink}" stroke="#09090b" stroke-width="${compact ? 0.7 : 0.4}" transform="rotate(-4 18 22)">${label}</text>
        <g transform="${cornerSuitPos} scale(${cornerSuitScale})">
          <path d="${suitPath}" fill="${ink}" stroke="#09090b" stroke-width="4" stroke-linejoin="round"/>
        </g>
        <!-- Center big hand-drawn suit -->
        <g transform="translate(${compact ? 22 : 15}, ${compact ? 42 : 34}) scale(${compact ? 0.62 : 0.7})">
          <path d="${suitPath}" fill="${ink}" stroke="#09090b" stroke-width="3.2" stroke-linejoin="round"/>
        </g>
        ${compact ? '' : `
          <!-- Bottom-right corner (rotated 180) -->
          <g transform="rotate(180 50 70)">
            <text x="14" y="27" font-family="Bangers, Anton, Impact, sans-serif" font-size="${rankFontSize}" fill="${ink}" stroke="#09090b" stroke-width="0.4" transform="rotate(-4 18 22)">${label}</text>
            <g transform="translate(10, 29) scale(0.21)">
              <path d="${suitPath}" fill="${ink}" stroke="#09090b" stroke-width="4" stroke-linejoin="round"/>
            </g>
          </g>
        `}
        ${sevenBadge}
      </svg>
    `;
  }

  // Render decorative hero fan cards on landing screen
  function renderHeroFan() {
    const host = $('hero-fan');
    if (!host) return;
    const demo = [
      { suit: 'S', rank: 1, tx: 0, rot: -18, ty: 8 },
      { suit: 'H', rank: 7, tx: 60, rot: -6, ty: -4 },
      { suit: 'C', rank: 7, tx: 120, rot: 6, ty: -4 },
      { suit: 'D', rank: 1, tx: 180, rot: 18, ty: 8 },
    ];
    host.innerHTML = demo
      .map(
        (c) =>
          `<div class="hero-fan-card" style="transform:translateX(${c.tx}px) translateY(${c.ty}px) rotate(${c.rot}deg)">${createComicCardSVG(c.suit, c.rank)}</div>`
      )
      .join('');
  }
  renderHeroFan();

  // ==================== SMOOTH FX ENGINE ====================
  function spawnShockwave(x, y, tone = 'yellow') {
    const layer = $('fx-layer');
    const ring = document.createElement('div');
    ring.className = `shockwave-ring ring-${tone}`;
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    layer.appendChild(ring);
    setTimeout(() => ring.remove(), 480);
  }

  function spawnSfxWord(x, y, text, tone = 'yellow') {
    const layer = $('fx-layer');
    const el = document.createElement('div');
    el.className = `sfx-word sfx-${tone}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty('--rot', `${-10 + Math.random() * 20}deg`);
    layer.appendChild(el);
    setTimeout(() => el.remove(), 760);
  }

  function spawnComicBurst(x, y, count = 12, colors = ['#ffe100', '#d90416', '#ffffff', '#0a0a0a']) {
    const layer = $('fx-layer');
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'comic-particle';
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const dist = 55 + Math.random() * 115;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;
      const size = 8 + Math.random() * 12;
      const color = colors[i % colors.length];
      const shape = i % 3;

      p.style.left = `${x}px`;
      p.style.top = `${y}px`;
      p.style.width = `${size}px`;
      p.style.height = `${size}px`;
      p.style.background = color;
      p.style.border = '2px solid #09090b';
      if (shape === 0) {
        p.style.clipPath = 'polygon(50% 0%, 100% 100%, 0% 100%)';
      } else if (shape === 1) {
        p.style.clipPath = 'polygon(50% 0%, 64% 35%, 100% 38%, 72% 62%, 82% 100%, 50% 78%, 18% 100%, 28% 62%, 0% 38%, 36% 35%)';
      } else {
        p.style.transform = 'rotate(45deg)';
      }

      p.style.setProperty('--dx', `${dx}px`);
      p.style.setProperty('--dy', `${dy}px`);
      p.style.setProperty('--rot', `${(Math.random() - 0.5) * 420}deg`);
      p.style.setProperty('--dur', `${0.46 + Math.random() * 0.28}s`);
      p.style.setProperty('--sc', `${0.6 + Math.random() * 0.7}`);
      layer.appendChild(p);
      setTimeout(() => p.remove(), 800);
    }
  }

  function flyCardToBoard(fromEl, card, fromRectOverride = null) {
    if (!fromEl && !fromRectOverride) return;
    const target = document.querySelector(`[data-card-id="${card.id}"]`);
    if (!target) return;
    const startRect = fromRectOverride || fromEl.getBoundingClientRect();
    const endRect = target.getBoundingClientRect();

    const ghost = document.createElement('div');
    ghost.className = 'flying-card';
    ghost.innerHTML = createComicCardSVG(card.suit, card.rank);
    ghost.style.left = `${startRect.left + startRect.width / 2 - 34}px`;
    ghost.style.top = `${startRect.top + startRect.height / 2 - 49}px`;
    $('fx-layer').appendChild(ghost);

    const dx = endRect.left + endRect.width / 2 - (startRect.left + startRect.width / 2);
    const dy = endRect.top + endRect.height / 2 - (startRect.top + startRect.height / 2);
    requestAnimationFrame(() => {
      ghost.style.transform = `translate(${dx}px, ${dy}px) scale(0.76) rotate(8deg)`;
      ghost.style.opacity = '0.2';
    });
    setTimeout(() => ghost.remove(), 580);
  }

  function burstOnCardSlot(cardId, tone = 'yellow', word = null) {
    if (!cardId) return;
    const slot = document.querySelector(`[data-card-id="${cardId}"]`);
    if (!slot) return;
    const rect = slot.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    spawnShockwave(cx, cy, tone);
    spawnComicBurst(cx, cy, tone === 'red' ? 20 : 12);
    if (word) spawnSfxWord(cx, cy - 18, word, tone);
  }

  // ==================== DRAG & DROP + TAP HANDLER (Desktop + Mobile) ====================
  let activeDrag = null;

  function clearDragHighlights() {
    document.querySelectorAll('.lane-drop-active, .lane-drop-hover').forEach((el) => {
      el.classList.remove('lane-drop-active', 'lane-drop-hover');
    });
    document.querySelectorAll('.is-drag-target, .is-drag-hover').forEach((el) => {
      el.classList.remove('is-drag-target', 'is-drag-hover');
    });
    $('fold-drop')?.classList.remove('is-show', 'is-hover');
  }

  // Popup FOLD di tengah kanan, hanya muncul saat kartu fold sedang di-drag
  function getFoldDrop(isCheat = false) {
    let el = $('fold-drop');
    if (!el) {
      el = document.createElement('div');
      el.id = 'fold-drop';
      el.className = 'fold-drop';
      document.body.appendChild(el);
    }
    el.classList.toggle('is-cheat', isCheat);
    el.innerHTML = isCheat
      ? '<b>FOLD</b><em>CURANG</em><strong>50%</strong><small>PELUANG LOLOS</small>'
      : '<b>FOLD</b><small>LEPAS DI SINI</small>';
    return el;
  }

  let pendingAceChoice = null;
  let serverClockOffset = 0;
  let timerInterval = null;

  function updateTurnTimerUI() {
    const pill = $('turn-timer-pill');
    if (!pill) return;
    if (!state || state.phase !== 'playing' || !state.turnDeadline) {
      pill.classList.add('hidden');
      pill.classList.remove('is-timer-urgent');
      return;
    }
    const nowServer = Date.now() + serverClockOffset;
    const secs = Math.max(0, Math.ceil((state.turnDeadline - nowServer) / 1000));
    pill.textContent = `${secs}s`;
    pill.classList.remove('hidden');
    pill.classList.toggle('is-timer-urgent', secs <= 5);
  }

  function startTimerLoop() {
    if (timerInterval) return;
    timerInterval = setInterval(updateTurnTimerUI, 250);
  }
  startTimerLoop();

  function launchFoldAnimation(fromEl, targetPlayerId, rectOverride = null) {
    const targetPlate = document.querySelector(`.player-plate[data-player-id="${targetPlayerId}"]`);
    const endRect = targetPlate
      ? targetPlate.getBoundingClientRect()
      : { left: window.innerWidth / 2 - 20, top: 60, width: 40, height: 40 };

    const startRect =
      rectOverride ||
      (fromEl
        ? fromEl.getBoundingClientRect()
        : {
            left: window.innerWidth / 2 - 32,
            top: window.innerHeight - 130,
            width: 64,
            height: 90,
          });

    const ghost = document.createElement('div');
    ghost.className = 'folding-card-back';
    ghost.textContent = 'FOLD';
    ghost.style.left = `${startRect.left + startRect.width / 2 - 32}px`;
    ghost.style.top = `${startRect.top + startRect.height / 2 - 45}px`;
    $('fx-layer').appendChild(ghost);

    const dx = endRect.left + endRect.width / 2 - (startRect.left + startRect.width / 2);
    const dy = endRect.top + endRect.height / 2 - (startRect.top + startRect.height / 2);
    requestAnimationFrame(() => {
      ghost.style.transform = `translate(${dx}px, ${dy}px) rotateY(180deg) rotate(14deg) scale(0.45)`;
      ghost.style.opacity = '0.2';
    });
    setTimeout(() => ghost.remove(), 650);
  }

  function cheatCardNow(card, sourceEl, rectOverride = null) {
    launchFoldAnimation(sourceEl, state ? state.myPlayerId : null, rectOverride);
    socket.emit('game:cheatFold', { cardId: card.id }, (res) => {
      if (!res || res.error) return showToast((res && res.error) || 'Gagal curang.', true);
      window.cheatFX.reveal(res);
    });
  }

  function playCardNow(card, sourceEl, rectOverride = null, positionOverride = null) {
    if (card.rank === 1 && positionOverride === null && state && state.playableMap) {
      const targets = state.playableMap[card.id] || [];
      if (targets.length === 2) {
        pendingAceChoice = { card, sourceEl, rectOverride };
        $('ace-choice-title').textContent = `TUTUP ${card.label}${SUIT_SYMBOL[card.suit]}`;
        $('modal-ace-choice').classList.remove('hidden');
        return;
      }
      positionOverride = targets[0] || null;
    }

    flyCardToBoard(sourceEl, card, rectOverride);
    socket.emit('game:playCard', { cardId: card.id, position: positionOverride }, (res) => {
      if (res && res.error) showToast(res.error, true);
    });
  }

  function foldCardNow(card, sourceEl, rectOverride = null) {
    launchFoldAnimation(sourceEl, state ? state.myPlayerId : null, rectOverride);
    socket.emit('game:foldCard', { cardId: card.id }, (res) => {
      if (res && res.error) showToast(res.error, true);
    });
  }

  function attachCardInteraction(btn, card, isFoldMode = false, canCheat = false) {
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if (btn.disabled) return;
      e.preventDefault();

      const startX = e.clientX;
      const startY = e.clientY;
      let lastX = startX;
      let dragging = false;
      let ghost = null;

      try { btn.setPointerCapture(e.pointerId); } catch (_) {}

      const targetZone = !isFoldMode
        ? document.querySelector(`.drop-zone-slot[data-card-id="${card.id}"]`)
        : null;
      const targetLane = !isFoldMode
        ? document.querySelector(`.suit-lane[data-suit="${card.suit}"]`)
        : null;
      const boardFrame = document.querySelector('.board-frame');
      const foldZone = isFoldMode || canCheat ? getFoldDrop(canCheat) : null;

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;

        if (!dragging && Math.hypot(dx, dy) > 10) {
          dragging = true;
          btn.classList.add('is-dragging');
          ghost = document.createElement('div');
          ghost.className = 'drag-ghost';
          ghost.innerHTML = createComicCardSVG(card.suit, card.rank);
          ghost.style.left = `${ev.clientX}px`;
          ghost.style.top = `${ev.clientY}px`;
          document.body.appendChild(ghost);
          if (foldZone) foldZone.classList.add('is-show');
          if (!isFoldMode) {
            if (targetLane) targetLane.classList.add('lane-drop-active');
            if (targetZone) targetZone.classList.add('is-drag-target');
          }
          activeDrag = { cancel: () => finish(null, true) };
        }

        if (dragging && ghost) {
          const vx = Math.max(-18, Math.min(18, (ev.clientX - lastX) * 1.4));
          lastX = ev.clientX;
          ghost.style.left = `${ev.clientX}px`;
          ghost.style.top = `${ev.clientY}px`;
          ghost.style.setProperty('--drag-tilt', `${vx.toFixed(1)}deg`);

          const overFold = isPointerOverEl(ev.clientX, ev.clientY, foldZone, 24);
          if (foldZone) foldZone.classList.toggle('is-hover', overFold);
          if (!isFoldMode) {
            const overBoard = !overFold && isPointerOverEl(ev.clientX, ev.clientY, boardFrame, 24);
            if (targetLane) targetLane.classList.toggle('lane-drop-hover', overBoard);
            if (targetZone) targetZone.classList.toggle('is-drag-hover', overBoard);
          }
        }
      };

      const finish = (ev, cancelled = false) => {
        // Cek posisi sebelum popup disembunyikan
        const onFold = !cancelled && isPointerOverEl(ev.clientX, ev.clientY, foldZone, 24);
        activeDrag = null;
        btn.removeEventListener('pointermove', onMove);
        btn.removeEventListener('pointerup', onUp);
        btn.removeEventListener('pointercancel', onCancel);
        btn.classList.remove('is-dragging');
        clearDragHighlights();

        if (!dragging) {
          if (!cancelled) {
            if (isFoldMode) {
              const isMobile = window.innerWidth <= 900;
              if (isMobile) {
                openFoldPickerModal();
              } else {
                showToast('Drag kartu ini ke kanan layar untuk fold!');
              }
            } else {
              playCardNow(card, btn);
            }
          }
          return;
        }

        const ghostRect = ghost ? ghost.getBoundingClientRect() : null;
        if (ghost) {
          ghost.remove();
          ghost = null;
        }
        activeDrag = null;

        if (!cancelled) {
          if (isFoldMode) {
            if (onFold) {
              foldCardNow(card, btn, ghostRect);
            }
          } else if (onFold) {
            cheatCardNow(card, btn, ghostRect);
          } else if (isPointerOverEl(ev.clientX, ev.clientY, boardFrame, 30)) {
            playCardNow(card, btn, ghostRect);
          }
        }
      };

      const onUp = (ev) => finish(ev, false);
      const onCancel = (ev) => finish(ev, true);

      btn.addEventListener('pointermove', onMove);
      btn.addEventListener('pointerup', onUp);
      btn.addEventListener('pointercancel', onCancel);
    });
  }

  // Drag iseng: kartu mengikuti jari lalu kembali ke tempatnya, tidak mengirim apa pun ke server.
  // Listener dipasang di window supaya tidak putus saat tangan digambar ulang oleh giliran lawan.
  function attachIdleDrag(btn, card, canCheat = false) {
    btn.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      const id = e.pointerId;
      const home = btn.getBoundingClientRect();
      let ghost = null;
      const zone = canCheat ? getFoldDrop(true) : null;

      const move = (ev) => {
        if (ev.pointerId !== id) return;
        if (!ghost) {
          if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) <= 10) return;
          ghost = document.createElement('div');
          ghost.className = 'drag-ghost is-idle';
          ghost.classList.toggle('is-protected', btn.classList.contains('is-protected'));
          ghost.innerHTML = createComicCardSVG(card.suit, card.rank);
          document.body.appendChild(ghost);
          btn.classList.add('is-dragging');
          zone?.classList.add('is-show');
        }
        ghost.style.left = `${ev.clientX}px`;
        ghost.style.top = `${ev.clientY}px`;
        zone?.classList.toggle('is-hover', isPointerOverEl(ev.clientX, ev.clientY, zone, 24));
      };

      const end = (ev) => {
        if (ev.pointerId !== id) return;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        if (!ghost) return;
        const onZone = zone && ev.type === 'pointerup' && isPointerOverEl(ev.clientX, ev.clientY, zone, 24);
        zone?.classList.remove('is-show', 'is-hover');
        if (onZone && (state?.cheatIds || []).includes(card.id)) {
          const rect = ghost.getBoundingClientRect();
          ghost.remove();
          cheatCardNow(card, btn, rect);
          return;
        }
        const back = ghost;
        back.style.transition = 'left 0.25s ease, top 0.25s ease';
        back.style.left = `${home.left + home.width / 2}px`;
        back.style.top = `${home.top + home.height * 0.62}px`;
        setTimeout(() => {
          back.remove();
          btn.classList.remove('is-dragging');
        }, 260);
      };

      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    });
  }

  function isPointerOverEl(x, y, el, pad = 0) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
  }

  // ==================== MOBILE FULL HAND PICKER ====================
  function renderHandPicker() {
    const modal = $('modal-hand-picker');
    if (!modal || modal.classList.contains('hidden') || !state) return;

    const isMyTurn = state.turnPlayerId === state.myPlayerId;
    const playableSet = new Set(state.playableIds || []);
    const foldableSet = new Set(state.foldableIds || []);
    const mustFold = Boolean(state.mustFold);
    $('picker-count').textContent = String(state.myHand.length);

    if (isMyTurn) {
      if (mustFold) {
        $('picker-hint').textContent = 'Buntu! Pilih 1 kartu merah untuk FOLD tertutup (6, 7, 8 terkunci).';
      } else {
        $('picker-hint').textContent = `${playableSet.size} kartu siap — tap untuk langsung ditaruh!`;
      }
    } else {
      $('picker-hint').textContent = 'Menunggu giliranmu...';
    }

    const grid = $('picker-grid');
    grid.innerHTML = '';

    state.myHand.forEach((card) => {
      const canPlay = isMyTurn && !mustFold && playableSet.has(card.id);
      const canFold = isMyTurn && mustFold && foldableSet.has(card.id);
      const active = canPlay || canFold;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'picker-card' + (active ? ' is-playable' : '');
      btn.disabled = !active;
      btn.innerHTML =
        createComicCardSVG(card.suit, card.rank) +
        (canPlay ? '<span class="picker-ready-tag">SIAP!</span>' : '') +
        (canFold ? '<span class="picker-ready-tag tag-fold">FOLD</span>' : '');
      if (active) {
        btn.addEventListener('click', () => {
          const rect = btn.getBoundingClientRect();
          modal.classList.add('hidden');
          if (canFold) foldCardNow(card, null, rect);
          else playCardNow(card, null, rect);
        });
      }
      grid.appendChild(btn);
    });
  }

  function renderFoldPickerModal() {
    const modal = $('modal-fold-picker');
    if (!modal || modal.classList.contains('hidden') || !state) return;
    const isMyTurn = state.turnPlayerId === state.myPlayerId;
    const foldableSet = new Set(state.foldableIds || []);
    modal.querySelector('.modal-kicker').textContent = 'PILIH KARTU TERTUTUP';
    modal.querySelector('.picker-title').textContent = 'FOLD KARTU';
    modal.querySelector('.picker-hint').textContent = 'Tap 1 kartu untuk di-fold tertutup (kartu 6, 7, 8 terkunci).';
    const grid = $('fold-picker-grid');
    grid.innerHTML = '';

    state.myHand.forEach((card) => {
      const canFold = isMyTurn && state.mustFold && foldableSet.has(card.id);
      const isProtected = card.rank === 6 || card.rank === 7 || card.rank === 8;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'picker-card' + (canFold ? ' is-playable' : '');
      btn.disabled = !canFold;
      btn.innerHTML =
        createComicCardSVG(card.suit, card.rank) +
        (canFold
          ? '<span class="picker-ready-tag tag-fold">FOLD</span>'
          : isProtected
            ? '<span class="picker-ready-tag tag-locked">TERKUNCI</span>'
            : '');
      if (canFold) {
        btn.addEventListener('click', () => {
          const rect = btn.getBoundingClientRect();
          modal.classList.add('hidden');
          foldCardNow(card, null, rect);
        });
      }
      grid.appendChild(btn);
    });
  }

  function openFoldPickerModal() {
    const modal = $('modal-fold-picker');
    if (!modal) return;
    modal.classList.remove('hidden');
    renderFoldPickerModal();
  }

  function renderMyFoldsModal() {
    const modal = $('modal-my-folds');
    if (!modal || modal.classList.contains('hidden') || !state) return;
    $('my-folds-total').textContent = `${state.myFoldPoints || 0} POIN`;
    const grid = $('my-folds-grid');
    grid.innerHTML = '';

    if (!state.myFolded || state.myFolded.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:#aaa;padding:24px 0;font-weight:700;">Belum ada kartu yang di-fold.</div>';
      return;
    }

    state.myFolded.forEach((card) => {
      const wrap = document.createElement('div');
      wrap.className = 'picker-card is-playable';
      wrap.style.cursor = 'default';
      wrap.innerHTML =
        createComicCardSVG(card.suit, card.rank) +
        `<span class="picker-card-pts">${card.points} PTS</span>`;
      grid.appendChild(wrap);
    });
  }

  // ==================== BASIC UI HELPERS ====================
  let currentScreenName = 'home';
  let wipeTimerMid = null;
  let wipeTimerEnd = null;

  function applyScreenImmediate(name) {
    Object.entries(screens).forEach(([k, el]) => {
      if (el) el.classList.toggle('active', k === name);
    });
    currentScreenName = name;
  }

  function showScreen(name) {
    if (name === currentScreenName) return;
    const wipe = $('p5-wipe');
    if (!wipe) {
      applyScreenImmediate(name);
      return;
    }

    clearTimeout(wipeTimerMid);
    clearTimeout(wipeTimerEnd);
    wipe.classList.remove('is-active');
    void wipe.offsetWidth;
    wipe.classList.add('is-active');

    // Swap screen right as the jagged bands cover the viewport
    wipeTimerMid = setTimeout(() => {
      applyScreenImmediate(name);
      if (name === 'game' && window.scrollY > 0) window.scrollTo(0, 0);
    }, 240);

    wipeTimerEnd = setTimeout(() => {
      wipe.classList.remove('is-active');
    }, 640);
  }

  function showToast(msg, isError = false) {
    const container = $('toast-container');
    const div = document.createElement('div');
    div.className = 'toast' + (isError ? ' toast-error' : '');
    div.textContent = msg;
    container.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.25s ease';
      setTimeout(() => div.remove(), 260);
    }, 2400);
  }

  function setHomeError(msg) {
    const el = $('home-error');
    if (!msg) {
      el.classList.add('hidden');
      el.textContent = '';
    } else {
      el.classList.remove('hidden');
      el.textContent = msg;
    }
  }

  // Persona 5 ransom-note letter cutout generator (refs: "LOOKING COOL, JOKER!")
  function renderRansomHTML(text) {
    const tones = ['c-white', 'c-black', 'c-white', 'c-yellow', 'c-black', 'c-white'];
    return Array.from(String(text || ''))
      .map((ch, i) => {
        if (ch === ' ') return '<span class="p5-ch c-space"></span>';
        const tone = tones[i % tones.length];
        const rot = ((i * 7) % 13) - 6; // deterministic -6..+6 deg
        const ty = ((i * 3) % 5) - 2;
        return `<span class="p5-ch ${tone}" style="transform:rotate(${rot}deg) translateY(${ty}px)">${escapeHtml(ch)}</span>`;
      })
      .join('');
  }

  function triggerCutIn(kicker, title, sub = '', tone = 'red') {
    const overlay = $('cutin-overlay');
    $('cutin-kicker').textContent = kicker;
    $('cutin-title').innerHTML = renderRansomHTML(title);
    $('cutin-sub').textContent = sub;
    overlay.classList.toggle('tone-dark', tone === 'dark');
    overlay.classList.remove('hidden');

    const band = overlay.querySelector('.cutin-band');
    band.style.animation = 'none';
    void band.offsetHeight;
    band.style.animation = '';

    clearTimeout(cutinTimer);
    cutinTimer = setTimeout(() => {
      overlay.classList.add('hidden');
    }, 1550);
  }

  function saveSession(code, playerId) {
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code, playerId })); } catch (_) {}
  }
  function clearSession() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
  }
  function loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }
  function getSavedName() {
    try { return localStorage.getItem(NAME_KEY) || ''; } catch (_) { return ''; }
  }
  function saveName(name) {
    try { localStorage.setItem(NAME_KEY, name); } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  // ==================== RENDERING ====================
  function renderState(nextState) {
    const prevTurn = lastTurnPlayerId;
    const prevRound = lastRoundNumber;
    state = nextState;
    if (state.phase !== 'playing') $('modal-players').classList.add('hidden');
    if (state.serverNow) {
      serverClockOffset = state.serverNow - Date.now();
    }
    lastTurnPlayerId = state.turnPlayerId;
    updateTurnTimerUI();

    if (state.phase === 'lobby') {
      clearResultTimers();
      lastRevealedRound = 0;
      showScreen('lobby');
      renderLobby();
    } else if (state.phase === 'playing') {
      clearResultTimers();
      if (state.roundNumber !== prevRound) {
        lastRoundNumber = state.roundNumber;
        shouldDealAnimate = true;
      }
      lastPlacedCardId =
        state.lastAction && state.lastAction.card ? state.lastAction.card.id : null;
      showScreen('game');
      renderGame();
      shouldDealAnimate = false;

      if (state.turnPlayerId === state.myPlayerId && prevTurn !== state.myPlayerId) {
        window.soundFX.playTurn();
      }
    } else if (state.phase === 'finished') {
      showScreen('result');
      renderResult();
    }
  }

  function renderLobby() {
    const isHost = state.myPlayerId === state.hostId;
    $('lobby-code').textContent = state.code;
    $('lobby-player-count').textContent = `${state.players.length} / 6`;

    $('settings-lock-badge').classList.toggle('hidden', isHost);
    $('btn-add-bot').classList.toggle('hidden', !isHost || state.players.length >= 6);
    $('btn-start-game').classList.toggle('hidden', !isHost);
    $('btn-start-game').disabled = state.players.length < 2;
    $('lobby-wait-note').classList.toggle('hidden', isHost);

    document.querySelectorAll('#setting-timeout .seg-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.value) === Number(state.settings.turnTimeout || 0));
      btn.disabled = !isHost;
    });

    const grid = $('lobby-players-grid');
    grid.innerHTML = '';

    for (let i = 0; i < 6; i++) {
      const p = state.players[i];
      if (!p) {
        const empty = document.createElement('div');
        empty.className = 'player-slot-card is-empty';
        empty.textContent = 'KURSI KOSONG';
        grid.appendChild(empty);
        continue;
      }

      const card = document.createElement('div');
      card.className = 'player-slot-card' + (p.id === state.myPlayerId ? ' is-me' : '');
      const av = AVATAR_STYLES[p.avatarIndex % AVATAR_STYLES.length];
      const initial = (p.name || '?').slice(0, 1).toUpperCase();
      const badges = [];
      if (p.isHost) badges.push('<span class="mini-tag tag-host">HOST</span>');
      if (p.id === state.myPlayerId) badges.push('<span class="mini-tag tag-you">KAMU</span>');
      if (p.isBot) badges.push('<span class="mini-tag tag-bot">AI BOT</span>');
      if (!p.connected && !p.isBot) badges.push('<span class="mini-tag tag-off">OFFLINE</span>');

      card.innerHTML = `
        <div class="avatar-badge" style="background:${av.bg};color:${av.fg}">${escapeHtml(initial)}</div>
        <div class="slot-info">
          <div class="slot-name">${escapeHtml(p.name)}</div>
          <div class="slot-badges">${badges.join('')}</div>
        </div>
      `;

      if (isHost && p.id !== state.myPlayerId) {
        const kickBtn = document.createElement('button');
        kickBtn.className = 'kick-btn';
        kickBtn.title = 'Keluarkan';
        kickBtn.textContent = '✕';
        kickBtn.addEventListener('click', () => {
          socket.emit('room:kick', { targetId: p.id });
        });
        card.appendChild(kickBtn);
      }
      grid.appendChild(card);
    }
  }

  // Popup berisi kartu, fold, dan curang (yang ketahuan) semua pemain
  function renderPlayersModal() {
    if ($('modal-players').classList.contains('hidden') || !state) return;
    const stat = (label, value, tone = '') =>
      `<span class="pd-stat ${value ? tone : ''}"><b>${value}</b><small>${label}</small></span>`;
    $('players-detail').innerHTML = state.players
      .map((p) => {
        const av = AVATAR_STYLES[p.avatarIndex % AVATAR_STYLES.length];
        const isTurn = p.id === state.turnPlayerId;
        const tag = [p.id === state.myPlayerId ? 'KAMU' : '', isTurn ? 'GILIRAN' : ''].filter(Boolean).join(' • ');
        return `
          <div class="pd-row ${isTurn ? 'is-turn' : ''} ${p.caughtCount ? 'has-cheat' : ''}">
            <div class="plate-avatar pd-avatar" style="background:${av.bg};color:${av.fg}">${escapeHtml((p.name || '?').slice(0, 1))}</div>
            <div class="pd-name">${escapeHtml(p.name)}${p.isBot ? ' ★' : ''}<small>${tag}</small></div>
            ${stat('KARTU', p.cardCount)}
            ${stat('FOLD', p.foldedCount, 'is-fold')}
            ${p.caughtCount ? stat('CURANG', p.caughtCount, 'is-cheat') : ''}
          </div>`;
      })
      .join('');
  }

  function renderGame() {
    $('game-room-code').textContent = `ROOM ${state.code}`;
    const aceBadge = $('ace-value-badge');
    if (state.aceCloseSide === 'high') {
      aceBadge.textContent = 'A = 15 (K)';
      aceBadge.classList.add('ace-value-high');
    } else if (state.aceCloseSide === 'low') {
      aceBadge.textContent = 'A = 1 (2)';
      aceBadge.classList.remove('ace-value-high');
    } else {
      aceBadge.textContent = 'A = 1/15/20';
      aceBadge.classList.remove('ace-value-high');
    }
    $('game-round-badge').textContent = `ROUND ${state.roundNumber}`;

    // Players strip
    const strip = $('players-strip');
    strip.innerHTML = '';
    state.players.forEach((p) => {
      const plate = document.createElement('div');
      const isTurn = p.id === state.turnPlayerId;
      plate.dataset.playerId = p.id;
      plate.className = [
        'player-plate',
        isTurn ? 'is-turn' : '',
      ].filter(Boolean).join(' ');

      const av = AVATAR_STYLES[p.avatarIndex % AVATAR_STYLES.length];
      const initial = (p.name || '?').slice(0, 1).toUpperCase();

      const foldHtml = p.foldedCount > 0
        ? `<span class="fold-badge-pill">FOLD ${p.foldedCount}</span>`
        : '';
      const cheatHtml = p.caughtCount > 0
        ? `<span class="cheat-badge-pill">CURANG ${p.caughtCount}x</span>`
        : '';

      plate.innerHTML = `
        <div class="plate-avatar" style="background:${av.bg};color:${av.fg}">${escapeHtml(initial)}</div>
        <div>
          <div class="plate-name">${escapeHtml(p.name)}${p.isBot ? ' ★' : ''}</div>
          <div class="plate-stats">
            <span class="card-count-pill">${p.cardCount} CARD</span>
            ${foldHtml}
            ${cheatHtml}
          </div>
        </div>
      `;
      strip.appendChild(plate);
    });

    renderPlayersModal();

    // Turn indicator
    const isMyTurn = state.turnPlayerId === state.myPlayerId;
    const turnPlayer = state.players.find((p) => p.id === state.turnPlayerId);
    const turnInd = $('turn-indicator');
    turnInd.classList.toggle('my-turn', isMyTurn);
    $('turn-text').textContent = isMyTurn
      ? state.mustFold
        ? 'PILIH KARTU FOLD!'
        : '⚡ GILIRAN KAMU!'
      : `GILIRAN ${turnPlayer ? turnPlayer.name : '...'}`;
    $('last-action-ticker').textContent = state.lastAction ? state.lastAction.text : '—';

    // Stacked Board Mat (with Ace close lock!)
    const boardMat = $('board-mat');
    boardMat.innerHTML = '';
    const playableSet = new Set(state.playableIds || []);
    const foldableSet = new Set(state.foldableIds || []);
    const mustFold = Boolean(state.mustFold);
    const myPlayableById = new Map();
    if (isMyTurn) {
      state.myHand.forEach((c) => {
        if (playableSet.has(c.id)) myPlayableById.set(c.id, c);
      });
    }

    SUITS.forEach((suit) => {
      const lane = state.board[suit];
      const row = document.createElement('div');
      row.className = `suit-lane lane-${suit}` + (lane.closed ? ' is-closed' : '');
      row.dataset.suit = suit;

      const badge = document.createElement('div');
      badge.className = 'lane-badge';
      badge.textContent = lane.closed ? '✕' : SUIT_SYMBOL[suit];
      row.appendChild(badge);

      const track = document.createElement('div');
      track.className = 'lane-stack-track';

      if (lane.cards.length === 0) {
        const sevenId = `7${suit}`;
        const dz = document.createElement('div');
        dz.className = 'drop-zone-slot drop-zone-empty';
        dz.dataset.cardId = sevenId;
        const canOpen = state.firstMovePending ? sevenId === '7S' : true;
        if (canOpen && isMyTurn && myPlayableById.has(sevenId)) {
          dz.classList.add('is-open-target');
        }
        dz.textContent = `7${SUIT_SYMBOL[suit]}`;
        track.appendChild(dz);
      } else {
        // Left low drop zone (only if lane NOT closed)
        if (!lane.closed && lane.low > 2) {
          const lowId = `${lane.low - 1}${suit}`;
          const dzLow = document.createElement('div');
          dzLow.className = 'drop-zone-slot drop-low';
          dzLow.dataset.cardId = lowId;
          if (!state.firstMovePending && isMyTurn && myPlayableById.has(lowId)) {
            dzLow.classList.add('is-open-target');
          }
          dzLow.textContent = RANK_LABEL[lane.low - 1];
          track.appendChild(dzLow);
        } else if (!lane.closed && lane.low === 2 && (state.aceCloseSide === null || state.aceCloseSide === 'low')) {
          const aceId = `1${suit}`;
          const dzAceLow = document.createElement('div');
          dzAceLow.className = 'drop-zone-slot drop-low';
          dzAceLow.dataset.cardId = aceId;
          if (isMyTurn && myPlayableById.has(aceId)) {
            dzAceLow.classList.add('is-open-target');
          }
          dzAceLow.textContent = 'A=1';
          track.appendChild(dzAceLow);
        }

        // Overlapping stack of played cards
        lane.cards.forEach((c, idx) => {
          const el = document.createElement('div');
          el.className = 'stack-card' + (c.rank === 7 ? ' is-seven' : '');
          el.dataset.cardId = c.id;
          el.style.zIndex = String(c.rank === 7 ? 20 : 5 + idx);
          if (c.id === lastPlacedCardId) el.classList.add('just-landed');
          el.innerHTML = createComicCardSVG(c.suit, c.rank, true);
          track.appendChild(el);
        });

        // Right high drop zone (only if lane NOT closed)
        if (!lane.closed && lane.high < 13) {
          const highId = `${lane.high + 1}${suit}`;
          const dzHigh = document.createElement('div');
          dzHigh.className = 'drop-zone-slot drop-high';
          dzHigh.dataset.cardId = highId;
          if (!state.firstMovePending && isMyTurn && myPlayableById.has(highId)) {
            dzHigh.classList.add('is-open-target');
          }
          dzHigh.textContent = RANK_LABEL[lane.high + 1];
          track.appendChild(dzHigh);
        } else if (!lane.closed && lane.high === 13 && (state.aceCloseSide === null || state.aceCloseSide === 'high')) {
          const aceId = `1${suit}`;
          const dzAceHigh = document.createElement('div');
          dzAceHigh.className = 'drop-zone-slot drop-high';
          dzAceHigh.dataset.cardId = aceId;
          if (isMyTurn && myPlayableById.has(aceId)) {
            dzAceHigh.classList.add('is-open-target');
          }
          dzAceHigh.textContent = 'A=15';
          track.appendChild(dzAceHigh);
        }

        if (lane.closed) {
          const stamp = document.createElement('div');
          stamp.className = 'lane-closed-stamp';
          stamp.textContent = lane.closedAt === 'K' ? 'CLOSED K (A=15)' : 'CLOSED 2 (A=1)';
          track.appendChild(stamp);
        }
      }

      row.appendChild(track);
      boardMat.appendChild(row);
    });

    // Hand meta
    $('my-hand-count').textContent = String(state.myHand.length);
    const foldBtn = $('btn-my-folds');
    $('my-fold-count').textContent = `${state.myFolded ? state.myFolded.length : 0} KARTU`;
    foldBtn.classList.toggle('is-fold-mode', isMyTurn && mustFold);

    const cheatSet = new Set(state.cheatIds || []);

    const hint = $('hand-hint');
    if (state.myHand.length === 0) {
      hint.textContent = 'Kartu habis — menunggu akhir ronde...';
    } else if (isMyTurn) {
      if (state.firstMovePending) {
        hint.textContent = 'Buka meja dengan 7♠!';
      } else if (mustFold) {
        const isMobile = window.innerWidth <= 900;
        hint.textContent = isMobile
          ? 'Buntu! Drag kartu ke kanan, atau tap FOLD.'
          : 'Buntu! Drag kartu merah ke kanan layar!';
      } else {
        hint.textContent = `${playableSet.size} kartu siap dimainkan!`;
      }
    } else {
      hint.textContent = '';
    }

    // ==================== CURVED FAN HAND ====================
    const handEl = $('my-hand-cards');
    const handViewport = handEl.parentElement;
    handEl.innerHTML = '';

    if (state.myHand.length === 0) {
      if (handViewport) handViewport.classList.remove('is-two-tier');
      const empty = document.createElement('div');
      empty.className = 'hand-empty-msg';
      empty.textContent = '★ KARTU HABIS ★';
      handEl.appendChild(empty);
      renderHandPicker();
      renderMyFoldsModal();
      return;
    }

    const total = state.myHand.length;
    const viewportW = Math.max(280, (handViewport && handViewport.clientWidth) || window.innerWidth - 20);
    const isMobile = window.innerWidth <= 900;
    const canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
    const useTwoTier = isMobile && total > 9;
    if (handViewport) handViewport.classList.toggle('is-two-tier', useTwoTier);

    const rows = useTwoTier
      ? [
          { cards: state.myHand.slice(0, Math.ceil(total / 2)), isBack: true },
          { cards: state.myHand.slice(Math.ceil(total / 2)), isBack: false },
        ]
      : [{ cards: state.myHand, isBack: false }];

    const cardW = isMobile ? 56 : 72;
    const safeEdge = isMobile ? cardW + 22 : 140;
    let globalIdx = 0;

    activeDrag?.cancel(); // kartu akan dibuat ulang, batalkan drag yang berjalan
    rows.forEach((rowDef) => {
      const rowTotal = rowDef.cards.length;
      const maxSpread = Math.max(
        0,
        Math.min(viewportW - safeEdge, isMobile ? rowTotal * 32 : rowTotal * 52, 920)
      );
      const stepX = rowTotal > 1 ? maxSpread / (rowTotal - 1) : 0;
      const maxAngle = rowTotal > 1 ? Math.min(isMobile ? 12 : 24, rowTotal * (isMobile ? 1.5 : 2)) : 0;
      const archHeight = rowTotal > 1 ? Math.min(isMobile ? 10 : 28, rowTotal * (isMobile ? 1.2 : 1.9)) : 0;
      const rowButtons = [];

      rowDef.cards.forEach((card, idx) => {
        const myGlobal = globalIdx++;
        const t = rowTotal > 1 ? (idx / (rowTotal - 1)) * 2 - 1 : 0;
        const tx = rowTotal > 1 ? (idx - (rowTotal - 1) / 2) * stepX : 0;
        const rot = t * maxAngle;
        const ty = t * t * archHeight;

        const btn = document.createElement('button');
        btn.type = 'button';
        const canPlay = isMyTurn && !mustFold && playableSet.has(card.id);
        const canFold = isMyTurn && mustFold && foldableSet.has(card.id);
        const isProtected = isMyTurn && mustFold && (card.rank === 6 || card.rank === 7 || card.rank === 8);
        const isOpening = state.firstMovePending && card.id === '7S' && isMyTurn;

        btn.className = [
          'fan-slot',
          rowDef.isBack ? 'is-back-row' : '',
          canPlay ? 'is-playable' : '',
          canFold ? 'is-foldable' : '',
          isProtected ? 'is-protected' : '',
          isOpening ? 'is-opening' : '',
          shouldDealAnimate ? 'is-dealing' : '',
        ].filter(Boolean).join(' ');

        btn.style.setProperty('--tx', `${tx.toFixed(1)}px`);
        btn.style.setProperty('--ty', `${ty.toFixed(1)}px`);
        btn.style.setProperty('--rot', `${rot.toFixed(2)}deg`);
        btn.style.setProperty('--z', String((rowDef.isBack ? 10 : 30) + idx));
        btn.style.setProperty('--deal-delay', `${myGlobal * 24}ms`);
        btn.setAttribute('aria-label', `${card.label} ${SUIT_SYMBOL[card.suit]}`);
        btn.innerHTML = createComicCardSVG(card.suit, card.rank);
        // Semua kartu boleh di-drag; yang menentukan bisa ditaruh atau tidak tetap aturan main
        btn.setAttribute('aria-disabled', String(!(canPlay || canFold)));

        if (canHover) {
          btn.addEventListener('mouseenter', () => {
            btn.classList.add('is-hovered');
            rowButtons.forEach((other, j) => {
              other.classList.remove('push-left', 'push-right');
              if (j < idx && j >= idx - 3) other.classList.add('push-left');
              if (j > idx && j <= idx + 3) other.classList.add('push-right');
            });
          });
          btn.addEventListener('mouseleave', () => {
            btn.classList.remove('is-hovered');
            rowButtons.forEach((other) => other.classList.remove('push-left', 'push-right'));
          });
        }

        if (canPlay || canFold) {
          attachCardInteraction(btn, card, canFold, canPlay && cheatSet.has(card.id));
        } else {
          attachIdleDrag(btn, card, cheatSet.has(card.id));
        }

        rowButtons.push(btn);
        handEl.appendChild(btn);
      });
    });

    renderHandPicker();
    renderFoldPickerModal();
    renderMyFoldsModal();
  }

  let resultRevealTimers = [];
  let lastRevealedRound = 0;

  function clearResultTimers() {
    resultRevealTimers.forEach((t) => clearTimeout(t));
    resultRevealTimers = [];
    const spotlight = $('reveal-spotlight');
    if (spotlight) spotlight.classList.add('hidden');
  }

  function renderResult() {
    const isHost = state.myPlayerId === state.hostId;
    const myRes = state.results.find((r) => r.id === state.myPlayerId);
    const iLost = myRes && myRes.isLoser;

    // Show actions cleanly once reveal completes (or immediately if already revealed)
    const alreadyRevealed = lastRevealedRound === state.roundNumber;
    $('btn-rematch').classList.toggle('hidden', !isHost);
    $('btn-back-lobby').classList.toggle('hidden', !isHost);
    $('result-wait-note').classList.toggle('hidden', isHost);

    if (alreadyRevealed) {
      return;
    }

    lastRevealedRound = state.roundNumber;
    clearResultTimers();

    $('result-round').textContent = String(state.roundNumber).padStart(2, '0');
    $('result-title').textContent = 'HITUNG...';
    $('result-title').dataset.state = 'count';
    $('result-subtitle').textContent = `RONDE ${state.roundNumber} • MENGHITUNG KARTU FOLD (A = ${state.aceValue || 1})`;

    const list = $('result-ranking');
    list.innerHTML = '';

    // Hide host buttons briefly during counting for suspense
    if (isHost) {
      $('btn-rematch').disabled = true;
      $('btn-back-lobby').disabled = true;
    }

    // Build rows in hidden-card state starting at 0 POIN
    const seat = (id) => state.players.findIndex((p) => p.id === id);
    const seated = [...state.results].sort((x, y) => seat(x.id) - seat(y.id));
    const rowRefs = seated.map((r) => {
      const row = document.createElement('div');
      row.className = 'rank-row rank-row-wrap is-safe';
      const av = AVATAR_STYLES[r.avatarIndex % AVATAR_STYLES.length];
      const folds = r.foldedCards || [];

      const chipsHtml = folds.length > 0
        ? folds
            .map((c, idx) => {
              const red = c.suit === 'H' || c.suit === 'D';
              const aceHigh = c.rank === 1 && Number(state.aceValue) === 15;
              return `<span class="mini-fold-chip is-hidden-card ${red ? 'is-red' : ''} ${aceHigh ? 'is-ace-high' : ''}" data-chip-idx="${idx}">${c.label}${SUIT_SYMBOL[c.suit]} (+${c.points})</span>`;
            })
            .join('')
        : '<span class="mini-fold-chip is-revealed-card">0 FOLD!</span>';

      row.innerHTML = `
        <div class="rank-main-line">
          <div class="rank-num">•</div>
          <div class="plate-avatar" style="background:${av.bg};color:${av.fg}">${escapeHtml(r.name.slice(0, 1).toUpperCase())}</div>
          <div class="rank-name">${escapeHtml(r.name)}${r.id === state.myPlayerId ? ' (KAMU)' : ''}<span class="loser-slot"></span></div>
          <div class="rank-total-num">0 POIN</div>
        </div>
        <div class="revealed-folds">${chipsHtml}</div>
        ${window.cheatFX.resultLine(r)}
      `;
      list.appendChild(row);
      return { r, row, numEl: row.querySelector('.rank-total-num'), iconEl: row.querySelector('.rank-num'), loserSlot: row.querySelector('.loser-slot'), chips: Array.from(row.querySelectorAll('[data-chip-idx]')) };
    });

    // Semua pemain dihitung serentak: tiap langkah membuka 1 kartu fold dari masing-masing pemain
    const spotlight = $('reveal-spotlight');
    if (spotlight) spotlight.classList.add('hidden');

    const running = rowRefs.map(() => 0);
    const steps = Math.max(0, ...rowRefs.map(({ r }) => (r.foldedCards || []).length));
    let delay = 900;
    resultRevealTimers.push(
      setTimeout(() => rowRefs.forEach(({ row }) => row.classList.add('is-counting')), 300)
    );

    for (let step = 0; step < steps; step++) {
      // Makin mendekati akhir makin lambat, supaya tegang
      delay += step >= steps - 2 ? 1400 : 850;
      resultRevealTimers.push(
        setTimeout(() => {
          rowRefs.forEach(({ r, numEl, chips }, i) => {
            const card = (r.foldedCards || [])[step];
            if (!card) return;
            running[i] += card.points;
            if (chips[step]) {
              chips[step].classList.remove('is-hidden-card');
              chips[step].classList.add('is-revealed-card');
            }
            numEl.textContent = `${running[i]} POIN`;
            numEl.classList.add('bump');
            setTimeout(() => numEl.classList.remove('bump'), 200);
          });
          window.soundFX.playCard();
        }, delay)
      );
    }

    // Bongkar kecurangan: baru di sini pengali dijatuhkan
    if (rowRefs.some(({ r }) => r.cheats.length)) {
      delay += 1100;
      resultRevealTimers.push(
        setTimeout(() => {
          rowRefs.forEach(({ r, row, numEl }) => {
            if (!r.cheats.length) return;
            row.querySelector('.cheat-line').classList.add('is-show');
            if (r.caughtCount) window.cheatFX.countUp(numEl, r.basePoints, r.totalPoints);
          });
          window.soundFX.playBlock();
        }, delay)
      );
      delay += 900;
    }

    delay += 1300;
    resultRevealTimers.push(
      setTimeout(() => rowRefs.forEach(({ row }) => row.classList.remove('is-counting')), delay)
    );

    // Final dramatic loser reveal!
    resultRevealTimers.push(
      setTimeout(() => {
        if (spotlight) spotlight.classList.add('hidden');
        rowRefs.forEach(({ r, row, iconEl, loserSlot }) => {
          if (r.isLoser) {
            row.classList.remove('is-safe');
            row.classList.add('is-loser', 'is-loser-reveal');
            iconEl.textContent = '✕';
            loserSlot.innerHTML = '<span class="loser-stamp-pill">KALAH!</span>';
          } else {
            iconEl.textContent = '★';
          }
        });

        $('result-title').textContent = iLost ? 'KALAH!' : 'AMAN!';
        $('result-title').dataset.state = iLost ? 'lose' : 'win';
        $('result-subtitle').textContent = `RONDE ${state.roundNumber} • POIN FOLD TERBANYAK KALAH (A = ${state.aceValue || 1})`;

        if (iLost) {
          window.soundFX.playEliminated();
          triggerCutIn('POIN TERBANYAK', 'KALAH!', 'COBA LAGI RONDE BERIKUTNYA', 'red');
        } else {
          window.soundFX.playVictory();
          spawnComicBurst(window.innerWidth / 2, window.innerHeight / 2, 26, ['#ffe100', '#d90416', '#ffffff']);
        }

        if (isHost) {
          $('btn-rematch').disabled = false;
          $('btn-back-lobby').disabled = false;
        }
      }, delay + 180)
    );
  }

  // Re-layout fan smoothly on window resize
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state && state.phase === 'playing') renderGame();
    }, 100);
  });

  // ==================== SOCKET EVENTS ====================
  socket.on('room:state', (nextState) => {
    renderState(nextState);
  });

  socket.on('game:fx', (fx) => {
    if (!fx) return;
    if (fx.type === 'start') {
      window.soundFX.playSeven();
      triggerCutIn('7NAN', fx.text || 'START!', '7♠ MEMBUKA MEJA', 'red');
      spawnComicBurst(window.innerWidth / 2, window.innerHeight / 2, 16);
    } else if (fx.type === 'seven') {
      window.soundFX.playSeven();
      triggerCutIn(fx.playerName || 'PLAYER', fx.displayCard || 'SEVEN!', 'JALUR TERBUKA', 'dark');
      setTimeout(() => burstOnCardSlot(lastPlacedCardId, 'red', 'SEVEN!'), 70);
    } else if (fx.type === 'close') {
      window.soundFX.playEliminated();
      const sub = fx.closedAt === 'K' ? 'JALUR DITUTUP! A = 15' : 'JALUR DITUTUP! A = 1';
      triggerCutIn(fx.playerName || 'PLAYER', 'CLOSED!', sub, 'red');
      setTimeout(() => burstOnCardSlot(lastPlacedCardId, 'red', 'CLOSED!'), 70);
    } else if (fx.type === 'play') {
      window.soundFX.playCard();
      setTimeout(() => burstOnCardSlot(lastPlacedCardId, 'yellow'), 50);
    } else if (fx.type === 'cheat') {
      // Si pencurang sudah punya animasinya sendiri
      if (fx.playerId !== (state && state.myPlayerId)) {
        window.soundFX.playEliminated();
        launchFoldAnimation(null, fx.playerId);
        triggerCutIn(fx.playerName || 'PLAYER', 'CURANG!', `KETAHUAN ${fx.count}x DI RONDE INI`, 'red');
      }
    } else if (fx.type === 'fold') {
      window.soundFX.playPass(1, 0.55);
      if (fx.playerId && fx.playerId !== (state && state.myPlayerId)) {
        launchFoldAnimation(null, fx.playerId);
      }
      const sub = fx.isTimeout ? 'WAKTU HABIS — AUTO FOLD' : 'KARTU TERTUTUP';
      triggerCutIn(fx.playerName || 'PLAYER', 'FOLD!', sub, 'dark');
    }
    if (fx.finished) {
      window.soundFX.playVictory();
      spawnComicBurst(window.innerWidth / 2, window.innerHeight / 2, 24, ['#ffe100', '#d90416', '#ffffff']);
    }
  });

  socket.on('room:kicked', ({ reason }) => {
    clearSession();
    state = null;
    showScreen('home');
    showToast(reason || 'Kamu dikeluarkan dari room.', true);
  });

  // ==================== UI WIRING ====================
  const inputName = $('input-name');
  const inputCode = $('input-room-code');
  inputName.value = getSavedName();

  const urlParams = new URLSearchParams(window.location.search);
  const inviteCode = urlParams.get('room');
  if (inviteCode) {
    inputCode.value = inviteCode.toUpperCase().slice(0, 5);
  }

  function handleCreateRoom() {
    const name = inputName.value.trim();
    if (!name) {
      setHomeError('Masukkan nickname terlebih dahulu.');
      inputName.focus();
      return;
    }
    setHomeError('');
    saveName(name);
    socket.emit('room:create', { name }, (res) => {
      if (!res || res.error) {
        setHomeError((res && res.error) || 'Gagal membuat room.');
        return;
      }
      saveSession(res.code, res.playerId);
      renderState(res.state);
      showToast(`Room ${res.code} dibuat!`);
    });
  }

  function handleJoinRoom() {
    const name = inputName.value.trim();
    const code = inputCode.value.trim().toUpperCase();
    if (!name) {
      setHomeError('Masukkan nickname terlebih dahulu.');
      inputName.focus();
      return;
    }
    if (code.length < 4) {
      setHomeError('Masukkan kode room 5 huruf.');
      inputCode.focus();
      return;
    }
    setHomeError('');
    saveName(name);
    socket.emit('room:join', { code, name }, (res) => {
      if (!res || res.error) {
        setHomeError((res && res.error) || 'Gagal masuk room.');
        return;
      }
      saveSession(res.code, res.playerId);
      renderState(res.state);
      showToast(`Berhasil masuk room ${res.code}!`);
    });
  }

  $('btn-create-room').addEventListener('click', handleCreateRoom);
  $('btn-join-room').addEventListener('click', handleJoinRoom);
  inputCode.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleJoinRoom();
  });
  inputName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if (inputCode.value.trim().length >= 4) handleJoinRoom();
      else handleCreateRoom();
    }
  });

  // Auto reconnect
  const saved = loadSession();
  if (saved && saved.code && saved.playerId) {
    socket.emit('room:reconnect', saved, (res) => {
      if (res && res.ok) {
        renderState(res.state);
        showToast(`Terhubung kembali ke room ${res.code}`);
      } else {
        clearSession();
      }
    });
  }

  $('btn-copy-code').addEventListener('click', async () => {
    if (!state) return;
    try {
      await navigator.clipboard.writeText(state.code);
      showToast(`Kode "${state.code}" disalin!`);
    } catch (_) {
      showToast(`Kode: ${state.code}`);
    }
  });

  $('btn-copy-link').addEventListener('click', async () => {
    if (!state) return;
    const url = `${window.location.origin}/?room=${encodeURIComponent(state.code)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link undangan disalin!');
    } catch (_) {
      showToast(url);
    }
  });

  document.querySelectorAll('#setting-timeout .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state || state.myPlayerId !== state.hostId) return;
      socket.emit('room:settings', { turnTimeout: Number(btn.dataset.value) });
    });
  });

  $('btn-add-bot').addEventListener('click', () => {
    socket.emit('room:addBot', {}, (res) => {
      if (res && res.error) showToast(res.error, true);
    });
  });

  $('btn-start-game').addEventListener('click', () => {
    socket.emit('game:start', {}, (res) => {
      if (res && res.error) showToast(res.error, true);
    });
  });

  function handleLeave() {
    clearResultTimers();
    lastRevealedRound = 0;
    socket.emit('room:leave');
    clearSession();
    state = null;
    lastTurnPlayerId = null;
    lastRoundNumber = 0;
    showScreen('home');
  }
  $('btn-leave-lobby').addEventListener('click', handleLeave);
  $('btn-leave-game').addEventListener('click', handleLeave);

  // Secret folded cards modal OR mobile Fold Picker when it's your turn to fold
  const myFoldsModal = $('modal-my-folds');
  const foldPickerModal = $('modal-fold-picker');
  $('btn-my-folds').addEventListener('click', () => {
    const isMyTurn = state && state.turnPlayerId === state.myPlayerId;
    if (isMyTurn && state.mustFold) {
      openFoldPickerModal();
      return;
    }
    myFoldsModal.classList.remove('hidden');
    renderMyFoldsModal();
  });
  $('btn-close-my-folds').addEventListener('click', () => myFoldsModal.classList.add('hidden'));
  myFoldsModal.addEventListener('click', (e) => {
    if (e.target === myFoldsModal) myFoldsModal.classList.add('hidden');
  });
  if (foldPickerModal) {
    $('btn-close-fold-picker').addEventListener('click', () => foldPickerModal.classList.add('hidden'));
    foldPickerModal.addEventListener('click', (e) => {
      if (e.target === foldPickerModal) foldPickerModal.classList.add('hidden');
    });
  }

  // Ace close choice modal
  const aceModal = $('modal-ace-choice');
  function resolveAceChoice(pos) {
    aceModal.classList.add('hidden');
    if (pendingAceChoice) {
      const { card, sourceEl, rectOverride } = pendingAceChoice;
      pendingAceChoice = null;
      playCardNow(card, sourceEl, rectOverride, pos);
    }
  }
  $('btn-ace-low').addEventListener('click', () => resolveAceChoice('low'));
  $('btn-ace-high').addEventListener('click', () => resolveAceChoice('high'));
  $('btn-close-ace-choice').addEventListener('click', () => {
    aceModal.classList.add('hidden');
    pendingAceChoice = null;
  });

  $('btn-rematch').addEventListener('click', () => {
    socket.emit('game:start', {}, (res) => {
      if (res && res.error) showToast(res.error, true);
    });
  });
  $('btn-back-lobby').addEventListener('click', () => {
    socket.emit('game:toLobby');
  });

  document.querySelectorAll('.sound-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const on = window.soundFX.toggle();
      document.querySelectorAll('.sound-icon').forEach((el) => {
        el.textContent = on ? '🔊' : '🔇';
      });
      document.querySelectorAll('.sound-label').forEach((el) => {
        el.textContent = on ? 'SFX ON' : 'SFX OFF';
      });
    });
  });

  const pickerModal = $('modal-hand-picker');
  const expandBtn = $('btn-expand-hand');
  const closePickerBtn = $('btn-close-picker');
  if (expandBtn && pickerModal) {
    expandBtn.addEventListener('click', () => {
      pickerModal.classList.remove('hidden');
      renderHandPicker();
    });
  }
  if (closePickerBtn && pickerModal) {
    closePickerBtn.addEventListener('click', () => pickerModal.classList.add('hidden'));
  }
  if (pickerModal) {
    pickerModal.addEventListener('click', (e) => {
      if (e.target === pickerModal) pickerModal.classList.add('hidden');
    });
  }

  // Di HP, tap nama pemain untuk membuka detail semua pemain
  const playersModal = $('modal-players');
  $('players-strip').addEventListener('click', (e) => {
    if (!e.target.closest('.player-plate') || !window.matchMedia('(max-width: 900px)').matches) return;
    playersModal.classList.remove('hidden');
    renderPlayersModal();
  });
  $('btn-close-players').addEventListener('click', () => playersModal.classList.add('hidden'));
  playersModal.addEventListener('click', (e) => {
    if (e.target === playersModal) playersModal.classList.add('hidden');
  });

  const rulesModal = $('modal-rules');
  $('btn-open-rules').addEventListener('click', () => rulesModal.classList.remove('hidden'));
  $('btn-game-rules').addEventListener('click', () => rulesModal.classList.remove('hidden'));
  $('btn-close-rules').addEventListener('click', () => rulesModal.classList.add('hidden'));
  rulesModal.addEventListener('click', (e) => {
    if (e.target === rulesModal) rulesModal.classList.add('hidden');
  });

  // Keyboard shortcut Escape closes open modals
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (rulesModal) rulesModal.classList.add('hidden');
      playersModal.classList.add('hidden');
      if (pickerModal) pickerModal.classList.add('hidden');
      if (myFoldsModal) myFoldsModal.classList.add('hidden');
      if (foldPickerModal) foldPickerModal.classList.add('hidden');
      if (aceModal) aceModal.classList.add('hidden');
      pendingAceChoice = null;
    }
  });
})();

// ===== Meja otomatis menyesuaikan tinggi layar (zoom browser / layar pendek) =====
(function () {
  const frame = document.querySelector('#screen-game .board-frame');
  const mat = document.getElementById('board-mat');
  if (!frame || !mat) return;
  // "safe" mencegah bagian atas meja terpotong kalau masih tidak muat (bisa di-scroll)
  frame.style.alignItems = 'safe center';
  frame.style.overflowY = 'auto';

  let queued = false;
  function fit() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      mat.style.zoom = 1;
      mat.style.maxWidth = '';
      const pad = getComputedStyle(frame);
      const space = frame.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
      const need = mat.offsetHeight;
      if (space > 0 && need > space) {
        const z = Math.max(0.45, (space / need) * 0.98);
        mat.style.zoom = z;
        mat.style.maxWidth = `${1360 / z}px`; // lebar jalur tetap seperti semula
      }
    });
  }
  new ResizeObserver(fit).observe(frame);
  new MutationObserver(fit).observe(mat, { childList: true, subtree: true });
  window.addEventListener('resize', fit);
})();

// ===== HP: tanpa scroll halaman, setiap layar diperkecil supaya pas =====
(function () {
  const mobile = window.matchMedia('(max-width: 900px)');
  const screens = document.querySelectorAll('.screen:not(#screen-game)');
  let queued = false;

  function fit() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      // Jangan ubah ukuran saat keyboard HP sedang terbuka
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      screens.forEach((el) => {
        el.style.zoom = el.style.height = '';
        if (!mobile.matches || !el.classList.contains('active')) return;
        const space = window.innerHeight;
        el.style.height = 'auto';
        const need = el.offsetHeight;
        el.style.height = '';
        if (need <= space) return;
        const z = Math.max(0.5, space / need);
        el.style.zoom = z;
        el.style.height = `${space / z}px`;
      });
    });
  }

  const observer = new MutationObserver((list) => {
    // Abaikan perubahan style buatan fungsi ini sendiri
    if (list.some((m) => m.attributeName !== 'style' || !m.target.classList.contains('screen'))) fit();
  });
  screens.forEach((el) => observer.observe(el, { childList: true, subtree: true, attributes: true, characterData: true }));
  window.addEventListener('resize', fit);
  document.addEventListener('focusout', () => setTimeout(fit, 300));
  window.addEventListener('load', fit);
  fit();
})();

// ===== Semua emoji / simbol ikon diganti SVG =====
(function () {
  const PATHS = {
    '★': 'M12 1l3.2 7 7.800.800-5.8 5.3 1.7 7.9L12 18l-6.900 4 1.700-7.9L1 8.8 8.8 8z',
    '▶': 'M6 3l15 9-15 9z',
    '⏸': 'M5 3h5v18H5zM14 3h5v18h-5z',
    '⏮': 'M3 4h3v16H3zM21 4v16L7 12z',
    '⏭': 'M18 4h3v16h-3zM3 4l14 8-14 8z',
    '✕': 'M5 2l7 7 7-7 3 3-7 7 7 7-3 3-7-7-7 7-3-3 7-7-7-7z',
    '↻': 'M12 3a9 9 0 1 0 9 9h-4a5 5 0 1 1-5-5v4l8-6-8-6z',
    '⤢': 'M13 3h8v8l-3-3-4 4-2-2 4-4zM11 21H3v-8l3 3 4-4 2 2-4 4z',
    '⚡': 'M14 1L4 14h6l-2 9 12-14h-7z',
    '→': 'M2 9h11V4l10 8-10 8v-5H2z',
    '♫': 'M8 4l13-3v15a3.500 3.500 0 1 1-3-3.400V7l-7 1.600V19a3.500 3.500 0 1 1-3-3.400z',
    '🔊': 'M2 8h5l7-6v20l-7-6H2zM16 7l2-2q8 7 0 14l-2-2q5-5 0-10z',
    '🔇': 'M2 8h5l7-6v20l-7-6H2zM15 9l2-2 2.500 2.500L22 7l2 2-2.500 2.500L24 14l-2 2-2.500-2.500L17 16l-2-2 2.500-2.500z',
  };
  const PATTERN = new RegExp(`(${Object.keys(PATHS).join('|')})\\uFE0E?\\uFE0F?`, 'u');
  const NS = 'http://www.w3.org/2000/svg';

  function icon(char) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'ui-icon');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', PATHS[char]);
    svg.appendChild(path);
    return svg;
  }

  function convert(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!PATTERN.test(node.data) || !node.parentNode) return;
      if (node.parentNode.closest('script, style, textarea, svg')) return;
      const parts = node.data.split(new RegExp(PATTERN, 'gu'));
      // indeks ganjil = simbol, indeks genap = teks biasa
      node.replaceWith(...parts.map((part, i) => (i % 2 ? icon(part) : part)).filter((p) => p !== ''));
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const texts = [];
      while (walker.nextNode()) texts.push(walker.currentNode);
      texts.forEach(convert);
    }
  }

  convert(document.body);
  new MutationObserver((list) => {
    list.forEach((m) => (m.type === 'characterData' ? convert(m.target) : m.addedNodes.forEach(convert)));
  }).observe(document.body, { childList: true, characterData: true, subtree: true });
})();
