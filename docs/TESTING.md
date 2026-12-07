# Testing

All results in `docs/test-results` come from running the commands below on 2026-12-07, on Windows 11 build 26300 with Node 22.23.5. Nothing in them is written by hand.

## Test stack

- Node test runner, built in, no test dependency. 20 tests.
- Chrome 158.0.8127.108 driven by playwright-core 1.65, so tests use real rendering and not a mock.
- axe-core 4.14.1, used as the reference for solid backgrounds and for the accessibility scan.
- Lighthouse 13.7.0, run with `npx` and not installed in the project.
- Node coverage, with `--experimental-test-coverage`.
- GitHub Actions on ubuntu-latest, the workflow is in `.github/workflows/ci.yml`. The `test` job runs the tests, the accessibility scan and the benchmark. The `action` job runs the Glasscheck action on `demo/glass-pass.html`.

## CI history

- Runs 1 to 3 failed. The test of the report page failed on the GitHub runner and passed on my machine. The box for the text Light mode took in the space after it, and on the runner that box reached into the green border of the badge next to it. The worst background was #39c98a, so the ratio came out at 1.8.
- Run 2 made the tests also print to the CI log, and run 3 added the selector and colours to the failure message. That is how the cause was found.
- Run 4 on commit 730fe57 passed. That commit leaves leading and trailing spaces out of every text box, because spaces paint nothing.
- A regression test puts a white strip under the spaces of a line and checks that the line passes. It fails on the code before 730fe57 and passes after it.

## What the tests prove

- Contrast math, a known WCAG pair, argument order, transparency, and large text rules for AA and AAA.
- The PNG decoder, with all five filter types, three and four channels, and bad input.
- A page that fails gets a minimum opacity. The test applies that opacity to the page and it passes. Two steps lower it fails. So the answer is close to the true minimum.
- Dark and light mode switch for real. Reduced transparency changes the result.
- On a solid background our ratio equals the axe-core ratio, within 0.01.
- On a gradient, axe-core cannot decide and Glasscheck can.
- The command line exits with 1, 0 and 2 in the right cases, and writes its files.
- Text in a closed section is skipped, and it counts again when the section opens.
- The report page passes its own audit in dark, light and reduced transparency.
- Spaces at the start and end of a line are not measured, so a bright neighbour beside them does not count.

## Result files

- `tests.txt` and `junit.xml`, test output and coverage.
- `a11y.json` and `a11y.md`, axe-core scan of the report page. One rule, color-contrast, needs review in axe-core because the report uses glass. Glasscheck decides it.
- `lighthouse.json`, scores and timings.
- `benchmark.json` and `benchmark.md`, axe-core against Glasscheck on the demo pages, plus time and memory.
- `cli-glass-fail.txt`, the command line output for `demo/glass-fail.html`.

## Run it yourself

```bash
npm test               # run the tests
npm run test:record    # run the tests and save output and coverage
npm run a11y           # scan the report page with axe-core
npm run bench          # compare with axe-core, measure time and memory
npm run screenshots    # retake the README screenshots
```

Lighthouse was run with `npx lighthouse@13.7.0 http://localhost:8123/report.html --preset=desktop`, with the report served on port 8123 by a small Node static server.

## Limits of the tests

- Node coverage does not count code that runs inside the page, which is the text collection and the overlay. Integration tests run that code, but the coverage number does not show it.
- Memory is sampled every 50 ms, so a short peak can be missed.
- Chrome memory is read from /proc, so the benchmark measures it on Linux only. On Windows it records no number.
- Tests run in two places, my machine on Windows 11 and ubuntu-latest in CI. The files in `docs/test-results` come from my machine. CI keeps its own copy as the `test-results` artifact of each run.
