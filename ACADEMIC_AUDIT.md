# Academic orbital mechanics release — verification

## Scope
The existing frontend-only NCDTL project is extended with Week 1 Orbital Mathematics, Payload Specifications and Glossary views. The orbital mathematics follows the pedagogical pattern of NVGL's orbits page, but uses NCDTL's own WGS-72 near-Earth zero-drag SGP4 subset. The actual implementation and numerical trace are presented; this is not a complete operational SGP4/SDP4 implementation. The earlier reference optimization and research data are retained unchanged.

## Executed tests
- `npm test`: 23/23 passed on the final source. The new tests check the actual propagation trace across 15 configurations/epochs, coordinate and solar calculations, Kepler residual, annotated equation rendering and glossary coverage. Previous tests cover the 243 repeat candidates, all 1,944 stored combinations, regional and station access, temporal convergence and original course-resource integrity.
- React JSX was transpiled for a temporary Chromium test harness. The harness rendered 29 orbital-mathematics equations and 521 annotated elements (including repeated terms), six optimization process steps and twelve optimization equations. Hover definition, glossary RAAN search, advancing an epoch by 30 seconds, transferring that epoch back to the simulator and returning to mathematics were tested successfully. Five payload document links rendered. No uncaught errors in the tested browser paths. At 390 px, viewport and document widths both measured 390 px. Screenshots captured in Chromium, with bundled KaTeX fonts and fallback UI font.
- Original paper, reference results, event CSVs and course resources are retained.

## Limitations
The Windows-specific native Vite dependencies prevent the standard Vite production build on this Linux host. Chromium local navigation was blocked by policy; browser checks used the actual source in a temporary bundle and injected page, not the production Vite server. The Windows launcher, production build, real network loading and optimization worker in the production browser have not been independently reverified. Hover/focus definitions cover annotated academic terms; they are not a guarantee of a tooltip on every word of the original course documents.

The xScape50 variant is not locked; the MultiScape50 provides a documented example. Manufacturer and distributor brochure, ICD and manual links are included. PDF download attempts failed in this environment; original payload PDFs are not bundled. The 1U-volume camera is not a demonstrated fit inside a complete 1U spacecraft. Manufacturer pointing limits and off-nadir image quality are not established by this study.

The prior 564.007537 km nominal altitude, 97.659933 degree inclination, 15/1 repeat factor and 22 h 25 m 30 s maximum observed regional imaging AOS gap remain the stored result for the specified sampled search. This is not a global optimum or a pointwise revisit guarantee. See MATHEMATICS_AUDIT.md for full model assumptions.
