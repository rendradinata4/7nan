// ===== Hukuman tukang kocok =====
(function () {
  const socket = window.gameSocket;
  const fx = window.soundFX;
  let p = null;
  let me = null;

  const style = document.createElement('style');
  style.textContent = `
    .pn { position: fixed; inset: 0; z-index: 130; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 16px; background: rgba(8,8,8,.95); color: var(--white); text-align: center; font-family: var(--font-display); touch-action: none; user-select: none; }
    .pn[hidden] { display: none; }
    .pn h2 { margin: 0; font-size: clamp(1.8rem, 8vw, 3rem); background: var(--red); padding: 6px 30px; clip-path: var(--clip-plate); font-weight: 400; }
    .pn-deck { position: relative; width: 120px; height: 170px; cursor: grab; }
    .pn-deck i { position: absolute; inset: 0; background: var(--red); border: 5px solid var(--white); border-radius: 10px; box-shadow: 3px 4px 0 #000; }
    .pn-deck i:nth-child(1) { transform: rotate(-7deg); } .pn-deck i:nth-child(3) { transform: rotate(5deg); }
    .pn-deck.is-mix i:nth-child(1) { animation: pn-mix .25s; } .pn-deck.is-mix i:nth-child(3) { animation: pn-mix .25s reverse; }
    @keyframes pn-mix { 50% { transform: translateX(-70px) rotate(-18deg); } }
    .pn-bar { width: min(320px, 80vw); height: 16px; border: 3px solid var(--white); }
    .pn-bar div { height: 100%; background: var(--yellow); transition: width .15s; }
    .pn-command { display: grid; justify-items: center; gap: 4px; width: min(430px, 90vw); padding: 12px 18px 14px; background: var(--white); color: var(--black); border: 5px solid var(--red); clip-path: polygon(0 8%, 97% 0, 100% 91%, 3% 100%); }
    .pn-command-label { padding: 2px 12px; background: var(--black); color: var(--yellow); font-size: .9rem; letter-spacing: .16em; }
    .pn-direction { display: block; max-width: 100%; color: var(--red); font-size: clamp(2rem, 10vw, 4rem); line-height: 1.05; overflow-wrap: anywhere; }
    .pn-command-progress { font: 700 .9rem var(--font-body); letter-spacing: .06em; }
    .pn-extra { min-height: 1.2em; margin: -8px 0 0; color: var(--white); font: 700 .82rem var(--font-body); }
    .pn-feedback { position: absolute; top: 12%; left: 50%; z-index: 2; width: max-content; max-width: 90vw; padding: 12px 24px; background: var(--red); color: var(--white); border: 4px solid var(--yellow); font-size: clamp(1.6rem, 7vw, 3rem); line-height: 1.1; text-shadow: 3px 3px 0 var(--black); clip-path: var(--clip-plate); opacity: 0; pointer-events: none; transform: translate(-50%, -24px) rotate(-4deg) scale(.7); }
    .pn-feedback.is-show { animation: pn-feedback-pop .95s var(--ease-p5) both; }
    @keyframes pn-feedback-pop { 0% { opacity: 0; transform: translate(-50%, -24px) rotate(-4deg) scale(.7); } 18%, 72% { opacity: 1; transform: translate(-50%, 0) rotate(-2deg) scale(1); } 100% { opacity: 0; transform: translate(-50%, -12px) rotate(2deg) scale(.92); } }
    .pn button { border: 0; font: 1.4rem var(--font-display); background: var(--yellow); color: var(--black); padding: 12px 34px; clip-path: var(--clip-plate); cursor: pointer; }
    .pn.is-shake { animation: pn-shake .4s; }
    @keyframes pn-shake { 25% { transform: translateX(-12px); } 50% { transform: translateX(12px); } 75% { transform: translateX(-8px); } }
  `;
  document.head.appendChild(style);

  const el = document.createElement('div');
  el.className = 'pn';
  el.hidden = true;
  el.innerHTML = '<div class="pn-feedback" aria-live="assertive"></div><h2></h2><div class="pn-deck"><i></i><i></i><i></i></div><div class="pn-bar"><div></div></div><div class="pn-command"><small class="pn-command-label"></small><strong class="pn-direction"></strong><span class="pn-command-progress"></span></div><small class="pn-extra"></small><button type="button">GANGGU!</button>';
  document.body.appendChild(el);
  const q = (s) => el.querySelector(s);
  const deck = q('.pn-deck');
  const startBtn = document.getElementById('btn-start-punish');
  const mine = () => p && p.loserId === me;
  let fallbackKey = '';
  let fallbackDirections = [];
  let finishRequestKey = '';
  function preparePunishState(next) {
    if (!next) return null;
    const done = Math.max(0, Number(next.done) || 0);
    if (Array.isArray(next.sequence) && next.sequence.length) return { ...next, done };
    const length = Math.max(1, Number(next.need) || 24);
    const key = `${next.round || 0}:${next.loserId}:${length}`;
    if (key !== fallbackKey) {
      fallbackKey = key;
      fallbackDirections = Array.from({ length }, () => Math.random() < 0.5 ? 'left' : 'right');
    }
    return { ...next, done, sequence: fallbackDirections };
  }
  const punishmentDone = () => !!(p && (p.phase === 'done' || (p.version === 2 && p.phase === 'shuffle' && p.done >= (p.sequence || []).length)));
  let feedbackTimer = null;
  let seenPenalties = 0;
  function showWrongDirection() {
    const feedback = q('.pn-feedback');
    feedback.textContent = 'SALAH ARAH! +5 KOCOKAN';
    feedback.classList.remove('is-show');
    void feedback.offsetWidth;
    feedback.classList.add('is-show');
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => feedback.classList.remove('is-show'), 1000);
    navigator.vibrate?.([70, 40, 70]);
  }
  const mix = () => {
    deck.classList.remove('is-mix');
    void deck.offsetWidth;
    deck.classList.add('is-mix');
    fx.playCard(1.2);
  };

  // Geser sesuai panah untuk mengocok.
  let x = 0, dir = 0, held = false;
  deck.addEventListener('pointerdown', (e) => {
    held = true; x = e.clientX; dir = 0;
    deck.setPointerCapture(e.pointerId);
  });
  deck.addEventListener('pointerup', () => { held = false; });
  deck.addEventListener('pointercancel', () => { held = false; });
  deck.addEventListener('pointermove', (e) => {
    if (!held || !mine()) return;
    const dx = e.clientX - x;
    if (Math.abs(dx) < 35) return;
    x = e.clientX;
    if (Math.sign(dx) === dir) return;
    dir = Math.sign(dx);
    socket.emit('punish:act', { step: 'shuffle', direction: dx < 0 ? 'left' : 'right' });
  });
  q('button').addEventListener('click', () => socket.emit('punish:act', { step: 'taunt' }));
  startBtn.addEventListener('click', () => socket.emit('punish:start'));

  let seen = '';
  function draw() {
    // Muncul setelah skor selesai diumumkan dan popup gelar ditutup, supaya tidak membocorkan hasil
    const ready = document.querySelector('#screen-result.active .is-loser-reveal') && !document.querySelector('.rk');
    const canStart = !!(p && p.phase === 'pending' && mine() && ready);
    if (startBtn.hidden === canStart) startBtn.hidden = !canStart;
    if (startBtn.classList.contains('hidden') === canStart) startBtn.classList.toggle('hidden', !canStart);
    const restartBtn = document.getElementById('btn-rematch');
    const locked = !!(p && !punishmentDone());
    // Tulis hanya kalau berubah, supaya halaman tidak dihitung ulang tiap 0,4 detik
    if (restartBtn && restartBtn.disabled !== locked) restartBtn.disabled = locked;
    const lobbyBtn = document.getElementById('btn-back-lobby');
    if (lobbyBtn && lobbyBtn.disabled !== locked) lobbyBtn.disabled = locked;
    const waitNote = document.getElementById('result-wait-note');
    if (waitNote && document.getElementById('btn-rematch')?.classList.contains('hidden') === false) {
      const note = locked ? `Menunggu hukuman ${p.name} selesai...` : 'Menunggu keputusan host...';
      if (waitNote.textContent !== note) waitNote.textContent = note;
    }
    el.hidden = !(p && p.phase !== 'pending' && !punishmentDone() && ready);
    if (el.hidden) return;
    q('button').hidden = mine();
    q('h2').textContent = mine() ? 'KAMU DIHUKUM!' : `${p.name} LAGI NGOCOK`;
    const total = (p.sequence || []).length;
    const completed = p.done;
    q('.pn-bar div').style.width = `${total ? (completed / total) * 100 : 0}%`;
    q('.pn-command-label').textContent = 'ARAH KOCOK BERIKUTNYA';
    q('.pn-direction').textContent = p.sequence[p.done] === 'left' ? 'KIRI' : 'KANAN';
    q('.pn-command-progress').textContent = `KOCOKAN ${p.done + 1} DARI ${total}`;
    if (p.done >= total) {
      q('.pn-direction').textContent = 'SELESAI';
      q('.pn-command-progress').textContent = `KOCOKAN SELESAI (${total})`;
      q('.pn-bar div').style.width = '100%';
    }
    q('.pn-extra').textContent = p.version === 2
      ? (p.penalties ? `TUGAS TAMBAHAN: ${p.penalties} | SALAH ARAH +5 KOCOKAN` : 'IKUTI ARAH | SALAH ARAH +5 KOCOKAN')
      : 'SERVER LAMA: RESTART SERVER UNTUK MEMAKAI PUNISHMENT TERBARU';
    q('button').hidden = mine();
  }

  socket.on('room:state', (s) => { me = s.myPlayerId; });
  socket.on('punish:state', (next) => {
    p = preparePunishState(next);
    if (p && p.version === 2 && p.phase === 'shuffle' && p.done >= p.sequence.length) {
      const finishKey = `${p.round || 0}:${p.loserId}:${p.done}`;
      if (finishRequestKey !== finishKey) {
        finishRequestKey = finishKey;
        socket.emit('punish:finish');
      }
    }
    const key = p ? `${p.done}-${p.penalties}` : '';
    if (p && p.penalties > seenPenalties && mine()) showWrongDirection();
    seenPenalties = p ? p.penalties : 0;
    draw();
    if (!el.hidden && key !== seen) mix();
    seen = key;
  });
  socket.on('punish:taunt', () => {
    el.classList.remove('is-shake');
    void el.offsetWidth;
    el.classList.add('is-shake');
    if (mine()) navigator.vibrate?.(80);
  });
  setInterval(draw, 400);
})();