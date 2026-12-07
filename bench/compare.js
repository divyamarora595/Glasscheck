// Compares Glasscheck with axe-core on the demo pages, and measures time and memory.
// Writes docs/test-results/benchmark.json and benchmark.md. Every number comes from this run.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn, execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import { launch, audit } from '../src/audit.js';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const pages = readdirSync('demo').filter((f) => f.endsWith('.html')).sort();
const browser = await launch();
const chromeVersion = browser.version();
const rows = [];

for (const name of pages) {
  const url = pathToFileURL(resolve('demo', name)).href;
  const page = await browser.newPage({ colorScheme: 'dark', viewport: { width: 1280, height: 800 } });
  await page.goto(url);
  await page.addScriptTag({ path: axePath });
  let t = performance.now();
  const axe = await page.evaluate(() => axe.run(document, { runOnly: ['color-contrast'] }));
  const axeMs = performance.now() - t;
  await page.close();

  t = performance.now();
  const gc = await audit(browser, url, { scheme: 'dark' });
  const gcMs = performance.now() - t;

  const count = (list) => list.reduce((n, r) => n + r.nodes.length, 0);
  rows.push({
    page: name,
    axe: { fail: count(axe.violations), pass: count(axe.passes), needsReview: count(axe.incomplete), ms: Math.round(axeMs) },
    glasscheck: { fail: gc.summary.fail, pass: gc.summary.pass, skippedHidden: gc.summary.skipped, fixesFound: gc.summary.fixable, ms: Math.round(gcMs) },
  });
}
await browser.close();

// Cold start in a fresh process, with memory of this process and of every Chrome process summed while it runs.
const child = `
import { launch, audit } from './src/audit.js';
const t = performance.now(); const b = await launch();
await audit(b, ${JSON.stringify(pathToFileURL(resolve('demo/glass-fail.html')).href)}, { scheme: 'dark' });
await b.close();
console.log(JSON.stringify({ ms: Math.round(performance.now() - t), nodeMaxRssMb: +(process.resourceUsage().maxRSS / 1024).toFixed(1) }));`;
const cold = await new Promise((done) => {
  const p = spawn('node', ['--input-type=module', '-e', child], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '', peak = { rss: 0, pss: 0 };
  p.stdout.on('data', (d) => { out += d; });
  // shortcut: Chrome memory comes from /proc, so it is Linux only, port it if other systems need the number.
  const timer = process.platform === 'linux' && setInterval(() => {
    // PSS splits shared pages between processes, so the sum is real memory. RSS counts shared pages once per process.
    const sum = { rss: 0, pss: 0 };
    for (const pid of execSync("pgrep -f chrome || true", { encoding: 'utf8' }).split('\n').filter(Boolean)) {
      try { const t = readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8'); sum.rss += +t.match(/^Rss:\s+(\d+)/m)[1]; sum.pss += +t.match(/^Pss:\s+(\d+)/m)[1]; } catch { /* process ended */ }
    }
    peak = { rss: Math.max(peak.rss, sum.rss), pss: Math.max(peak.pss, sum.pss) };
  }, 50);
  p.on('close', () => { clearInterval(timer); done({ ...JSON.parse(out), chromePeakPssMb: timer ? +(peak.pss / 1024).toFixed(1) : null, chromePeakRssSummedMb: timer ? +(peak.rss / 1024).toFixed(1) : null }); });
});

const result = {
  date: new Date().toISOString(), node: process.version, chrome: chromeVersion, os: `${os.type()} ${os.release()}`, cpus: os.cpus().length,
  note: 'One run per page after the browser is warm. Cold start is one fresh process on demo/glass-fail.html, dark mode, one scheme.',
  pages: rows, coldStart: cold,
};
mkdirSync('docs/test-results', { recursive: true });
writeFileSync('docs/test-results/benchmark.json', JSON.stringify(result, null, 2));

const line = (r) => `- ${r.page}\n  - axe-core, ${r.axe.fail} fail, ${r.axe.pass} pass, ${r.axe.needsReview} needs review, ${r.axe.ms} ms\n  - Glasscheck, ${r.glasscheck.fail} fail, ${r.glasscheck.pass} pass, ${r.glasscheck.skippedHidden} hidden skipped, ${r.glasscheck.fixesFound} panel fix found, ${r.glasscheck.ms} ms`;
writeFileSync('docs/test-results/benchmark.md', `# Benchmark\n\nRun on ${result.date.slice(0, 10)}. Node ${result.node}, Chrome ${chromeVersion}, ${result.os}, ${result.cpus} CPUs.\n\n${rows.map(line).join('\n')}\n\nCold start on glass-fail.html in a fresh process took ${cold.ms} ms. The Node process peaked at ${cold.nodeMaxRssMb} MB. ${cold.chromePeakPssMb === null ? 'Chrome memory was not measured, because the sampling reads /proc and works on Linux only.' : `All Chrome processes together peaked at ${cold.chromePeakPssMb} MB of real memory (PSS). Summed RSS, which counts shared pages more than once, was ${cold.chromePeakRssSummedMb} MB.`}\n\n${result.note}\n`);
console.log(JSON.stringify({ pages: rows.map((r) => [r.page, r.axe, r.glasscheck]), coldStart: cold }));
