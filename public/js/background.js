// Latar hemat daya: bintang tetap bergerak; pita diam karena menggambarnya ulang memberatkan seluruh layar
(function () {
  const svg = document.querySelector('.bg-ribbon-svg');
  if (!svg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const stars = [...svg.querySelectorAll('polygon')].map((el) => [el, el.getAttribute('transform') || '']);
  const sparks = [...svg.querySelectorAll('g > path')];
  const game = document.getElementById('screen-game');

  // 12 fps, dan berhenti saat bermain, tab tersembunyi, atau mode ringan
  setInterval(() => {
    if (document.hidden || game.classList.contains('active') || document.documentElement.classList.contains('lite')) return;
    const t = performance.now() / 1000;
    stars.forEach(([el, base], i) => el.setAttribute('transform', `${base} rotate(${Math.sin(t + i * 2) * 22}) scale(${1 + Math.sin(t * 2.2 + i) * 0.16})`));
    sparks.forEach((el, i) => el.setAttribute('opacity', 0.25 + 0.75 * Math.abs(Math.sin(t * 1.4 + i * 1.9))));
  }, 83);
})();