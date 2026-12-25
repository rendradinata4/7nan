// Latar asli: pita bernapas pelan (sudut tetap lancip), bintang bergoyang, kilau berkelip
(function () {
  const svg = document.querySelector('.bg-ribbon-svg');
  if (!svg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const stars = [...svg.querySelectorAll('polygon')].map((el) => [el, el.getAttribute('transform')]);
  const sparks = [...svg.querySelectorAll('g > path')];
  const ribbon = svg.querySelector('path[stroke-width="10"]');
  const P = [[-40,150],[520,20],[355,285],[1060,110],[890,420],[1480,280],[1480,410],[725,560],[895,250],[175,430],[330,165],[-40,300]];

  let last = 0;
  requestAnimationFrame(function loop(ms) {
    requestAnimationFrame(loop);
    if (ms - last <= 30) return; // sekitar 30 fps agar hemat baterai
    last = ms;
    const t = ms / 1000;
    // Satu ayunan sekitar 10 detik, bergeser hanya beberapa piksel, garis tetap lurus
    ribbon?.setAttribute('d', 'M' + P.map(([x, y], i) => `${x + Math.sin(t * 0.6 + i * 0.7) * 4} ${y + Math.cos(t * 0.6 + i * 0.5) * 5}`).join('L') + 'Z');
    stars.forEach(([el, base], i) => el.setAttribute('transform', `${base} rotate(${Math.sin(t + i * 2) * 22}) scale(${1 + Math.sin(t * 2.2 + i) * 0.16})`));
    sparks.forEach((el, i) => el.setAttribute('opacity', 0.25 + 0.75 * Math.abs(Math.sin(t * 1.4 + i * 1.9))));
  });
})();