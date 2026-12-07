const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const title = (r) => `${r.scheme[0].toUpperCase() + r.scheme.slice(1)} mode${r.reducedTransparency ? ', reduced transparency' : ''}`;
const fmt = (r) => r.toFixed(2) + ':1';

export function renderText(runs, source, files) {
  const out = [`glasscheck  ${source}  WCAG ${runs[0].level}`, ''];
  for (const r of runs) {
    const s = r.summary;
    out.push(`${title(r)}: ${s.texts} texts, ${s.pass} pass, ${s.fail} fail${s.skipped ? `, ${s.skipped} hidden and skipped` : ''}${r.truncated ? ' (page cut at 16000px)' : ''}`);
    for (const f of r.findings.filter((x) => !x.pass)) {
      out.push(`  FAIL  ${f.ratio === null ? 'n/a' : fmt(f.ratio)}  needs ${f.required}  ${f.selector}  "${f.text}"`);
    }
    for (const p of r.panels) {
      out.push(p.minAlpha !== null
        ? `  FIX   ${p.selector}  ${p.css}  (now ${+p.current.toFixed(2)})`
        : `  FIX   ${p.selector}  ${p.reason}`);
    }
    const noPanel = r.findings.filter((f) => !f.pass && !f.panel).length;
    if (noPanel) out.push(`  NOTE  ${noPanel} failing text${noPanel > 1 ? 's have' : ' has'} no translucent panel behind it. Change the text colour or darken the background.`);
    out.push('');
  }
  out.push(`Report: ${files.html}`);
  return out.join('\n');
}

const CSS = `
:root{--bg:#0b0b0e;--ink:#ececf0;--mute:#a1a1ad;--accent:#ffb547;--pass:#3ddc97;--fail:#ff7a8a;--line:rgba(255,255,255,.12);--spring:cubic-bezier(.34,1.56,.64,1)}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(900px 500px at 12% -10%,rgba(255,181,71,.14),transparent 60%),radial-gradient(700px 500px at 100% 10%,rgba(124,92,255,.12),transparent 60%),var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:980px;margin:0 auto;padding:56px 20px 80px}
h1{font-size:clamp(2.2rem,6vw,3.6rem);line-height:1.05;margin:0 0 8px;letter-spacing:-.02em}
h1 span{color:var(--accent)}
h2{font-size:1.25rem;margin:0 0 12px}
code,.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.88em}
.mute{color:var(--mute)}
.glass{background:rgba(255,255,255,.045);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border:1px solid var(--line);border-radius:20px;box-shadow:inset 0 1px 0 rgba(255,255,255,.08);padding:24px;margin:20px 0;animation:rise .4s var(--spring) both}
.glass:nth-of-type(2){animation-delay:.05s}.glass:nth-of-type(3){animation-delay:.1s}
@keyframes rise{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}
@keyframes glow{0%{box-shadow:0 0 0 0 rgba(61,220,151,.0)}40%{box-shadow:0 0 28px 4px rgba(61,220,151,.35)}100%{box-shadow:0 0 0 0 rgba(61,220,151,0)}}
.glass.ok{animation:rise .4s var(--spring) both,glow 1.2s ease-out .4s 1}
.badge{display:inline-block;padding:2px 10px;border-radius:99px;border:1px solid currentColor;font-weight:600;font-size:.85rem}
.pass{color:var(--pass)}.fail{color:var(--fail)}
img{max-width:100%;height:auto;border-radius:12px;border:1px solid var(--line);display:block;margin:12px 0}
.scroll{overflow-x:auto}
table{border-collapse:collapse;width:100%;min-width:640px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mute);font-weight:600;font-size:.85rem}
details{margin-top:12px}summary{cursor:pointer;color:var(--accent);font-weight:600}
a:focus-visible,summary:focus-visible,.scroll:focus-visible{outline:3px solid var(--accent);outline-offset:3px;border-radius:6px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (prefers-reduced-motion:reduce){*,.glass,.glass.ok{animation:none!important;transition:none!important}}
@media (prefers-reduced-transparency:reduce){.glass{background:#17171c;backdrop-filter:none;-webkit-backdrop-filter:none}}
`;

export function renderHtml(runs, source, images) {
  const total = runs.reduce((n, r) => n + r.summary.fail, 0);
  const sections = runs.map((r, i) => {
    const s = r.summary, ok = s.fail === 0, id = `run-${i}`;
    const rows = r.findings.map((f) => `<tr><td class="mono ${f.pass ? 'pass' : 'fail'}">${f.ratio === null ? 'n/a' : fmt(f.ratio)} ${f.pass ? 'pass' : 'fail'}</td><td class="mono">${f.required}:1</td><td>${esc(f.text)}</td><td class="mono mute">${esc(f.selector)}</td><td class="mono">${f.worstBackground ?? 'n/a'}</td></tr>`).join('');
    const fixes = r.panels.map((p) => `<li><code>${esc(p.selector)}</code> ${p.minAlpha !== null ? `<code>${esc(p.css)}</code> <span class="mute">now ${+p.current.toFixed(2)}</span>` : esc(p.reason)}</li>`).join('');
    return `<section class="glass${ok ? ' ok' : ''}" aria-labelledby="${id}">
<h2 id="${id}">${esc(title(r))} <span class="badge ${ok ? 'pass' : 'fail'}">${ok ? 'All pass' : `${s.fail} fail`}</span></h2>
<p class="mute">${s.texts} text runs checked against WCAG ${esc(r.level)}. ${s.pass} pass, ${s.fail} fail.${s.skipped ? ` ${s.skipped} hidden text runs were skipped.` : ''}</p>
${images[i] ? `<img src="data:image/png;base64,${images[i]}" width="${r.page.width}" height="${r.page.height}" alt="Screenshot of the page with a box around each text line. Red boxes fail and green boxes pass. Each box has its measured ratio.">` : ''}
${fixes ? `<h3>Lowest panel opacity that passes</h3><ul>${fixes}</ul>` : ''}
<details${ok ? '' : ' open'}><summary>All ${s.texts} text runs</summary><div class="scroll" tabindex="0" role="region" aria-label="Findings for ${esc(title(r))}"><table><caption class="sr">Contrast results for ${esc(title(r))}</caption><thead><tr><th scope="col">Measured</th><th scope="col">Needs</th><th scope="col">Text</th><th scope="col">Element</th><th scope="col">Worst background</th></tr></thead><tbody>${rows}</tbody></table></div></details>
</section>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Glasscheck report</title><link rel="icon" href="data:,"><meta name="description" content="Contrast report for ${esc(source)}">
<style>${CSS}</style></head>
<body><main>
<h1>Glass<span>check</span></h1>
<p class="mute">Pixel measured contrast for <code>${esc(source)}</code></p>
<section class="glass${total === 0 ? ' ok' : ''}" aria-label="Summary"><p style="margin:0;font-size:1.3rem"><strong class="${total === 0 ? 'pass' : 'fail'}">${total === 0 ? 'Everything passes.' : `${total} text run${total > 1 ? 's' : ''} fail.`}</strong> <span class="mute">${runs.length} run${runs.length > 1 ? 's' : ''}, WCAG ${esc(runs[0].level)}.</span></p></section>
${sections}
</main></body></html>`;
}
