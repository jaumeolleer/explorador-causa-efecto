# Cause-and-effect explorer — static demo

One invented cause-and-effect matrix (Excel and PDF) and a short written description of the interlocks were read offline
with AI, checked by fixed rules and reviewed by hand. This folder is only the static page that lets you explore the
reviewed result: a matrix of 24 causes by 19 effects, each link with the cell, PDF position or sentence it came from,
reverse search, coverage, the findings and a two-sheet drawing of the invented plant.

No upload, no server, no AI in the browser, no external requests (it loads only its own files), no storage.

- `index.html` — the demo. `como-se-hizo.html` — method, measured numbers and limits (Spanish).
- `data/sample.js` — the synthetic reviewed links. `data/metrics.js` — the measured counts, unchanged.
- `assets/sheet1.svg`, `assets/sheet2.svg` — the invented plant sheets. The drawing was not extracted here.
- Example only: candidate logic, not validated protection. It does not check any safety function or any PLC.
  In a real plant, always compare with the approved documents. Never for trip tests, bypasses or lock-outs.

The generators, prompts, rules and review tools are not part of this folder. See `NOTICE`.
