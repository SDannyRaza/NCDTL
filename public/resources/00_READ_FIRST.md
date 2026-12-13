# NCGSA CubeSat Digital Twin Laboratory (NCDTL)
Full five-week course collection | 02 December 2026 | distribution revision 0.2
MS GNSS Spacecraft System Design | IST Islamabad

## Philosophy
We define the mission. Together, we engineer the spacecraft. Participants develop NCDTL, and we verify it.

## Current decisions — read before using earlier documents
- All participants, including PhD students in the same class, have the same tasks and assessment criteria. Everyone works on the complete spacecraft; no subsystem-specific teams. One integrated platform, with collaborative contributions, is the goal.
- NCDTL-1 is our independent educational 1U optical Earth observation CubeSat with a virtual ground station at IST Islamabad. Use the commercial candidate library R01; no ICUBE-1 baseline or R02 library is included.
- Task 01 requires SGP4, valid TLE/OMM or documented compatible mean elements, properly identified TEME/ECI/ECEF transforms, 3D globe, 2D ground tracks, sunlight/eclipses, passes, repeat cycles and revisit for any selected location, especially IST. Separate geometric visibility from optical revisit. State the imaging constraints and repeat tolerance. Use the updated T01 slides as precedence over the older T01 text. The earlier two-body model in D04, L01, S01 and S02 is retained as a distinct educational numerical reference, not a substitute for SGP4 or a direct SGP4 acceptance benchmark. Use independent checks with matched model, epoch, frames and inputs.
- Task 02: commercial hardware selection, interactive assembled/internal/exploded 3D spacecraft, component database, architecture, interfaces, dynamic mass, volume/accommodation, power, energy, data and preliminary RF budgets. Integrate into the existing SGP4 platform, preserving T01 features. See the current Week 02 brief.
- AI is allowed for development; participants must justify models, cite sources, document assumptions and independently verify results. No separate PhD requirements. No live RF transmission or hardware procurement required.

## Calendar (PKT)
All sessions Wednesday 1800–2100. Proposed T01–T04 deadlines 1700 on following Wednesday; T05 proposed 27 Dec 1800; final acceptance separately, subject to instructor confirmation.

| Week | Date | Lecture and task | Output |
|---|---|---|---|
| 1 | 25 Nov | L01 / T01 | SGP4 orbital simulator |
| 2 | 2 Dec | L02 / T02 | Digital spacecraft designer and engineering budgets |
| 3 | 9 Dec | L03 / T03 | EPS, thermal and ADCS modelling; initial virtual avionics |
| 4 | 16 Dec | L04 / T04 | Optical payload, communication, onboard software and data handling |
| 5 | 23 Dec | L05 / T05 | Integrated mission operations and verification |

## Reading order and folders
Open Participant/00_Start_Here, then the matching week folder. Read preclass references, lecture PDF study copy and task brief. Introduction and the updated T01 slides are included. R01 is already extracted inside Week 02: open its index.html. Extract the optional S01 and G02 ZIPs when needed. Keep existing project code rather than overwriting it with starter scaffolding.
This participant-only distribution excludes private instructor reference answers and acceptance records. Lecture study copies are included as PDFs; introductory and updated T01 slides are editable PowerPoint files.

## Status and limitations
This is a consolidated collection, not a newly engineered or approved release. Original documents, spreadsheets, slides and demonstration code retain their versions. This note supersedes older schedule, team and propagator instructions where they conflict. D03-A v0.2 is provisional; legacy matrix is retained for reference only. Hardware fit, mass, battery configuration, power rails and other interface gaps remain unresolved. R01 is a resource/link library, not an archive of proprietary CAD or manufacturer datasheet binaries. Respect vendor licenses. Two-body benchmark/demo code and older lecture references are not rewritten for SGP4. S01 is an incomplete starter; runtime on the student's environment and independent verification are required. No new engineering tests or formal approvals were performed during packaging. The target is an educational alpha digital spacecraft simulation, not a flight-qualified or telemetry-synchronized spacecraft twin.
