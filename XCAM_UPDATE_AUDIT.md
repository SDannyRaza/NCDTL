# XCAM C3D / 1U update — 9 December 2026

## Source and decision
XCAM manufacturer standard WFI lens: https://xcamscientific.com/c3d-cubesat-camera
Product sheet: https://satcatalog.s3.amazonaws.com/components/776/SatCatalog_-_XCAM_-_C3D_CubeSat_Camera_-_Datasheet.pdf
Board dimensions 95 × 91 × 27 mm; 85 g (board + one WFI), 1280 × 1024 pixels, 5.3 µm pitch, 9.6 mm focal length, 0.845 W peak. Full mounted camera/head and connector geometry require the supplier drawing. External PDF link is provided; no local datasheet copy is claimed.

The old 40 m nadir GSD requirement is infeasible for the standard lens at 400–800 km: 220.833–441.667 m/pixel. A provisional 450 m cap is introduced only to run a trade study; it is not an approved mission requirement. The strict 40 m constraint remains selectable and yields no feasible candidates. The optical FOV is rectangular (38.9200 × 31.5677 degrees). The regional optimizer uses the conservative inscribed circular full FOV 31.567658 degrees, arbitrary pointing azimuth, spherical Earth and the existing sampled Pakistan mask. The available tilt is an assumed spacecraft limit, not certified by the camera/ADCS. No minimum dwell, slew, off-nadir resolution, cloud, operational pointing or communication feasibility constraint is imposed on the any-part-of-Pakistan objective.

## Executed search
Fixed epoch 2026-11-23T00:00:00 UTC, LTAN 10.5 h, M0=0, e=0, repeat cycle <=30 days, 400–800 km, 450 m provisional cap, 30-day analysis, 8 tilt limits (0 to 35.48 degrees), 10-degree IST elevation mask. All 356 repeat Sun-synchronous candidates and 2,848 orbit–tilt combinations evaluated at 30 s. Same SGP4 secular-rate-matched zero-drag model as prior release.
Best sampled orbit: a=6942.144537216145 km, h=564.0075372161459 km, i=97.65993304758545 degrees, RAAN=219.48158649999823 degrees, argument of perigee=0, mean anomaly=0, 15 revolutions / 1 day, nodal period 96 min. Selected tilt 28.81 degrees. Nadir GSD 311.379161 m. AOS gap 80760 s (22 h 26 min), 60 imaging windows and 60 IST RF geometric windows. 10 s recheck: 80650 s (22 h 24 min 10 s), 90 imaging windows, 60 RF windows. Cadence sensitivity is material for short windows; not an exact optimum or proof of convergence. Separate per-target diagnostic: 511/1751 observed (29.1833%), 1240 unobserved. Regional revisit does not imply national coverage. The separate per-target optimizer remains runnable, but its XCAM candidate search has not been precomputed. Historical xScape50 results archived under research-results/historical-xscape50. Recompute regional reference with node scripts/recompute-regional.mjs.

## Mechanical and data model
Five axial layers (camera 27, battery 7, integrated avionics 25, integrated ADCS 27, antenna 7 mm): 93 mm nominal combined thickness. Gross 20.5 mm difference from 113.5 mm external length is not usable clearance. Four exterior solar panels. All generated geometry stays within 100 × 100 × 113.5 mm; no layer-to-layer axial intersection. There remain four component/solar-panel AABB overlaps and 32 conservative structural AABB intersections in the simplified frame. True manufacturer CAD, mounting, sensor/harness geometry and cross-vendor electrical compatibility remain open. Known mass allocation 1098.3 g, no full BOM price. 1280 × 1024 × 1 byte = 1,310,720 B raw frame; historical D05 teaching fixtures are preserved separately and do not represent the active hardware. Current camera visual is a schematic board/head geometry, not supplier CAD.

## Verification actually run
- 40/40 automated Node tests, including original 40 m constraint infeasibility, new FOV and GSD, reference propagation and cadence recheck, 356 SSO candidate constraints, coverage diagnostics, energy/geometry/mass and course integrity checks.
- 10 JSX files transpiled with TypeScript transpileModule; zero syntax diagnostics.
- ZIP integrity checked after packaging.
Not run: standard Vite build, Windows launcher, live browser rendering, real hardware CAD validation. Windows native dependencies are bundled for local use. Prior audit documents are historical and their earlier camera/optimization values are superseded by this report.
