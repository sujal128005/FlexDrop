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
    this.map = L.map(container, { zoomControl: true, preferCanvas: true, zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 50, wheelDebounceTime: 12, attributionControl: false, fadeAnimation: false })
      .setView([center.lat, center.lng], 16);
    this.statics = L.layerGroup().addTo(this.map);
    this.storeLabels = [];
    if (world.site_plan) this.drawPlan(world.site_plan, center);
    this.drawPlaces();
    this.routes = L.layerGroup().addTo(this.map);
    this.riders = L.layerGroup().addTo(this.map);
    this.pending = L.layerGroup().addTo(this.map);
    this.addFocusControl();
    this.addNote();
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
    const rect = (x0, z0, x1, z1, style) => add(L.rectangle([this.latlng(x0, z1), this.latlng(x1, z0)], { interactive: false, ...style }));
    const k = plan.campus;
    // river, then the campus plateau with its lawns
    rect(-420, plan.river_z[0], 420, plan.river_z[1], { stroke: false, fillColor: '#b8d9f0', fillOpacity: 1 });
    rect(k.x0, k.z0, k.x1, k.z1, { color: '#c6563f', weight: 1.5, dashArray: '5 4', fillColor: '#dfeccf', fillOpacity: 1 });
    rect(k.x0 + 6, k.z0 + 6, 30, k.z1 - 6, { stroke: false, fillColor: '#cfe3bc', fillOpacity: 0.9 });
    // city buildings, two per block side, as the 3D city places them
    const { xs, zs } = plan.city;
    const building = { stroke: false, fillColor: '#e3ddd2', fillOpacity: 1 };
    for (const z of zs) {
      for (let c = 0; c < xs.length - 1; c += 1) {
        const mid = (xs[c] + xs[c + 1]) / 2;
        for (const side of [-1, 1]) {
          for (const dx of [-11, 11]) rect(mid + dx - 8, z + side * 19.5 - 5.5, mid + dx + 8, z + side * 19.5 + 5.5, building);
        }
      }
    }
    // hostel wings (same positions as the 3D campus)
    for (const [x, z] of [[32, -64], [32, -36], [64, -64], [64, -36], [32, 48], [32, 76], [64, 48], [64, 76]]) {
      rect(x - 9, z - 6, x + 9, z + 6, { color: '#b8aa96', weight: 1, fillColor: '#ece4d6', fillOpacity: 1 });
    }
    // roads: grey casing under white surface, drawn widest first
    const style = { highway: ['#f6b24a', 10], street: ['#ffffff', 6], lane: ['#ffffff', 4], campus: ['#ffffff', 5] };
    const lines = plan.roads.map((road) => {
      const pts = road.pts.map(([x, z]) => this.latlng(x, z));
      if (road.closed) pts.push(pts[0]);
      return { pts, ...(style[road.kind] ? { color: style[road.kind][0], weight: style[road.kind][1] } : { color: '#fff', weight: 6 }) };
    });
    for (const l of lines) add(L.polyline(l.pts, { color: l.color === '#ffffff' ? '#c9ccd3' : '#d58a1c', weight: l.weight + 2.5, opacity: 1, interactive: false, lineCap: 'round' }));
    for (const l of lines) add(L.polyline(l.pts, { color: l.color, weight: l.weight, opacity: 1, interactive: false, lineCap: 'round' }));
    const label = (x, z, text) => add(L.tooltip({ permanent: true, direction: 'center', className: 'area-label' }).setLatLng(this.latlng(x, z)).setContent(text));
    label(0, -96, `${this.engine.world.campus || 'Campus'}`);
    label(-135, 30, 'NH 40');
    label(-135, -515, `${this.engine.world.city || 'City'} city`);
    label(-135, -183, 'Nandyal Checkpost');
    label(0, (plan.river_z[0] + plan.river_z[1]) / 2, 'River');
    const spot = (x, z, kind, name) => this.pin(this.latlng(x, z), kind, name, 'landmark');
    spot(plan.temple[0], plan.temple[1], 'temple', 'Hill temple');
    spot(plan.fort[0], plan.fort[1], 'fort', 'Fort');
    spot(plan.roundabout[0], plan.roundabout[1], 'clock', 'Clock tower');
  }

  /** Swiggy-style place pin: a round picture badge, a small dot on the spot, the name underneath. */
  pin(latlng, kind, name, group) {
    const L = window.L;
    const icons = {
      food: '<path d="M7 3v7a2 2 0 0 0 2 2v9M11 3v7M7 7h4M16 3c-2 2-3 5-3 8h3v10"/>',
      mart: '<path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/>',
      hostel: '<path d="M4 20V9l8-5 8 5v11zM9 20v-6h6v6"/>',
      gate: '<path d="M4 20V8M20 20V8M4 8h16M8 20v-8h8v8"/>',
      temple: '<path d="M12 3l3 5H9zM7 9h10l1 4H6zM6 13h12v7H6z"/>',
      fort: '<path d="M4 20V8h3v2h3V8h4v2h3V8h3v12zM10 20v-5h4v5"/>',
      clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
    };
    const html = `<div class="pin ${kind} ${group}"><span class="bubble"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icons[kind] || icons.gate}</svg></span><span class="dot"></span><span class="name" title="${name}">${name}</span></div>`;
    return L.marker(latlng, { icon: L.divIcon({ className: 'pin-wrap', html, iconSize: [0, 0] }), keyboard: false, riseOnHover: true }).addTo(this.statics);
  }

  drawPlaces() {
    const world = this.engine.world;
    for (const s of world.stores) {
      const food = s.category === 'FOOD';
      this.pin([s.lat, s.lng], food ? 'food' : 'mart', s.name, food ? 'eatery' : 'mart');
    }
    for (const g of world.gates || []) {
      this.pin([g.lat, g.lng], g.on_campus ? 'hostel' : 'gate', g.on_campus ? g.id : g.name, g.on_campus ? 'hostel' : 'place');
    }
    this.map.on('zoomend', () => this.zoomClasses());
    this.zoomClasses();
  }

  /** Names are shown once there is room: hostels and landmarks early, eateries when zoomed in. */
  zoomClasses() {
    const z = this.map.getZoom();
    const c = this.map.getContainer().classList;
    c.toggle('z-names-hostel', z >= 15.5);
    c.toggle('z-names-eatery', z >= 16);
    c.toggle('z-small', z < 15);
  }

  focus(where) {
    if (!this.ready) return;
    const world = this.engine.world;
    const campus = (world.gates || []).filter((g) => g.on_campus);
    const points = where === 'campus' ? campus : [...world.stores, ...(world.gates || [])];
    if (where === 'city' && world.stores.length) {
      // close enough for restaurant names to show; drag to move around the city
      const c = averageCenter(world.stores.filter((s) => s.category === 'FOOD'));
      this.map.setView([c.lat, c.lng], 16.25);
    } else if (points.length) this.map.fitBounds(points.map((p) => [p.lat, p.lng]), { padding: [50, 50], maxZoom: 17 });
  }

  /** A small "i" button: the note about this being a schematic opens on click, not all the time. */
  addNote() {
    const L = window.L;
    const control = L.control({ position: 'bottomleft' });
    control.onAdd = () => {
      const box = el('div', { class: 'map-info' });
      const note = el('div', { class: 'map-note hidden' }, 'Schematic map drawn from the same plan as the 3D campus. It does not replicate the actual street map.');
      const btn = el('button', { type: 'button', class: 'map-info-btn', 'aria-label': 'About this map', title: 'About this map' }, 'i');
      btn.addEventListener('click', () => note.classList.toggle('hidden'));
      box.append(note, btn);
      L.DomEvent.disableClickPropagation(box);
      return box;
    };
    control.addTo(this.map);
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
