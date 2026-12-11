// Planning validation: national requirements (DMPO 2015 as amended) plus the local lists
// of Sandwell, Dudley, Birmingham, Wolverhampton and Walsall.
// "Checked" councils were cross-checked against their published list; others use the shared
// Black Country triggers and should be confirmed against the council's current list.

export const COUNCILS = {
  sandwell: {
    name: 'Sandwell', list: 'Validation Checklist, September 2023 (in force 1 October 2023)', checked: true,
    url: 'https://www.sandwell.gov.uk/downloads/download/427/validation-checklist',
    publicAccess: 'https://www.sandwell.gov.uk/planning/view-planning-applications', refHint: 'Sandwell references look like DC/26/12345',
    codes: { cil: 'M1', noise: 'M2', air: 'M3', transport: 'M4', parking: 'M5', fra: 'M6', suds: 'M7', ecology: 'M8', habitat: 'M7', coal: 'M8', contam: 'M9', affordable: 'M10', s106: 'M11', viability: 'M12', fume: 'M13', sequential: 'M14', eia: 'M15', heritage: 'M16', trees: 'M17' },
  },
  dudley: {
    name: 'Dudley', list: 'Planning Validation Checklist (reviewed October 2023)', checked: false,
    url: 'https://www.dudley.gov.uk/residents/planning/planning-services/apply-for-planning-permission/validation-checklist-for-planning-applications',
    publicAccess: 'https://www5.dudley.gov.uk/swiftlg/apas/run/wphappcriteria.display', refHint: 'Dudley references look like P26/1234',
    codes: {},
  },
  birmingham: {
    name: 'Birmingham', list: 'Local Information Requirements, December 2021', checked: false,
    url: 'https://www.birmingham.gov.uk/LocalInformationRequirements',
    publicAccess: 'https://www.birmingham.gov.uk/planningonline', refHint: 'Birmingham references look like 2026/01234/PA',
    codes: {}, extra: ['ndssStatement', 'cil'],
  },
  wolverhampton: {
    name: 'Wolverhampton', list: 'Validation checklist (see council website)', checked: false,
    url: 'https://wolverhampton.gov.uk/planning/apply-planning-permission',
    publicAccess: 'https://planningonline.wolverhampton.gov.uk/online-applications/', refHint: 'Wolverhampton references look like 26/01234/FUL',
    codes: {},
  },
  walsall: {
    name: 'Walsall', list: 'Validation requirements for minor and major applications, March 2024', checked: true,
    url: 'https://go.walsall.gov.uk/planning-and-building-control/apply-for-planning-permission/before-you-apply-for-planning-permission-',
    publicAccess: 'https://planning.walsall.gov.uk/swift/apas/run/wchvarylogin.display', refHint: '',
    codes: { site: 'LV8', floor: 'LV9', elev: 'LV10', street: 'LV11', sections: 'LV12', parking: 'LV13', heritage: 'LV14', trees: 'LV15', ecology: 'LV16', fra: 'LV17', suds: 'LV17', coal: 'LV18', hra: 'LV19', bng: 'LV20', noise: 'LV21', contam: 'LV22', transport: 'LV23', travel: 'LV24', air: 'LV25', planningStatement: 'LV26', landscape: 'LV27', eia: 'LV28', sequential: 'LV29', retailImpact: 'LV30' },
    extra: ['hra', 'planningStatement', 'landscape', 'retailImpact', 'travel'],
  },
};

export const APP_TYPES = {
  householder: 'Householder',
  full: 'Full planning',
  outline: 'Outline',
  cou: 'Change of use',
  lbc: 'Listed building consent',
  ldc: 'Lawful development certificate (proposed)',
  prior: 'Prior approval',
};

