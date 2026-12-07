# Testing

All results in `docs/test-results` come from running the commands below on 2026-12-07. Nothing in them is written by hand.

## Test stack

- Node test runner, built in, no test dependency. 19 tests.
- Chrome 158.0.8127.88 driven by playwright-core 1.65, so tests use real rendering and not a mock.
- axe-core 4.14.1, used as the reference for solid backgrounds and for the accessibility scan.
- Lighthouse 13.7.0, run with `npx` and not installed in the project.
- Node coverage, with `--experimental-test-coverage`.
- GitHub Actions, the workflow is in `.github/workflows/ci.yml`. It has not run yet.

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

## Result files

- `tests.txt` and `junit.xml`, test output and coverage.
- `a11y.json` and `a11y.md`, axe-core scan of the report page. One rule, color-contrast, needs review in axe-core because the report uses glass. Glasscheck decides it.
- `lighthouse.json`, scores and timings.
- `benchmark.json` and `benchmark.md`, axe-core against Glasscheck on the demo pages, plus time and memory.

## Run it yourself

```bash
npm test               # run the tests
npm run test:record    # run the tests and save output and coverage
npm run a11y           # scan the report page with axe-core
npm run bench          # compare with axe-core, measure time and memory
npm run screenshots    # retake the README screenshots
```

Lighthouse was run with `npx lighthouse http://localhost:8123/report.html --preset=desktop`, with the report served by `python3 -m http.server`.

## Limits of the tests

- Node coverage does not count code that runs inside the page, which is the text collection and the overlay. Integration tests run that code, but the coverage number does not show it.
- Memory is sampled every 50 ms, so a short peak can be missed.
- All runs are on one machine.
