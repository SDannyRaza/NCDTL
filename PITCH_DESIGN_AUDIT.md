# NCDTL — Product Presentation Edition

## Scope
UI/UX-only revision of `NCDTL_1U_Professional_UI_Complete_Windows.zip`. Existing 1U component library, geometry generator, numerical algorithms, optimization datasets, course files, exports and engineering tests are unchanged. The user-facing presentation changes are confined to `src/main.jsx`, `src/PremiumDesigner.jsx` and the added `src/pitch-design.css`.

## Design
- Restrained scientific-blue design system, neutral dark surfaces, smaller corner radii, less card chrome, compact module headers, coherent footer and typography.
- Balanced landing layout: 3+2 desktop, 2+2+1 tablet, single column mobile. All five original titles, dates, statuses and artwork retained; course cards and module banners use the same artwork. Six original clickable institutional logo assets, quote and attribution preserved.
- One-row scrollable primary module navigation and native Study & task dropdown: retains every previous route. No new course functions or mission claims.
- Week 2 three-panel workbench: assembly tree (select/show/hide), model viewport, scrollable technical inspector. Focus/restore toggles the two auxiliary panels. Existing component-selection and visibility state drives the added tree. Component inspection from a card restores the panels. Front/side/top/isometric presets now have active-state indicators. Model display shading and zoom are presentation-only; geometry is unchanged. Warnings remain visible and the full constraint text is expandable.
- Four KPI cells below the model, balanced 4+3 component library, compact export/view controls, section jump links, mobile model-first layout. Week 1 form, panels, checkbox, reference links and viewport use the same design system. No equations, inputs, outputs, component parameters or solver code modified.

## QA
- All 42 original automated engineering tests passed.
- SHA-256 comparison against prior archive: only the two JSX files changed among original files; all original content retained. See PITCH_PRESERVATION_RESULTS.txt.
- Actual React components rendered with a TypeScript-transpiled in-memory browser harness using existing bundled React, original local artwork and KaTeX assets. Chromium blocked normal URL navigation; screenshots are not a production Vite session. Browser fallback graphics used, not hardware-accelerated WebGL.
- Checked 320, 390, 768, 1024, 1440, 1600 px widths on home and designer; no page-level horizontal overflow. Other tested routes (Week 1 orbit, optimization, mathematics, payload, Week 2 reference budgets and Week 3 documents) at 390 and 1440 px, no page-level overflow. Browser interaction checks: assembly selection, focus/restore, exploded selection and study dropdown navigation. No uncaught page errors in tested routes. See PITCH_BROWSER_LAYOUT_RESULTS.txt.
- Standard production Vite build could not complete on the Linux review host because the original archive contains Windows-native Rollup/esbuild dependencies. See PITCH_BUILD_ATTEMPT.txt. Windows launcher, hardware-accelerated WebGL, live optimization workers, external URLs, and a full accessibility audit were not certified in this revision. Source package can be installed and built on a supported host using the existing package manifest and lockfile.
- No claim of scientific, mechanical, flight or commercial readiness. Prior design limitations (including nominal rather than tolerance-verified physical fit) remain in place.
