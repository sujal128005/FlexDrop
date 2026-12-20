// Student checkout: order -> standard vs flexible delivery -> explicit consent -> live tracking.
//
// The phone has a scrolling body and a fixed footer, so the main action is always visible.
// While tracking, the screen is rebuilt only when something actually changes.

import { swiggyItemId } from './mcp.js';
import { clear, el, fmtMoney, fmtTime, minutesBetween, shortId, toast } from './util.js';

const STATUS_STEPS = [
  ['PENDING', 'Order received'],
  ['PLANNED', 'Delivery partner assigned'],
  ['PICKED_UP', 'Picked up'],
  ['DELIVERED', 'Delivered'],
];

const DISH_PHOTOS = [
  [/biryani/i, 'veg-biryani'], [/roll/i, 'chicken-roll'], [/dosa/i, 'masala-dosa'], [/thali/i, 'paneer-thali'],
  [/coffee/i, 'cold-coffee'], [/brownie/i, 'brownie'], [/milk/i, 'milk'], [/bread/i, 'bread'],
  [/ice-?cream/i, 'ice-cream'], [/noodle/i, 'noodles'], [/egg/i, 'eggs'], [/banana/i, 'bananas'],
];

/** Photo tile for a dish (photos are bundled in img/dishes, credits in CREDITS.md). */
function dishArt(name) {
  const hit = DISH_PHOTOS.find(([re]) => re.test(name));
  const box = el('div', { class: 'mi-img' });
  if (hit) box.append(el('img', { src: `img/dishes/${hit[1]}.jpg`, alt: name, loading: 'lazy', decoding: 'async', width: 224, height: 192 }));
  return box;
}

export class Checkout {
  constructor(screen, myOrdersBox, engine, mcp) {
    this.screen = screen;
    this.box = myOrdersBox;
    this.engine = engine;
    this.mcp = mcp;
    const gates = engine.world.gates || [];
    this.state = {
      step: 'menu',
      category: 'FOOD',
      gateId: gates.find((g) => g.on_campus)?.id || gates[0]?.id,
      storeId: null,
      cart: new Map(),
      order: null,
      selected: 'STANDARD',
      busy: false,
    };
    this.mine = [];
    this.wave = null;
    this.waveKey = '';
    engine.onChange(() => this.onEngine());
    this.render();
    this.refreshWave();
  }

  get world() { return this.engine.world; }

  get gate() { return this.world.gates?.find((g) => g.id === this.state.gateId); }

  stores() {
    const gate = this.gate;
    const list = this.world.stores.filter((s) => s.category === this.state.category);
    if (!gate) return list;
    const d = (s) => Math.hypot(s.lat - gate.lat, s.lng - gate.lng);
    return [...list].sort((a, b) => d(a) - d(b));
  }

