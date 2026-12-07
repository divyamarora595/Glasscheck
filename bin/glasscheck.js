#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, audit } from '../src/audit.js';
import { renderText, renderHtml } from '../src/report.js';

const HELP = `glasscheck <url or file> [options]

Checks text contrast on glass, blur and gradients by reading real pixels.

  --scheme <light|dark|both>   colour scheme to test, default both
  --level <AA|AAA>             WCAG level, default AA
  --reduced-transparency       also test with prefers-reduced-transparency set
  --size <WxH>                 viewport, default 1280x800
  --out <dir>                  report folder, default ./glasscheck-report
  --json                       print the JSON report and nothing else
  -h, --help                   show this help

Exit code is 0 when everything passes, 1 when any text fails, 2 on error.`;

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      scheme: { type: 'string', default: 'both' }, level: { type: 'string', default: 'AA' },
      'reduced-transparency': { type: 'boolean', default: false }, size: { type: 'string', default: '1280x800' },
      out: { type: 'string', default: 'glasscheck-report' }, json: { type: 'boolean', default: false }, help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help || positionals.length !== 1) { console.log(HELP); process.exit(values.help ? 0 : 2); }
  const schemes = values.scheme === 'both' ? ['dark', 'light'] : [values.scheme];
  if (!schemes.every((s) => s === 'dark' || s === 'light')) throw new Error('--scheme must be light, dark or both');
  if (!['AA', 'AAA'].includes(values.level)) throw new Error('--level must be AA or AAA');
  const m = values.size.match(/^(\d+)x(\d+)$/);
  if (!m) throw new Error('--size must look like 1280x800');

  const source = positionals[0], url = /^[a-z][a-z0-9+.-]*:\/\//i.test(source) ? source : pathToFileURL(resolve(source)).href;
  const out = resolve(values.out);
  mkdirSync(out, { recursive: true });

  const browser = await launch();
  const runs = [], overlays = [];
  try {
    for (const scheme of schemes) for (const rt of values['reduced-transparency'] ? [false, true] : [false]) {
      const file = join(out, `overlay-${scheme}${rt ? '-reduced-transparency' : ''}.png`);
      runs.push(await audit(browser, url, { scheme, level: values.level, width: +m[1], height: +m[2], reducedTransparency: rt, overlay: file }));
      overlays.push(file);
    }
  } finally { await browser.close(); }

  const files = { json: join(out, 'report.json'), html: join(out, 'report.html') };
  writeFileSync(files.json, JSON.stringify({ source, runs }, null, 2));
  writeFileSync(files.html, renderHtml(runs, source, overlays.map((f) => readFileSync(f).toString('base64'))));
  console.log(values.json ? JSON.stringify({ source, runs }, null, 2) : renderText(runs, source, { html: relative(process.cwd(), files.html) }));
  process.exit(runs.some((r) => r.summary.fail) ? 1 : 0);
} catch (e) {
  console.error('glasscheck: ' + e.message);
  process.exit(2);
}
