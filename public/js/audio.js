// Lightweight Web Audio API sound synthesizer — zero external assets required
(function () {
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.volume = 1; // volume efek suara, 0 sampai 1
      try {
        const saved = localStorage.getItem('sfx-volume');
        if (saved !== null) this.volume = Number(saved);
      } catch (_) {}
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          // Semua efek lewat satu keran volume
          this.out = this.ctx.createGain();
          this.out.gain.value = this.volume;
          this.out.connect(this.ctx.destination);
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setVolume(value) {
      this.volume = value;
      if (this.out) this.out.gain.value = value;
      try { localStorage.setItem('sfx-volume', value); } catch (_) {}
    }

    toggle() {
      this.enabled = !this.enabled;
      return this.enabled;
    }

    playCard() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Crisp card snap noise + low thump
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.08);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(this.out);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    playSeven() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Dramatic Persona-style power chord hit
      const freqs = [220, 329.63, 440, 659.25];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.99, now + 0.28);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.connect(gain);
        gain.connect(this.out);
        osc.start(now);
        osc.stop(now + 0.34);
      });
    }

    playPass(rate = 1, volume = 1) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340 * rate, now);
      osc.frequency.exponentialRampToValueAtTime(140 * rate, now + 0.18);
      gain.gain.setValueAtTime(0.14 * volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.out);
      osc.start(now);
      osc.stop(now + 0.22);
    }

    playTurn() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(880, now + 0.06);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.out);
      osc.start(now);
      osc.stop(now + 0.2);
    }

    playVictory() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.09;
        osc.frequency.setValueAtTime(n, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc.connect(gain);
        gain.connect(this.out);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    }

    playEliminated() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.linearRampToValueAtTime(72, now + 0.35);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(gain);
      gain.connect(this.out);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  }

  window.soundFX = new SoundFX();
})();

// ===== SFX dari file + suara klik (lewat Web Audio agar konsisten di HP) =====
// Taruh file di public/assets/audio/. File yang belum ada otomatis memakai suara bawaan.
(function () {
  const fx = window.soundFX;
  const DIR = '/assets/audio/';
  const SFX_VOLUME = 0.7;

  const files = {
    playCard: 'card.wav',
    playSeven: 'seven.mp3',
    playPass: 'pass.mp3',
    playTurn: 'turn.wav',
    playVictory: 'victory.mp3',
    playEliminated: 'eliminated.mp3',
    playClick: 'click.mp3',
    playBlock: 'block.mp3',
  };

  fx.playBlock = (rate = 1) => {
    const ctx = fx.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(150 * rate, now);
    osc.frequency.exponentialRampToValueAtTime(45 * rate, now + 0.25);
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(fx.out);
    osc.start(now);
    osc.stop(now + 0.3);
  };

  // Suara klik bawaan
  fx.playClick = () => {
    const ctx = fx.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(fx.out);
    osc.start(now);
    osc.stop(now + 0.06);
  };

  const ctx = fx.ensureContext();
  Object.entries(files).forEach(([method, file]) => {
    const synth = fx[method].bind(fx);
    let buffer = null;

    if (ctx) {
      fetch(DIR + file)
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject()))
        .then((data) => new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail)))
        .then((decoded) => { buffer = decoded; })
        .catch(() => {}); // file belum ada: pakai suara bawaan
    }

    fx[method] = (rate = 1, volume = 1) => {
      if (!fx.enabled) return;
      // suara bawaan tidak bisa dikecilkan, jadi dilewati kalau diminta pelan
      if (!buffer || !fx.ensureContext()) return synth(rate, volume);
      const source = fx.ctx.createBufferSource();
      const gain = fx.ctx.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      gain.gain.value = SFX_VOLUME * volume;
      source.connect(gain);
      gain.connect(fx.out);
      source.start();
    };
  });

  // Browser baru mengizinkan suara setelah disentuh. Buka kunci di setiap sentuhan,
  // termasuk saat drag, dan bangunkan lagi kalau HP sempat mengunci audio.
  const unlock = () => {
    const c = fx.ensureContext();
    if (c && c.state !== 'running') c.resume().catch(() => {});
  };
  ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'].forEach((type) =>
    document.addEventListener(type, unlock, true)
  );
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) unlock();
  });

  document.addEventListener('click', (e) => {
    if (e.target.closest('button')) fx.playClick();
  }, true);
})();