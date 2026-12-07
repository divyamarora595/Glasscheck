<p align="center"><img src="assets/logo.png" width="128" alt="Glasscheck logo, a frosted glass pane with a check mark"></p>

# Glasscheck

**Contrast checker for text on glass, blur and gradients. It reads real pixels.**

[![ci](https://github.com/divyamarora595/Glasscheck/actions/workflows/ci.yml/badge.svg)](https://github.com/divyamarora595/Glasscheck/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-ffb547)](LICENSE)
![Node 20+](https://img.shields.io/badge/node-20%2B-3ddc97)
![WCAG 1.4.3](https://img.shields.io/badge/WCAG-1.4.3%20text%20contrast-7c5cff)

![The Glasscheck report page showing a failing glass card](docs/screenshots/report-hero.png)

## Why it exists

Glass interfaces put text over blur, gradients and photos. Scanners such as axe-core cannot read that background from the page code, so they mark the text as needs review and stop. Glasscheck hides the text, takes a screenshot of what is really painted, measures the worst pixel behind every line, and tells you the lowest panel opacity that passes.

## Install and run

You need Node 20 or newer and Google Chrome. If Chrome is not found, set `GLASSCHECK_CHROME` to its path.

```bash
git clone https://github.com/divyamarora595/Glasscheck.git
cd Glasscheck
npm install
node bin/glasscheck.js demo/glass-fail.html
```

## Use

```bash
glasscheck <url or file> [options]
```

- `--scheme light|dark|both` sets the colour scheme, default both
- `--level AA|AAA` sets the WCAG level, default AA
- `--reduced-transparency` also tests with `prefers-reduced-transparency` set
- `--size 1280x800` sets the viewport
- `--out dir` sets the report folder, default `glasscheck-report`
- `--json` prints the JSON report and nothing else

The exit code is 0 when everything passes, 1 when any text fails and 2 on an error. That makes it work in CI.

This is the real output for the failing demo page, saved in [docs/test-results/cli-glass-fail.txt](docs/test-results/cli-glass-fail.txt).

```text
glasscheck  demo/glass-fail.html  WCAG AA

Dark mode: 5 texts, 0 pass, 5 fail
  FAIL  2.31:1  needs 3  main.card > h1  "Boarding pass"
  FAIL  1.74:1  needs 4.5  main.card > p.muted  "Flight UA 1426, Monday, December 7"
  FAIL  2.04:1  needs 3  main.card > p.big  "PHL to SFO"
  FAIL  2.23:1  needs 4.5  main.card > p  "Gate B12, boarding starts at 7:40 AM"
  FAIL  1.99:1  needs 4.5  main.card > p.muted  "Seat 14C, Group 3, one carry-on included"
  FIX   main.card  background-color: rgba(16, 16, 22, 0.65);  (now 0.18)

Light mode: 5 texts, 5 pass, 0 fail

Report: glasscheck-report\report.html
```

## Use in CI

The repo is also a GitHub Action. It runs Glasscheck with the Chrome on the runner, fails the step when any text fails, and uploads the report folder as the `glasscheck-report` artifact, also when the step fails.

```yaml
jobs:
  contrast:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: divyamarora595/Glasscheck@main
        with:
          page: demo/glass-pass.html # a URL, or a file in your repo
          scheme: both # light, dark or both
          level: AA # AA or AAA
```

The `action` job in [ci.yml](.github/workflows/ci.yml) runs this action on `demo/glass-pass.html` on every push.

## Features

**It measures the pixels that are painted.** For each text line it takes the worst contrast over every pixel behind the line, after blur and layering. The boxes below come from the tool, and the number beside each box is the measured ratio.

![Overlay with red boxes around five failing text lines](docs/screenshots/before.png)

**It finds the lowest panel opacity that passes.** It raises the opacity of the nearest glass panel and measures again each time, so the answer includes the blur. Here is the same page with the suggested 0.65 applied.

![Overlay with green boxes around five passing text lines](docs/screenshots/after.png)

**It tests dark, light and reduced transparency.** The demo card passes in light mode and fails in dark mode. With reduced transparency on, the dark mode failure goes away and a light mode failure appears. The second one is a real bug in the demo stylesheet that the tool found.

**It writes a report you can share.** One HTML file with the overlay, the fix and every measured line. It passes its own audit, in both colour schemes and with reduced transparency.

![Report section with the fix and the table of measured text](docs/screenshots/report-fix.png)

![Report when everything passes](docs/screenshots/report-pass.png)

## How it compares

**axe-core** is the reference for accessibility rules. It is faster and covers far more than contrast. In the benchmark it took between 44 and 51 ms per page, and Glasscheck took between 508 and 1276 ms. On a solid background the two give the same ratio, and a test checks that. On glass and gradients axe-core left all 12 text runs as needs review, and Glasscheck decided all 12 of them.

**contrastcap** also samples rendered pixels to settle axe-core's needs review items. I read its README and did not run it. By its README it ships as an MCP server with a command line, samples a 5 by 3 grid of pixels and suggests a new text colour. Glasscheck reads every pixel in the line and suggests a panel opacity. If you want a tool that an assistant calls through MCP, contrastcap already does that and Glasscheck does not.

**Browser tools** differ by browser. Firefox bug 1912395, reported on Firefox 128, says its contrast check ignores `backdrop-filter`. It was marked unconfirmed when I read it.

## Numbers

Every number comes from a file in this repo. The runs were done on 2026-12-07 on my machine, Windows 11 build 26300, with Node 22.23.5 and Chrome 158.0.8127.108.

- Tests, 20 of 20 pass. Line coverage is 87.99 percent. See [docs/test-results/tests.txt](docs/test-results/tests.txt).
- Accessibility scan of the report page with axe-core, 0 violations in dark and light mode. See [docs/test-results/a11y.md](docs/test-results/a11y.md).
- Lighthouse on the report page, desktop preset, performance 97, accessibility 100, best practices 100, SEO 100. Performance is held back by the size of the page, because the screenshots are embedded in it. See [docs/test-results/lighthouse.json](docs/test-results/lighthouse.json).
- Speed and memory, one page in a fresh process takes 1496 ms. The Node process peaks at 125.7 MB. Chrome memory is only measured on Linux, so this run has no number for it. See [docs/test-results/benchmark.md](docs/test-results/benchmark.md).

The test stack is described in [docs/TESTING.md](docs/TESTING.md).

## Known limits

- It checks text contrast only, which is WCAG 1.4.3. It does not check icons, borders or focus rings.
- It needs Chrome. Pages taller than 16000 pixels are cut at that height.
- The panel search looks at the nearest translucent background colour behind the text. Panels that use gradients or images, and glass inside glass, are not solved.
- Text inside closed sections is skipped, and so are disabled controls, because WCAG exempts inactive components.
- Animated and video backgrounds are measured in one frame with animation turned off.
- The demo backgrounds are generated gradients, not photos. I have not tested photo backgrounds.
- It is tested in two places, my machine with Windows 11 and Chrome 158, and ubuntu-latest in GitHub Actions. Fonts render differently on each, so a few measured ratios differ slightly.
- CI runs 1 to 3 failed and run 4 on commit 730fe57 passed. One test failed on the GitHub runner. The box for the text Light mode took in the space after it and reached into the green border of the badge next to it. Commit 730fe57 leaves leading and trailing spaces out of every text box, and a regression test covers it.

## Roadmap

These are ideas, not promises.

- Suggest a text colour when no panel opacity can pass.
- Split the capture so tall pages work.

## Contributing

Run `npm test` before you open a pull request. New logic needs a test. See [docs/TESTING.md](docs/TESTING.md).

## License

MIT, see [LICENSE](LICENSE).
