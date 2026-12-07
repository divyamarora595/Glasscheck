# Benchmark

Run on 2026-12-07. Node v22.23.5, Chrome 158.0.8127.88, Linux 6.18.44-fc-v1300, 2 CPUs.

- glass-fail.html
  - axe-core, 0 fail, 0 pass, 5 needs review, 41 ms
  - Glasscheck, 5 fail, 0 pass, 0 hidden skipped, 1 panel fix found, 953 ms
- glass-pass.html
  - axe-core, 0 fail, 0 pass, 5 needs review, 39 ms
  - Glasscheck, 0 fail, 5 pass, 0 hidden skipped, 0 panel fix found, 447 ms
- gradient-hero.html
  - axe-core, 0 fail, 0 pass, 2 needs review, 39 ms
  - Glasscheck, 2 fail, 0 pass, 0 hidden skipped, 0 panel fix found, 423 ms
- solid-fail.html
  - axe-core, 1 fail, 1 pass, 0 needs review, 43 ms
  - Glasscheck, 1 fail, 1 pass, 0 hidden skipped, 0 panel fix found, 175 ms

Cold start on glass-fail.html in a fresh process took 1321 ms. The Node process peaked at 154.6 MB and all Chrome processes together peaked at 307.9 MB of real memory (PSS). Summed RSS, which counts shared pages more than once, was 718.1 MB.

One run per page after the browser is warm. Cold start is one fresh process on demo/glass-fail.html, dark mode, one scheme.
