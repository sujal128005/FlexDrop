// Guided Auto mode: restarts from the student checkout, places a few orders, then walks through
// operations (3D campus and street map) and the results, with short captions along the way.
// Pressing the button again stops it at any time.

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
    const click = async (sel, pause = 0.8) => { await until(() => $(sel) && !$(sel).disabled, 6000); $(sel)?.click(); await wait(pause * 1000); };
    const tab = (name) => $(`.tab[data-view="${name}"]`)?.click();
    const fx = window.flexdrop;
    try {
      this.engine.setAuto(false);
      tab('checkout');
      fx.checkout.reset();
      window.scrollTo({ top: 0 });
      await wait(600);
      this.say('Student checkout: choose a hostel block and a live Campus Wave shows the orders already heading to your gate.');
      await this.engine.generateNow(16);
      const gate = $('#gate');
      if (gate) { gate.value = 'MVHR A'; gate.dispatchEvent(new Event('change', { bubbles: true })); }
      await wait(3800);
      this.say('Add a dish from a Kurnool restaurant. The cart is built through Swiggy MCP tools.');
      $('.menu-item:nth-child(1) .qty button:last-child')?.click();
      await wait(2800);
      await click('#btn-continue', 0.5);
      this.say('Standard delivery is preselected. Waiting a few extra minutes earns a reward, doubled if we are late.');
      await until(() => $('.option'), 8000);
      await wait(3200);
      const offers = document.querySelectorAll('.option');
      if (offers.length > 1) offers[1].click();
      await wait(1800);
      this.say('Place the order: a delivery partner is matched to a shared trip.');
      await click('#btn-confirm', 0.4);
      await until(() => $('#btn-watch') && !$('#btn-watch').disabled, 40000);
      this.engine.setAuto(true);
      await wait(3600);
      this.say('More students order and the plan is re-optimised every simulated minute.');
      await wait(3000);
      tab('ops');
      this.say('Operations: live orders, on-time rate, coordinated trips and saving against solo delivery.');
      await wait(5200);
      this.say('The 3D campus shows each partner riding in through the single campus gate.');
      $('#view-3d')?.click();
      await wait(5200);
      this.say('The street map names every hostel block and Kurnool restaurant, with live routes on top.');
      $('#view-2d')?.click();
      await wait(5200);
      this.say('If a restaurant runs late, the plan is worked out again at once and the decision log explains why.');
      $('#btn-delay')?.click();
      await wait(4200);
      tab('results');
      this.say('Results from the simulated campus dinner: cost per order down about 14%, food limits never broken.');
      await wait(6200);
      this.say('That is FlexDrop Campus Waves. Press Auto to watch it again.');
      await wait(3000);
    } catch (e) {
      if (e.message !== 'stopped') console.warn('tour', e);
    }
    if (this.run === run) this.stop();
  }
}
