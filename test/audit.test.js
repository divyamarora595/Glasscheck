import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { launch, audit } from '../src/audit.js';

const demo = (name) => pathToFileURL(resolve('demo', name)).href;
const bin = resolve('bin/glasscheck.js');
const tmp = mkdtempSync(join(tmpdir(), 'glasscheck-'));
let browser;
before(async () => { browser = await launch(); });
after(async () => { await browser.close(); });

test('glass card that fails gets a minimal opacity, and the fix holds when applied', async () => {
  const r = await audit(browser, demo('glass-fail.html'), { scheme: 'dark' });
  assert.equal(r.summary.fail, 5);
  assert.equal(r.panels.length, 1);
  const { minAlpha, current } = r.panels[0];
  assert.ok(minAlpha > current && minAlpha < 1, `expected an alpha between ${current} and 1, got ${minAlpha}`);

  const withAlpha = (a) => {
    const file = join(tmp, `alpha-${a}.html`);
    writeFileSync(file, readFileSync('demo/glass-fail.html', 'utf8').replace('rgba(16, 16, 22, 0.18)', `rgba(16, 16, 22, ${a})`));
    return pathToFileURL(file).href;
  };
  const fixed = await audit(browser, withAlpha(minAlpha), { scheme: 'dark' });
  assert.equal(fixed.summary.fail, 0, 'suggested opacity must pass');
  const lower = await audit(browser, withAlpha(+(minAlpha - 0.02).toFixed(2)), { scheme: 'dark' });
  assert.ok(lower.summary.fail > 0, 'two steps lower must still fail, so the answer is close to the minimum');
});

test('the same card passes in light mode, so scheme is really switched', async () => {
  const r = await audit(browser, demo('glass-fail.html'), { scheme: 'light' });
  assert.equal(r.summary.fail, 0);
});

test('reduced transparency is applied and changes the result', async () => {
  const plain = await audit(browser, demo('glass-fail.html'), { scheme: 'dark' });
  const reduced = await audit(browser, demo('glass-fail.html'), { scheme: 'dark', reducedTransparency: true });
  assert.equal(plain.summary.fail, 5);
  assert.equal(reduced.summary.fail, 0);
});

test('readable glass passes in both schemes', async () => {
  for (const scheme of ['dark', 'light']) assert.equal((await audit(browser, demo('glass-pass.html'), { scheme })).summary.fail, 0, scheme);
});

test('level AAA is stricter than AA', async () => {
  const aa = await audit(browser, demo('glass-pass.html'), { scheme: 'dark', level: 'AA' });
  const aaa = await audit(browser, demo('glass-pass.html'), { scheme: 'dark', level: 'AAA' });
  assert.ok(aaa.findings.every((f, i) => f.required >= aa.findings[i].required));
  assert.ok(aaa.findings.some((f, i) => f.required > aa.findings[i].required));
});

async function axeColorContrast(url) {
  const page = await browser.newPage();
  await page.goto(url);
  await page.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') });
  const res = await page.evaluate(() => axe.run(document, { runOnly: ['color-contrast'] }));
  await page.close();
  return res;
}

test('on a solid background our ratio matches axe-core', async () => {
  const ours = await audit(browser, demo('solid-fail.html'), { scheme: 'dark' });
  const axe = await axeColorContrast(demo('solid-fail.html'));
  const node = axe.violations[0].nodes[0];
  const axeRatio = node.any[0].data.contrastRatio;
  const mine = ours.findings.find((f) => !f.pass);
  assert.ok(Math.abs(mine.ratio - axeRatio) <= 0.01, `ours ${mine.ratio}, axe ${axeRatio}`);
  assert.equal(ours.panels.length, 0, 'an opaque card has no glass to fix');
});

test('on a gradient axe cannot decide, but we do', async () => {
  const axe = await axeColorContrast(demo('gradient-hero.html'));
  assert.equal(axe.violations.length, 0);
  assert.ok(axe.incomplete.length > 0, 'axe should mark the gradient text as needs review');
  const ours = await audit(browser, demo('gradient-hero.html'), { scheme: 'dark' });
  assert.equal(ours.summary.fail, 2);
  assert.ok(ours.findings.every((f) => f.ratio !== null));
});

test('the cli exits 1 on failure, 0 on pass, 2 on bad input, and writes the report files', () => {
  const run = (...args) => spawnSync('node', [bin, ...args], { encoding: 'utf8' });
  const out = join(tmp, 'cli');
  const bad = run('demo/glass-fail.html', '--scheme', 'dark', '--out', out);
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /FIX\s+main\.card\s+background-color: rgba\(16, 16, 22, 0\.\d+\);/);
  for (const f of ['report.html', 'report.json', 'overlay-dark.png']) assert.ok(readFileSync(join(out, f)).length > 1000, f);
  assert.equal(run('demo/glass-pass.html', '--out', join(tmp, 'ok')).status, 0);
  assert.equal(run('demo/glass-pass.html', '--scheme', 'purple').status, 2);
  assert.equal(run().status, 2);
  const json = JSON.parse(run('demo/glass-pass.html', '--json', '--scheme', 'dark', '--out', join(tmp, 'json')).stdout);
  assert.equal(json.runs[0].summary.fail, 0);
});

test('text nobody can see is skipped, not failed, and opens up when the details open', async () => {
  const page = (open) => { const f = join(tmp, `details-${open}.html`); writeFileSync(f, `<!doctype html><title>t</title><body style="background:#fff"><details${open ? ' open' : ''}><summary style="color:#000">More</summary><p style="color:#fff">White on white</p></details>`); return pathToFileURL(f).href; };
  const closed = await audit(browser, page(false), { scheme: 'dark' });
  assert.deepEqual([closed.summary.fail, closed.summary.skipped], [0, 1]);
  const open = await audit(browser, page(true), { scheme: 'dark' });
  assert.deepEqual([open.summary.fail, open.summary.skipped], [1, 0]);
});

test('leading and trailing spaces are not measured, so a bright neighbour beside them does not count', async () => {
  // The white strip sits only under the spaces, never under a letter. Before 730fe57 the text box took in the spaces and this failed.
  const f = join(tmp, 'spaces.html');
  writeFileSync(f, `<!doctype html><title>t</title><body style="margin:0;background:#000"><p style="margin:0;white-space:pre;font:20px monospace;color:#fff;background:linear-gradient(to right,#fff 0 30px,#000 30px)">      Gate B12      </p>`);
  const r = await audit(browser, pathToFileURL(f).href, { scheme: 'dark' });
  assert.deepEqual([r.summary.texts, r.summary.fail], [1, 0]);
});

test('the report page passes its own audit in every mode', async () => {
  const out = join(tmp, 'dogfood');
  spawnSync('node', [bin, 'demo/glass-fail.html', '--out', out]); // both schemes, so one section is all pass with its table closed
  const url = pathToFileURL(join(out, 'report.html')).href;
  for (const scheme of ['dark', 'light']) for (const reducedTransparency of [false, true]) {
    const r = await audit(browser, url, { scheme, reducedTransparency });
    assert.equal(r.summary.fail, 0, `${scheme} reducedTransparency=${reducedTransparency}: ${r.findings.filter((f) => !f.pass).map((f) => f.text + ' ' + f.ratio + ' ' + JSON.stringify({ selector: f.selector, foreground: f.foreground, worstBackground: f.worstBackground, size: f.size, weight: f.weight, panel: f.panel })).join(', ')}`);
  }
});
