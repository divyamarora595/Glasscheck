# Benchmark

Run on 2026-12-07. Node v22.23.5, Chrome 158.0.8127.108, Windows_NT 10.0.26300, 8 CPUs.

- glass-fail.html
  - axe-core, 0 fail, 0 pass, 5 needs review, 44 ms
  - Glasscheck, 5 fail, 0 pass, 0 hidden skipped, 1 panel fix found, 1060 ms
- glass-pass.html
  - axe-core, 0 fail, 0 pass, 5 needs review, 48 ms
  - Glasscheck, 0 fail, 5 pass, 0 hidden skipped, 0 panel fix found, 589 ms
- gradient-hero.html
  - axe-core, 0 fail, 0 pass, 2 needs review, 49 ms
  - Glasscheck, 2 fail, 0 pass, 0 hidden skipped, 0 panel fix found, 1276 ms
- solid-fail.html
  - axe-core, 1 fail, 1 pass, 0 needs review, 51 ms
  - Glasscheck, 1 fail, 1 pass, 0 hidden skipped, 0 panel fix found, 508 ms

Cold start on glass-fail.html in a fresh process took 1496 ms. The Node process peaked at 125.7 MB. Chrome memory was not measured, because the sampling reads /proc and works on Linux only.

One run per page after the browser is warm. Cold start is one fresh process on demo/glass-fail.html, dark mode, one scheme.
