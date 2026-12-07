Day
1 of 30

Name
Glasscheck

Problem
Text on glass panels, blur and gradients has no clear contrast answer. Scanners skip it or guess.

Current solution
axe-core marks these items as needs review. contrastcap samples pixels for those items, but only through an MCP server, on a 5 by 3 grid, and it only advises changing the text colour.

Our solution
A CLI that hides each text line, screenshots what is really behind it, and finds the worst pixel. It then calculates the lowest panel opacity that passes.

What is different
It fixes the panel, not the text. It also tests dark mode and reduced transparency, which can be checked by running both and comparing.

Why it is a good product
Glass UI is common and every team that ships it hits this gap.

Mom Test evidence
A pa11y user got clean results from axe, WAVE and Lighthouse, yet pa11y flagged contrast, so they built a repro repo. WordPress Gutenberg contributors saw false passes on Cover blocks and moved to disable the checker there. A Firefox reporter had a backdrop-filter darken the text background, and the browser still flagged a fail.

Mom Test questions to ask this week
Tell me about the last time a scan flagged or skipped text on a blurred or image background, and what you did next. How do you check contrast today when the background is not one colour, and how long does it take. Last time low contrast text shipped, who found it and who fixed it.

Mom Test verdict
Moderate. The problem is real and public, but contrastcap already covers part of it, so the panel fix must carry the product. Public posts are a proxy, the real test is your 3 questions.

Plan like I am 5
1. Open a page in Playwright and list every text line.
2. Hide the text and take a screenshot.
3. Read pixels behind each line and keep the worst one.
4. Calculate the lowest panel opacity that passes.
5. Print a report and an overlay screenshot.

Problems I like that it passes
Gaps in design and accessibility. Between systems and real users. Can become a product.

Hardest part and how we solve it
Knowing what the browser really paints. We read the screenshot, not the CSS.

Design language for today
Dark base, amber accent, thin glass panels, mono font for ratios.

Real and scripted
Real is the pixel audit on real pages. Scripted is the demo pages, and the README will say so.

Risks
contrastcap may be seen as close, so the panel fix has to be clearly better.

Approved by Divyam on Dec 7 2026 with these additions. The stack must be memory efficient, fast and useful. The README follows the layout of widely starred repos, see readme-template.md. Tests and their results are published in the repo, see TESTING.md. Ponytail and Karpathy coding rules are followed. The project has a logo.

Correction made during the build. The contrastcap README also lists a command line next to its MCP server, so the line in Current solution that says only through an MCP server was too strong.