// Questions asked about the proposal.
export const QUESTIONS = [
  { key: 'dwellings', label: 'New dwellings (net)', type: 'number' },
  { key: 'floorspace', label: 'New floorspace (m²)', type: 'number' },
  { key: 'siteHa', label: 'Site area (hectares)', type: 'number' },
  { key: 'floodZone', label: 'Flood zone', type: 'select', options: ['1', '2', '3'] },
  { key: 'certificate', label: 'Ownership certificate', type: 'select', options: ['A', 'B', 'C', 'D'] },
  { key: 'newBuildings', label: 'New buildings or external alterations', type: 'bool' },
  { key: 'levels', label: 'Ground levels change by more than 0.3 m', type: 'bool' },
  { key: 'streetscene', label: 'Infill, or the building gets taller / street view changes', type: 'bool' },
  { key: 'heritage', label: 'Affects a listed building, conservation area or other heritage asset', type: 'bool' },
  { key: 'trees', label: 'Trees on or next to the site could be affected', type: 'bool' },
  { key: 'species', label: 'Protected species likely (bats in roof, ponds, etc.)', type: 'bool' },
  { key: 'wildlifeSite', label: 'Within or next to a designated wildlife site', type: 'bool' },
  { key: 'coal', label: 'Coal Authority Development High Risk Area', type: 'bool' },
  { key: 'groundworks', label: 'New development with ground disturbance', type: 'bool' },
  { key: 'noisy', label: 'Homes near noisy uses, or a noisy use near homes', type: 'bool' },
  { key: 'airHotspot', label: 'In an air quality hotspot', type: 'bool' },
  { key: 'parking', label: 'Creates extra parking demand', type: 'bool' },
  { key: 'traffic', label: 'Generates significant traffic', type: 'bool' },
  { key: 'cooking', label: 'Commercial cooking or fumes', type: 'bool' },
  { key: 'townCentreUse', label: 'Town centre use outside a centre (over 200 m²)', type: 'bool' },
  { key: 'tall', label: 'Building 18 m+ or 7+ storeys with 2+ homes', type: 'bool' },
  { key: 'cannockChase', label: 'Within 15 km of Cannock Chase SAC (Walsall)', type: 'bool' },
  { key: 'landscaping', label: 'Hard or soft landscaping proposed', type: 'bool' },
  { key: 'bngExempt', label: 'Exempt from biodiversity net gain (de minimis, self-build, etc.)', type: 'bool' },
];

