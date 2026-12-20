// A visible guide cursor for the Auto tour: it glides to a control, pulses, and then the control is used.
const SVG = '<svg viewBox="0 0 28 34" width="28" height="34" xmlns="http://www.w3.org/2000/svg"><path d="M3 2l20 14-9 1.800 5.200 10.200-4 2-5.200-10.200L3 25z" fill="#ff5200" stroke="#fff" stroke-width="2.200" stroke-linejoin="round"/></svg>';

let node = null;
let x = -60;
let y = -60;

function ensure() {
  if (node) return node;
  node = document.createElement('div');
  node.id = 'fd-cursor';
  node.innerHTML = `${SVG}<span class="ring"></span>`;
  document.body.append(node);
  place(-60, -60, 0);
  return node;
}

function place(nx, ny, ms) {
  x = nx;
  y = ny;
  node.style.transitionDuration = `${ms}ms`;
  node.style.transform = `translate(${nx}px, ${ny}px)`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Glide to the middle of an element (scrolling it into view first). Resolves when it has arrived. */
export async function cursorTo(target, ms = 900) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return false;
  ensure();
  node.classList.add('on');
  const r0 = el.getBoundingClientRect();
  if (r0.top < 70 || r0.bottom > window.innerHeight - 40) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  await sleep(r0.top < 70 || r0.bottom > window.innerHeight - 40 ? 450 : 30);
  const r = el.getBoundingClientRect();
  const tx = Math.min(window.innerWidth - 30, Math.max(4, r.left + Math.min(r.width / 2, 120)));
  const ty = Math.min(window.innerHeight - 40, Math.max(4, r.top + r.height / 2));
  if (x < 0) place(window.innerWidth * 0.6, window.innerHeight * 0.7, 0); // first appearance: start on screen
  await sleep(20);
  place(tx, ty, ms);
  await sleep(ms + 40);
  return true;
}

/** Pulse where the cursor is, as a click would. */
export async function cursorClick() {
  if (!node) return;
  node.classList.remove('click');
  void node.offsetWidth;
  node.classList.add('click');
  await sleep(260);
}

export function cursorHide() {
  if (!node) return;
  node.classList.remove('on');
  place(x, y, 0);
}
