import { chromium } from 'playwright-core';
import { decodePng } from './png.js';
import { worstOver, required, hex } from './contrast.js';

const MAX_HEIGHT = 16000; // shortcut: Chrome cannot capture taller pages in one shot, split the capture if this ever matters

// Chrome flags that cut memory by about a fifth and change no result. Measured in docs/test-results/benchmark.md.
const ARGS = ['--disable-gpu', '--disable-extensions', '--disable-background-networking', '--disable-sync', '--disable-default-apps', '--no-first-run',
  '--mute-audio', '--disable-dev-shm-usage', '--renderer-process-limit=1', '--disable-component-update', '--disable-features=Translate,MediaRouter,OptimizationHints'];

export async function launch() {
  const exe = process.env.GLASSCHECK_CHROME;
  if (exe) return chromium.launch({ executablePath: exe, args: ARGS });
  try { return await chromium.launch({ channel: 'chrome', args: ARGS }); } catch { return chromium.launch({ args: ARGS }); }
}

// Runs inside the page. Lists every visible text run with its colour, size, line boxes and the
// nearest translucent panel behind it. Elements are kept in window.__gc so later steps can find them.
function collect() {
  const px = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const parse = (s) => {
    const m = s.match(/^rgba?\(([^)]+)\)$/);
    if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
    px.clearRect(0, 0, 1, 1); px.fillStyle = s; px.fillRect(0, 0, 1, 1); // colour(), oklch() and friends
    const d = px.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255];
  };
  const sel = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body && parts.length < 3; e = e.parentElement) {
      let s = e.tagName.toLowerCase();
      if (e.id) { parts.unshift(s + '#' + e.id); break; }
      if (e.classList.length) s += '.' + e.classList[0];
      parts.unshift(s);
    }
    return parts.join(' > ');
  };
  window.scrollTo(0, 0);
  window.__gc = []; window.__gcPanels = [];
  const byEl = new Map(), walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    const el = n.parentElement;
    if (!n.nodeValue.trim() || !el || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(el.tagName) || el.closest('[disabled],[aria-disabled="true"],[inert]')) continue;
    // Leading and trailing spaces paint nothing, so leave them out. Otherwise the box can reach into a neighbour, such as a badge border.
    const v = n.nodeValue, start = v.search(/\S/), end = v.length - v.match(/\s*$/)[0].length;
    const range = document.createRange(); range.setStart(n, start); range.setEnd(n, end);
    const rects = [...range.getClientRects()].filter((r) => r.width >= 1 && r.height >= 1);
    if (!rects.length || getComputedStyle(el).visibility === 'hidden') continue;
    if (!byEl.has(el)) byEl.set(el, []);
    byEl.get(el).push(...rects.map((r) => ({ x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height })));
  }
  const panelIds = new Map(), items = [];
  for (const [el, rects] of byEl) {
    const cs = getComputedStyle(el);
    const fill = parse(cs.webkitTextFillColor || cs.color), fg = parse(cs.color);
    let opacity = 1;
    for (let e = el; e; e = e.parentElement) opacity *= parseFloat(getComputedStyle(e).opacity);
    let panel = null;
    for (let e = el; e; e = e.parentElement) {
      const bg = parse(getComputedStyle(e).backgroundColor);
      if (bg[3] === 0) continue;
      if (bg[3] < 1) {
        if (!panelIds.has(e)) { panelIds.set(e, window.__gcPanels.length); window.__gcPanels.push(e); }
        panel = { id: panelIds.get(e), rgb: bg.slice(0, 3), a: bg[3], selector: sel(e) };
      }
      break; // the first painted background decides. An opaque one means no glass.
    }
    items.push({
      selector: sel(el), text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 48),
      fg: fill[3] === 0 ? fg.slice(0, 3) : fill.slice(0, 3), alpha: (fill[3] === 0 ? fg[3] : fill[3]) * opacity,
      px: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight, 10) || 400,
      rects: rects.slice(0, 30), panel,
      hidden: !el.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true }), // closed <details> keeps layout boxes but paints nothing
    });
  }
  return { items, height: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight), width: document.documentElement.scrollWidth };
}

const HIDE_TEXT = `*, *::before, *::after { -webkit-text-fill-color: transparent !important; -webkit-text-stroke: 0 !important;
  text-shadow: none !important; caret-color: transparent !important; animation: none !important; transition: none !important; }`;

const union = (rects, W, H) => {
  const x0 = Math.max(0, Math.floor(Math.min(...rects.map((r) => r.x)))), y0 = Math.max(0, Math.floor(Math.min(...rects.map((r) => r.y))));
  const x1 = Math.min(W, Math.ceil(Math.max(...rects.map((r) => r.x + r.w)))), y1 = Math.min(H, Math.ceil(Math.max(...rects.map((r) => r.y + r.h))));
  return { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) };
};

// Worst contrast over all of an item's line boxes. clip tells where the image sits on the page.
function measure(img, item, clip = { x: 0, y: 0 }) {
  let worst = null;
  for (const r of item.rects) {
    const w = worstOver(img, { x: r.x - clip.x, y: r.y - clip.y, w: r.w, h: r.h }, item.fg, item.alpha);
    if (w && (!worst || w.ratio < worst.ratio)) worst = w;
  }
  return worst;
}

const passes = (item, m, level) => m && m.ratio >= required(item, level);

