// Operations dashboard: KPIs, controls, decision log, plans table (map lives in map.js).

import { clear, colorFor, el, fmtMoney, fmtNum, fmtPct, fmtTime, shortId, toast } from './util.js';

export class Ops {
  constructor(engine, map) {
    this.engine = engine;
    this.map = map;
    this.kpis = document.getElementById('kpis');
    this.logBox = document.getElementById('log');
    this.tableBody = document.querySelector('#plans-table tbody');
    this.count = document.getElementById('plans-count');
    this.optStatus = document.getElementById('opt-status');
    this.killBtn = document.getElementById('btn-kill');

    // every button says what it is doing while it works, then what happened
    const guard = (btn, busy, fn) => btn.addEventListener('click', async () => {
      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = busy;
      try {
        const done = await fn(btn);
        if (done) toast(done, 'ok');
      } catch (e) {
        toast(e.message, 'err');
      } finally {
        btn.disabled = false;
        btn.textContent = label;
        this.render();
      }
    });
    guard(document.getElementById('btn-gen'), 'Generating…', async (btn) => {
      const res = await engine.generateNow(10, (i, n) => { btn.textContent = `Generating ${i}/${n}…`; });
      return `${res.created} orders placed, ${res.flex} joined a wave`;
    });
    guard(document.getElementById('btn-opt'), 'Optimising…', async () => {
      const out = await engine.optimizeNow();
      return `Optimiser: ${out.plans.length} plan(s), ${out.held_order_ids.length} held for a wave`;
    });
    guard(document.getElementById('btn-delay'), 'Delaying…', async () => {
      const res = await engine.injectDelay();
      return res ? `Restaurant delayed. Re-optimiser: ${res.action}` : 'No unstarted plan to delay yet. Generate orders first.';
    });
    this.killBtn.addEventListener('click', async () => {
      const pausing = !engine.killSwitch;
      const sure = await confirmDialog(
        pausing ? 'Pause FlexDrop for everyone?' : 'Resume FlexDrop?',
        pausing
          ? 'No new flexible offers are shown and every order falls back to standard dispatch until you resume.'
          : 'Flexible offers and coordinated dispatch start again.',
      );
      if (!sure) return;
      this.killBtn.disabled = true;
      try { await engine.toggleKill(); } catch (e) { toast(e.message, 'err'); } finally { this.killBtn.disabled = false; }
    });
    engine.onChange(() => this.render());
  }

  render() {
    this.renderKpis();
    this.renderLog();
    this.renderPlans();
    this.map?.render();
    const k = this.engine.killSwitch;
    this.killBtn.textContent = k ? 'Resume FlexDrop (paused)' : 'Pause FlexDrop';
    this.killBtn.classList.toggle('on', k);
    const last = this.engine.lastOpt;
    this.optStatus.textContent = last
      ? `Last run ${fmtTime(last.as_of)} · ${last.mode} · ${last.status} · ${last.latency_ms.toFixed(0)} ms · ` +
        `held ${last.held_order_ids.length}, waiting for food ${last.deferred_order_ids.length}`
      : 'Optimiser idle - advance the clock or press "Run optimiser".';
  }

  renderKpis() {
    const m = this.engine.metrics || {};
    const plans = [...this.engine.plans.values()];
    const grouped = plans.filter((p) => p.order_ids.length > 1);
    const savings = plans.reduce((s, p) => s + Math.max(0, p.expected_savings), 0);
    const active = this.engine.activePlans().length;
    const orders = [...this.engine.orders.values()];
    const pending = orders.filter((o) => o.status === 'PENDING').length;
    // before the first delivery the server has nothing to measure; say so instead of "n/a"
    const planned = plans.reduce((s, p) => s + p.order_ids.length, 0);
    const shared = grouped.reduce((s, p) => s + p.order_ids.length, 0);
    const coordinated = planned ? shared / planned : null; // live view: share of planned orders on multi-order routes
    const onTime = m.on_time_rate;
    const cards = [
      ['Orders', fmtNum(m.orders_total), `${pending} waiting · ${m.orders_delivered ?? 0} delivered`],
      ['On-time', onTime === null || onTime === undefined ? '...' : fmtPct(onTime), onTime === null || onTime === undefined ? 'after the first delivery' : 'delivered inside the approved window (live demo, includes any delay you inject)', true],
      ['Coordinated', coordinated === null ? '...' : fmtPct(coordinated), `of planned orders · ${grouped.length} multi-order routes`, true],
      ['Saving vs solo', fmtMoney(savings), 'planned, all routes', true],
      ['Flexible uptake', m.offer_acceptance_rate === null || m.offer_acceptance_rate === undefined ? '...' : fmtPct(m.offer_acceptance_rate), `${m.flex_orders ?? 0} flexible orders`],
      ['Active routes', fmtNum(active), `opt. P95 ${fmtNum(m.optimization_latency_p95_ms)} ms`],
    ];
    clear(this.kpis);
    for (const [label, value, sub, good] of cards) {
      this.kpis.append(el('div', { class: `kpi ${good ? 'good' : ''}` },
        el('div', { class: 'k-label' }, label), el('div', { class: 'k-value' }, value), el('div', { class: 'k-sub' }, sub)));
    }
  }

  renderLog() {
    clear(this.logBox);
    for (const entry of this.engine.logEntries.slice(0, 40)) {
      this.logBox.append(el('li', { class: entry.kind }, el('span', { class: 't' }, fmtTime(entry.t)), entry.text));
    }
    if (!this.engine.logEntries.length) {
      this.logBox.append(el('li', {}, 'Decisions will appear here. Try "Generate 10 orders", then advance the clock.'));
    }
  }

  renderPlans() {
    const plans = [...this.engine.plans.values()].slice(0, 40);
    this.count.textContent = `(${this.engine.plans.size} in the last 48 h, newest first)`;
    clear(this.tableBody);
    if (!plans.length) {
      this.tableBody.append(el('tr', {}, el('td', { colspan: 8, class: 'muted' }, 'No plans yet.')));
      return;
    }
    for (const p of plans) {
      const flexUsed = Object.values(p.flex_allocation).reduce((a, b) => a + b, 0);
      this.tableBody.append(
        el('tr', {},
          el('td', {}, el('span', { class: 'swatch', style: `background:${colorFor(p.plan_id)}` }), shortId(p.plan_id), p.version > 1 ? ` v${p.version}` : ''),
          el('td', {}, p.partner_id),
          el('td', {}, p.order_ids.map(shortId).join(', ')),
          el('td', {}, p.kind === 'FALLBACK' ? 'late-risk fallback' : p.order_ids.length > 1 ? 'coordinated' : 'single'),
          el('td', {}, el('span', { class: `badge status-${p.status}` }, p.status.replace('_', ' '))),
          el('td', {}, fmtMoney(p.cost_total, 1)),
          el('td', { class: p.expected_savings > 0 ? 'pos' : '' }, fmtMoney(p.expected_savings, 1)),
          el('td', {}, `${flexUsed.toFixed(1)} min`),
        ),
      );
    }
  }
}

/** In-page confirmation for actions that affect every customer. */
function confirmDialog(title, text) {
  const modal = document.getElementById('confirm');
  const yes = document.getElementById('confirm-yes');
  const no = document.getElementById('confirm-no');
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-text').textContent = text;
  modal.classList.remove('hidden');
  no.focus();
  return new Promise((resolve) => {
    const done = (answer) => () => {
      modal.classList.add('hidden');
      yes.onclick = null;
      no.onclick = null;
      resolve(answer);
    };
    yes.onclick = done(true);
    no.onclick = done(false);
  });
}
