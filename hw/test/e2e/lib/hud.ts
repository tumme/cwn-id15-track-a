import type { Page } from '@playwright/test';

export interface HudCheck {
  ok: boolean;
  label: string;
}

export interface HudState {
  id: string;
  title: string;
  step: string;
  checks: HudCheck[];
  t0: number;
  mode: string;
  verdict?: 'PASS' | 'FAIL' | 'BLOCKED';
  verdictText?: string;
}

/**
 * Overlay drawn at the bottom of every page so each GIF frame shows the Test Case id, the current
 * step, the latest assertions, real elapsed seconds and a copy of the page's `build-stamp`
 * (the real footer is below the fold on long pages). State lives in sessionStorage so it survives
 * navigation inside the app; the Node side pushes updates with page.evaluate.
 */
export const HUD_INIT = `(() => {
  const KEY = '__sg_hud';
  function load() {
    try { const raw = sessionStorage.getItem(KEY); if (raw) return JSON.parse(raw); } catch (e) {}
    return window.__sgHudState || null;
  }
  function esc(s) { return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
  function render() {
    const st = load();
    if (!st || !document.body) return;
    let el = document.getElementById('sg-hud');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sg-hud';
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;pointer-events:none;' +
        'background:rgba(2,6,23,0.90);color:#e2e8f0;font:12px/1.35 ui-monospace,Menlo,Consolas,monospace;' +
        'padding:6px 10px;border-top:2px solid #38bdf8;';
      document.body.appendChild(el);
    }
    const t = ((Date.now() - st.t0) / 1000).toFixed(1);
    const stampEl = document.querySelector('[data-testid="build-stamp"]');
    const stamp = stampEl ? stampEl.textContent.trim() : '(page has no build-stamp)';
    const checks = (st.checks || []).slice(-4).map((c) =>
      '<span style="color:' + (c.ok ? '#4ade80' : '#f87171') + '">' + (c.ok ? '\\u2713 ' : '\\u2717 ') + esc(c.label) + '</span>').join('&nbsp;&nbsp; ');
    let verdict = '';
    if (st.verdict) {
      verdict = '<div style="margin-top:2px;font-weight:700;color:' + (st.verdict === 'PASS' ? '#4ade80' : st.verdict === 'BLOCKED' ? '#fbbf24' : '#f87171') + '">' +
        esc(st.verdict + (st.verdictText ? ' \\u00b7 ' + st.verdictText : '')) + '</div>';
    }
    el.innerHTML =
      '<div style="display:flex;justify-content:space-between;gap:8px"><b style="color:#38bdf8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
      esc(st.id) + ' \\u00b7 ' + esc(st.title) + '</b><span style="white-space:nowrap">t+' + t + ' s \\u00b7 ' + esc(st.mode) + '</span></div>' +
      '<div style="color:#fbbf24;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">\\u25b6 ' + esc(st.step || '') + '</div>' +
      '<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (checks || '&nbsp;') + '</div>' +
      verdict +
      '<div style="color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">build-stamp: ' + esc(stamp) + '</div>';
  }
  window.__sgHudSet = function (st) {
    window.__sgHudState = st;
    try { sessionStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {}
    render();
  };
  if (!window.__sgHudTimer) {
    window.__sgHudTimer = setInterval(render, 200);
    document.addEventListener('DOMContentLoaded', render);
  }
})();`;

export class Hud {
  readonly state: HudState;

  constructor(private readonly page: Page, id: string, title: string, mode: string) {
    this.state = { id, title, step: 'start', checks: [], t0: Date.now(), mode };
  }

  async sync(): Promise<void> {
    try {
      await this.page.evaluate(
        ([init, st]) => {
          const w = window as unknown as { __sgHudSet?: (s: unknown) => void };
          // eslint-disable-next-line no-eval
          if (!w.__sgHudSet) (0, eval)(init as string);
          w.__sgHudSet!(st);
        },
        [HUD_INIT, this.state] as const,
      );
    } catch {
      /* page navigating; the init script redraws from sessionStorage */
    }
  }

  async step(text: string): Promise<void> {
    this.state.step = text;
    await this.sync();
  }

  async check(c: HudCheck): Promise<void> {
    this.state.checks.push(c);
    await this.sync();
  }

  async verdict(v: 'PASS' | 'FAIL' | 'BLOCKED', text = ''): Promise<void> {
    this.state.verdict = v;
    this.state.verdictText = text;
    await this.sync();
  }
}
