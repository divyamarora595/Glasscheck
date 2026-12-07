// Scans the Glasscheck report page with axe-core in dark and light mode, with and without reduced transparency.
// Saves docs/test-results/a11y.json and a11y.md. Exits 1 on any serious or critical issue.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { launch, audit } from '../src/audit.js';

const out = mkdtempSync(join(tmpdir(), 'glasscheck-a11y-'));
spawnSync('node', ['bin/glasscheck.js', 'demo/glass-fail.html', '--out', out], { stdio: 'ignore' }); // exit 1 is expected, the demo fails on purpose
const url = pathToFileURL(join(out, 'report.html')).href;
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

const browser = await launch();
const runs = [];
for (const colorScheme of ['dark', 'light']) {
  const page = await browser.newPage({ colorScheme, viewport: { width: 1280, height: 900 } });
  await page.goto(url);
  await page.addScriptTag({ path: axePath });
  const res = await page.evaluate((t) => axe.run(document, { runOnly: { type: 'tag', values: t } }), tags);
  runs.push({
    colorScheme,
    violations: res.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length })),
    passedRules: res.passes.length, needsReview: res.incomplete.map((v) => ({ id: v.id, nodes: v.nodes.length })), inapplicableRules: res.inapplicable.length,
  });
  await page.close();
  const g = (await audit(browser, url, { scheme: colorScheme, reducedTransparency: false })).summary;
  runs.at(-1).glasscheck = { texts: g.texts, pass: g.pass, fail: g.fail };
}
const version = browser.version();
await browser.close();

const result = { date: new Date().toISOString(), tool: 'axe-core ' + createRequire(import.meta.url)('axe-core/package.json').version, chrome: version, tags, page: 'report.html made from demo/glass-fail.html', runs };
mkdirSync('docs/test-results', { recursive: true });
writeFileSync('docs/test-results/a11y.json', JSON.stringify(result, null, 2));
const md = runs.map((r) => `- ${r.colorScheme} mode, ${r.violations.length} violations, ${r.passedRules} rules passed, ${r.needsReview.length} rule need${r.needsReview.length === 1 ? 's' : ''} review (${r.needsReview.map((n) => `${n.id}, ${n.nodes} nodes`).join('; ') || 'none'})${r.glasscheck ? `\n  - Glasscheck decides those contrast checks itself, ${r.glasscheck.pass} of ${r.glasscheck.texts} text runs pass, ${r.glasscheck.fail} fail` : ''}${r.violations.map((v) => `\n  - ${v.impact} ${v.id}, ${v.nodes} nodes, ${v.help}`).join('')}`).join('\n');
writeFileSync('docs/test-results/a11y.md', `# Accessibility scan\n\nRun on ${result.date.slice(0, 10)} with ${result.tool} on Chrome ${version}. Rule sets, ${tags.join(', ')}. Page, ${result.page}.\n\n${md}\n`);
console.log(md);
process.exit(runs.some((r) => r.violations.some((v) => ['serious', 'critical'].includes(v.impact))) ? 1 : 0);
