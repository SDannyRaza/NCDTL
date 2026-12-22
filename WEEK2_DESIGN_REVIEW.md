# Week 2 preliminary design review · Task 02

This document accompanies the dashboard's Week 2 tabs. The supplied expanded L02 PDF (34 pages) provides the Task 02 brief. D05-A/B/C supply the component and budget fixtures. All values below are educational mission-design evidence, not flight approval.

## Mission and metric sequence

1. Week 1 defines the Sun-synchronous, repeat-orbit candidate set and minimizes the maximum gap between opportunities to image **any part** of Pakistan. The reference winner is 564.007537 km, 97.659933° inclination, 15/1 revolution/day ratio and a 22 h 25 min 30 s any-part score.
2. Task 02 page 4 defines an additional **per-target** criterion: calculate the longest gap for each sampled location, count unobserved locations and report worst, median and P95. This criterion is kept separate because the previous user requirement for any-part access remains active.
3. The Week 2 evidence view compares a controlled 500 km / 97.4° reference at the same epoch, RAAN, phase, tilt, camera footprint, Pakistan grid and 30-day horizon. It separately computes IST station AOS/LOS and an illustrative data queue.
4. A bounded search enumerates 243 coprime, SGP4 secular-rate-matched Sun-synchronous repeat candidates at 30 s cadence. Candidates must reach all 1,751 sampled Pakistan locations and deliver at least one status message and one complete image equivalent under the stated RF fixture. The best *within this search* is approximately 642.317425 km, 97.9682443°, Ω 219.4815865°, e=0, ω=0°, M₀=0°, 59 revolutions in four days, and 35.48° exploratory tilt. Its worst sampled target score is 257,820 s (2.984 days). It is not a global optimum or a verified KissCAM mission.

The source PDF proposes a wider altitude/inclination/RAAN/phase grid. The implemented bounded study fixes LTAN, RAAN and phase to retain the current Week 1 design basis and makes this narrower scope visible to students. Geometric accessibility is not scheduled image acquisition. The camera can only point at one target at an instant; clouds, slew, dwell and target priority are not simulated.

## Premium component decision

Task 02's C11 candidate is MVP Aerospace KissCAM V2.0. Its public manufacturer listing starts at **£1,600**. It is the higher-priced V1/V2 choice while retaining the documented C11 10 g and 38 × 20 × 17 mm allocation. The Pro listing starts at £2,400 but has a different 12 g / 45 × 35 × 17 mm envelope and is outside the D05-A/R01 C11 baseline. Other spacecraft components have no comparable current public prices, so the V2 cannot honestly be called the highest-priced item in the full bill. Prices are starting listings, not procurement quotations. Source: [MVP Aerospace products](https://mvpaerospace.com/products/).

The V2 stock lens has 92° × 76° field of view. An idealized rectilinear centre-pixel calculation gives

\[
\mathrm{GSD}_{\rm centre}\approx h\,\frac{2\tan(92^\circ/2)}{1280}\approx 809\ \mathrm{m/pixel}\quad(h=500\ \mathrm{km}).
\]

At 500 km, an ideal 40 m horizontal GSD would need a full FOV of approximately 5.862° with 1,280 horizontal samples. Lens distortion, optical MTF, exposure, pointing and integration may change the actual result; a suitable lens and its physical envelope have not been verified. The stock V2 therefore does **not** satisfy the Week 1 40 m GSD mission assumption. The Week 2 orbit search retains the xScape50 footprint and GSD model until an optical design is selected and checked. Source: [KissCAM V2 datasheet, rev 1.3](https://mvpaerospace.com/wp-content/uploads/2025/10/mvp_camera_datasheet_v2_r13.pdf), pp. 2–4.

## Default D05-C benchmark and constraints

| Quantity | Default reference | Engineering meaning |
| --- | ---: | --- |
| Known allocated mass | 1,193.5 g | Excludes unknown C08 mass; C03 battery is included in C02. |
| Reserve-adjusted balance | −23.5 g | 1,300 g target less 1,193.5 g known mass and 130 g reserve. |
| Orbit-average energy | about −0.237 Wh/orbit | Illustrative fixed generation and load; no dynamic EPS model. |
| Raw HD image | 1,228,800 B | 1,280 × 960 × 1 byte/pixel. |
| Ideal pass capacity | 216,000 B | 9,600 bit/s × 0.60 × 300 s ÷ 8. |
| Image pass equivalents | 6 | Ignores queue latency, protocol specifics and camera-to-OBC transfer. |
| Illustrative RF margin | +5.75 dB | 437 MHz, 1,000 km and D05-C assumed gains/losses/threshold. |

The V2 camera can hold only one HD image internally at a time. The dashboard's multi-image queue therefore presumes external OBC storage and validated transfer/overwrite scheduling. A positive RF margin does not establish a real link. The assembly's OBJ is a bounding-envelope mesh with proposed poses, not supplier CAD; C08 geometry, mounting rails, connectors, lens keep-out and antenna deployment remain open.

## Review evidence and reproduction

- Week 2 **Spacecraft design**: component BOM, premium camera trade, annotated equations, live budgets, IF-01–11, DIF-01–08 and issues. Export BOM, budget, issue CSV and study JSON.
- Week 2 **3D assembly**: body axes, rotate/zoom/select/hide, assembled/internal/exploded views, bounding checks, schematic OBJ and pose JSON export.
- Week 2 **Orbit & IST evidence**: controlled baseline, per-target map, bounded search, separate RF/contact events, queued data assumptions and CSV exports. Search runs in a browser worker.
- Week 1 simulation and optimization remain available for inspecting any candidate with the actual applied configuration.
- Run `node --test --test-isolation=none tests/*.test.mjs` and `npm run build` on a system that can spawn Vite/esbuild. On Windows PowerShell, `npm.cmd` may be needed.

The supplied participant package omitted two original DOCX files. Their preserved catalogue previews are offered as labelled recovered HTML; they are not substitutes for authentication against the original documents. The updated 34-page Task 02 PDF is available in the Task 02 tab.
