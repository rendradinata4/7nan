// Momen KENA BLOK!, rahasia ronde, gelar, dan klasemen
(function () {
  const socket = window.gameSocket;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  document.head.insertAdjacentHTML('beforeend', `<style>
    .blk{position:fixed;inset:0;z-index:9999;pointer-events:none;overflow:hidden;display:flex;align-items:center;justify-content:center}
    .blk::after{content:'';position:absolute;inset:0;background:#fff;opacity:0;animation:blk-flash .3s ease-out}
    .blk-lines{position:absolute;inset:-25%;background:repeating-conic-gradient(rgba(255,255,255,.16) 0 1.6deg,transparent 1.6deg 8deg);-webkit-mask:radial-gradient(transparent 18%,#000 55%);mask:radial-gradient(transparent 18%,#000 55%);animation:blk-lines 2s cubic-bezier(.16,1,.3,1) both}
    .blk-wrap{position:relative;display:flex;flex-direction:column;align-items:center;width:min(90vw,440px);text-align:center;font-family:var(--font-display);text-transform:uppercase;letter-spacing:.05em;color:var(--white);rotate:-3deg;animation:blk-quake .34s .52s linear}
    .blk b{display:block;width:100%;padding:12px 24px 14px;font-weight:400;font-size:min(9vw,7vh,3.1rem);line-height:1.1;white-space:nowrap;background:var(--red);clip-path:polygon(0 18%,100% 0,95% 70%,98% 92%,3% 100%,5% 55%);text-shadow:3px 3px 0 var(--black);animation:blk-left .32s cubic-bezier(.16,1,.3,1) both}
    .blk b u{display:inline-block;text-decoration:none;animation:blk-letter .28s cubic-bezier(.2,1.5,.4,1) both}
    .blk-victim{width:88%;margin-top:-4px;padding:10px 24px 14px;background:var(--yellow);color:var(--black);clip-path:polygon(6% 8%,100% 0,90% 52%,96% 100%,0 88%,8% 46%);animation:blk-right .36s .3s cubic-bezier(.16,1,.3,1) both}
    .blk-victim small{display:block;font-size:.85rem;letter-spacing:.35em}
    .blk-victim strong{display:block;font-weight:400;font-size:min(10vw,7vh,3.2rem);line-height:1.1;overflow-wrap:anywhere;animation:blk-stamp .32s .5s cubic-bezier(.2,1.4,.4,1) both}
    .blk-info{margin-top:-4px;padding:10px 32px 14px;background:var(--black);font-size:1.1rem;clip-path:polygon(0 0,97% 12%,100% 100%,4% 90%);animation:blk-left .34s .48s cubic-bezier(.16,1,.3,1) both}
    .blk-info em{font-style:normal;color:var(--yellow)}
    .blk .mini-fold-chip{display:inline-block;margin-left:6px;padding:2px 12px;font-size:1.35rem;vertical-align:middle;animation:blk-flip .36s .72s cubic-bezier(.2,1.6,.4,1) both}

    /* Streak: makin tinggi makin besar; di atas 5 memakai desain ke-5 */
    .blk-streak{position:relative;isolation:isolate;display:flex;flex-direction:column;align-items:center;line-height:1;margin-bottom:6px;animation:blk-stamp .4s .12s cubic-bezier(.2,1.7,.4,1) both}
    .blk-streak span{font:400 1em var(--font-block)}
    .blk-streak small{font-size:max(.32em,.8rem);letter-spacing:.25em;margin-top:4px}
    .s4 small,.s5 small{color:var(--white);text-shadow:2px 2px 0 var(--black)}
    .blk-streak::before,.blk-streak::after{content:'';position:absolute;inset:-8%;z-index:-2;background:var(--edge);clip-path:var(--back)}
    .blk-streak::after{inset:0;z-index:-1;background:var(--fill);clip-path:var(--front)}
    .s1{font-size:min(7vw,1.7rem);padding:12px 30px;--fill:var(--white);--edge:var(--red);color:var(--black)}
    .s2{font-size:min(9vw,2.4rem);padding:15px 40px;--fill:var(--yellow);--edge:var(--black);color:var(--black)}
    .s3{font-size:min(11vw,6vh,3.1rem);padding:22px 50px;--fill:var(--red);--edge:var(--white);color:var(--white);text-shadow:4px 4px 0 var(--black)}
    .s4{font-size:min(12vw,6.5vh,3.4rem);padding:28px 56px;--fill:var(--black);--edge:var(--red);color:var(--yellow);text-shadow:4px 4px 0 var(--red)}
    .s5{font-size:min(13vw,7vh,3.7rem);padding:34px 62px;--fill:var(--red);--edge:var(--yellow);color:var(--yellow);text-shadow:4px 4px 0 var(--black)}
    .s3 span,.s4 span{animation:blk-beat .4s .9s ease-in-out infinite alternate}
    .s5 span{animation:blk-rage .16s .9s linear infinite}
    .blk.out{animation:blk-fade .22s ease-in forwards}
    .blk.out b,.blk.out .blk-info{animation:blk-exit-l .22s ease-in forwards}
    .blk.out .blk-victim,.blk.out .blk-streak{animation:blk-exit-r .22s ease-in forwards}
    @keyframes blk-fade{to{opacity:0}}
    @keyframes blk-exit-l{to{translate:-60vw 0;opacity:0}}
    @keyframes blk-exit-r{to{translate:60vw 0;opacity:0}}
    @keyframes blk-flash{0%{opacity:.75}100%{opacity:0}}
    @keyframes blk-left{from{translate:-110vw 0;scale:1.3 .6}}
    @keyframes blk-right{from{translate:110vw 0;scale:1.3 .6}}
    @keyframes blk-letter{from{opacity:0;translate:0 -30px;scale:2;rotate:14deg}}
    @keyframes blk-stamp{from{opacity:0;scale:3;rotate:-12deg}}
    @keyframes blk-flip{from{opacity:0;transform:scaleX(0) scale(1.8)}}
    @keyframes blk-quake{0%,100%{translate:0 0}20%{translate:-10px 6px}45%{translate:8px -5px}70%{translate:-4px 2px}}
    @keyframes blk-lines{0%{transform:scale(1.4) rotate(-8deg);opacity:0}25%{opacity:1}100%{transform:scale(1) rotate(6deg);opacity:.7}}
    @keyframes blk-rage{25%{translate:-3px 2px;rotate:-3deg}75%{translate:3px -2px;rotate:3deg}}
    @keyframes blk-beat{to{scale:1.14}}
    .blk-shake{animation:blk-shake .4s}
    @keyframes blk-shake{20%,60%{translate:-9px 4px}40%,80%{translate:9px -4px}}
    .ico{width:1em;height:1em;fill:currentColor;vertical-align:-.12em}
    .rk{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(8,8,8,.9)}
    .p5-panel.rk-box{display:flex;flex-direction:column;gap:14px;width:min(100%,640px);max-height:100%;padding:24px 20px;background:transparent;text-align:center;font-family:var(--font-display);text-transform:uppercase;letter-spacing:.05em;color:var(--white);animation:rk-in .35s var(--ease-p5)}
    @keyframes rk-in{from{transform:scale(.7) rotate(-5deg);opacity:0}}
    .rk-box .result-title{font-size:clamp(1.7rem,7vw,2.8rem)}
    .rk-body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:6px 10px}
    .rk-body .rank-row{flex:none;flex-wrap:wrap;gap:6px 12px;text-align:left}
    .rk-body .rank-row.rk-hero{background:var(--yellow);color:var(--black);padding:18px 22px}
    .rk-num{font-family:var(--font-block);color:var(--yellow)}
    .rk-hero .rk-num,.is-loser .rk-num{color:inherit}
    .rk-full{flex:1 1 100%}
    .rk-box .mini-fold-chip{display:inline-block;margin-left:4px;font-size:.95rem}
    .rk-tag{border:0;font:inherit;text-transform:uppercase;letter-spacing:inherit;cursor:pointer;background:var(--white);color:var(--black);padding:2px 10px;clip-path:var(--clip-badge)}
    .rk-body>*{animation:rk-slam .35s var(--ease-p5) both}
    @keyframes rk-slam{from{transform:translateX(-60px) scale(1.25);opacity:0}}
    .rk-king{font:400 clamp(1.6rem,8vw,3rem) var(--font-block);color:var(--yellow);text-shadow:4px 4px 0 var(--red)}
    .rk-king .ico{display:block;margin:0 auto 6px;font-size:5rem}
    .rk-king b{font-weight:400;overflow-wrap:anywhere}
    .rk-pop{position:absolute;inset:0;z-index:1;display:flex;align-items:center;justify-content:center;padding:36px;background:rgba(8,8,8,.75)}
    .rk-pop .rk-box{max-width:420px}
    .rk-pop .result-title{font-size:1.5rem}
    .rk-pop p{margin:6px 0;font-size:1.1rem;line-height:1.5}
    .rk-table{width:100%;border-collapse:separate;border-spacing:0 6px;font-variant-numeric:tabular-nums}
    .rk-table th{padding:4px 6px;font-weight:400;font-size:.85rem;color:var(--yellow)}
    .rk-table td{padding:11px 6px;background:#262626}
    .rk-table tr>:nth-child(2){text-align:left;overflow-wrap:anywhere}
    .rk-table td:first-child{clip-path:polygon(8px 0,100% 0,100% 100%,0 100%)}
    .rk-table td:last-child{clip-path:polygon(0 0,100% 0,calc(100% - 8px) 100%,0 100%)}
    .rk-table tbody tr:first-child td{background:var(--yellow);color:var(--black)}
  </style>`);
  const svg = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const ICON = {
    '♥': 'M12 21 3 12C-1 7 6 0 12 7c6-7 13 0 9 5z',
    '♦': 'M12 1l8 11-8 11-8-11z',
    '♠': 'M12 2l9 10c3 5-3 9-8 5l2 6H9l2-6c-5 4-11 0-8-5z',
    '♣': 'M12 2a5 5 0 013 9c8-2 8 10 0 8l-2-2 2 6H9l2-6-2 2c-8 2-8-10 0-8a5 5 0 013-9z',
    burst: 'M12 1l3 6 7-2-3 7 4 5-7 1-2 6-4-5-7 3 2-7-4-5 7-1z',
    crown: 'M3 19L2 6l6 5 4-8 4 8 6-5-1 13z',
  };
  const chips = (cards) => cards.map((c) => `<span class="mini-fold-chip${/[♥♦]/.test(c) ? ' is-red' : ''}" aria-label="${esc(c)}">${esc(c.slice(0, -1))} ${svg(ICON[c.slice(-1)])}</span>`).join('');
  // Sudut bentuk streak terus bergerak seperti pita latar; makin tinggi makin lincah
  const SHAPES = [
    '6 10,100 0,92 90,0 100',
    '10 0,100 14,90 100,48 90,0 96,8 46',
    '0 0,24 17,50 0,76 17,100 3,90 50,100 97,74 83,50 100,26 83,0 100,10 50',
    '50 0,60 19,78 6,79 27,100 30,86 46,97 66,77 70,80 95,60 82,50 100,40 82,20 95,23 70,3 66,14 46,0 30,21 27,22 6,40 19',
    '50 0,58 18,72 2,74 21,93 12,84 33,100 40,86 52,99 70,80 70,87 93,66 80,60 100,50 83,38 98,33 80,13 92,19 70,1 68,14 52,0 38,17 33,8 12,27 21,28 2,42 18',
  ].map((p) => p.split(',').map((q) => q.split(' ').map(Number)));
  function flex(el, tier) {
    const amp = 1 + tier * 0.55;
    const speed = 2.5 + tier;
    const shape = (t) => `polygon(${SHAPES[tier - 1].map(([x, y], i) =>
      `${(x + Math.sin(t * speed + i * 1.9) * amp).toFixed(1)}% ${(y + Math.cos(t * speed * 0.8 + i * 1.3) * amp * 1.4).toFixed(1)}%`).join(',')})`;
    let last = 0;
    const loop = (ms) => {
      if (!el.isConnected) return;
      if (ms - last < 32) return requestAnimationFrame(loop); // cukup 30 fps
      last = ms;
      el.style.setProperty('--front', shape(ms / 1000));
      el.style.setProperty('--back', shape(ms / 1000 - 0.22));
      // Mode ringan: bentuk digambar sekali, tidak dianimasikan
      if (!document.documentElement.classList.contains('lite')) requestAnimationFrame(loop);
    };
    loop(performance.now());
  }

  let timer;
  // Menunggu pita FOLD selesai supaya dua animasi tidak bertumpuk
  socket.on('game:block', (b) => setTimeout(() => showBlock(b), 1450));
  function showBlock(b) {
    document.querySelector('.blk')?.remove();
    clearTimeout(timer);
    const el = document.createElement('div');
    el.className = 'blk';
    el.innerHTML = `<div class="blk-lines"></div><div class="blk-wrap"><div class="blk-streak s${Math.min(b.streak, 5)}"><span>x${b.streak}</span><small>${['BLOK', 'DOUBLE BLOK', 'TRIPLE BLOK', 'BRUTAL', 'DEWA BLOK'][Math.min(b.streak, 5) - 1]}</small></div><div class="blk-plate"><b aria-label="KENA BLOK!">${[...'KENA BLOK!'].map((c, i) => `<u aria-hidden="true" style="animation-delay:${0.1 + i * 0.035}s">${c === ' ' ? '&nbsp;' : c}</u>`).join('')}</b><div class="blk-victim"><small>KORBAN</small><strong>${esc(b.victimName)}</strong></div><div class="blk-info"><em>${esc(b.blockerName)}</em> menahan ${chips(b.cards)}</div></div></div>`;
    document.body.appendChild(el);
    flex(el.querySelector('.blk-streak'), Math.min(b.streak, 5));
    const app = document.getElementById('screen-game');
    app.classList.remove('blk-shake');
    void app.offsetWidth;
    app.classList.add('blk-shake');
    window.soundFX.playBlock(Math.min(1 + (b.streak - 1) * 0.18, 2));
    navigator.vibrate?.(150);
    timer = setTimeout(() => {
      el.classList.add('out');
      timer = setTimeout(() => el.remove(), 220);
    }, 2800 + Math.min(b.streak - 1, 4) * 300); // makin panjang streak, makin lama
  }

  // Rekap ronde: terbuka sendiri setelah hitungan poin selesai
  let report = null;
  let shown = '';
  let timer2;
  const title = document.getElementById('result-title');
  const row = (html, cls = 'is-safe') => `<div class="rank-row ${cls}">${html}</div>`;
  // Adegan berurutan: raja blok, rahasia, gelar, klasemen. Lanjut lewat tombol.
  const INFO = {
    'Apes Total': 'Curang dan ketahuan 2 kali atau lebih.',
    'Licin Banget': 'Curang tanpa pernah ketahuan.',
    'Tukang Curang': 'Paling sering curang di ronde ini.',
    'Raja Blok': 'Paling banyak memblok lawan di ronde ini.',
    'Tembok Berjalan': 'Mencapai streak 3 blok atau lebih.',
    'Penjagal': 'Memblok kartu dengan kerugian poin terbesar.',
    'Bangkit dari Kubur': 'Kalah di ronde lalu, menang di ronde ini.',
    'Paling Sengsara': 'Total poin fold tertinggi.',
    'Samsak Meja': 'Paling sering kena blok.',
    'Selamat Tipis': 'Tidak kalah, tapi selisihnya maksimal 3 poin dari yang kalah.',
    'Mulus Tanpa Lecet': 'Selesai dengan 0 poin.',
    'Kolektor As': 'Melakukan fold 2 As atau lebih.',
    'Tukang Lipat': 'Paling banyak melakukan fold.',
    'Hoki Parah': 'Tidak pernah kena blok.',
    'Anak Baik': 'Tidak memblok siapa pun.',
    'Warga Biasa': 'Tidak memenuhi syarat gelar mana pun.',
  };
  const scenes = () => {
    const kings = report.titles.filter((t) => t.list.includes('Raja Blok'));
    const names = kings.map((t) => t.name);
    const loot = report.secrets.filter((x) => names.includes(x.blockerName));
    return [
      ['RAJA BLOK', kings.length
        ? `<div class="rk-king">${svg(ICON.crown)}<b>${names.map(esc).join(' & ')}</b></div>` +
          loot.map((x) => row(`<span class="rk-full">menahan ${chips(x.cards)}</span><span>${esc(x.victimName)} rugi <span class="rk-num">${x.points}</span> poin</span>`)).join('')
        : row('Tidak ada blok di ronde ini', 'rk-hero')],
      report.secrets.length && ['RAHASIA', report.secrets.map((x) => row(
        `<span class="rk-full">${esc(x.blockerName)} menahan ${chips(x.cards)}</span><span>${esc(x.victimName)} rugi <span class="rk-num">${x.points}</span> poin</span>`)).join('')],
      report.cheaters.length && ['PENCURANG', report.cheaters.map((x) => row(
        `<span class="rank-name rk-full">${esc(x.name)}</span>` +
        `<span class="rk-full">${x.cheats.map((c) => `<span class="rk-cheat ${c.caught ? 'is-caught' : ''}">${chips([c.card])} ${c.caught ? 'KETAHUAN' : 'LOLOS'}</span>`).join(' ')}</span>` +
        `<span>curang ${x.cheats.length}x, ketahuan ${x.caughtCount}x: ${x.basePoints} × ${x.multiplier} = <span class="rk-num">${x.totalPoints}</span> poin</span>`)).join('')],
      ['GELAR', report.titles.map((t) => row(
        `<span class="rank-name rk-full">${esc(t.name)}</span>${(t.list.length ? t.list : ['Warga Biasa']).map((x) => `<button type="button" class="rk-tag" data-title="${esc(x)}">${esc(x)}</button>`).join('')}`)).join('')],
      ['KLASEMEN', `<table class="rk-table"><thead><tr><th>#</th><th>Pemain</th><th>Menang</th><th>Kalah</th><th>Blok</th></tr></thead><tbody>${report.standings.map((x, i) =>
        `<tr><td>${i ? i + 1 : svg(ICON.crown)}</td><td>${esc(x.name)}</td><td>${x.win}</td><td>${x.loss}</td><td>${x.block}</td></tr>`).join('')}</tbody></table>`],
    ].filter(Boolean);
  };

  function close() {
    document.querySelector('.rk')?.remove();
  }
  function open() {
    close();
    if (!report) return;
    const list = scenes();
    const el = document.createElement('div');
    el.className = 'rk';
    let i = 0;
    const next = () => {
      if (i >= list.length) return close();
      const [head, body] = list[i++];
      el.innerHTML = `<div class="rk-box p5-panel p5-panel-red" role="dialog" aria-label="${head}"><h2 class="result-title">${head}</h2>
        <div class="rk-body">${body}</div><button type="button" class="p5-btn p5-btn-red rk-next"><span class="btn-text">${i < list.length ? 'LANJUT' : 'SELESAI'}</span></button></div>`;
      el.querySelectorAll('.rk-body > *').forEach((n, k) => { n.style.animationDelay = `${0.25 + k * 0.25}s`; });
    };
    el.addEventListener('click', (e) => {
      const tag = e.target.closest('[data-title]');
      const pop = el.querySelector('.rk-pop');
      if (tag) {
        el.insertAdjacentHTML('beforeend', `<div class="rk-pop"><div class="rk-box p5-panel p5-panel-red" role="dialog" aria-label="Detail gelar"><h2 class="result-title">${esc(tag.dataset.title)}</h2>
          <p>${INFO[tag.dataset.title]}</p><button type="button" class="p5-btn p5-btn-yellow rk-x"><span class="btn-text">TUTUP</span></button></div></div>`);
      } else if (pop) {
        if (e.target === pop || e.target.closest('.rk-x')) pop.remove();
      } else if (e.target.closest('.rk-next')) next();
    });
    document.body.appendChild(el);
    next();
    window.soundFX.playBlock();
  }

  function draw() {
    const ready = report && ['win', 'lose'].includes(title.dataset.state);
    if (!ready) {
      shown = '';
      clearTimeout(timer2);
      close();
      return;
    }
    const key = JSON.stringify(report);
    if (key === shown) return;
    shown = key;
    timer2 = setTimeout(open, 1800);
  }
  socket.on('room:state', (s) => {
    report = s.report;
    draw();
  });
  new MutationObserver(draw).observe(title, { attributes: true, attributeFilter: ['data-state'] });
  draw();
})();