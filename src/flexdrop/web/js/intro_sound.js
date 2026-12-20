// Small synthesised sound design for the opening animation (no audio files). Scooter pulls in,
// each order is picked up with a soft pop and lands in the box with a low thud, the lid clicks
// shut, then the scooter rides off. Quiet on purpose. Browsers only allow sound after the person
// has interacted with the page; when they block it, the intro offers a "Tap for sound" button.
export async function playIntroSound(offline, stretch = 1) {
  const k = stretch; // 1 is the normal speed; larger values spread the same sounds over more time
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!offline && !Ctx) return null;
  const ctx = offline || new Ctx();
  if (!offline) {
    // resume() is asynchronous: wait for it, or give up if the browser still blocks sound
    try { await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 350))]); } catch { /* blocked */ }
    if (ctx.state !== 'running') { ctx.close().catch(() => {}); return null; }
  }
  const out = ctx.createGain();
  out.gain.value = 0.5;
  out.connect(ctx.destination);
  const t0 = ctx.currentTime + 0.05;

  const noise = (() => {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    return buf;
  })();

  function env(node, at, attack, hold, peak) {
    node.gain.setValueAtTime(0.0001, t0 + at);
    node.gain.exponentialRampToValueAtTime(peak, t0 + at + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, t0 + at + attack + hold);
  }
  function tone(type, f0, f1, at, dur, peak) {
    at *= k;
    dur *= k;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0 + at);
    o.frequency.exponentialRampToValueAtTime(f1, t0 + at + dur);
    env(g, at, 0.012, dur, peak);
    o.connect(g).connect(out);
    o.start(t0 + at);
    o.stop(t0 + at + dur + 0.1);
  }
  // a motor note that glides in pitch, with a little air noise under it
  function engine(at, dur, f0, f1, peak) {
    at *= k;
    dur *= k;
    const o = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t0 + at);
    o.frequency.exponentialRampToValueAtTime(f1, t0 + at + dur);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(380, t0 + at);
    lp.frequency.exponentialRampToValueAtTime(900, t0 + at + dur);
    g.gain.setValueAtTime(0.0001, t0 + at);
    g.gain.exponentialRampToValueAtTime(peak, t0 + at + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
    o.connect(lp).connect(g).connect(out);
    o.start(t0 + at);
    o.stop(t0 + at + dur + 0.1);
    const n = ctx.createBufferSource();
    const bp = ctx.createBiquadFilter();
    const ng = ctx.createGain();
    n.buffer = noise;
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    ng.gain.setValueAtTime(0.0001, t0 + at);
    ng.gain.exponentialRampToValueAtTime(peak * 0.25, t0 + at + dur * 0.4);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
    n.connect(bp).connect(ng).connect(out);
    n.start(t0 + at);
    n.stop(t0 + at + dur + 0.1);
  }
  function tap(at, freq, dur, peak) {
    at *= k;
    dur *= k;
    const n = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    n.buffer = noise;
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 2;
    env(g, at, 0.004, dur, peak);
    n.connect(f).connect(g).connect(out);
    n.start(t0 + at);
    n.stop(t0 + at + dur + 0.05);
  }

  engine(0, 1.15, 70, 150, 0.2); // scooter arrives, then brakes
  tone('sine', 220, 120, 1.08, 0.18, 0.12); // brake settle
  [0, 1, 2].forEach((i) => {
    const pick = 0.8 + i * 0.12; // order appears: soft pop
    tone('sine', 520 + i * 90, 880 + i * 120, pick, 0.12, 0.16);
    const fill = 1.45 + i * 0.4 + 0.5; // lands in the box: low thud and paper rustle
    tone('sine', 150, 62, fill, 0.2, 0.34);
    tap(fill, 2400, 0.09, 0.09);
  });
  tap(2.95, 3200, 0.05, 0.18); // lid click
  tone('triangle', 1250, 1250, 2.98, 0.08, 0.08);
  engine(3.15, 0.85, 90, 260, 0.2); // scooter rides off
  if (offline) return () => {};
  const stop = () => { ctx.close().catch(() => {}); };
  window.addEventListener('fd-intro-end', stop, { once: true });
  return stop;
}
