# T04 ground station addendum

Proposed insertion for NCDTL-T04, Optical Payload, Communication & Mission Operations. The implemented workspace is **Section 4 → Mission Operations**.

## Section 4 · Mission logic and integration

Extend IST-GS-01 from a destination for received products into a software-only ground-station model. Reuse D04 propagated geometry and the existing 10° elevation mask. Simulate ground antenna tracking, receiver noise and direction-dependent link margin, then use the eligible parts of each contact to schedule commands, housekeeping, and imagery. Keep the D05/D06-B teaching fixtures reproducible and identify assumed values using the course evidence classes. Use the shared one-second mission clock and the active spacecraft configuration. The ground segment sends simulated requests and receives simulated byte ranges.

## Table 2 · Reference components and mission models

Expand the existing IST-GS-01 row with the following scope.

| Model / component | Minimum implementation and outputs |
|---|---|
| IST-GS-01 · Ground antenna, mount, and receiver | D04 station coordinates and 10° mask. Use a Tartu Observatory-inspired VHF/UHF crossed-Yagi array. Model band-specific gain and polarization, achieved azimuth/elevation under axis travel and slew limits, cable loss, and receiver noise. Report commanded and achieved pointing, pointing error, G/T, directional link margin, and eligible contact windows. Document the facility and RF assumptions. |

## Table 3 · Mandatory dashboard functionality

| Dashboard module | Minimum functional implementation |
|---|---|
| Ground facility and pass replay | Inspect the VHF and UHF antennas and their mount in a selectable 3D facility view. Open the Islamabad map with the propagated ground track. Scrub the shared UTC time across geometry, tracking, both RF paths, spacecraft mode and power, and the receiver ledger. Automatic operations arm capture, housekeeping, and image downlink. The operator can send manual commands over an eligible uplink. Export UTC telemetry, configuration, contact windows, events, and verified received image bytes. |

## Table 4 · Ground station verification rows

D03-A retains GND-001 for station geometry, GND-002 for elevation-mask contacts, and GND-003 for simulated commands and telemetry. The following proposed IDs extend that baseline.

| ID | Expected result | Tolerance | Implementation status |
|---|---|---|---|
| GND-002 | Predict rising and falling 10° mask crossings and flag a window clipped at either run boundary. | Within 0.01 s for the analytical linear fixture. Actual-orbit boundary comparison must name the propagator and frames. | Analytical boundary and archived browser-orbit regression passed. Independent orbit cross-check remains pending. |
| GND-004 | Apply the configured 0–400° azimuth and 0–180° elevation bounds and nominal slew rates. Cross north continuously where travel remains available. | 0.01° per fixture sample. | Automated fixture passed. |
| GND-005 | Compute half-power directional gain, receiver noise, G/T, and downlink margin. Preserve the original D05-C sensitivity fixture. | 0.1 dB for link and gain checks. 0.1 K for equivalent noise. | Automated hand-calculation fixture passed. |
| GND-006 | Transfer 216,000 B per ideal 300 s pass without priority traffic at 9.6 kbps gross and 60% efficiency. Pause on outage, resume unique bytes, and reject a failed SHA-256 comparison. | Exact bytes and digest. | Automated six-contact receiver fixture passed. |
| GND-007 | Capture an eligible Pakistan target and deliver the representative image during the archived D04 browser-orbit pass. Record power, mode, storage, and image integrity. | Replay at the same UTC second. Exact delivered bytes and digest. | Automated mission fixture passed. |

## Section 7 · How to verify

- **GND-002.** Compare against an analytical elevation sequence with fractional crossing times and against clipped runs. For independent reference verification, export the same epoch and station coordinates, align orbit state and frame conventions, and compare azimuth, elevation, range, and the two 10° boundary times.
- **GND-004.** Begin the mount at 359° azimuth and command 1°. Verify the continuous movement to 361°, a slew-limited elevation move, and a defined mount state across zenith.
- **GND-005.** Evaluate an independent hand calculation for the fixed 1,000 km case. Check gain at boresight and half the full half-power beamwidth, feed-referred system noise, G/T, and Eᵦ/N₀ margin. Run the D05-C threshold fixture separately.
- **GND-006.** Interrupt the receiver between ideal contacts, inject a duplicate, and corrupt one reconstructed byte. Verify the first missing offset, unique-byte conservation, and failed integrity detection.
- **GND-007.** Load the capture-to-delivery demo, select **Verified delivery**, and open **Bus replay**. Verify the same UTC instant, 4,800 unique bytes, matching file digests, and an onboard copy retained until authorized deletion. A second fixture drives the bus into SAFE and verifies that image transfer stops while modeled housekeeping may remain available.
- **Operator override.** Issue STOP_DOWNLINK while the image is in transit. Verify the first missing byte stays fixed during the hold. Issue RESUME_SCENARIO during a valid uplink and check that automatic transfer continues from that byte. Manual mode waits for an explicit capture command and downlink arm.
- **Forecast and priority queue.** Load the priority queue demo and compare the next capture and downlink at the same UTC cursor. The forecast separates usable link capacity after priority traffic from image bytes scheduled for transfer. At LOS, compare the verified and partial products against the storage-limited target. Reorder the first two targets and rerun. The higher-ranked available product should receive downlink capacity first. The demo uses an assumed 400 bit/s gross link and 9,600 B of storage to make the competition visible.

Run the automated checks with `node --test tests/ground-station.test.mjs`.
