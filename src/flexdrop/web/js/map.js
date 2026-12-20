// Street map: the Studio site plan drawn to scale with named hostels, restaurants and Instamart
// stores, plus delivery partners and live routes (Leaflet, bundled locally, no map tiles).
//
// The Studio world is a compressed representation of IIITDM Kurnool and Kurnool city, so it is
// drawn from its own plan instead of over real map tiles, which would not line up with it.

import { colorFor, el, shortId, fmtSaving } from './util.js';

const M_PER_DEG = 111195;

export class CampusMap {
  constructor(container, engine) {
    this.engine = engine;
    this.container = container;
    this.ready = typeof window.L !== 'undefined';
    if (!this.ready) {
      container.append(el('p', { class: 'muted', style: 'padding:16px' }, 'Map library failed to load.'));
      return;
    }
    const L = window.L;
    const world = engine.world;
    const center = world.center || averageCenter(world.stores);
    container.classList.add('plan');
    this.map = L.map(container, { zoomControl: true, preferCanvas: true, zoomSnap: 0.25, attributionControl: false })
      .setView([center.lat, center.lng], 16);
    this.statics = L.layerGroup().addTo(this.map);
    this.storeLabels = [];
    if (world.site_plan) this.drawPlan(world.site_plan, center);
    this.drawPlaces();
    this.routes = L.layerGroup().addTo(this.map);
    this.riders = L.layerGroup().addTo(this.map);
    this.pending = L.layerGroup().addTo(this.map);
    this.map.on('zoomend', () => this.labelStores());
    this.addFocusControl();
    this.fitted = false;
  }

  /** Scene units (x east, z south) to latitude/longitude, as the server does it. */
  latlng(x, z) {
    const c = this.engine.world.center;
    const u = this.engine.world.site_plan.unit_m;
    return [c.lat - (z * u) / M_PER_DEG, c.lng + (x * u) / (M_PER_DEG * Math.cos((c.lat * Math.PI) / 180))];
  }

  drawPlan(plan) {
    const L = window.L;
    const add = (layer) => layer.addTo(this.statics);
    const k = plan.campus;
    add(L.rectangle([this.latlng(k.x0, k.z1), this.latlng(k.x1, k.z0)], { color: '#b91c1c', weight: 2, dashArray: '6 4', fillColor: '#dcead2', fillOpacity: 0.8, interactive: false }));
    const style = { highway: ['#f59e0b', 9], street: ['#ffffff', 7], lane: ['#ffffff', 5], campus: ['#ffffff', 5] };
    for (const road of plan.roads) {
      const pts = road.pts.map(([x, z]) => this.latlng(x, z));
      if (road.closed) pts.push(pts[0]);
      const [color, weight] = style[road.kind] || style.street;
      add(L.polyline(pts, { color, weight, opacity: 1, interactive: false }));
    }
    const label = (x, z, text) => add(L.tooltip({ permanent: true, direction: 'center', className: 'area-label' }).setLatLng(this.latlng(x, z)).setContent(text));
    label(0, -96, `${this.engine.world.campus || 'Campus'}`);
    label(-135, 30, 'NH 40');
    label(-135, -515, `${this.engine.world.city || 'City'} city`);
    label(-135, -183, 'Nandyal Checkpost');
  }

  drawPlaces() {
    const L = window.L;
    const world = this.engine.world;
    for (const s of world.stores) {
      const food = s.category === 'FOOD';
      const marker = L.circleMarker([s.lat, s.lng], { radius: 6, color: '#fff', weight: 1.5, fillColor: food ? '#fc8019' : '#1f4fd1', fillOpacity: 1 })
        .bindTooltip(s.name, { direction: this.storeLabels.length % 2 ? 'bottom' : 'top', className: `place-label${food ? '' : ' store'}` })
        .addTo(this.statics);
      this.storeLabels.push({ marker, text: s.name });
    }
    for (const g of world.gates || []) {
      if (world.site_plan && Number.isFinite(g.x)) {
        const [w, h] = g.on_campus ? [9, 11] : [8, 8];
        L.rectangle([this.latlng(g.x - w / 2, g.z + h / 2), this.latlng(g.x + w / 2, g.z - h / 2)], { color: '#1d4ed8', weight: 1, fillColor: '#93b4f8', fillOpacity: 0.9, interactive: false }).addTo(this.statics);
      }
      L.circleMarker([g.lat, g.lng], { radius: 4, color: '#fff', weight: 1.5, fillColor: '#2563eb', fillOpacity: 1 })
        .bindTooltip(g.on_campus ? g.id : g.name, { permanent: true, direction: (g.fx || 0) > 0 ? 'left' : (g.fx || 0) < 0 ? 'right' : 'top', className: 'gate-label', offset: [(g.fx || 0) * -10, 0] })
        .addTo(this.statics);
    }
    this.labelStores();
  }

