// Renders assets/logo.png and assets/social.png from assets/logo.svg with the same Chrome the tool uses.
import { readFileSync, writeFileSync } from 'node:fs';
import { launch } from '../src/audit.js';

const logo = readFileSync('assets/logo.svg', 'utf8');
const browser = await launch();

const icon = await browser.newPage({ viewport: { width: 512, height: 512 } });
await icon.setContent(`<body style="margin:0;background:transparent">${logo.replace('<svg ', '<svg width="512" height="512" ')}</body>`);
writeFileSync('assets/logo.png', await icon.screenshot({ omitBackground: true }));

const social = await browser.newPage({ viewport: { width: 1280, height: 640 } });
await social.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><style>
  body{margin:0;width:1280px;height:640px;display:flex;align-items:center;gap:56px;padding:0 96px;box-sizing:border-box;color:#ececf0;font:20px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;
    background:radial-gradient(700px 420px at 8% 0%,rgba(255,181,71,.2),transparent 65%),radial-gradient(600px 420px at 100% 100%,rgba(124,92,255,.18),transparent 65%),#0b0b0e}
  svg{width:240px;height:240px;flex:none}
  h1{margin:0;font-size:104px;line-height:1;letter-spacing:-.03em}h1 span{color:#ffb547}
  p{margin:20px 0 0;color:#a1a1ad;font-size:30px;max-width:640px}
  code{font:600 24px ui-monospace,Menlo,Consolas,monospace;color:#ececf0;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);padding:8px 16px;border-radius:12px;display:inline-block;margin-top:28px}
</style><body>${logo.replace('<svg ', '<svg aria-hidden="true" ')}<div><h1>Glass<span>check</span></h1><p>Contrast checker for text on glass, blur and gradients.</p><code>glasscheck page.html</code></div></body></html>`);
writeFileSync('assets/social.png', await social.screenshot());
await browser.close();
