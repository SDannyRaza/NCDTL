# Revision audit — NCDTL frontend

## Source verification
The actual uploaded NCDTL_React.zip was extracted and inspected. The prior public landing and Mission Control routes had different UI systems; they have been replaced by one overview and shared navigation shell. No separate Mission Control screen remains (legacy #workspace redirects to #home). The existing course data and resource bytes were retained. The original archive contained a misencoded Unicode directory (`C10_VHF-UHF_antenna_1U#U20133U`); it has been restored to the exact `C10_VHF-UHF_antenna_1U–3U` path required by the course data. All 79 resource files pass byte-size and SHA-256 checks.

## Actual tests completed
- Node test suite: **5 passed**. Finite state vectors, contact and eclipse events for 24, 168, 336 and 720 hours at 30 s; all five exact titles and weekly file counts `[11,49,3,3,3]`, plus 10 shared files, preserved.
- JavaScript syntax checked with Node; JSX transpiled successfully with TypeScript.
- Chromium/Playwright: rendered the revised React code via an inline temporary test bundle using the React/ReactDOM libraries from the uploaded archive. Tested at 1440x1000 and 390x844; no horizontal page overflow on mobile; no uncaught JS errors in tested paths.
- Verified default landing page, five cards, navigation to Week 1/2 and Task 01, back navigation, invalid and legacy hash redirection, search and no-results state, progress toggle/reset in memory.
- Verified 14-day default run with 40,321 samples. Clicked elevation, eclipse, altitude and velocity graphs; each sought to sample 1871 (2026-11-23 15:35:30 UTC) at the same graph coordinate. Full-span chart selection at 80% sought to 2026-12-04 04:48:00 UTC (T+268h48m). Window controls and frame toggle exercised. Visually inspected the landing with original artwork, globe, chart and mobile view. Local assets were injected into the test page for preview, because navigation was blocked.

## Limitations / not independently tested
- Normal Vite build and HTTP navigation: npm registry access and direct browser navigation were blocked in the test environment. The browser smoke test used the actual application source with a temporary in-memory test bundle, not Vite. Run `npm.cmd ci --include=dev` and `npm.cmd run build` on the destination PC. No stale dist or machine-specific node_modules is shipped.
- Browser persistence across a reload under a real HTTP origin, network font loading, complete download/export workflows, all mobile screen sizes, and a full WCAG audit were not run. In-memory progress and reset were checked. Manrope has a system fallback. No operational multi-epoch SGP4 or frame/event validation was performed.
- The 3D globe is a geographic canvas projection with local coastline data and solar shading, not a photorealistic WebGL viewer. SGP4 scope/limits are unchanged from the existing educational prototype. 30-day availability is not a guarantee of flight prediction accuracy.
- Existing original course headings and contents were preserved. No new instructional content was added. Short interface labels, plot axes and technical model notes were edited for usability. Later course materials remain accessible; Task 02–05 simulations are not implemented.


## Windows complete package supplement

- The uploaded original project and revised project have identical package-lock.json content. All 17 included dependency packages match their locked versions; all nonoptional dependencies are present. Vite, React, React DOM, esbuild and the Windows x64 Rollup native package are included. Stale Vite cache files are omitted.
- Added command-prompt launch and dependency-repair scripts. The launcher invokes Vite directly with Node.js, uses localhost and opens the actual selected port.
- Numerical and source-integrity tests were rerun in this environment: all 5 passed.
- Windows launch scripts and Windows-native binaries cannot be executed in this Linux environment. Bundled dependencies are reused from the user-supplied archive, not freshly downloaded or independently security-audited.

## Academic overview / orbital period revision

- Home simplified to one introduction and five course cards; no repeated architecture/timeline/showcase. Exact titles and source counts unchanged.
- Six Node tests passed: 24 h, 168 h, 336 h and 720 h propagation; approved titles and all 79 source file hashes; period plausibility and altitude dependence.
- Headless Chromium using a temporary transpiled React test bundle: home card count and absence of duplicate home sections; desktop/mobile layout; Week 1 navigation; 14-day simulation; period default (94.554 min), live change at 700 km (98.711 min), applied state and reset; chart-to-epoch click; no page errors. External font loading was omitted in the temporary harness (system fallback rendered).
- Windows launcher and normal Vite production build not run in this Linux environment. Configuration JSON period fields checked by code inspection. The existing physical-model limitations remain unchanged.

## Integrated Week 1 revision
- Removed the independent orbital simulation navigation entry and separate page. Week 1 is the single course module, with four internal hash-routed views. The default Week 1 view is Lecture. The legacy #task-01 URL redirects to #week-1/orbital-simulation.
- Source grouping uses the original package folders: Lecture (3), Reference materials (5), Task 01 (3). The current SGP4 task slide is expanded by default, not repeated in a separate panel. All source bytes unchanged.
- Home remains academic, with five cards and seven sidebar entries (Overview, Course resources, five weeks). No new teaching text. Weekly banners no longer use decorative images.
- Actual checks: node tests 6/6 passed, including 14/30-day propagation, mean period and all 79 original files. Temporary transpiled React bundle in headless Chromium: all four tabs and counts, active W01 state, 40,321 epochs, mean period, click-to-epoch, browser back and legacy route, mobile home/simulator widths, no JS errors. Screenshots produced from this test bundle using system font fallback.
- Standard Vite build and Windows launcher were not run on this Linux environment. Windows x64 dependencies from the prior package remain included. Switching away from the simulation unmounts its workspace; re-entering starts a fresh default simulation.


## Illustrated academic portal revision (current)

- Existing six generated JPEG assets reused at full visual strength. Removed the competing opaque SVG overlays; image-based hero, five card banners, subtle focus/hover motion, exact-title cards, dark consistent header, and matching module page banners. The first screen is a full-width academic overview; the sidebar appears on workspace routes or in the mobile drawer. No new teaching content or duplicated timeline/architecture/Mission Control sections.
- The NSWO reference website was not accessible in the earlier fetch, so this design is an independent interpretation, not an inspected replication.
- Six Node tests passed (24/168/336/720 h propagation, resource integrity and mean period). All 79 source files and exact week titles pass the existing integrity test. Byte-for-byte comparison with the preceding ZIP confirms unchanged course JSON, simulator implementation/style, orbital engine, package-lock and launcher.
- Actual browser rendering via a temporary TypeScript-transpiled React bundle with the included React dependencies; image asset bytes embedded into the test harness to avoid network restrictions. Verified all five title/card routes, global active-week status, no duplicate module entries, the four Week 1 tabs, 40,321 default samples and period readout, elevation-chart epoch selection, back navigation, search/no results, completion/reset in session memory, invalid hash, and mobile drawer. Tested 10 home widths from 320 to 1920 px for horizontal overflow, plus mobile Week 1. No uncaught JS errors in the primary browser smoke test. Inspected actual desktop, mobile and Week 1 screenshots.
- The standard Vite build and Windows launcher remain untested in Linux because this complete Windows package contains Windows-native Rollup/esbuild dependencies. The temporary bundle was used for browser verification only. Google Fonts was not loaded in the harness (system fallback shown); actual HTTP-origin storage persistence, exhaustive accessibility compliance, and all simulator interactions were not re-tested. The existing educational orbital-model limitations remain unchanged.

## Independent re-verification and usability refinement

The delivered Illustrated Academic ZIP was extracted afresh. Changes are limited to `src/main.jsx` and `src/styles.css` (plus this report and README): larger card date/status typography; source-level search results covering the shared library and all weeks; direct hash links to matching documents, opening and focusing the correct source; bounded scrollable search results; Escape returns focus to the search control; mobile module link closes the drawer; duplicate stored progress entries are filtered. No new teaching text or new modules. The six artwork assets and the approved landing layout are retained.

### Executed checks
- Node tests: 6/6 passed. 24, 168, 336, 720 h propagation; mean period and altitude dependence; source hashes and exact approved titles.
- Independently hashed the original participant-edition archive and packaged resources: 79/79 file contents matched (SHA-256 multiset). Course JSON, simulator JS/CSS, orbit engine, package lock and launcher match the previous ZIP byte-for-byte.
- Transpiled the actual revised JSX with TypeScript and rendered it with React/ReactDOM in headless Chromium via a temporary inline test bundle. Six local image assets embedded in harness. All five cards and routes; exact heading text; active week; four Week 1 tabs; back navigation; invalid hash; search empty state; progress and reset in session memory; mobile drawer; no horizontal overflow at 320, 360, 390, 620, 768, 960, 1024, 1280, 1440 and 1920 px. No uncaught errors in the exercised primary/deep paths.
- Search deep-links tested with a Week 1 reference, Task 01 SGP4 briefing, shared handbook and Week 5 source: correct document opened and focused. Escape restores focus to the search button.
- Default 14-day run produced 40,321 states at 30 s. Full-span clicks on elevation, illumination, altitude and speed each selected sample 32,240 (T+268h40m, 2026-12-04 04:40:00 UTC). Altitude change to 700 km updated the period, run/reset and ECEF switch exercised.
- Captured actual generated export Blob content: state CSV had 40,321 data rows plus header; configuration JSON included orbital-period fields and model assumptions. Actual browser file-save dialog was not tested.
- Windows launch dependencies (Vite entry point, Windows x64 Rollup and esbuild) present; package contents checked. New screenshot previews generated from the temporary test bundle.

### Limits
HTTP navigation was again attempted and blocked by Chromium's administrator policy. Therefore the normal Vite build/Windows launcher, real-origin localStorage persistence, downloaded original file URLs under Vite, actual file-save workflow and Google Fonts loading remain untested here. The temporary browser bundle uses fallback fonts and is not a production Vite build. The project remains frontend-only, with the previously disclosed educational SGP4/frame/revisit model limitations. No full WCAG certification or independent flight-grade numerical validation is claimed. The NSWO reference was not inspected. Bundled Windows dependencies have not been independently security-audited.

## Web optimization revision

Actual file-size comparison (uncompressed bytes): original course JSON 831,099; derived initial metadata 27,430 (96.7% reduction for this data component; gzip 165,760 vs 6,457 before bundler). Six original JPEGs total 604,605 bytes; six 768px WebP variants total 140,392 (76.8% smaller); six 480px variants total 67,484; six 1280px variants total 303,682. These are asset measurements, not Lighthouse scores or measured end-to-end load times. Original JPEGs now live outside public; the 79 original course resources are untouched.

Actual automated checks: eight Node tests, including exact source content/search-index/metadata comparisons, original 79 file hashes, five exact titles, all 18 WebP variants, orbital period and 24/168/336/720-hour propagation. Browser checks ran on the actual React source transpiled with TypeScript in a temporary Chromium harness: five module routes, six viewport widths (320/390/768/1024/1440/1920), no eager document/search fetches or simulator evaluation, lazy document preview, search and direct document navigation, lazy simulation entry, 40,321 default epochs, all four graph seeks to T+268h40m, ECEF switching, simulator unmount and no uncaught browser errors in these paths. Screenshots use system fallback fonts and injected 768px WebP images.

Limitations: direct HTTP navigation is blocked by the browser environment, so the harness intercepts fetches using the exact JSON files and supplies local images as data URLs. Lazy evaluation was tested, not actual Vite network chunk sizes or responsive browser asset selection. The production Vite build, deployment cache headers, real network loading, Lighthouse/Core Web Vitals and Windows launcher could not be verified here. No claim of flight-qualified numerical accuracy or a measured speedup in page-load time is made. Scientific model limitations are unchanged.

## Regional revisit optimization revision (2026-12-02)

Source: Luo, Wang, Dai and Chen (2017), DOI 10.1155/2017/6469439, equations 1–15 and Table 3, included in public/research. Payload reference: https://simera-sense.com/earth-observation-cameras/xscape50/. Natural Earth low-resolution public-domain polygon (Pakistan), bundled as 1,751 interior/boundary samples. The polygon is an illustrative cartographic mask, not a boundary determination.

Default study: 400–800 km, nadir GSD <=40 m, repeat <=30 days, 10% side-lap (paper diagnostic only), fixed LTAN 10.5 h, M0=0 degrees, epoch 2026-11-23 00:00 UTC, 30-day horizon, 30 s cadence, IST nominal 500 m and 10 degree mask. The eight tilt trial values (0, 7.98, 15.60, 22.60, 26, 28.81, 34.20, 35.48 degrees) derive from paper Table 3/example P6 capacity and an exploratory cap, not a verified xScape50/ADCS capability. The regional extension approximates field of regard as an arbitrary-azimuth cone; daylight and sunlit spacecraft required. GSD is constrained at nadir only. No image acquisition schedule, slew, dwell, cloud or link budget. The vendor's 1U-volume camera is not proven to fit a complete 1U satellite.

Superseded first-order reference: 241 candidates, 1,928 combinations, 463.387774 km, 429/28. Re-verification identified a design-to-propagator secular-rate mismatch (about −6.736° closure residual over 429 revolutions); this older solution is no longer displayed. Corrected reference: 243 SGP4-rate-matched candidates, 1,944 combinations, 30 s cadence. Best nominal altitude 564.007537 km; inclination 97.659933°, R/D=15/1, tilt 35.48°, longest AOS gap 80,730 s (22 h 25 m 30 s), 60 imaging windows and 60 RF windows. The 10 s check reproduces both counts and maximum gap. See MATHEMATICS_AUDIT.md for details.

Tests actually executed: 16/16 node tests passed, including all course resource hashes, paper subcycle arithmetic, propagation, candidate roots, discrete reference search integrity, repropagation at 30 and 10 s, regional sweep/single-angle agreement, fresh narrow regional optimization. JSX/JS compilation passed via temporary TypeScript test harness. Chromium local navigation was blocked (ERR_BLOCKED_BY_ADMINISTRATOR); therefore live UI layout, browser worker startup, event-to-epoch clicks, and candidate-to-simulator transfer were reviewed in code but NOT end-to-end tested. Standard Vite build/Windows launcher not executed here. Removed stale dist from original upload. Repaired four resource paths with the misencoded en dash, verified all 79 resource hashes unchanged. Windows dependencies from original upload are retained; source package has no dependencies bundled.


## Mathematics re-verification (current package)
All 21 Node.js tests passed after correcting the orbit generation and adding independent geometry and propagated ascending-node crossing checks. The original 16-test report describes the preceding revision, not the current package. Standard Windows/Vite launch and browser interactions were not re-executed in this audit.