  /** Replace the screen with a scrolling body and a fixed footer; keep scroll within a step. */
  paint(body, footer) {
    const same = this.paintedStep === this.state.step;
    const top = same ? this.screen.querySelector('.scr-body')?.scrollTop || 0 : 0;
    this.paintedStep = this.state.step;
    const flat = (parts) => parts.flat(2).filter((p) => p !== null && p !== undefined && p !== false);
    const main = el('div', { class: 'scr-body' }, flat(body));
    clear(this.screen).append(main, el('div', { class: 'scr-foot' }, flat(footer)));
    main.scrollTop = top;
    if (!same) {
      // a new step must be visible even if the page was scrolled down to press the last button
      const phone = this.screen.closest('.phone');
      if (phone && phone.getBoundingClientRect().top < 0) phone.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  render() {
    if (!this.world.gates || !this.world.gates.length) {
      this.paint([
        el('div', { class: 'app-head' }, el('span', { class: 'title' }, 'Checkout')),
        el('p', { class: 'muted' }, 'The checkout simulator needs the campus world. Start the UI with `flexdrop studio`.'),
      ], []);
      return;
    }
    if (this.state.step === 'menu') this.renderMenu();
    else if (this.state.step === 'options') this.renderOptions();
    else this.renderConfirmed();
  }

  // ------------------------------------------------------------------ Campus Wave
  async refreshWave() {
    const gate = this.gate;
    if (!gate || this.state.step === 'confirmed') return;
    const key = `${gate.id}|${this.engine.simNow}|${this.engine.orders.size}`;
    if (key === this.waveKey) return;
    this.waveKey = key;
    try {
      const q = new URLSearchParams({ lat: gate.lat, lng: gate.lng, as_of: this.engine.iso() });
      if (this.engine.zone) q.set('zone', this.engine.zone);
      this.wave = await this.engine.api.get(`/v1/waves?${q}`);
    } catch {
      this.wave = null;
    }
    document.getElementById('wave-banner')?.replaceWith(this.waveBanner());
  }

  waveBanner() {
    const w = this.wave;
    const name = this.gate?.id || 'your block';
    let title = `Campus Wave · ${name}`;
    let text = 'Checking what is heading your way…';
    let live = false;
    if (w?.waiting_orders) {
      live = true;
      title = `Wave forming at ${name}`;
      const n = w.waiting_orders;
      text = `${n} order${n > 1 ? 's' : ''} waiting to share a delivery partner${w.join_within_min ? ` · join in the next ${Math.max(1, Math.round(w.join_within_min))} min` : ''}.`;
    } else if (w?.assigned_orders) {
      live = true;
      text = `${w.assigned_orders} order(s) already on the way to your block. Order now and a partner may still add yours.`;
    } else if (w) {
      text = 'No wave yet. Choose flexible delivery to start one if neighbours are likely to order.';
    }
    return el('div', { class: `wave ${live ? 'live' : ''}`, id: 'wave-banner' }, el('strong', {}, title), el('span', {}, text));
  }

  // ------------------------------------------------------------------ menu
  renderMenu() {
    const s = this.state;
    const stores = this.stores();
    if (!s.storeId || !stores.some((x) => x.id === s.storeId)) s.storeId = stores[0]?.id;
    const menu = this.world.menus[s.category] || [];

    const gateSelect = el(
      'select',
      { id: 'gate', onchange: (e) => { s.gateId = e.target.value; s.storeId = null; this.wave = null; this.waveKey = ''; this.render(); this.refreshWave(); } },
      this.world.gates.map((g) => el('option', { value: g.id, selected: g.id === s.gateId }, `${g.name}${g.on_campus ? '' : ' (off-campus)'}`)),
    );
    const storeSelect = el(
      'select',
      { id: 'store', onchange: (e) => { s.storeId = e.target.value; } },
      stores.slice(0, 15).map((st) => el('option', { value: st.id, selected: st.id === s.storeId }, st.locality && s.category === 'FOOD' ? `${st.name} · ${st.locality}` : st.name)),
    );
    const seg = el(
      'div',
      { class: 'seg' },
      el('button', { class: s.category === 'FOOD' ? 'active' : '', onclick: () => this.switchCategory('FOOD') }, 'Food'),
      el('button', { class: s.category === 'GROCERY' ? 'active' : '', onclick: () => this.switchCategory('GROCERY') }, 'Instamart'),
    );
    const items = menu.map((item) => {
      const qty = s.cart.get(item.name)?.qty || 0;
      const veg = !/chicken|egg|mutton|fish|prawn/i.test(item.name);
      return el(
        'div',
        { class: 'menu-item', dataset: { name: item.name.toLowerCase() } },
        el('div', { class: 'mi-text' },
          el('span', { class: `vegmark ${veg ? 'veg' : 'nonveg'}`, 'aria-label': veg ? 'vegetarian' : 'non vegetarian' }),
          el('div', { class: 'name' }, item.name),
          el('div', { class: 'price' }, fmtMoney(item.price)),
          el('div', { class: 'meta' }, `Serves 1 · served ${item.temp.toLowerCase()}`)),
        el('div', { class: 'mi-right' },
          dishArt(item.name),
          el(
            'div',
            { class: `qty${qty === 0 ? ' zero' : ''}` },
            el('button', { 'aria-label': `remove ${item.name}`, disabled: qty === 0, onclick: () => this.changeQty(item, -1) }, '-'),
            el('span', {}, String(qty)),
            el('button', { 'aria-label': `add ${item.name}`, onclick: () => this.changeQty(item, 1) }, qty === 0 ? 'ADD' : '+'),
          )),
      );
    });
    const total = [...s.cart.values()].reduce((a, i) => a + i.price * i.qty, 0);
    const count = [...s.cart.values()].reduce((a, i) => a + i.qty, 0);
    this.paint(
      [
        el('div', { class: 'app-head' }, el('span', { class: 'title' }, this.world.campus ? `Order at ${this.world.campus}` : 'Order on campus'), el('span', { class: 'badge', id: 'phone-clock' }, fmtTime(this.engine.now()))),
        el('div', { class: 'field' }, el('label', { for: 'gate' }, 'Deliver to'), gateSelect),
        this.waveBanner(),
        seg,
        el('div', { class: 'field' }, el('label', { for: 'store' }, s.category === 'FOOD' ? 'Restaurant (nearest first)' : 'Instamart store'), storeSelect),
        el('label', { class: 'dish-search' }, el('input', { type: 'search', placeholder: 'Search for dishes', 'aria-label': 'Search for dishes', oninput: (e) => {
          const q = e.target.value.trim().toLowerCase();
          for (const row of document.querySelectorAll('.menu-item')) row.hidden = Boolean(q) && !row.dataset.name.includes(q);
        } })),
        el('div', { class: 'cat-head' }, el('span', {}, `Recommended (${menu.length})`), el('span', { class: 'chev' }, '⌃')),
        el('div', {}, items),
      ],
      [
        el('button', { class: 'btn primary block swg-cart', id: 'btn-continue', disabled: count === 0 || s.busy, onclick: () => this.placeOrder() },
          s.busy ? 'Checking delivery options…' : count ? `${count} item${count > 1 ? 's' : ''} | ${fmtMoney(total)}   Continue ›` : 'Add an item to continue'),
      ],
    );
  }

  switchCategory(cat) {
    this.state.category = cat;
    this.state.cart = new Map();
    this.state.storeId = null;
    this.render();
  }

  changeQty(item, delta) {
    const cart = this.state.cart;
    const qty = Math.max(0, (cart.get(item.name)?.qty || 0) + delta);
    if (qty === 0) cart.delete(item.name);
    else cart.set(item.name, { ...item, qty });
    this.render();
  }

  /** Build the Swiggy cart over MCP, then ask FlexDrop what it can offer for it. */
  async placeOrder() {
    const s = this.state;
    const store = this.world.stores.find((x) => x.id === (document.getElementById('store')?.value || s.storeId));
    const gate = this.gate;
    const items = [...s.cart.values()];
    const food = s.category === 'FOOD';
    s.busy = true;
    this.render();
    try {
      if (food) {
        await this.mcp.call('food', 'update_food_cart', {
          restaurantId: store.id,
          restaurantName: store.name,
          addressId: gate.id,
          cartItems: items.map((i) => ({ menu_item_id: swiggyItemId(i.name), quantity: i.qty })),
        });
        await this.mcp.call('food', 'get_food_cart', { addressId: gate.id });
      } else {
        await this.mcp.call('im', 'update_cart', { selectedAddressId: gate.id, items: items.map((i) => ({ spinId: swiggyItemId(i.name), quantity: i.qty })) });
        await this.mcp.call('im', 'get_cart');
      }
      const payload = this.engine.buildOrder({ store, gate, items, pastRate: 0.6 });
      const order = await this.engine.run(() => this.engine.createOrder(payload));
      s.order = { ...order, storeName: store.name, gateName: gate.name, gateId: gate.id, category: s.category };
      s.selected = 'STANDARD';
      s.step = 'options';
      this.engine.holdTime = true; // freeze simulated time until the student has chosen
      this.engine.log(`checkout: order ${shortId(order.id)} quoted (${order.offers.length} flexible offer(s))`, 'ok');
    } catch (e) {
      toast(`Order failed: ${e.message}`, 'err');
    } finally {
      s.busy = false;
      this.render();
    }
  }

  // ------------------------------------------------------------------ delivery options
  renderOptions() {
    const s = this.state;
    const o = s.order;
    const pick = (id) => () => { s.selected = id; this.render(); };
    const std = el(
      'button',
      { class: `option ${s.selected === 'STANDARD' ? 'selected' : ''}`, 'aria-pressed': String(s.selected === 'STANDARD'), onclick: pick('STANDARD') },
      el('div', {}, el('div', { class: 'o-title' }, 'Standard delivery'), el('div', { class: 'o-sub' }, `Expected about ${fmtTime(o.standard_eta)} · ${minutesBetween(o.placed_at, o.standard_eta)} min`)),
      el('span', { class: 'badge' }, 'Fastest'),
    );
    const offers = o.offers.map((off) =>
      el(
        'button',
        { class: `option ${s.selected === off.offer_id ? 'selected' : ''}`, 'aria-pressed': String(s.selected === off.offer_id), onclick: pick(off.offer_id) },
        el('div', {}, el('div', { class: 'o-title' }, `Join the wave · +${off.extra_minutes} min`), el('div', { class: 'o-sub' }, `Latest about ${fmtTime(off.flex_eta)}`)),
        el('span', { class: 'reward' }, `Get ${fmtMoney(off.reward)}`),
      ),
    );
    const reasons = {
      no_economically_viable_offer: 'No wave right now: there are not enough nearby orders to combine yours with, so we do not ask you to wait.',
      flexdrop_disabled: 'Flexible delivery is temporarily unavailable.',
      not_requested: 'Flexible delivery was not requested.',
    };
    const chosen = o.offers.find((x) => x.offer_id === s.selected);
    const label = chosen ? `Place order · wait up to +${chosen.extra_minutes} min · get ${fmtMoney(chosen.reward)}` : 'Place order · standard delivery';
    this.paint(
      [
        el('div', { class: 'app-head' }, el('button', { class: 'back', 'aria-label': 'back', onclick: () => this.reset() }, '←'), el('span', { class: 'title' }, 'Delivery options'), el('span', {})),
        el('p', { class: 'muted small' }, `${o.storeName} → ${o.gateName}`),
        this.waveBanner(),
        std,
        offers,
        o.offers.length
          ? el('div', { class: 'why' },
            el('strong', {}, 'Why the reward? '), 'One delivery partner can bring several orders to your hostel gate, which costs less per order. You get part of that saving, paid when your trip is actually shared. ',
            el('br'), el('strong', {}, 'About the times: '), 'they are estimates and can move a few minutes with traffic or the restaurant. You can always choose standard delivery.')
          : el('div', { class: 'why' }, reasons[o.offers_unavailable_reason] || 'Only standard delivery is available.'),
      ],
      [el('button', { class: 'btn primary block', id: 'btn-confirm', disabled: s.busy, onclick: () => this.confirm() }, s.busy ? 'Placing your order…' : label)],
    );
  }

  async confirm() {
    const s = this.state;
    s.busy = true;
    this.render();
    try {
      const offerId = s.selected === 'STANDARD' ? null : s.selected;
      const pref = await this.engine.run(() => this.engine.choose(s.order.id, offerId));
      const offer = s.order.offers.find((x) => x.offer_id === offerId);
      s.order = { ...s.order, ...pref, chosen: offer || null };
      const header = { 'X-FlexDrop-Order': s.order.id };
      if (s.order.category === 'FOOD') await this.mcp.call('food', 'place_food_order', { addressId: s.order.gateId, paymentMethod: 'COD' }, header);
      else await this.mcp.call('im', 'checkout', { addressId: s.order.gateId, paymentMethod: 'Cash' }, header);
      this.mine.unshift(s.order);
      s.step = 'confirmed';
      this.engine.holdTime = false;
      this.signature = '';
      this.engine.log(
        offer
          ? `checkout: student accepted +${offer.extra_minutes} min for ${fmtMoney(offer.reward)} (order ${shortId(s.order.id)})`
          : `checkout: student chose standard delivery (order ${shortId(s.order.id)})`,
        'ok',
      );
      await this.engine.run(() => this.engine.refresh());
      if (!this.engine.auto) {
        // let simulated time run so the student sees the partner assigned, pick up and deliver
        this.engine.setAuto(true);
        toast('Simulated time is running: 1 minute every 1.5 s. Use ⏸ Pause (top) to stop it.', 'ok');
      }
    } catch (e) {
      if (/before the order is planned|already recorded/.test(e.message)) {
        // the quote went stale: build a fresh one instead of leaving the student stuck
        toast('Your quote had expired, so we refreshed it. Please choose again.', 'ok');
        s.busy = false;
        this.engine.holdTime = false;
        await this.placeOrder();
        return;
      }
      this.engine.holdTime = false;
      toast(`Could not place the order: ${e.message}`, 'err');
    } finally {
      s.busy = false;
      this.render();
    }
  }

  // ------------------------------------------------------------------ tracking
  live() {
    const o = this.state.order;
    const live = this.engine.orders.get(o.id) || o;
    const plan = live.plan_id ? this.engine.plans.get(live.plan_id) : null;
    return { live, plan };
  }

  renderConfirmed() {
    const { live, plan } = this.live();
    const flex = live.mode === 'FLEX';
    const delivered = live.status === 'DELIVERED';
    this.signature = this.signatureOf(live, plan);
    let watch = null;
    if (!delivered && live.status !== 'CANCELLED') {
      watch = plan
        ? el('button', { class: 'btn primary block', id: 'btn-watch', onclick: () => this.onWatch?.(plan.partner_id, plan.plan_id) }, `Watch partner ${plan.partner_id} in 3D`)
        : el('button', { class: 'btn block', id: 'btn-watch', disabled: true }, 'Watch in 3D · waiting for a delivery partner');
    }
    this.paint(
      [
        el('div', { class: 'confirm-hero' },
          el('div', { class: 'big' }, el('img', { src: delivered ? 'img/done.svg' : 'img/partner.svg', alt: '' })),
          el('h2', {}, delivered ? 'Delivered!' : 'Order confirmed'),
          el('p', { class: 'muted' }, delivered
            ? `Standard time ${fmtTime(live.standard_eta)}${flex ? `, window until ${fmtTime(live.latest_delivery_at)}` : ''}`
            : flex
              ? `Expected by ${fmtTime(live.standard_eta)}, latest ${fmtTime(live.latest_delivery_at)}`
              : `Expected by about ${fmtTime(live.standard_eta)}`),
          flex && !delivered ? el('span', { class: 'reward' }, `${fmtMoney(live.reward)} reward if your trip is shared`) : null,
        ),
        this.statusLine(live, plan),
        this.progress(live, plan),
        delivered && flex ? this.receipt(live, plan) : this.timeline(live),
        this.tripInfo(live, plan),
        this.clockNote(),
      ],
      [watch, el('button', { class: delivered ? 'btn primary block' : 'btn block', onclick: () => this.reset() }, 'Place another order')],
    );
  }

  signatureOf(order, plan) {
    return [order.status, order.reward, order.reward_status, plan?.plan_id, plan?.version, Boolean(this.engine.auto)].join('|');
  }

  statusLine(order, plan) {
    const drop = plan?.stops.find((st) => st.order_id === order.id && st.type === 'DROP');
    const pickup = plan?.stops.find((st) => st.order_id === order.id && st.type === 'PICKUP');
    let text;
    if (order.status === 'DELIVERED') text = `Delivered${drop ? ` at ${fmtTime(drop.eta)}` : ''}. Enjoy your meal!`;
    else if (order.status === 'CANCELLED') text = 'This order was cancelled.';
    else if (order.status === 'PICKED_UP') text = `Your delivery partner has your order · arrives about ${fmtTime(drop?.eta || order.latest_delivery_at)}`;
    else if (plan) text = `Partner ${plan.partner_id} assigned · pickup about ${fmtTime(pickup?.eta || plan.start_at)}, at your hostel about ${fmtTime(drop?.eta || order.latest_delivery_at)}`;
    else if (order.mode === 'FLEX') text = 'Looking for nearby orders to ride with yours. A partner is assigned within your approved window.';
    else text = 'The restaurant is preparing your food. A partner is assigned in time for pickup.';
    return el('div', { class: `status-line status-${order.status}` }, text);
  }

  progress(order, plan) {
    return el('div', { class: 'progress' }, el('span', { id: 'track-bar', style: `width:${this.fraction(order, plan)}%` }));
  }

  fraction(order, plan) {
    if (order.status === 'DELIVERED') return 100;
    const drop = plan?.stops.find((st) => st.order_id === order.id && st.type === 'DROP');
    const start = Date.parse(order.placed_at);
    const end = Date.parse(drop?.eta || order.latest_delivery_at);
    return Math.round(100 * Math.max(0.03, Math.min(0.97, (this.engine.simNow - start) / Math.max(60000, end - start))));
  }

  /** What the student approved, what was actually used, and what they got back. */
  receipt(order, plan) {
    const used = plan?.flex_allocation[order.id] ?? 0;
    const drop = plan?.stops.find((st) => st.order_id === order.id && st.type === 'DROP');
    const others = plan ? plan.order_ids.length - 1 : 0;
    const at = drop ? Date.parse(drop.eta) : null;
    const promised = Date.parse(order.standard_eta);
    const latest = Date.parse(order.latest_delivery_at);
    const late = at !== null && at > latest + 30000;
    const diff = at === null ? 0 : Math.round(Math.abs(at - promised) / 60000);
    const row = (k, v, cls = '') => el('div', { class: `r-row ${cls}` }, el('span', {}, k), el('strong', {}, v));
    const verdict = at === null ? ''
      : late ? `${Math.max(1, Math.round((at - latest) / 60000))} min after your window`
        : at <= promised ? (diff < 1 ? 'on the standard time' : `${diff} min before the standard time`)
          : `${diff} min after the standard time, inside your window`;
    return el('div', { class: 'receipt' },
      el('div', { class: 'trip-title' }, 'Your flexibility receipt'),
      row('Standard time promised', fmtTime(order.standard_eta)),
      row(`Your window (+${order.max_extra_wait} min)`, `until ${fmtTime(order.latest_delivery_at)}`),
      row('Delivered at', at === null ? '-' : fmtTime(drop.eta)),
      row('Arrival', late ? `Later than the window (${verdict})` : verdict, late ? 'late' : 'ok'),
      row('Extra wait you needed', used < 0.5 ? 'none' : `${used.toFixed(1)} min`),
      row('Other orders on your trip', others > 0 ? String(others) : 'none this time'),
      row('Reward', others > 0 ? fmtMoney(order.reward) : 'none (no shared trip)'),
      el('p', { class: 'muted small r-note' }, others > 0
        ? 'You shared a delivery partner, so one trip served more than one order. Your reward is your share of that saving.'
        : 'Nobody else ordered nearby this time, so there was nothing to share. You were not made to wait and no reward is paid. Times are estimates and can move a few minutes with traffic or the restaurant.'),
    );
  }

  /** The partner's trip: every pickup and drop in order, with this student's stop marked. */
  tripInfo(order, plan) {
    if (!plan) return null;
    const name = (st) => {
      const k = `${st.location.lat.toFixed(5)},${st.location.lng.toFixed(5)}`;
      const match = (p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}` === k;
      if (st.type === 'PICKUP') return this.world.stores.find(match)?.name || 'Restaurant';
      return this.world.gates.find(match)?.name || 'Drop point';
    };
    return el('div', { class: 'trip' },
      el('div', { class: 'trip-title' }, plan.order_ids.length > 1 ? `Shared trip · ${plan.order_ids.length} orders` : 'Your trip'),
      el('ol', {}, plan.stops.map((st) => el('li', { class: st.order_id === order.id ? 'mine' : '' },
        el('span', { class: `tag ${st.type === 'PICKUP' ? 'pick' : 'drop'}` }, st.type === 'PICKUP' ? 'Pickup' : 'Drop'),
        el('span', { class: 'place' }, `${name(st)}${st.order_id === order.id ? ' (you)' : ''}`),
        el('span', { class: 'muted time' }, fmtTime(st.eta)),
      ))),
    );
  }

  clockNote() {
    if (this.engine.auto) return el('p', { class: 'muted small center' }, 'Simulated time runs fast: 1 minute every 1.5 seconds.');
    return el('div', { class: 'why' },
      'Simulated time is paused, so your order will not move. ',
      el('button', { class: 'linkish', onclick: () => this.engine.setAuto(true) }, 'Resume time'),
    );
  }

  timeline(order) {
    const idx = STATUS_STEPS.findIndex(([k]) => k === order.status);
    return el('ul', { class: 'timeline' },
      STATUS_STEPS.map(([key, label], i) => el('li', { class: i < idx || order.status === 'DELIVERED' ? 'done' : i === idx ? 'current' : '' }, el('span', { class: 'bullet' }), label)),
      order.status === 'CANCELLED' ? el('li', { class: 'current' }, el('span', { class: 'bullet' }), 'Cancelled') : null,
    );
  }

  onEngine() {
    if (this.state.step === 'confirmed') {
      const { live, plan } = this.live();
      if (this.signatureOf(live, plan) !== this.signature) {
        if (live.status !== this.trackedStatus && this.trackedStatus) this.mcp.call('food', 'track_food_order', { orderId: live.id });
        this.trackedStatus = live.status;
        this.renderConfirmed();
      } else {
        const bar = document.getElementById('track-bar');
        if (bar) bar.style.width = `${this.fraction(live, plan)}%`;
      }
    } else {
      this.refreshWave();
    }
    const clock = document.getElementById('phone-clock');
    if (clock) clock.textContent = fmtTime(this.engine.now());
    this.renderMine();
  }

  renderMine() {
    const rows = this.mine.slice(0, 6).map((m) => ({ m, o: this.engine.orders.get(m.id) || m }));
    const key = rows.map(({ o }) => `${o.id}${o.status}${o.reward}`).join('|');
    if (key === this.mineKey) return;
    this.mineKey = key;
    clear(this.box);
    if (!rows.length) {
      this.box.append(el('p', { class: 'muted' }, 'No orders yet.'));
      return;
    }
    for (const { m, o } of rows) {
      this.box.append(
        el('div', { class: 'my-order' },
          el('div', { class: 'row' }, el('strong', {}, `${m.storeName} → ${m.gateName}`), el('span', { class: `badge status-${o.status}` }, o.status.replace('_', ' '))),
          el('div', { class: 'row muted' },
            el('span', {}, o.mode === 'FLEX' ? `Flexible +${o.max_extra_wait} min · ${fmtMoney(o.reward)}` : 'Standard'),
            el('span', {}, `by ${fmtTime(o.latest_delivery_at)}`)),
        ),
      );
    }
  }

  reset() {
    this.engine.holdTime = false;
    Object.assign(this.state, { step: 'menu', cart: new Map(), order: null, selected: 'STANDARD' });
    this.trackedStatus = null;
    this.waveKey = '';
    this.render();
    this.refreshWave();
  }
}
