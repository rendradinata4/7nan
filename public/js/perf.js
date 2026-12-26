// Mode ringan otomatis untuk perangkat lemah. Paksa dengan ?lite=1 atau matikan dengan ?lite=0
(function () {
  const root = document.documentElement;
  let pref = new URLSearchParams(location.search).get('lite');
  try {
    if (pref !== null) localStorage.setItem('lite', pref);
    else pref = localStorage.getItem('lite');
  } catch (_) {}
  const weak = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
  let slow = false;
  const apply = () => root.classList.toggle('lite', pref === '1' || (pref !== '0' && (weak || slow)));
  apply();

  // Dipakai panel setting: 'auto', '1' (ringan), atau '0' (biasa)
  window.perfMode = {
    get: () => (pref === '1' || pref === '0' ? pref : 'auto'),
    set(value) {
      pref = value === 'auto' ? null : value;
      try {
        if (pref === null) localStorage.removeItem('lite');
        else localStorage.setItem('lite', pref);
      } catch (_) {}
      apply();
    },
  };

  // Perangkat yang tampak kuat tetapi patah-patah juga dialihkan
  window.addEventListener('load', () => setTimeout(() => {
    let frames = 0;
    let start = 0;
    requestAnimationFrame(function count(ms) {
      if (document.hidden) return;
      start = start || ms;
      if (++frames < 90) return requestAnimationFrame(count);
      slow = (ms - start) / (frames - 1) > 28; // di bawah sekitar 35 fps
      apply();
    });
  }, 1500));
})();