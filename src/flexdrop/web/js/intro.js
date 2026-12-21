// Opening animation: plays every time the app is opened, can be skipped, and is left out for
// automated browsers or people who prefer reduced motion. Add ?intro to force it, ?nointro to
// skip it, or ?intro&at=1.5 to hold one moment of it.
(() => {
  const box = document.getElementById('intro');
  if (!box) return;
  const query = new URLSearchParams(location.search);
  const force = query.has('intro');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!force && (query.has('nointro') || calm || navigator.webdriver)) { box.remove(); return; }
  // first visit on this device: the fuller version (about 5 s); after that a quick one (under 3 s). Never longer than the cap below.
  let first = true;
  try { first = localStorage.getItem('fd-seen') !== '1'; localStorage.setItem('fd-seen', '1'); } catch { /* storage blocked */ }
  const slow = first ? 0.9 : 0.5; // < 1 means faster
  const cap = first ? 4800 : 2600; // hard limit in ms from page load, whatever the machine does
  const hold = force && query.has('at') ? Number(query.get('at')) : null;
  let done = false;
  let scene = null;
  let armed = false;
  let startedAt = 0;
  let run = 0; // bumped on every (re)start so an old loop stops
  let stopSound = () => {};
  const close = () => {
    if (done) return;
    done = true;
    run += 1;
    stopSound();
    box.classList.add('out');
    window.dispatchEvent(new Event('fd-intro-end'));
    setTimeout(() => { scene?.dispose(); box.remove(); }, 450);
  };
  // top-right controls: sound on/off, replay, skip
  const bar = document.createElement('div');
  bar.className = 'intro-bar';
  const mk = (cls, label, html) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `intro-btn ${cls}`;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.innerHTML = html;
    b.addEventListener('click', (e) => e.stopPropagation());
    return b;
  };
  const SPEAKER = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/>';
  const soundBtn = mk('sound', 'Sound', `${SPEAKER}<path class="on" d="M16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/><path class="off" d="M16 9l5 6M21 9l-5 6"/></svg>`);
  const replayBtn = mk('replay', 'Replay animation', '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.500-5.800M4 4v4.500h4.500"/></svg>');
  const skip = mk('skip', 'Skip', 'Skip');
  bar.append(soundBtn, replayBtn, skip);
  box.append(bar);
  let wantSound = true;
  const setSoundIcon = (on) => soundBtn.classList.toggle('muted', !on);
  setSoundIcon(false);
  skip.addEventListener('click', close);
  replayBtn.addEventListener('click', () => { box.classList.remove('show-mark'); play(true); });
  soundBtn.addEventListener('click', () => {
    if (soundBtn.classList.contains('muted')) { wantSound = true; box.classList.remove('show-mark'); play(true); } else { wantSound = false; stopSound(); stopSound = () => {}; setSoundIcon(false); }
  });
  document.addEventListener('keydown', close, { once: true });

  const showLogo = () => {
    box.classList.add('show-mark');
    if (hold === null) setTimeout(close, 1700);
  };
  // never keep anyone waiting if the 3D scene cannot start
  const fallback = setTimeout(() => { if (!scene) showLogo(); }, 2500);
  if (hold === null) setTimeout(close, cap);

  async function play(withGesture) {
    const mine = ++run;
    stopSound();
    stopSound = () => {};
    const { LENGTH } = await import('./intro3d.js');
    if (done || mine !== run) return;
    scene.render(0); // compile shaders before the clock starts
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (done || mine !== run) return;
    // get the sound ready first so nothing is built while the scooter is moving
    try {
      const m = await import('./intro_sound.js');
      const stop = wantSound ? await m.playIntroSound(undefined, slow) : null;
      if (done || mine !== run) { stop?.(); return; }
      stopSound = stop || (() => {});
      setSoundIcon(Boolean(stop));
      if (!stop && wantSound && !armed) {
        // the browser blocked sound: the first click, tap or key press turns it on (and replays from the start)
        armed = true;
        const unlock = () => { armed = false; if (!done && performance.now() - startedAt < 2500) { box.classList.remove('show-mark'); play(true); } };
        for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { once: true, passive: true });
      }
    } catch { /* no sound */ }
    if (done || mine !== run) return;
    startedAt = performance.now();
    box.classList.add('ready');
    let t = 0;
    let last = null;
    const frame = (now) => {
      if (done || mine !== run) return;
      // step by real time, but never jump: a slow frame stretches the animation instead of skipping it
      t += last === null ? 0 : Math.min((now - last) / 1000, 0.07) / slow;
      last = now;
      scene.render(Math.min(t, LENGTH));
      if (t >= LENGTH - 0.2 && !box.classList.contains('show-mark')) showLogo();
      if (t < LENGTH) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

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
    play(false);
  }).catch(() => { clearTimeout(fallback); showLogo(); });
})();
