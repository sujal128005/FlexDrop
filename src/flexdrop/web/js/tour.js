// Guided Auto mode: restarts from the student checkout, places a few orders, then walks through
// operations (3D campus and street map) and the results, with short captions along the way.
// Pressing the button again stops it at any time.

import { cursorClick, cursorHide, cursorTo } from './cursor.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Tour {
  constructor(engine) {
    this.engine = engine;
    this.run = null;
    this.cap = document.createElement('div');
    this.cap.id = 'tour-caption';
    this.cap.setAttribute('role', 'status');
    this.cap.setAttribute('aria-live', 'polite');
    document.body.append(this.cap);
  }

  get running() { return Boolean(this.run); }

  say(text) {
    this.cap.textContent = text;
    this.cap.classList.toggle('on', Boolean(text));
  }

  stop() {
    if (this.run) this.run.cancelled = true;
    this.run = null;
    this.audio?.pause();
    cursorHide();
    this.say('');
    this.engine.setAuto(false);
    this.onEnd?.();
  }

  async start() {
    if (this.run) return;
    const run = { cancelled: false };
    this.run = run;
    this.onStart?.();
    const wait = async (ms) => {
      const end = performance.now() + ms;
      while (performance.now() < end) {
        if (run.cancelled) throw new Error('stopped');
        await sleep(100);
      }
    };
    const until = async (test, ms = 15000) => {
      const end = performance.now() + ms;
      while (!test() && performance.now() < end) await wait(150);
    };
    const $ = (sel) => document.querySelector(sel);
    // say a line: caption plus the recorded voice; resolves when the voice is done (or after a minimum pause)
    const speak = async (key, text, minMs = 1500) => {
      this.say(text);
      const clip = new Audio(`audio/${key}.mp3`);
      this.audio = clip;
      let ok = true;
      const done = new Promise((resolve) => { clip.onended = resolve; clip.onerror = resolve; });
      try { await clip.play(); } catch { ok = false; }
      if (!ok) this.say(`${text}  (Sound is blocked: please allow it for this page and turn up your volume.)`);
      const t0 = performance.now();
      await Promise.race([done, wait(ok ? 20000 : 4500)]);
      await wait(Math.max(0, minMs - (performance.now() - t0)));
    };
    // glide the cursor to a control, click it, then let the page react
    const touch = async (target, act, pause = 600) => {
      const el = typeof target === 'string' ? $(target) : target;
      if (!el) return;
      await cursorTo(el);
      if (run.cancelled) throw new Error('stopped');
      await cursorClick();
      act ? act(el) : el.click();
      await wait(pause);
    };
    const fx = window.flexdrop;
    try {
      this.engine.setAuto(false);
      $('.tab[data-view="checkout"]')?.click();
      fx.checkout.reset();
      window.scrollTo({ top: 0 });
      await wait(500);
      await speak('t0', 'Sound check: you should hear a voice. If not, please turn up your volume.', 1200);
      const warm = this.engine.generateNow(16);
      await touch('.tab[data-view="checkout"]', null, 200);
      const speaking1 = speak('t1', 'Student checkout: pick a hostel block and see neighbours already ordering for the same gate.');
      await warm;
      await until(() => $('#gate'), 6000);
      await cursorTo('#gate');
      await cursorClick();
      const gate = $('#gate');
      if (gate) { gate.value = 'MVHR A'; gate.dispatchEvent(new Event('change', { bubbles: true })); }
      await speaking1;
      const speaking2 = speak('t2', 'Add a dish from a Kurnool restaurant. The cart is built through Swiggy MCP tools.');
      await touch('.menu-item:nth-child(1) .qty button:last-child', null, 400);
      await speaking2;
      await touch('#btn-continue', null, 400);
      await until(() => $('.option'), 8000);
      const speaking3 = speak('t3', 'Standard delivery is preselected. Waiting a few extra minutes earns a reward. Times are estimates.');
      await wait(1500);
      const offers = document.querySelectorAll('.option');
      if (offers.length > 1) await touch(offers[1], null, 300);
      await speaking3;
      const speaking4 = speak('t4', 'Place the order: a delivery partner is matched to a shared trip.');
      await touch('#btn-confirm', null, 300);
      await until(() => $('#btn-watch') && !$('#btn-watch').disabled, 40000);
      this.engine.setAuto(true);
      await speaking4;
      await speak('t5', 'More students order and the plan is re-checked every simulated minute.');
      await touch('.tab[data-view="ops"]', null, 300);
      await speak('t6', 'Operations: live orders, deliveries inside the window, shared trips and the saving against solo delivery.');
      const s7 = speak('t7', 'The 3D campus shows each partner riding in through the single campus gate.');
      await touch('#view-3d', null, 200);
      await s7;
      const s8 = speak('t8', 'The street map names every hostel block and Kurnool restaurant, with live routes on top.');
      await touch('#view-2d', null, 200);
      await s8;
      const s9 = speak('t9', 'If a restaurant runs late, the plan is worked out again at once and the log explains why.');
      await touch('#btn-delay', null, 200);
      await s9;
      const s10 = speak('t10', 'Results from a simulated campus dinner: cost per order down about 14%, food limits never broken.');
      await touch('.tab[data-view="results"]', null, 200);
      await s10;
      await cursorTo('#btn-auto');
      await speak('t11', 'That is FlexDrop Campus Waves. Press Auto to watch it again.');
    } catch (e) {
      if (e.message !== 'stopped') console.warn('tour', e);
    }
    if (this.run === run) this.stop();
  }
}
