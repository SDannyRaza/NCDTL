# NCDTL — Premium component accommodation study

## Revision scope
The uploaded NCDTL_React(2).zip is the base. Week 2 now opens the premium designer. The existing 1U assembly and D05 reference budgets remain accessible in named reference tabs; original course content and orbit configurations are not silently replaced. The proposed 3U study is not approved flight hardware and does not alter the course mission baseline.

## Institutional UI
The six user-supplied marks are preserved, cropped to their transparent bounds and encoded in responsive WebP assets. The shared footer is outside the route-specific content. The landing quote is reproduced verbatim with the user-supplied attribution, not asserted to be a verified canonical Buddhist quotation. Week banners use the corresponding landing card artwork. The outreach link for SERL is the institutional NCGSA page, rather than an unverified independent SERL site; no unverified telephone or email is added.

## Hardware data and fidelity
13 product records, 18 default candidate instances. The component record source, documentation and price evidence are linked in the inspector. Manufacturer-listed and archived product specifications are distinguished from allocated dimensions/upper mass bounds, NASA survey data, and provisional layout decisions. Historic Rocket Lab pricing is from the 2021 datasheet. EnduroSat prices are product-family ranges, not exact variant quotes. 5 priced candidate instances: $71,400–86,600 partial subtotal; 13 other instances require quotation. Neither subtotal nor candidate mass is a procurement estimate or approved BOM. Original Week 2 lecture component names remain unchanged.

The interactive viewer projects dimensioned 3D polygon meshes in millimetres; it does not contain licensed vendor CAD. Surface detail, frame rails, screws, optical elements, mounting and connectors are illustrative. The OBJ export uses the proposed assembly coordinates; the 2U antenna (vendor 6U standard) is an unplaced candidate outside the structure, not an installed component. Its historical product-family price and allocated mass are included in the candidate subtotal, not an installed-hardware budget. The 3U external 100 x 100 x 340.5 mm box is NOT available internal volume. Default internal bounding-box sum 1.785085 L; 4 detected AABB intersections; this test excludes external parts and cannot certify a mechanical fit. The MultiScape50 cannot fit axis-aligned in the original 1U envelope. Additional fixtures, thermal interfaces, rails, harnesses, attitude sensor visibility, solar string voltage, and deployer clearance are unresolved. Power and data calculators use labelled scenario assumptions. No full RF compatibility or link margin is claimed. Existing original budget and communication model are retained separately. Manufacturer documentation is linked externally; new vendor PDFs are not represented as bundled local files.

## Executed verification
- `npm test`: 37/37 pass (33 original tests and 4 premium tests).
- New tests check all 13 unique records, positive dimensions, price evidence, local/world mesh containment, mass/cost calculations, explicit 1U incompatibility, collision reporting, unplaced antenna, quantity updates, and OBJ content.
- All JSX modules transpiled with TypeScript JSX syntax checking in a temporary harness. A missing pointer-handler brace was found and fixed.
- React renderToStaticMarkup for home: exact requested quote and six logo references present. Premium designer static render: 13 cards, 2,562 SVG polygon elements, expected subtotal and collision notice.
- Chromium attempted HTTP navigation; environment refused with ERR_BLOCKED_BY_ADMINISTRATOR. Live UI, drag interactions, mobile rendering, external link navigation, and download interactions were NOT verified in browser. No browser screenshots are claimed.
- Standard Vite production build/Windows launcher not verified: included native dependencies target Windows x64; Linux native dependencies unavailable. Clean source edition permits npm dependency installation on supported platforms.
- Removed stale build output. Repaired one original resource path with Unicode dash to match existing manifest. No new proprietary CAD or third-party documentation binaries included.

## Navigation
Open the Week 2 card; choose Spacecraft designer. Use selected component, cutaway, assembled or exploded view and camera controls. Inspect source-linked component dimensions and parameters; change quantities and export JSON, CSV or OBJ. Use the separate D05 reference budgets and 1U reference assembly to reproduce historical lecture fixtures. No Python backend required.
