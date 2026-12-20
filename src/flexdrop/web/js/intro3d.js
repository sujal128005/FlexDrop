// Opening scene, built from simple shapes with soft studio lighting: a delivery partner rides in,
// the box opens, three orders drop inside, the lid closes and the scooter rides off.
import * as THREE from '../vendor/three/three.module.min.js';

export const LENGTH = 4.0; // seconds of 3D action before the logo takes over

const clamp = (v) => Math.min(1, Math.max(0, v));
const span = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = (k) => 1 - (1 - k) ** 3;
const easeIn = (k) => k ** 3;
const easeInOut = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
const back = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;

const paint = (color, rough = 0.32, coat = 0.9) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: coat, clearcoatRoughness: 0.25 });
const matte = (color, rough = 0.7) => new THREE.MeshStandardMaterial({ color, roughness: rough });

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A side profile (x, y) pushed out to `depth` with soft bevelled edges. */
function slab(draw, depth, bevel = 0.09) {
  const shape = new THREE.Shape();
  draw(shape);
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, depth - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5, curveSegments: 28 });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  return g;
}

function rounded(w, h, d, r = 0.1) {
  const x = -w / 2;
  const y = -h / 2;
  return slab((s) => {
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
  }, d, Math.min(r, d / 2.4, 0.09));
}

/** A rounded limb from one point to another. */
function limb(from, to, radius, material) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const m = mesh(new THREE.CapsuleGeometry(radius, a.distanceTo(b), 8, 20), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return m;
}

function printed(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * 400);
  canvas.height = Math.round(h * 400);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  draw(canvas.getContext('2d'), canvas.width, canvas.height, () => { map.needsUpdate = true; });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false }));
}

function wheel(x) {
  const g = new THREE.Group();
  const spin = new THREE.Group();
  spin.add(mesh(new THREE.TorusGeometry(0.4, 0.17, 24, 48), matte('#2a2c34', 0.55)));
  spin.add(mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.22, 40).rotateX(Math.PI / 2), paint('#e7e9ee', 0.25)));
  for (let i = 0; i < 3; i += 1) {
    const spoke = mesh(new THREE.BoxGeometry(0.48, 0.07, 0.25), matte('#a9aebb', 0.4));
    spoke.rotation.z = (i * Math.PI) / 3;
    spin.add(spoke);
  }
  spin.add(mesh(new THREE.SphereGeometry(0.09, 20, 14), paint('#f4660a'), 0, 0, 0.12));
  g.add(spin);
  g.position.set(x, 0.57, 0);
  g.userData.spin = spin;
  return g;
}

