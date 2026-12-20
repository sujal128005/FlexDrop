// Calls to the sandbox Swiggy MCP servers (same tool names and arguments as Swiggy's reference),
// with a visible trace so a reviewer can see which tool runs at which step of the journey.

import { clear, el } from './util.js';

export function swiggyItemId(name) {
  return `itm_${[...name.toLowerCase()].map((c) => (/[a-z0-9]/.test(c) ? c : '_')).join('')}`;
}

export class SandboxMcp {
  constructor(engine, box) {
    this.engine = engine;
    this.box = box;
    this.enabled = Boolean(engine.world.site_plan);
    this.id = 0;
    this.trace = [];
  }

  /** A failed sandbox call is shown in the trace but never blocks the order. */
  async call(server, tool, args = {}, headers = {}) {
    if (!this.enabled) return null;
    this.id += 1;
    const started = performance.now();
    let data = null;
    let ok = false;
    try {
      const out = await this.engine.api.post(
        `/sandbox/mcp/${server}`,
        { jsonrpc: '2.0', id: this.id, method: 'tools/call', params: { name: tool, arguments: args } },
        { 'Mcp-Session-Id': this.engine.tag, ...headers },
      );
      ok = Boolean(out.result && !out.result.isError);
      data = out.result?.structuredContent?.data ?? null;
    } catch (e) {
      console.warn(`sandbox MCP ${tool} failed`, e);
    }
    this.trace.unshift({ server, tool, ok, ms: Math.round(performance.now() - started) });
    this.trace = this.trace.slice(0, 8);
    this.render();
    return data;
  }

  render() {
    if (!this.box) return;
    clear(this.box);
    for (const t of this.trace) {
      this.box.append(el('li', { class: t.ok ? '' : 'err' }, el('code', {}, `${t.server}.${t.tool}`), el('span', { class: 'muted' }, t.ok ? `${t.ms} ms` : 'failed')));
    }
  }
}