  /** Restaurant names stay visible once there is room for them; otherwise they show on hover. */
  labelStores() {
    const permanent = this.map.getZoom() >= 16;
    if (permanent === this.permanentLabels) return;
    this.permanentLabels = permanent;
    for (const { marker, text } of this.storeLabels) {
      const { direction, className } = marker.getTooltip().options;
      marker.unbindTooltip().bindTooltip(text, { direction, className, permanent });
    }
  }

  focus(where) {
    if (!this.ready) return;
    const world = this.engine.world;
    const campus = (world.gates || []).filter((g) => g.on_campus);
    const points = where === 'campus' ? campus : [...world.stores, ...(world.gates || [])];
    if (where === 'city' && world.stores.length) {
      // close enough for restaurant names to show; drag to move around the city
      const c = averageCenter(world.stores.filter((s) => s.category === 'FOOD'));
      this.map.setView([c.lat, c.lng], 16);
    } else if (points.length) this.map.fitBounds(points.map((p) => [p.lat, p.lng]), { padding: [50, 50], maxZoom: 17 });
  }

  addFocusControl() {
    const L = window.L;
    const control = L.control({ position: 'topright' });
    control.onAdd = () => {
      const box = el('div', { class: 'map-focus' },
        [['campus', 'Hostels'], ['city', 'Restaurants'], ['all', 'Everything']].map(([key, text]) => el('button', { type: 'button', onclick: () => this.focus(key) }, text)));
      L.DomEvent.disableClickPropagation(box);
      return box;
    };
    control.addTo(this.map);
  }

  /** Call when the map becomes visible: Leaflet cannot measure a hidden container. */
  invalidate() {
    if (!this.ready) return;
    setTimeout(() => {
      this.map.invalidateSize();
      if (!this.fitted && this.container.offsetWidth > 0) {
        this.focus('campus');
        this.fitted = true;
      }
    }, 60);
  }

  render() {
    if (!this.ready) return;
    const L = window.L;
    const engine = this.engine;
    this.routes.clearLayers();
    this.riders.clearLayers();
    this.pending.clearLayers();

    const busy = new Set();
    for (const plan of engine.activePlans()) {
      busy.add(plan.partner_id);
      const color = colorFor(plan.plan_id);
      const grouped = plan.order_ids.length > 1;
      const start = engine.partnerStart.get(plan.plan_id) || engine.partners.get(plan.partner_id)?.location;
      const path = [];
      if (start) path.push([start.lat, start.lng]);
      for (const s of plan.stops) path.push([s.location.lat, s.location.lng]);
      L.polyline(path, { color, weight: grouped ? 3.5 : 1.5, opacity: grouped ? 0.65 : 0.35, dashArray: plan.status === 'PROPOSED' ? '6 6' : null })
        .bindTooltip(`Plan ${shortId(plan.plan_id)} · ${plan.order_ids.length} order(s) · ${fmtSaving(plan.expected_savings)}`)
        .addTo(this.routes);
      const pos = engine.riderPosition(plan);
      if (pos) {
        L.circleMarker([pos.lat, pos.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#7c3aed', fillOpacity: 1 })
          .bindTooltip(`Delivery partner ${plan.partner_id} · ${plan.order_ids.length} order(s)`)
          .addTo(this.riders);
      }
    }
    for (const p of engine.partners.values()) {
      if (busy.has(p.id) || p.status === 'OFFLINE') continue;
      L.circleMarker([p.location.lat, p.location.lng], { radius: 3, color: '#fff', weight: 1, fillColor: '#9aa1ad', fillOpacity: 0.9 })
        .bindTooltip(`Delivery partner ${p.id} (idle)`)
        .addTo(this.riders);
    }
    // pending orders waiting at stores (held for a wave or not yet ready)
    const waiting = new Map();
    for (const o of engine.orders.values()) {
      if (o.status !== 'PENDING') continue;
      const store = engine.world.stores.find((s) => s.id === o.store_id);
      if (!store) continue;
      const w = waiting.get(store.id) || { store, n: 0, flex: 0 };
      waiting.set(store.id, { store, n: w.n + 1, flex: w.flex + (o.mode === 'FLEX' ? 1 : 0) });
    }
    for (const { store, n, flex } of waiting.values()) {
      L.circleMarker([store.lat, store.lng], { radius: 8 + 2 * Math.min(n, 6), color: '#f59e0b', weight: 2, fill: false, dashArray: '3 3' })
        .bindTooltip(`${store.name}: ${n} waiting (${flex} flexible)`)
        .addTo(this.pending);
    }
  }
}

function averageCenter(points) {
  if (!points.length) return { lat: 12.9716, lng: 77.5946 };
  const lat = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const lng = points.reduce((s, p) => s + p.lng, 0) / points.length;
  return { lat, lng };
}
