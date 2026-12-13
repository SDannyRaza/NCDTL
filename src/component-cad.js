// Supplier references are for review against the nominal Week 2 assembly.
export const componentCad = {
  P01: {
    status: 'CAD by request',
    evidence: 'The proposed rails and rims use the published envelopes. Request the supplier STEP and ICD for mounting and deployer checks.',
    links: [['CAD and ICD request', 'https://satsearch.co/products/serenumspace-1-unit-structure-1u']],
  },
  P02: {
    status: 'Reference CAD differs from allocation',
    evidence: 'The public ICEPS STEP measures approximately 96.36 × 96.00 × 23.45 mm in assembly axis order. The study allocates 96 × 96 × 25 mm. Confirm the revision, radio, connectors and cables before rechecking fit.',
    links: [
      ['Supplier 3D PDF', 'https://6327fc68-a922-4ec7-8ee8-f878feaf9594.filesusr.com/ugd/4249fe_beedf2fd77a741fca9c04de0e9f4971f.pdf'],
      ['Supplier STEP ZIP', 'https://6327fc68-a922-4ec7-8ee8-f878feaf9594.filesusr.com/archives/4249fe_61cf8bdebf664991b9a37a479bd01083.zip?dn=ICEPS.zip'],
    ],
  },
  P03: {
    status: 'Reference CAD exceeds allocation',
    evidence: 'The public V5.6B BA01/S STEP measures 90 × 96 × 7.5 mm. The current 89 × 95 × 7 mm allocation needs to be reconciled before updating the stack and clearance checks.',
    links: [
      ['Supplier 3D PDF', 'https://www.cubesat.market/_files/ugd/4249fe_66c03bbe0c8b42478e9f3313ba012639.pdf'],
      ['Supplier STEP ZIP', 'https://www.cubesat.market/_files/archives/4249fe_e10564da2e6342ae90c71fb5a82ff671.zip?dn=BA01X-STEP.zip'],
    ],
  },
  P04: {
    status: 'Custom outline',
    evidence: 'The panel artwork and outline represent the design target. A drawing for the selected cell layout, thickness and connector keep-out is needed.',
  },
  P06: {
    status: 'CAD by request',
    evidence: 'The model represents the RW25 central unit. Request configuration-specific STEP and mounting data for the external sensors and harness as well.',
    links: [['CAD request', 'https://satsearch.co/products/serenumspace-vac02-adcs']],
  },
  P12: {
    status: 'Dimensioned supplier drawing',
    evidence: 'The datasheet shows mounting holes and a connector profile. Check that profile and SMA routing against the complete 1U envelope.',
    links: [['Mechanical drawing', 'https://www.kairo.space/_files/ugd/dca4f9_73d8aa7bb38d49e893d4c3d111f47dbb.pdf']],
  },
  P13: {
    status: 'Board envelope published',
    evidence: 'XCAM lists the board dimensions. The mounted wide-field head, connector positions and optical clearance need the configured assembly drawing.',
  },
};