export async function audit(browser, url, { scheme = 'dark', level = 'AA', width = 1280, height = 800, reducedTransparency = false, overlay = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: scheme, reducedMotion: 'reduce' });
  try {
    const page = await ctx.newPage();
    if (reducedTransparency) { // one call sets every media feature, so colour scheme is repeated here
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-transparency', value: 'reduce' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    }
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const { items, height: pageH, width: pageW } = await page.evaluate(collect);
    const H = Math.min(pageH, MAX_HEIGHT), W = pageW;
    const truncated = pageH > MAX_HEIGHT;

    await page.evaluate((css) => { const s = document.createElement('style'); s.id = 'gc-hide'; s.textContent = css; document.head.append(s); }, HIDE_TEXT);
    const shoot = (clip) => page.screenshot({ type: 'png', fullPage: true, clip, animations: 'disabled', caret: 'hide' }).then(decodePng);
    const full = await shoot({ x: 0, y: 0, width: W, height: H });

    // Text with no painted pixels, for example inside a closed <details>, cannot be read, so it is skipped and counted.
    const all = items.filter((it) => it.alpha > 0);
    const findings = all.filter((it) => !it.hidden).map((it) => {
      const m = measure(full, it), req = required(it, level);
      return { ...it, m, req, ok: !!passes(it, m, level) };
    }).filter((f) => f.m), skipped = all.length - findings.length;

    // For each panel that holds failing text, find the lowest background opacity that makes all its text pass.
    const panels = [];
    const byPanel = new Map();
    for (const f of findings) if (f.panel) (byPanel.get(f.panel.id) ?? byPanel.set(f.panel.id, []).get(f.panel.id)).push(f);
    for (const [id, group] of byPanel) {
      if (group.every((f) => f.ok)) continue;
      const { rgb, a, selector } = group[0].panel;
      const clip = union(group.flatMap((f) => f.rects), W, H);
      const original = await page.evaluate((i) => { const s = window.__gcPanels[i].style; return [s.getPropertyValue('background-color'), s.getPropertyPriority('background-color')]; }, id);
      const tryAlpha = async (alpha) => {
        await page.evaluate(([i, c]) => window.__gcPanels[i].style.setProperty('background-color', c, 'important'), [id, `rgba(${rgb.join(',')},${alpha})`]);
        const img = await shoot(clip);
        return group.every((f) => passes(f, measure(img, f, clip), level));
      };
      const entry = { selector, rgb, current: a, minAlpha: null, css: null, reason: null, count: group.filter((f) => !f.ok).length };
      if (!(await tryAlpha(1))) entry.reason = 'Text colour fails on the solid panel colour. Change the text colour or the panel colour.';
      else {
        let lo = a, hi = 1;
        for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (await tryAlpha(mid)) hi = mid; else lo = mid; }
        let best = Math.min(1, Math.ceil(hi * 100) / 100);
        while (best < 1 && !(await tryAlpha(best))) best = Math.min(1, +(best + 0.01).toFixed(2));
        entry.minAlpha = best;
        entry.css = `background-color: rgba(${rgb.map(Math.round).join(', ')}, ${best});`;
      }
      await page.evaluate(([i, [v, p]]) => { const s = window.__gcPanels[i].style; v ? s.setProperty('background-color', v, p) : s.removeProperty('background-color'); }, [id, original]);
      panels.push(entry);
    }

    if (overlay) {
      await page.evaluate(() => document.getElementById('gc-hide').remove());
      await page.evaluate((fs) => {
        const box = document.createElement('div');
        box.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none';
        for (const f of fs) {
          const colour = f.ok ? '#3ddc97' : '#ff5d73';
          for (const r of f.rects) {
            const d = document.createElement('div');
            d.style.cssText = `position:absolute;left:${r.x - 2}px;top:${r.y - 2}px;width:${r.w + 4}px;height:${r.h + 4}px;outline:2px solid ${colour};border-radius:4px`;
            box.append(d);
          }
          const r = f.rects[0], l = document.createElement('div');
          l.textContent = f.label;
          l.style.cssText = `position:absolute;left:${r.x + r.w + 8}px;top:${r.y + Math.max(0, (r.h - 16) / 2)}px;font:600 11px/16px ui-monospace,Menlo,Consolas,monospace;padding:0 6px;border-radius:4px;background:#0b0b0e;color:${colour};white-space:nowrap`;
          box.append(l);
        }
        document.body.append(box);
      }, findings.map((f) => ({ rects: f.rects, ok: f.ok, label: f.m ? `${(Math.floor(f.m.ratio * 100) / 100).toFixed(2)}:1` : 'n/a' })));
      await page.screenshot({ path: overlay, fullPage: true, clip: { x: 0, y: 0, width: W, height: H }, animations: 'disabled' });
    }

    const out = findings.map((f) => ({
      selector: f.selector, text: f.text, ratio: f.m ? Math.floor(f.m.ratio * 100) / 100 : null, required: f.req, pass: f.ok,
      foreground: hex(f.fg), worstBackground: f.m ? hex(f.m.bg) : null, size: f.px, weight: f.weight, panel: f.panel ? f.panel.selector : null,
    }));
    const fail = out.filter((f) => !f.pass).length;
    return { url, scheme, level, reducedTransparency, truncated, page: { width: W, height: H }, summary: { texts: out.length, pass: out.length - fail, fail, skipped, fixable: panels.filter((p) => p.minAlpha !== null).length }, findings: out, panels };
  } finally { await ctx.close(); }
}
