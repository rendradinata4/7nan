(function () {
  const TRACKS = [
    { id: 'game-1', title: 'Wake Up, Get Up, Get Out There', file: 'bgm-game-1.mp3' },
    { id: 'game-2', title: 'Life Will Change', file: 'bgm-game-2.mp3' },
    { id: 'game-3', title: 'Last Surprise', file: 'bgm-game-3.mp3' },
    { id: 'game-4', title: 'Beneath the Mask', file: 'bgm-game-4.mp3' },
    { id: 'game-5', title: 'Take Over', file: 'bgm-game-5.mp3' },
    { id: 'game-6', title: 'Its Going Down Now', file: 'bgm-game-6.mp3' },
    { id: 'game-7', title: 'Color Your Night', file: 'bgm-game-7.mp3' },
    { id: 'game-8', title: 'Full Moon Full Life', file: 'bgm-game-8.mp3' },
  ];
  const MENU_FILE = 'bgm-menu.mp3';
  const DIR = '/assets/audio/';
  const VOLUME = 0.25;

  const socket = window.gameSocket;
  const fx = window.soundFX;
  const audio = new Audio();
  audio.loop = true;

  // Volume BGM milik tiap pemain, disimpan di perangkat masing-masing
  let level = 1; // 0 sampai 1, dikalikan VOLUME
  try {
    const saved = JSON.parse(localStorage.getItem('bgm-volume'));
    if (saved) level = saved.muted ? 0 : saved.level; // bekas tombol mute jadi slider 0
  } catch (_) {}

  // iPhone/iPad mengabaikan audio.volume, jadi di sana volume diatur lewat Web Audio
  const isIOS = /iP(ad|hone|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let ctx = null;
  let gain = null;
  function applyVolume() {
    if (gain) gain.gain.value = VOLUME * level;
    else audio.volume = VOLUME * level;
  }
  function unlockVolume() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!isIOS || !AudioCtx) return;
    if (!ctx) {
      ctx = new AudioCtx();
      gain = ctx.createGain();
      ctx.createMediaElementSource(audio).connect(gain);
      gain.connect(ctx.destination);
      applyVolume();
  // iOS 16.4+: suara game tetap keluar walaupun tombol senyap HP aktif
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  applyVolume();

  let room = null;
  let currentFile = '';

  const style = document.createElement('style');
  style.textContent = `
    .mp { position: fixed; right: 0; top: calc(60px + env(safe-area-inset-top, 0px)); z-index: 110; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; font-family: var(--font-body); }
    .mp[hidden], .mp-panel[hidden] { display: none; }
    .mp button { cursor: pointer; border: 0; font: inherit; color: var(--white); }
    .mp-tab { background: var(--red) !important; padding: 10px 14px 10px 18px; font: 1.1rem var(--font-display) !important; clip-path: var(--clip-badge); }
    .mp-panel { width: min(270px, 84vw); margin-right: 8px; background: var(--black); color: var(--white); padding: 18px 16px; border: 3px solid var(--white); box-shadow: 7px 7px 0 var(--red); transform: rotate(-1deg); }
    .mp-label { display: inline-block; background: var(--yellow); color: var(--black); padding: 2px 10px; font-family: var(--font-comic); letter-spacing: 1px; clip-path: var(--clip-plate); }
    .mp-title { font: 1.7rem var(--font-display); margin: 8px 0 6px; text-transform: uppercase; }
    .mp-bar { height: 6px; background: var(--slate); }
    .mp-fill { height: 100%; width: 0; background: var(--red); }
    .mp-time { display: flex; justify-content: space-between; font-size: 0.75rem; margin: 4px 0 10px; }
    .mp-ctrl { display: flex; justify-content: center; gap: 10px; margin-bottom: 12px; }
    .mp-ctrl button { background: var(--slate); width: 54px; height: 40px; clip-path: var(--clip-plate); }
    .mp-ctrl .mp-play { background: var(--red); width: 68px; }
    .mp-list button { display: block; width: 100%; text-align: left; background: var(--charcoal); padding: 8px 12px; margin-top: 5px; }
    .mp-list button.is-on { background: var(--white); color: var(--black); font-weight: 700; clip-path: var(--clip-panel); }
  `;
  style.textContent += `
    .mp-toast { position: fixed; left: 50%; top: calc(12px + env(safe-area-inset-top, 0px)); transform: translate(-50%, -200%) rotate(-1deg); z-index: 160; max-width: 86vw; background: var(--black); color: var(--white); border: 3px solid var(--white); box-shadow: 6px 6px 0 var(--red); padding: 8px 16px; text-align: center; pointer-events: none; visibility: hidden; transition: transform .35s var(--ease-p5), visibility .35s; }
    .mp-toast.is-show { transform: translate(-50%, 0) rotate(-1deg); visibility: visible; }
    .mp-toast b { display: block; font: 1.3rem var(--font-display); text-transform: uppercase; }
  `;
  style.textContent += `
    .mp-tab[hidden] { display: none; }
    .mp input[type=range] { width: 100%; height: 36px; margin: 10px 0; accent-color: var(--red); touch-action: none; }
    .mp-sfx { margin-top: 8px; }
    .mp-panel[data-name="vol"] { max-height: calc(100vh - 140px); overflow-y: auto; }
    .mp-modes { display: flex; gap: 4px; margin: 8px 0 14px; }
    .mp-modes button { flex: 1; padding: 9px 2px; background: var(--slate); font: 0.95rem var(--font-display) !important; clip-path: var(--clip-plate); }
    .mp-modes button.is-on { background: var(--yellow); color: var(--black) !important; }
    .mp-mute { width: 100%; min-height: 42px; background: var(--red) !important; clip-path: var(--clip-plate); }
    @media (max-width: 900px) { .mp-tab { padding: 8px 10px 8px 14px; } .mp-panel { max-height: 55vh; overflow-y: auto; } }
  `;
  document.head.appendChild(style);

  const toast = document.createElement('div');
  toast.className = 'mp-toast';
  toast.setAttribute('role', 'status');
  toast.innerHTML = '<span class="mp-label">NOW PLAYING</span><b></b>';
  document.body.appendChild(toast);
  let toastTimer = null;
  let lastAnnounced = null;

  const ui = document.createElement('div');
  ui.className = 'mp';
  ui.innerHTML = `
    
    
    <div class="mp-panel" data-name="vol" hidden>
      <span class="mp-label">MODE TAMPILAN</span>
      <div class="mp-modes">
        <button type="button" data-mode="auto">OTOMATIS</button>
        <button type="button" data-mode="0">BIASA</button>
        <button type="button" data-mode="1">RINGAN</button>
      </div>
      <span class="mp-label">VOLUME MUSIK</span>
      <input type="range" class="mp-music" min="0" max="100" aria-label="Volume musik">
      <span class="mp-label">VOLUME EFEK</span>
      <input type="range" class="mp-fx" min="0" max="100" aria-label="Volume efek suara">
    </div>
    <div class="mp-panel" data-name="player" hidden>
      <span class="mp-label">NOW PLAYING</span>
      <div class="mp-title"></div>
      <div class="mp-bar"><div class="mp-fill"></div></div>
      <div class="mp-time"><span class="mp-now">0:00</span><span class="mp-dur">0:00</span></div>
      <div class="mp-ctrl">
        <button data-act="prev" aria-label="Sebelumnya">⏮︎</button>
        <button data-act="toggle" class="mp-play" aria-label="Putar atau jeda">▶︎</button>
        <button data-act="next" aria-label="Berikutnya">⏭︎</button>
      </div>
      <div class="mp-list"></div>
    </div>`;
  document.body.appendChild(ui);
  const q = (sel) => ui.querySelector(sel);

  const sfxBtn = document.createElement('button');
  sfxBtn.className = 'mp-mute mp-sfx';
  q('[data-name="vol"]').appendChild(sfxBtn);

  // Tombol suara lama diganti tombol volume; di layar permainan ditambah pemilih lagu
  const GEAR = '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M10 1h4l.6 3 1.7.7 2.6-1.7 2.8 2.8-1.7 2.6.7 1.7 3 .6v4l-3 .6-.7 1.7 1.7 2.6-2.8 2.8-2.6-1.7-1.7.7-.6 3h-4l-.6-3-1.7-.7-2.6 1.7-2.8-2.8 1.7-2.6-.7-1.7-3-.6v-4l3-.6.7-1.7L2.3 5.8 5.1 3l2.6 1.7L9.4 4zM12 8a4 4 0 100 8 4 4 0 000-8z"/></svg>';
  const volTabs = [];
  let hostTab = null;
  const makeTab = (panel, cls, text, label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.dataset.panel = panel;
    b.textContent = text;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => openPanel(panel));
    return b;
  };
  document.querySelectorAll('.sound-toggle').forEach((old) => {
    const cls = old.className.replace('sound-toggle', '').trim();
    const vol = makeTab('vol', cls, '', 'Setting');
    // Di layar permainan cukup ikon supaya hemat tempat
    vol.innerHTML = old.closest('#screen-game') ? GEAR : `${GEAR} SETTING`;
    old.replaceWith(vol);
    volTabs.push(vol);
    if (vol.closest('#screen-game')) {
      hostTab = makeTab('player', cls, '♫', 'Pilih lagu');
      hostTab.hidden = true;
      vol.before(hostTab);
    }
  });
  function openPanel(name) {
    ui.querySelectorAll('.mp-panel').forEach((p) => {
      p.hidden = p.dataset.name !== name || !p.hidden;
    });
  }
  function closePanels() {
    ui.querySelectorAll('.mp-panel').forEach((p) => { p.hidden = true; });
  }
  // Ketuk di luar panel untuk menutup
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.mp-panel, [data-panel]')) closePanels();
  });

  const slider = q('.mp-music');
  const fxSlider = q('.mp-fx');
  fxSlider.value = Math.round(fx.volume * 100);
  fxSlider.addEventListener('input', () => fx.setVolume(fxSlider.value / 100));
  fxSlider.addEventListener('change', () => fx.playCard()); // contoh suara saat jari dilepas

  function showMode() {
    const now = window.perfMode ? window.perfMode.get() : 'auto';
    ui.querySelectorAll('[data-mode]').forEach((b) => {
      b.classList.toggle('is-on', b.dataset.mode === now);
      b.setAttribute('aria-pressed', b.dataset.mode === now);
    });
  }
  showMode();
  function showVolume() {
    slider.value = Math.round(level * 100);
    sfxBtn.textContent = fx.enabled ? 'SFX: NYALA' : 'SFX: MATI';
  }
  function saveVolume() {
    try { localStorage.setItem('bgm-volume', JSON.stringify({ level })); } catch (_) {}
    applyVolume();
    showVolume();
    sync();
  }
  slider.addEventListener('input', () => {
    level = slider.value / 100;
    saveVolume();
  });
  showVolume();

  TRACKS.forEach((t, i) => {
    const b = document.createElement('button');
    b.dataset.track = t.id;
    b.textContent = `${i + 1}. ${t.title}`;
    q('.mp-list').appendChild(b);
  });

  // Main menu dan lobby memakai BGM menu
  const onHome = () => ['screen-home', 'screen-lobby'].some((id) =>
    document.getElementById(id).classList.contains('active'));
  const currentIndex = () =>
    Math.max(0, TRACKS.findIndex((t) => t.id === (room && room.settings.musicTrack)));

  // Acak tanpa pengulangan: semua lagu diputar dulu sebelum ada yang terulang
  let bag = [];
  let requestedFor = null;
  const history = [];
  const isHost = () => Boolean(!onHome() && room && room.myPlayerId === room.hostId);
  function randomTrack() {
    const now = room && room.settings.musicTrack;
    bag = bag.filter((id) => id !== now);
    if (!bag.length) bag = TRACKS.map((t) => t.id).filter((id) => id !== now);
    return bag.splice(Math.floor(Math.random() * bag.length), 1)[0] || TRACKS[0].id;
  }
  function playTrack(id) {
    if (room.settings.musicTrack) history.push(room.settings.musicTrack);
    socket.emit('room:music', { track: id, paused: false });
  }
  // Hanya pembuat room yang menentukan lagu berikutnya, lalu diikuti semua pemain
  audio.addEventListener('ended', () => {
    if (isHost()) playTrack(randomTrack());
  });

  function sync() {
    const inRoom = !onHome() && room;
    const track = TRACKS[currentIndex()];
    const paused = Boolean(inRoom && room.settings.musicPaused);

    if (!isHost()) {
      if (hostTab) hostTab.hidden = true;
      q('[data-name="player"]').hidden = true;
    }

    // Lagu pertama di room juga dipilih acak
    if (inRoom && !room.settings.musicTrack) {
      audio.pause();
      currentFile = '';
      if (isHost() && requestedFor !== room.code) {
        requestedFor = room.code;
        socket.emit('room:music', { track: randomTrack() });
      }
      return;
    }

    const file = inRoom ? track.file : MENU_FILE;
    if (file !== currentFile) {
      currentFile = file;
      audio.src = DIR + file;
    }
    audio.loop = !inRoom || TRACKS.length < 2;
    // Di room cukup di-mute, supaya lagu tetap berjalan dan bisa berganti sendiri
    // Di iPhone lagunya tetap "diputar" dengan gain 0, supaya SFX tidak ikut senyap
    audio.muted = !gain && level === 0;
    if (paused) audio.pause();
    else if (audio.paused) audio.play().catch(() => {});

    // Beri tahu semua pemain saat lagu room berganti (juga saat baru masuk room)
    if (!inRoom) lastAnnounced = null;
    else if (lastAnnounced !== track.id) {
      lastAnnounced = track.id;
      toast.querySelector('b').textContent = `♫ ${track.title}`;
      toast.classList.add('is-show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('is-show'), 3000);
    }

    if (hostTab) hostTab.hidden = !isHost();
    if (!isHost()) q('[data-name="player"]').hidden = true;
    q('.mp-title').textContent = track.title;
    q('.mp-play').textContent = paused ? '▶︎' : '⏸︎';
    ui.querySelectorAll('.mp-list button').forEach((b) => {
      b.classList.toggle('is-on', b.dataset.track === track.id);
    });
  }

  ui.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.mode) {
      window.perfMode?.set(b.dataset.mode);
      showMode();
      return;
    }
    if (b === sfxBtn) {
      fx.toggle();
      showVolume();
      return;
    }
    if (b.dataset.act === 'next') {
      playTrack(randomTrack());
    } else if (b.dataset.act === 'prev') {
      const last = history.pop();
      if (last) socket.emit('room:music', { track: last, paused: false });
      else audio.currentTime = 0;
    } else if (b.dataset.act === 'toggle') {
      socket.emit('room:music', { paused: !room.settings.musicPaused });
    } else if (b.dataset.track) {
      playTrack(b.dataset.track);
    }
  });

  const time = (s) =>
    Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00';
  ['timeupdate', 'loadedmetadata', 'emptied'].forEach((ev) =>
    audio.addEventListener(ev, () => {
      q('.mp-fill').style.width = `${(audio.currentTime / audio.duration) * 100 || 0}%`;
      q('.mp-now').textContent = time(audio.currentTime);
      q('.mp-dur').textContent = time(audio.duration);
    })
  );

  socket.on('room:state', (state) => {
    room = state;
    sync();
  });
  const screens = new MutationObserver(sync);
  document.querySelectorAll('.screen').forEach((el) => {
    screens.observe(el, { attributes: true, attributeFilter: ['class'] });
  });

  // Browser baru mengizinkan suara setelah ada klik atau tombol ditekan
  document.addEventListener('click', () => { unlockVolume(); sync(); });
  document.addEventListener('keydown', sync);
  sync();
})();