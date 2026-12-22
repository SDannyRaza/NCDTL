# NCDTL UI refinement

Baseline: NCDTL_1U_Clearance_Orbit_Verified_Windows.zip. This is a presentation and interaction-only revision. The 1U component data, physical mesh generators, clearance algorithms, camera, orbital model, optimizer, research results, course resources and all engineering tests are byte-for-byte preserved from the baseline.

## UI design
- Shared additive stylesheet `src/ui-refinement.css`, imported by the application; 4 px spacing system, consistent borders, padding, focus indicators, readable controls and dark scientific-blue accent.
- Landing module cards use shared column tracks, equal row heights, 16:9 art and consistently placed title/date/status/action. Last row uses the same column tracks rather than offset columns. Mobile uses one column.
- Week headers use matching artwork, explicit grid placement and compact banner dimensions; tabs use equal grid cells and responsive breakpoints.
- Institutional footer explicitly uses stacked rows, with consistent clickable logo tiles and contact blocks. Existing original artwork, logos and quotation unchanged.
- Week 2 stats, seven catalog cards, thumbnails, quantities and actions align on shared tracks; library selection brings the inspector into view. Model controls are grouped separately from export actions. Desktop viewer and scrollable inspector align in height; risk notice remains visible above detailed specifications.
- Simulation, optimization, reference budgets, academic reading and course resource surfaces use harmonized spacing. No geometry or numerical algorithm was changed.

## Test evidence
- `npm test`: 42/42 pass. See `UI_TEST_RESULTS.txt`.
- All JSX/JS source transpiled for a self-contained Chromium QA harness, using the original React components, embedded original artwork, local KaTeX fonts and final stylesheets. Test-only routing adapter replaces URL hash navigation; no such adapter is included in the application.
- Home (5 cards) and designer (7 cards) inspected at 320, 390, 768, 1024, 1440 and 1600 px widths: matching card dimensions at each tested width, no document-level horizontal overflow.
- Orbital simulation, optimization, orbital mathematics, payload, D05 budgets, Week 3 page checked at 390 and 1440 px with no document overflow. Exploded display and component selection interactions verified. No page errors in completed harness checks.
- WebGL unavailable in harness: screenshot uses existing SVG fallback. Direct browser navigation was blocked, so standard Vite production build, live worker routes (including Week 2 per-target orbit evidence), Windows launcher and hardware-accelerated rendering are not certified by this UI test. External Google Fonts unavailable in harness; fallback typography used. No engineering validation beyond existing tests is implied.
