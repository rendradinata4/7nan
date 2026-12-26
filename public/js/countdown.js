// ===== Countdown giliran yang besar + detikan 5 detik terakhir =====
(function () {
  const socket = window.gameSocket;
  const fx = window.soundFX;
  const DIR = '/assets/audio/';
  const FILES = ['tick.mp3', 'click.mp3']; // dipakai file pertama yang ada

  const style = document.createElement('style');
  style.textContent = `
    #turn-timer-pill { display: none !important; }
    #screen-game .status-ribbon { position: relative; z-index: 5; }
    .cd { position: absolute; left: 50%; top: 58%; transform: translate(-50%, -50%) rotate(-5deg); font: 400 4.2rem/1 var(--font-display); color: var(--white); text-shadow: 3px 3px 0 var(--black), 7px 7px 0 var(--red); pointer-events: none; font-variant-numeric: tabular-nums; }
    .cd[hidden] { display: none; }
    .cd.is-urgent { color: var(--yellow); }
    .cd.is-beat { animation: cd-beat .35s ease-out; }
    @keyframes cd-beat { 0% { scale: 1.35; } 100% { scale: 1; } }
    @media (max-width: 900px) {
      #screen-game .status-ribbon { flex-direction: column; justify-content: center; gap: 2px; }
      .cd { position: static; transform: rotate(-5deg); font-size: 3.2rem; text-shadow: 2px 2px 0 var(--black), 5px 5px 0 var(--red); }
      /* tempatnya tetap disediakan saat tidak ada timer, supaya meja tidak naik turun */
      .cd.is-idle { display: block; visibility: hidden; }
      .cd.is-idle::before { content: "0"; }
    }
  `;
  document.head.appendChild(style);

  const el = document.createElement('div');
  el.className = 'cd';
  el.hidden = true;
  el.setAttribute('role', 'timer');
  document.querySelector('#screen-game .status-ribbon').appendChild(el);

  let buffer = null;
  async function loadTick() {
    const ctx = fx.ensureContext();
    if (!ctx) return;
    for (const file of FILES) {
      try {
        const res = await fetch(DIR + file);
        if (!res.ok) continue;
        buffer = await new Promise(async (ok, fail) => ctx.decodeAudioData(await res.arrayBuffer(), ok, fail));
        return;
      } catch (_) {}
    }
  }
  loadTick();

  const PITCH = 1.3; // nada sama tiap detik, sedikit lebih tinggi dari aslinya
  function tick() {
    const ctx = fx.ensureContext();
    if (!ctx) return;
    const gain = ctx.createGain();
    gain.connect(fx.out || ctx.destination);
    if (buffer) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = PITCH;
      gain.gain.value = 0.9;
      source.connect(gain);
      source.start();
    } else {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 800 * PITCH;
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.connect(gain);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
    }
  }

  let state = null;
  let offset = 0;
  let lastSecs = null;

  function update() {
    const game = document.getElementById('screen-game');
    if (!state || state.phase !== 'playing' || !state.turnDeadline || !game.classList.contains('active')) {
      el.hidden = true;
      el.textContent = '';
      // is-idle: batas waktu aktif tapi giliran ini tanpa timer (misalnya giliran bot)
      el.classList.toggle('is-idle', Boolean(state && state.settings.turnTimeout));
      el.classList.remove('is-urgent', 'is-beat');
      lastSecs = null;
      return;
    }
    const left = Math.max(0, state.turnDeadline - (Date.now() + offset));
    const secs = Math.ceil(left / 1000);
    el.hidden = false;
    el.classList.remove('is-idle');
    if (secs === lastSecs) return;
    lastSecs = secs;
    el.textContent = secs;
    el.classList.toggle('is-urgent', secs <= 5);
    el.classList.remove('is-beat');
    if (secs <= 5 && secs > 0) {
      void el.offsetWidth; // ulangi animasi
      el.classList.add('is-beat');
      tick();
    }
  }

  socket.on('room:state', (s) => {
    state = s;
    offset = s.serverNow - Date.now();
    update();
  });
  setInterval(update, 200);
})();