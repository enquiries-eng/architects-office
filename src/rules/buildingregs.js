// Which Approved Documents (England) are likely to apply to a set of works.
// A screening aid only: Building Control has the final say.

export const PARTS = {
  A: 'Structure',
  B: 'Fire safety',
  C: 'Site preparation and resistance to contaminants and moisture',
  D: 'Toxic substances (cavity wall insulation)',
  E: 'Resistance to the passage of sound',
  F: 'Ventilation',
  G: 'Sanitation, hot water safety and water efficiency',
  H: 'Drainage and waste disposal',
  J: 'Combustion appliances and fuel storage',
  K: 'Protection from falling, collision and impact',
  L: 'Conservation of fuel and power',
  M: 'Access to and use of buildings',
  O: 'Overheating',
  P: 'Electrical safety (dwellings)',
  Q: 'Security in dwellings',
  R: 'Infrastructure for electronic communications',
  S: 'Infrastructure for charging electric vehicles',
  T: 'Toilet accommodation',
  '7': 'Regulation 7: materials and workmanship',
};

export const WORKS = [
  { key: 'newDwelling', label: 'New dwelling(s) built from scratch' },
  { key: 'mcuDwelling', label: 'Change of use creating dwellings or flats' },
  { key: 'hmo', label: 'Conversion to a house in multiple occupation' },
  { key: 'newNonDomestic', label: 'New non-domestic building' },
  { key: 'extension', label: 'Extension' },
  { key: 'loft', label: 'Loft conversion' },
  { key: 'basement', label: 'Basement or cellar conversion' },
  { key: 'structural', label: 'Structural alterations (walls removed, steels, underpinning)' },
  { key: 'chimney', label: 'Chimney breast removal' },
  { key: 'windows', label: 'New or replacement windows or doors' },
  { key: 'drainage', label: 'New drainage, WC, bathroom or kitchen' },
  { key: 'heating', label: 'New boiler, stove, flue or oil/LPG tank' },
  { key: 'electrics', label: 'Electrical work in a dwelling' },
  { key: 'insulation', label: 'Cavity wall insulation' },
  { key: 'parking', label: 'Car parking spaces created' },
  { key: 'commercialFitout', label: 'Non-domestic fit-out or alteration' },
  { key: 'tall', label: 'Building 18 m or more, or 7 or more storeys' },
];

export function partsFor(selected, { dwellings = 0 } = {}) {
  const has = k => !!selected[k];
  const out = new Map();
  const add = (part, reason) => {
    if (!out.has(part)) out.set(part, []);
    out.get(part).push(reason);
  };
  const newBuild = has('newDwelling') || has('newNonDomestic');
  const anyBuild = newBuild || has('extension') || has('loft') || has('basement');
  const creatingHomes = has('newDwelling') || has('mcuDwelling') || has('hmo');

  if (anyBuild || has('structural') || has('chimney')) add('A', 'Structural work');
  if (anyBuild || has('mcuDwelling') || has('hmo') || has('commercialFitout')) add('B', 'Fire spread, escape and detection');
  if (has('loft')) add('B', 'Loft conversion: protected escape route and fire doors');
  if (has('windows')) add('B', 'Escape windows where they serve habitable rooms');
  if (anyBuild || has('mcuDwelling') || has('hmo')) add('C', 'Damp proofing, ground conditions and radon');
  if (has('insulation')) add('D', 'Cavity insulation materials');
  if (creatingHomes) add('E', 'Sound between dwellings and within new dwellings');
  if (anyBuild || has('mcuDwelling') || has('hmo') || has('windows') || has('drainage')) add('F', 'Ventilation of new and altered rooms');
  if (creatingHomes || has('drainage') || has('heating')) add('G', 'Sanitary provision, hot water safety and water efficiency');
  if (newBuild || has('extension') || has('drainage') || creatingHomes) add('H', 'Drainage, building near or over sewers, rainwater');
  if (has('heating') || has('chimney')) add('J', 'Appliances, flues, hearths and fuel storage');
  if (anyBuild || has('loft') || has('mcuDwelling')) add('K', 'Stairs, guarding and glazing');
  if (anyBuild || has('mcuDwelling') || has('hmo') || has('windows') || has('heating') || has('commercialFitout')) add('L', 'Insulation, heating and energy performance');
  if (has('newDwelling')) add('M', 'Access to and use of new dwellings (M4(1) minimum)');
  if (has('newNonDomestic') || has('commercialFitout')) add('M', 'Access and facilities for disabled people');
  if (has('newDwelling') || has('mcuDwelling') || has('hmo')) add('O', 'Overheating in new residential buildings');
  if (has('electrics') || creatingHomes || has('extension') || has('loft')) add('P', 'Electrical installation work in dwellings');
  if (has('newDwelling')) add('Q', 'Security of doors and windows to new dwellings');
  if (has('newDwelling') || has('mcuDwelling') || has('newNonDomestic')) add('R', 'Gigabit-ready infrastructure');
  if (has('parking') && (has('newDwelling') || has('mcuDwelling') || has('newNonDomestic'))) add('S', 'Electric vehicle charge points');
  if (has('newNonDomestic')) add('T', 'Universal toilets in new non-domestic buildings');
  if (out.size) add('7', 'Applies to all building work');

  const flags = [];
  if (has('tall') && (dwellings >= 2 || creatingHomes)) {
    flags.push('Higher-risk building: 18 m+ or 7+ storeys with 2+ residential units. Building control approval comes from the Building Safety Regulator (gateways 2 and 3). A fire statement is needed with the planning application (gateway 1).');
  }
  if (has('electrics')) flags.push('Part P: use a registered competent person, or notify Building Control.');
  if (has('heating')) flags.push('Boilers and stoves are normally self-certified by a Gas Safe or HETAS installer.');
  if (has('windows')) flags.push('Replacement windows are normally self-certified by a FENSA or CERTASS installer.');

  return { parts: [...out.entries()].map(([part, reasons]) => ({ part, title: PARTS[part], reasons })), flags };
}
