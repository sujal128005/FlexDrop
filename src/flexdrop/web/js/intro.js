// Opening animation: shown once per browser session, skippable, and left out for automated
// browsers or people who prefer reduced motion. Add ?intro to the address to replay it, or
// ?intro&at=1.5 to hold one moment of it.
(() => {
  const box = document.getElementById('intro');
  if (!box) return;
  let seen = false;
  try { seen = sessionStorage.getItem('fd-intro') === '1'; } catch { /* storage blocked */ }
  const query = new URLSearchParams(location.search);
  const force = query.has('intro');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!force && (seen || calm || navigator.webdriver)) { box.remove(); return; }
  try { sessionStorage.setItem('fd-intro', '1'); } catch { /* storage blocked */ }
  const hold = force && query.has('at') ? Number(query.get('at')) : null;
  let done = false;
  let scene = null;
  const close = () => {
    if (done) return;
    done = true;
    box.classList.add('out');
    window.dispatchEvent(new Event('fd-intro-end'));
    setTimeout(() => { scene?.dispose(); box.remove(); }, 450);
  };
  box.addEventListener('click', close);
  document.addEventListener('keydown', close, { once: true });
  const showLogo = () => {
    box.classList.add('show-mark');
    if (hold === null) setTimeout(close, 1500);
  };
  // never keep anyone waiting if the 3D scene cannot start
  const fallback = setTimeout(showLogo, 2500);
  import('./intro3d.js').then(({ createIntro, LENGTH }) => {
    if (done || box.classList.contains('show-mark')) return;
    scene = createIntro(box.querySelector('canvas'));
    clearTimeout(fallback);
    window.addEventListener('resize', scene.resize);
    if (hold !== null) {
      scene.render(hold);
      setTimeout(() => scene.render(hold), 600);
      if (hold >= LENGTH - 0.2) box.classList.add('show-mark');
      box.dataset.ready = '1';
      return;
    }
    let stopSound = () => {};
    import('./intro_sound.js').then((m) => { if (!done) stopSound = m.playIntroSound(); }).catch(() => {});
    let start = null;
    const frame = (now) => {
      if (done) return;
      start ??= now;
      const t = (now - start) / 1000;
      scene.render(t);
      if (t >= LENGTH - 0.2 && !box.classList.contains('show-mark')) showLogo();
      if (t < LENGTH) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }).catch(() => { clearTimeout(fallback); showLogo(); });
})();
