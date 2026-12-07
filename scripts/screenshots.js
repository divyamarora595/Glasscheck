// Takes the README screenshots from the real tool running on the demo pages. Nothing here is drawn by hand.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { launch, audit } from '../src/audit.js';

const shots = 'docs/screenshots', work = mkdtempSync(join(tmpdir(), 'glasscheck-shots-'));
mkdirSync(shots, { recursive: true });
const cli = (page, dir) => spawnSync('node', ['bin/glasscheck.js', page, '--out', dir], { stdio: 'ignore' }); // exit 1 is expected on the failing demo
cli('demo/glass-fail.html', join(work, 'fail'));
cli('demo/glass-pass.html', join(work, 'pass'));

const browser = await launch();
const open = async (file, height = 900) => {
  const page = await browser.newPage({ viewport: { width: 1280, height }, colorScheme: 'dark' });
  await page.goto(pathToFileURL(file).href);
  await page.waitForTimeout(1800); // let the entrance animation and the one glow pulse finish
  return page;
};

let page = await open(join(work, 'fail/report.html'));
await page.screenshot({ path: `${shots}/report-hero.png` });
await page.locator('section.glass').nth(1).screenshot({ path: `${shots}/report-fix.png` });
await page.close();

page = await open(join(work, 'pass/report.html'));
await page.screenshot({ path: `${shots}/report-pass.png` });
await page.close();

// Before is the real overlay of the failing page. After is the same page with the suggested opacity applied.
copyFileSync(join(work, 'fail/overlay-dark.png'), `${shots}/before.png`);
const before = await audit(browser, pathToFileURL(resolve('demo/glass-fail.html')).href, { scheme: 'dark' });
const alpha = before.panels[0].minAlpha;
const fixed = join(work, 'glass-fixed.html');
writeFileSync(fixed, readFileSync('demo/glass-fail.html', 'utf8').replace('rgba(16, 16, 22, 0.18)', `rgba(16, 16, 22, ${alpha})`));
const after = await audit(browser, pathToFileURL(fixed).href, { scheme: 'dark', overlay: `${shots}/after.png` });
await browser.close();
console.log(`suggested alpha ${alpha}, after the fix ${after.summary.pass} of ${after.summary.texts} pass`);