const ITEMS = {
  // National list
  form: { title: 'Completed application form', national: true, when: () => true },
  fee: { title: 'Correct fee', national: true, when: a => a.type !== 'lbc' },
  ownership: { title: 'Ownership certificate (A, B, C or D)', national: true, when: a => !['ldc', 'prior'].includes(a.type) },
  agri: { title: 'Agricultural holdings certificate', national: true, when: a => !['householder', 'ldc', 'prior', 'lbc'].includes(a.type) },
  notice: { title: 'Notice to owners (Article 13)', national: true, when: a => ['B', 'C', 'D'].includes(a.certificate) },
  location: { title: 'Location plan 1:1250 or 1:2500, red line (blue line for other land owned)', national: true, when: () => true },
  site: { title: 'Block / site plan 1:500 or 1:200, existing and proposed', national: true, when: a => a.type !== 'ldc' || a.newBuildings },
  elev: { title: 'Existing and proposed elevations', national: true, when: a => a.newBuildings },
  floor: { title: 'Existing and proposed floor plans', national: true, when: a => a.newBuildings || a.floorspace > 0 || a.type === 'cou' },
  sections: { title: 'Site sections and finished floor levels', national: true, when: a => a.levels },
  das: { title: 'Design and access statement', national: true, when: a => isMajor(a) || a.type === 'lbc' || (a.heritage && (a.dwellings >= 1 || a.floorspace >= 100)) },
  bng: { title: 'Biodiversity net gain information', national: true, when: a => !['householder', 'lbc', 'ldc', 'prior'].includes(a.type) && !a.bngExempt },
  fire: { title: 'Fire statement (planning gateway one)', national: true, when: a => a.tall },
  // Local lists (shared triggers)
  street: { title: 'Street-scene elevations', when: a => a.streetscene },
  cil: { title: 'CIL additional information form', when: a => a.dwellings > 0 || a.floorspace >= 100 },
  noise: { title: 'Noise impact assessment', when: a => a.noisy },
  air: { title: 'Air quality assessment', when: a => a.airHotspot },
  transport: { title: 'Transport assessment or statement', when: a => a.traffic },
  travel: { title: 'Travel plan or statement', when: a => a.traffic },
  parking: { title: 'Parking plan', when: a => a.parking },
  fra: { title: 'Flood risk assessment', when: a => (a.floodZone === '1' && a.siteHa >= 1) || ['2', '3'].includes(a.floodZone) },
  suds: { title: 'Sustainable drainage (SuDS) strategy', when: a => isMajor(a) },
  ecology: { title: 'Ecological survey / impact assessment', when: a => a.species },
  habitat: { title: 'Habitat survey (designated wildlife site)', when: a => a.wildlifeSite && a.type !== 'householder' },
  coal: { title: 'Coal mining risk assessment', when: a => a.coal && a.type !== 'householder' },
  contam: { title: 'Contaminated land desk study / site walkover', when: a => a.groundworks && a.type !== 'householder' },
  affordable: { title: 'Affordable housing statement', when: a => a.dwellings >= 10 },
  s106: { title: 'Section 106 draft heads of terms', when: a => a.dwellings >= 10 || a.floorspace >= 1000 },
  viability: { title: 'Viability assessment (if affordable housing is not met)', when: a => a.dwellings >= 10 },
  fume: { title: 'Fume extraction details', when: a => a.cooking },
  sequential: { title: 'Sequential test (town centre uses)', when: a => a.townCentreUse },
  retailImpact: { title: 'Retail impact assessment (over 2,500 m²)', when: a => a.townCentreUse && a.floorspace > 2500 },
  eia: { title: 'EIA screening opinion', when: a => isMajor(a) && a.siteHa >= 5 },
  heritage: { title: 'Heritage statement', when: a => a.heritage },
  trees: { title: 'Tree survey / arboricultural assessment', when: a => a.trees },
  hra: { title: 'Habitats Regulations assessment (Cannock Chase SAC)', when: a => a.cannockChase && a.dwellings >= 1 },
  planningStatement: { title: 'Planning statement', when: a => isMajor(a) },
  landscape: { title: 'Landscape scheme', when: a => a.landscaping && a.type !== 'outline' },
  ndssStatement: { title: 'Residential standards statement (NDSS)', when: a => a.dwellings >= 1 },
};

export function isMajor(a) {
  return (a.dwellings >= 10) || (a.floorspace >= 1000) || (a.siteHa >= 1);
}

const LOCAL_SHARED = ['street', 'noise', 'air', 'transport', 'parking', 'fra', 'suds', 'ecology', 'habitat', 'coal', 'contam', 'affordable', 's106', 'viability', 'fume', 'sequential', 'eia', 'heritage', 'trees'];

export function requirements(councilKey, answers) {
  const c = COUNCILS[councilKey];
  if (!c) return [];
  const a = normalise(answers);
  const localKeys = [...LOCAL_SHARED, ...(c.extra || [])];
  if (councilKey === 'sandwell') localKeys.push('cil');
  const keys = [...Object.keys(ITEMS).filter(k => ITEMS[k].national), ...new Set(localKeys)];
  return keys
    .filter(k => ITEMS[k].when(a))
    .map(k => ({ key: k, title: ITEMS[k].title, national: !!ITEMS[k].national, code: c.codes[k] || (ITEMS[k].national ? 'National' : 'Local') }));
}

function normalise(x = {}) {
  return {
    ...x,
    dwellings: Number(x.dwellings) || 0,
    floorspace: Number(x.floorspace) || 0,
    siteHa: Number(x.siteHa) || 0,
    floodZone: String(x.floodZone || '1'),
    certificate: x.certificate || 'A',
    type: x.type || 'full',
  };
}
