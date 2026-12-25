// Fitur CURANG: animasi lolos/ketahuan dan pembongkaran di layar hasil
(function () {
  let timers = [];
  const VOLUME = 0.12; // volume suara gacha: 0 = senyap, 1 = normal

  // Animasi pribadi si pencurang: jarum undian dulu, baru cap hasilnya
  function reveal({ caught, count, caughtCount }) {
    document.querySelector('.ct')?.remove();
    timers.forEach(clearTimeout);

    const el = document.createElement('div');
    el.className = 'ct';
    el.setAttribute('role', 'status');
    el.innerHTML = `
      <div class="ct-lines"></div>
      <div class="ct-box">
        <div class="ct-kicker">CURANG KE-${count}</div>
        <div class="ct-roll"><span class="ct-win">LOLOS</span><span class="ct-lose">KETAHUAN</span></div>
        <div class="ct-stamp">${caught ? 'KETAHUAN!' : 'LOLOS!'}</div>
        <div class="ct-info">${caught
          ? `PENGALI POINMU JADI <b>×${caughtCount + 1}</b>`
          : caughtCount ? `AMAN KALI INI. PENGALI TETAP <b>×${caughtCount + 1}</b>` : 'TIDAK ADA YANG TAHU. PENGALI <b>×1</b>'}</div>
      </div>`;
    document.body.appendChild(el);

    // Lampu berpindah makin lambat lalu berhenti di hasil yang sudah ditentukan server
    const roll = el.querySelector('.ct-roll');
    const steps = caught ? 12 : 11; // ganjil berakhir di LOLOS, genap di KETAHUAN
    let time = 0;
    for (let i = 1; i <= steps; i++) {
      time += 60 + i * i * 1.6;
      timers.push(setTimeout(() => {
        roll.dataset.on = i % 2 ? 'win' : 'lose';
        window.soundFX.playClick(1, VOLUME);
      }, time));
    }

    timers.push(setTimeout(() => {
      el.classList.add('is-done', caught ? 'is-caught' : 'is-safe');
      if (caught) window.soundFX.playBlock(1, VOLUME);
      else window.soundFX.playVictory(1, VOLUME);
      navigator.vibrate?.(25); // getar singkat, sama untuk lolos maupun ketahuan
    }, time + 350));
    timers.push(setTimeout(() => el.remove(), time + 2500));
  }

  // Baris tersembunyi di layar hasil, dimunculkan setelah kartu selesai dihitung
  function resultLine(r) {
    if (!r.cheats.length) return '';
    const text = r.caughtCount
      ? `CURANG ${r.cheats.length}x • KETAHUAN ${r.caughtCount}x <b>×${r.multiplier}</b>`
      : `CURANG ${r.cheats.length}x • LOLOS SEMUA`;
    return `<div class="cheat-line ${r.caughtCount ? 'is-caught' : ''}">${text}</div>`;
  }

  // Angka poin naik cepat dari poin asli ke poin setelah dikali
  function countUp(el, from, to) {
    const start = performance.now();
    el.classList.add('bump');
    (function tick(now) {
      const t = Math.min(1, Math.max(0, (now - start) / 800));
      el.textContent = `${Math.round(from + (to - from) * t)} POIN`;
      if (t < 1) requestAnimationFrame(tick);
      else el.classList.remove('bump');
    })(start);
  }

  window.cheatFX = { reveal, resultLine, countUp };
})();