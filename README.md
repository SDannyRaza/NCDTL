# Current release: XCAM C3D / strict 1U

Read [XCAM_UPDATE_AUDIT.md](XCAM_UPDATE_AUDIT.md) for the new optical model, optimization, provisional GSD constraint, geometry status, and actual tests. Earlier audits and D05 source documents describe historical baselines.

# NCDTL — CubeSat Digital Twin Laboratory

Frontend-only React/Vite application. No Python backend, API, database or server-side orbital computations. The Vite server only serves the frontend during development.

## One-click Windows launch

1. Extract the entire ZIP to a new folder.
2. Open `NCDTL_React` and double-click `START_NCDTL.cmd`. Node.js must already be installed.
3. Vite opens the actual local URL in your browser. Keep the command window open.

No npm installation is required for the included Windows x64 dependencies. If the dependencies are missing, incompatible with your platform, or fail to start, double-click `REPAIR_DEPENDENCIES.cmd` (requires internet access), then launch again.

## Windows / VS Code

Extract this ZIP to a new folder and open `NCDTL_React` (the folder containing `package.json`) in VS Code. Install Node.js 22 LTS or a compatible later release if needed. In PowerShell:

```powershell
npm.cmd ci --include=dev
npm.cmd run dev
```

Open the URL shown in the terminal (normally http://localhost:5173/). **Overview** has five exact-title course cards. Week 1 contains the orbital simulator, optimization and academic reference tabs. Week 2 opens the spacecraft designer with component, assembly, budget and orbit-to-IST evidence views. The legacy `#task-01` URL redirects to `#week-1/orbital-simulation`; `#workspace` redirects to the overview.

This complete Windows package contains source files and Windows x64 `node_modules` recovered from your original uploaded project, with matching locked versions. It does not contain an old `dist` folder or Vite cache. If replacing a previous checkout, do not overwrite your only copy of personal changes. Extract into a clean directory and install dependencies there.

## Task 03 · Spacecraft bus simulator

Section 3 opens at `#week-3/bus`. It reads the Section 1 orbit and Section 2 installed component quantities, panel poses, inertia tensor, EPS efficiency and core-load assumption. The default run covers two orbital periods. Use the mission clock to inspect an eclipse or station acquisition, or choose the Section 1 time cursor as the initial epoch. The spacecraft state initializes at the chosen start time.

Select **Load pitch run** to open the two-orbit window beginning at 03:14 UTC on 25 November 2026. It uses the archived 278-revolution / 19-day Sun-synchronous candidate and your installed Section 2 hardware. The three event buttons jump to an eclipse, a Pakistan imaging opportunity, and a later IST visibility pass. **Return to lab run** restores the lab orbit, experiment settings and cursor.

Select **Run SAFE demonstration** to inspect the first 80 seconds of a separate run on the pitch orbit. It applies bench SOC setpoints at T+20 s and T+50 s and submits recovery requests at T+35 s and T+65 s. The display shows power demand, inhibited loads and the actual checks evaluated at each command. The run JSON records those checks and its CSV contains the per-second load inhibition flags.

In **Antenna & RF**, select a pass and jump to mask entry, peak elevation or mask exit. The panel displays the off-axis angle from the assumed +Z antenna mount and the Section 2 boresight link-budget estimate. The **IST Islamabad visibility** pitch card opens this panel directly. An installed gain pattern is still required to evaluate off-axis link performance.

The **D05 bus reference lab** at `#week-3/reference-lab` uses the component set from **Section 2 → D05 reference budgets**. It includes the Lecture 03 scenarios, a guided walkthrough, and an assumption-based radio experiment. Both Section 3 workspaces are available in presentation view.

The **Command and fault console** supports the Lecture 03 demonstrations. Inject 20% SOC, request recovery, set the bench SOC to 30%, then request recovery again under healthy conditions. The thermal disturbance adds 2 W for 600 s. Use the fixed-target control setting for the 10° attitude experiment. The lecture verification table evaluates the D06-A reference hardware separately from the installed commercial stack. The model equations panel documents assumed and unresolved parameters.

The telemetry CSV contains one UTC row per second. Each row records the instantaneous state and the inputs applied over the following second. The run JSON includes the orbit, selected configuration, numerical settings, sensor seed, ordered commands, events and reference checks. Pass that JSON to `simulateBus` in `src/bus-model.js` to reproduce the histories. Run `node --test tests/bus.test.mjs` for the Task 03 checks.

## Task 01

- Default duration: 14 days (336 hours), 30-second cadence, 40,321 sampled states including the initial epoch. Select 24 hours, 7 days, 14 days or 30 days. The 150,000-interval limit prevents excessive memory use; use 10–60 seconds for 14 days, or 30–60 seconds for 30 days.
- 3D orbital visualization: locally rendered orthographic sphere with geographic texture, solar shading, orbit trace, ground station, satellite and an ECI/TEME view, rotation and zoom. This is canvas-based, not a WebGL photorealistic Earth.
- 2D ground track: current orbit, centered 24-hour window or full span. Click map to select a ground location.
- Time-Series Analysis: 6-hour, 24-hour, 72-hour and full-span windows. Use the previous/next window controls to browse. All four graphs (elevation, sunlight/eclipse, altitude and orbital velocity) select the nearest sampled epoch on click. Arrow keys step one sample; Shift+Arrow or Page Up/Down steps one hour; Home/End seeks to the window boundaries. The vertical cursor and readouts reflect the selected epoch. Table timestamps also seek the simulation.
- Epoch jump accepts UTC input. All views use the same simulation clock. Click selections pause playback. CSV/JSON exports are available.

## Task 02 · digital spacecraft designer

Open Week 2 → **Spacecraft design**. The study follows the mission chain, C01–C11 + AUX component library, mass/fit, power/energy, data/RF, physical and digital interface control, and an issue register. Inputs update the calculations and assembly quantities in one session. Export BOM, budgets, issues and the study as CSV/JSON. The **3D assembly** tab offers rotation, zoom, part selection/visibility, assembled/internal/exploded views, body axes, bounding-volume checks and schematic OBJ/pose exports. The **Orbit & IST evidence** tab compares the provisional 500 km / 97.4° orbit with the Week 1 candidate on common assumptions, including separate imaging and RF events and an illustrative message/image queue.

The D05-C fixture reproduces 1,193.5 g known allocation, a −23.5 g reserve-adjusted balance, approximately −0.237 Wh/orbit, 1,228,800 bytes per HD image, 216,000 bytes per ideal pass and a +5.75 dB illustrative RF margin. These are teaching fixtures. C08 mass/geometry and several power, mechanical and connector limits are unresolved. The Week 1 xScape50 footprint is not the Week 2 KissCAM V2.0 footprint; camera lens, GSD, storage and pointing need mission-level closure. Week 2 reports both the earlier “any part of Pakistan” metric and the Task 02 per-target coverage diagnostic as distinct results.

The selected C11 KissCAM V2.0 retains the documented 10 g and 38 × 20 × 17 mm C11 allocation and has a public manufacturer starting price of £1,600; an exact procurement quote remains open. The original T02 Word file was absent from the supplied package, so the provided expanded 34-page PDF is registered in the Task 02 tab. Two other missing DOCX files are available as explicitly labelled recovered catalogue text, not as original Word documents. Five exact-hash resource files were restored from the original participant package.

## Production / Vercel

```powershell
npm.cmd run build
npm.cmd run preview
```

Use the Vite preset and `dist` as the output directory. Hash routing requires no server rewrites. All application computation is client-side. Google Fonts is optional; system fallback applies if the font is unavailable.

## Source structure

- `src/main.jsx`: unified navigation shell, landing overview, exact-title cards, course sections, search and progress.
- `src/styles.css` and `src/simulator.css`: consistent dark design using Manrope throughout.
- `src/simulator.js`: controls, geographic canvas visualization, synchronized time-series charts, tables and exports.
- `src/orbit.js`: existing near-Earth SGP4 zero-B* model and frame/visibility helpers.
- `src/course.json` and `public/resources`: 79 catalogued course resources; the updated T02 PDF and two clearly labelled recovered-text substitutes replace unavailable original DOCX files. Resource bytes and hashes pass the integrity check.
- `src/Week2Budgets.jsx`, `src/week2-data.js`, `src/Week2Assembly.jsx`, `src/Week2Orbit.jsx`: the Week 2 component, geometry and orbit evidence workspaces.
- `tests/orbit.test.mjs`: 24-hour, 7-day, 14-day and 30-day numerical smoke tests and resource-integrity audit.

## Verification

Run `npm.cmd test` and `npm.cmd run build` after installation. See `AUDIT.md` for the checks completed on this revision and the remaining limitations.

## Model limitations

Near-Earth SGP4, zero B*, WGS-72, synthetic mean elements (not an operational TLE); no deep-space branch. TEME is the inertial reference. Earth-fixed transforms remain internal to geodetic and station-access calculations; only ECI is exposed as the simulator frame. WGS84 geodetic conversion, approximate Sun, cylindrical eclipse, sample-resolution event boundaries, geometric camera reach and daylight revisit have finite resolution. Coarse cadence can miss short windows. No flight-qualified multi-epoch validation or operational predictions. The Pakistan geographic mask is a simplified Natural Earth sample (public domain).

## Academic overview revision

The current full-width landing page contains one academic introduction with the original course title, mission subtitle and philosophy, followed by a responsive grid of five illustrated module cards. Dates and status are displayed on the cards rather than in a duplicate timeline. Each module reuses its card artwork in its weekly banner. The same global header appears on all routes; the module rail is shown within the workspaces and in the mobile drawer. Hover/focus interactions animate the card art, respecting reduced-motion preferences. No standalone Mission Control page or repeated orbital simulation entry is included. Course resources and their provenance are documented above.

Task 01 displays the SGP4 mean orbital period in minutes and hours in Mission Configuration, updating as altitude, eccentricity or inclination is edited. Run simulation to apply the configuration. The applied orbital period is shown in the satellite state and exported with the configuration JSON as `orbital_period_mean_min` and `orbital_period_mean_s`. It is calculated from SGP4's recovered mean motion (radians/minute), not a measured nodal or anomalistic period. The default 500 km orbit has a period of approximately 94.554 min. The existing 14-day default and 30-day maximum are unchanged.

### Re-verified illustrated edition
Search now covers individual weekly and shared resources. Selecting a file opens the appropriate week/tab and expands that exact document; these source links are shareable hash links. Card date/status text has been enlarged. The Windows launch process and orbital model are unchanged. See the latest section in `AUDIT.md` for the additional verification results and environment limitations.

## Web-optimized edition

- Landing page imports only `src/course-index.json` (metadata). The original `src/course.json` remains the authoritative source and is not imported by the app. `node scripts/prepare-course.mjs` regenerates derived metadata, the search index and the per-document JSON previews.
- Search downloads its index only on the first non-empty search. Document previews download when opened; successful requests are cached in memory and failures can be retried. Original document downloads remain unchanged.
- `src/Simulation.jsx` is a lazy route component; the simulator and its CSS load only when the Week 1 orbital simulation tab opens. Canvas redraws are scheduled per animation frame. Playback does not advance in a hidden tab.
- Card and hero artwork have 480/768/1280-pixel WebP variants, responsive `srcset`/`sizes`, lazy card loading and priority hero loading. The original JPEG artwork is retained outside the deployed `public` directory in `design-assets/cards`. Manrope uses a non-blocking external stylesheet and system fallback. Vercel cache rules distinguish hashed bundles from mutable course content.
- For the source-only web ZIP, install with `npm.cmd ci --include=dev` (Windows) or `npm ci --include=dev` (macOS/Linux), then run `npm run dev` or `npm run build`. Do not upload `node_modules` to GitHub. The Windows ZIP contains matching Windows x64 dependencies and the one-click launcher.

## Pakistan regional orbit optimization

Open Week 1 → Orbit optimization. The verified 30-day reference study appears immediately; click Run optimization to rerun in a browser worker, or change the constraints. The ranked subset, all evaluated scores (JSON export), Keplerian elements, independent imaging and communication event tables, timeline, and mathematical formulation are provided. Click Use in orbital simulation to transfer the selected orbit, camera tilt and 30 s cadence; click event timestamps to request the corresponding epoch. The simulation contains independent Pakistan imaging and ground station charts. `research-results/` contains the executed reference study, all 1,944 scores, both event CSVs and the 10 s cadence check. See AUDIT.md for test results and limitations. No backend.

### Mathematics re-verification
The reference run now solves both the Sun-synchronous precession and repeat-factor equations against the SGP4 secular rates. The corrected reference is the 564.007537 km nominal orbit (15 revolutions per nodal day). See `MATHEMATICS_AUDIT.md` for derivations, tests, and limitations. Reproduce all reference data with `node scripts/recompute-regional.mjs` and run `npm test`.

## Academic orbital mechanics edition

Open Week 1, then **Orbital mathematics**, **Orbit optimization**, **Payload specifications**, or **Glossary**. The mathematics view traces the actual near-Earth zero-drag SGP4 implementation at the selected epoch. Hover or keyboard-focus underlined mathematical terms to see definitions and units. Use the epoch controls and return-to-simulation button to compare numerical values with the orbit visualization. The optimization view includes a connected process diagram, equation-led derivation, and separate Pakistan and IST access results. The payload view lists manufacturer specifications and external documentation links; the payload PDFs require internet and are not bundled. The original research paper and executed result files are included. See `ACADEMIC_AUDIT.md` for this release's tests and limitations.

## Strict 1U spacecraft design revision
Week 2 defaults to a 100 × 100 × 113.5 mm stowed 1U commercial candidate assembly, with native WebGL depth-buffered orthographic rendering and SVG fallback. The previous 3U candidate library is superseded. The original D05 teaching fixtures are retained separately. Seven hardware records represent ten instances; integrated EPS/OBC/radio and integrated ADCS are counted only once. The component register uses EUR prices, not USD. The designer exposes conservative component and rail/rim intersections, approximate centre of mass and inertia, and source-linked specifications. See `ONE_U_DESIGN_AUDIT.md` before interpreting mechanical results.

Week 1 has an epoch-linked, enlarged 1U spacecraft inset using a conceptual nadir reference, radial/velocity vectors, ground-contact line and spacecraft/IST view presets. This is an independent STK-inspired graphics implementation, not the STK software or its validated models. The earlier optical optimization remains a labelled historical educational study because CS-101 lens and pointing inputs are unresolved. No Python backend is required.

## Current revision
See CLEARANCE_AND_ORBIT_AUDIT.md for the superseding nominal 1U assembly and repeated XCAM search. Earlier audits describe historical configurations.

## Audited product-design release (latest)
Open Week 02 → Engineering readiness for numeric evidence, limitations and downloadable audit. Use Presentation view for a compact demonstration and Escape to restore the normal workspace. The release retains the strict 1U XCAM C3D reference. Read `RELEASE_AUDIT.md` before presenting any engineering-readiness claim; the current design is an educational simulation with unresolved mass reserve, power, optical coverage, RF and physical interface requirements. Run `npm test` and `node scripts/audit-release.mjs` to reproduce the independent checks. Full regional search replay: `node scripts/replay-regional.mjs`.