function scooter() {
  const all = new THREE.Group();
  const body = new THREE.Group();
  all.add(body);
  const orange = paint('#f4640a');
  const deep = paint('#cc4a05');
  const dark = matte('#2a2c34', 0.6);

  const rear = wheel(-1.45);
  const front = wheel(1.55);
  all.add(rear, front);

  // rear body: a rounded shell with an arch over the wheel
  body.add(mesh(slab((s) => {
    s.moveTo(-2.12, 0.72);
    s.bezierCurveTo(-2.18, 1.3, -1.7, 1.45, -1.2, 1.42);
    s.lineTo(-0.15, 1.38);
    s.bezierCurveTo(0.2, 1.3, 0.14, 0.75, 0.02, 0.5);
    s.lineTo(-0.82, 0.5);
    s.bezierCurveTo(-0.9, 1.3, -2.0, 1.3, -2.12, 0.72);
  }, 0.86, 0.16), orange));
  body.add(mesh(rounded(1.25, 0.2, 0.62, 0.08), dark, 0.45, 0.55, 0));
  body.add(mesh(rounded(1.05, 0.22, 0.6, 0.11), dark, -0.45, 1.52, 0));
  // front leg shield
  body.add(mesh(slab((s) => {
    s.moveTo(0.86, 0.46);
    s.bezierCurveTo(1.05, 0.55, 0.86, 1.6, 1.2, 2.14);
    s.lineTo(1.5, 2.1);
    s.bezierCurveTo(1.3, 1.6, 1.52, 1.05, 1.42, 0.62);
    s.quadraticCurveTo(1.2, 0.4, 0.86, 0.46);
  }, 0.8, 0.14), orange));
  body.add(mesh(slab((s) => {
    s.moveTo(1.02, 0.9);
    s.bezierCurveTo(1.25, 1.4, 1.95, 1.3, 2.18, 0.86);
    s.lineTo(1.98, 0.76);
    s.bezierCurveTo(1.75, 1.08, 1.4, 1.14, 1.2, 0.82);
    s.lineTo(1.02, 0.9);
  }, 0.56, 0.08), deep));
  for (const z of [-0.27, 0.27]) body.add(limb([1.28, 1.95, z * 0.6], [1.56, 0.6, z], 0.055, matte('#8b909c', 0.35)));
  body.add(limb([1.3, 2.02, 0], [1.16, 2.3, 0], 0.09, deep));
  body.add(limb([1.14, 2.32, -0.5], [1.14, 2.32, 0.5], 0.055, dark));
  const lamp = mesh(new THREE.SphereGeometry(0.15, 28, 20), new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd96b', emissiveIntensity: 0.6 }), 1.47, 1.92, 0);
  lamp.scale.set(0.7, 1, 1);
  body.add(lamp);

  // rider
  const jacket = matte('#2d5f92', 0.55);
  const trousers = matte('#343b4d', 0.65);
  const skin = matte('#c98b60', 0.6);
  for (const z of [-0.22, 0.22]) {
    body.add(limb([-0.35, 1.72, z * 0.8], [0.45, 1.55, z], 0.17, trousers));
    body.add(limb([0.45, 1.55, z], [0.66, 0.82, z], 0.14, trousers));
    body.add(mesh(rounded(0.42, 0.18, 0.24, 0.08), dark, 0.76, 0.72, z));
  }
  body.add(limb([-0.38, 1.9, 0], [-0.02, 2.5, 0], 0.33, jacket));
  for (const z of [-0.38, 0.38]) {
    body.add(limb([0, 2.52, z], [0.48, 2.16, z * 1.1], 0.12, jacket));
    body.add(limb([0.48, 2.16, z * 1.1], [1.08, 2.33, z], 0.1, jacket));
    body.add(mesh(new THREE.SphereGeometry(0.11, 20, 14), skin, 1.12, 2.33, z));
  }
  body.add(mesh(new THREE.SphereGeometry(0.3, 36, 26), skin, 0.14, 3.02, 0));
  const helmet = mesh(new THREE.SphereGeometry(0.38, 40, 26, 0, Math.PI * 2, 0, Math.PI * 0.58), orange, 0.11, 3.08, 0);
  helmet.rotation.z = 0.12;
  body.add(helmet);
  const visor = mesh(new THREE.SphereGeometry(0.39, 36, 12, Math.PI * 0.7, Math.PI * 0.6, Math.PI * 0.38, Math.PI * 0.17), paint('#1f2430', 0.1, 1), 0.11, 3.08, 0);
  body.add(visor);

  // delivery box: open-topped walls and a lid hinged at the back
  const box = new THREE.Group();
  box.position.set(-1.62, 1.47, 0);
  const wall = paint('#f97316', 0.38);
  const inner = matte('#7a3208', 0.9);
  box.add(mesh(rounded(1.42, 0.14, 1.12, 0.06), wall, 0, 0.07, 0));
  for (const z of [-0.52, 0.52]) box.add(mesh(rounded(1.42, 1.18, 0.1, 0.1), wall, 0, 0.6, z));
  for (const x of [-0.66, 0.66]) box.add(mesh(new THREE.BoxGeometry(0.1, 1.14, 0.98), wall, x, 0.6, 0));
  const floor = mesh(new THREE.BoxGeometry(1.24, 0.02, 0.94), inner, 0, 0.16, 0);
  box.add(floor);
  const badge = printed(0.72, 0.72, (g, w, h, done) => {
    const img = new Image();
    img.onload = () => { g.drawImage(img, 0, 0, w, h); done(); };
    img.src = 'img/logo.svg';
  });
  badge.position.set(0, 0.62, 0.576);
  box.add(badge);
  const lid = new THREE.Group();
  lid.position.set(-0.71, 1.2, 0);
  lid.add(mesh(rounded(1.48, 0.2, 1.18, 0.09), orange, 0.74, 0.08, 0));
  lid.add(mesh(rounded(0.4, 0.07, 0.2, 0.03), dark, 0.74, 0.2, 0));
  box.add(lid);
  body.add(box);

  all.userData = { body, lid, box, wheels: [rear, front] };
  return all;
}

function parcel(label, color) {
  const g = new THREE.Group();
  g.add(mesh(rounded(0.68, 0.74, 0.46, 0.07), matte(color, 0.85)));
  g.add(mesh(rounded(0.7, 0.13, 0.48, 0.04), matte(new THREE.Color(color).multiplyScalar(0.82), 0.85), 0, 0.34, 0));
  g.add(mesh(new THREE.TorusGeometry(0.15, 0.028, 12, 32, Math.PI), matte('#8a4b1c'), 0, 0.4, 0));
  const tag = printed(0.56, 0.24, (c, w, h, done) => {
    const write = () => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#fff';
      c.beginPath();
      c.roundRect(0, 0, w, h, 18);
      c.fill();
      c.fillStyle = '#6e2c04';
      c.font = `800 ${label.length > 7 ? 40 : 52}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, w / 2, h / 2 + 3);
      done();
    };
    write();
    document.fonts?.load('800 40px "Plus Jakarta Sans"').then(write);
  });
  tag.position.set(0, -0.06, 0.245);
  g.add(tag);
  return g;
}

/** Soft studio surroundings, so glossy paint has something to reflect. */
function studio(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#d9d4d0');
  const panel = (color, w, h, x, y, z) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    room.add(p);
  };
  panel('#ffffff', 7, 4, -4, 5, 4);
  panel('#ffffff', 3, 7, 6, 2, 1);
  panel('#ffd9bd', 8, 3, 0, -4, 3);
  return new THREE.PMREMGenerator(renderer).fromScene(room, 0.03).texture;
}

export function createIntro(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  scene.environmentIntensity = 0.62;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight('#ffffff', '#ffd2ae', 0.45));
  const key = new THREE.DirectionalLight('#ffffff', 1.25);
  key.position.set(-3, 9, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 7, bottom: -5 });
  scene.add(key);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), new THREE.ShadowMaterial({ opacity: 0.11 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const rider = scooter();
  scene.add(rider);
  const { body, lid, box, wheels } = rider.userData;
  const parcels = [['Biryani', '#dba46a'], ['Dosa', '#cf9258'], ['Instamart', '#e6b886']].map(([label, color], i) => {
    const p = parcel(label, color);
    p.userData = { from: new THREE.Vector3(-3.55 + i * 1.75, 4.6 + (i === 1 ? 0.4 : 0), 0.15), go: 1.45 + i * 0.4 };
    scene.add(p);
    return p;
  });
  const mouth = new THREE.Vector3(-1.62, 3.5, 0);
  const inside = new THREE.Vector3(-1.62, 2.06, 0);

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(15, 4.3 / (tan * camera.aspect)); // keep the scene inside narrow screens
    camera.position.set(0.26, 0.2, 0.96).normalize().multiplyScalar(distance).add(new THREE.Vector3(-0.25, 2.3, 0));
    camera.lookAt(-0.25, 2.3, 0);
    camera.updateProjectionMatrix();
  }

  /** Draw the scene as it looks `t` seconds after the start. */
  function render(t) {
    const arrive = easeOut(span(t, 0, 1.1));
    const leave = easeIn(span(t, 3.2, 3.95));
    rider.position.x = -13 * (1 - arrive) + 14 * leave;
    for (const w of wheels) w.userData.spin.rotation.z = -rider.position.x / 0.57;
    // dips forward as it brakes, squats as it pulls away, bounces as each order lands
    body.rotation.z = -0.045 * Math.sin(Math.PI * span(t, 0.75, 1.35)) + 0.05 * Math.sin(Math.PI * span(t, 3.15, 3.7));
    let squash = 0;
    lid.rotation.z = 2.0 * back(span(t, 1.05, 1.4)) * (1 - easeInOut(span(t, 2.85, 3.1)));
    for (const [i, p] of parcels.entries()) {
      const { from, go } = p.userData;
      const show = back(span(t, 0.75 + i * 0.12, 1.1 + i * 0.12));
      const k = span(t, go, go + 0.58);
      if (k < 0.62) {
        const a = easeInOut(k / 0.62);
        p.position.lerpVectors(from, mouth, a);
        p.position.y += Math.sin(Math.PI * a) * 0.55 + (k === 0 ? Math.sin(t * 5 + i * 2) * 0.07 : 0);
      } else {
        p.position.lerpVectors(mouth, inside, easeIn((k - 0.62) / 0.38));
      }
      const fit = 1 - 0.12 * span(k, 0.4, 0.62);
      p.scale.setScalar(Math.max(0.001, show) * fit);
      p.rotation.set(0, -0.25 * (1 - span(k, 0.3, 0.62)), (i - 1) * 0.12 * (1 - span(k, 0.2, 0.62)));
      p.visible = show > 0.001 && k < 1;
      squash += Math.sin(Math.PI * span(t, go + 0.55, go + 0.75));
    }
    box.scale.set(1 + 0.05 * squash, 1 - 0.06 * squash, 1 + 0.05 * squash);
    renderer.render(scene, camera);
  }

  resize();
  return { render, resize, dispose: () => renderer.dispose() };
}
