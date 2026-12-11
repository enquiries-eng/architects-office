// Technical housing standards – nationally described space standard (DCLG, March 2015).
// Minimum gross internal floor areas (m²) for 1, 2 and 3 storey dwellings, and built-in storage.

export const NDSS_GIA = {
  '1b1p': [39, null, null],
  '1b2p': [50, 58, null],
  '2b3p': [61, 70, null],
  '2b4p': [70, 79, null],
  '3b4p': [74, 84, 90],
  '3b5p': [86, 93, 99],
  '3b6p': [95, 102, 108],
  '4b5p': [90, 97, 103],
  '4b6p': [99, 106, 112],
  '4b7p': [108, 115, 121],
  '4b8p': [117, 124, 130],
  '5b6p': [103, 110, 116],
  '5b7p': [112, 119, 125],
  '5b8p': [121, 128, 134],
  '6b7p': [116, 123, 129],
  '6b8p': [125, 132, 138],
};

export function storageMin(bedrooms, bedspaces) {
  if (bedrooms === 1) return bedspaces === 1 ? 1.0 : 1.5;
  return { 2: 2.0, 3: 2.5, 4: 3.0, 5: 3.5, 6: 4.0 }[bedrooms] ?? null;
}

export function giaMin(bedrooms, bedspaces, storeys, showerOnly = false) {
  const row = NDSS_GIA[`${bedrooms}b${bedspaces}p`];
  if (!row) return null;
  if (bedrooms === 1 && bedspaces === 1 && storeys === 1 && showerOnly) return 37;
  return row[(storeys || 1) - 1] ?? null;
}

/**
 * Check one dwelling.
 * unit = { name, bedrooms, bedspaces, storeys, gia, storage, showerOnly,
 *          rooms: [{ name, type: 'double'|'single', area, width }], ceilingPct }
 * ceilingPct = % of GIA with ceiling height at least 2.3 m.
 */
export function checkUnit(unit) {
  const out = [];
  const b = Number(unit.bedrooms), p = Number(unit.bedspaces), s = Number(unit.storeys) || 1;
  const push = (item, required, actual, pass, note = '') => out.push({ item, required, actual, pass, note });

  const minGia = giaMin(b, p, s, !!unit.showerOnly);
  if (minGia == null) {
    push('Dwelling type', 'Listed in NDSS table', `${b} bed ${p} person, ${s} storey`, false,
      'No NDSS figure for this combination (for example 1b1p over two storeys). Check the type.');
  } else {
    push('Gross internal area', `≥ ${minGia} m²`, fmt(unit.gia, 'm²'), num(unit.gia) >= minGia);
  }

  const minStore = storageMin(b, p);
  if (minStore != null) push('Built-in storage', `≥ ${minStore.toFixed(1)} m²`, fmt(unit.storage, 'm²'), num(unit.storage) >= minStore,
    'Built-in storage counts towards the GIA.');

  const rooms = unit.rooms || [];
  if (rooms.length) {
    const doubles = rooms.filter(r => r.type === 'double');
    const singles = rooms.filter(r => r.type === 'single');
    if (rooms.length !== b) push('Bedroom count', `${b} bedrooms`, `${rooms.length} listed`, false, 'Rooms listed do not match the bedroom count.');
    const spaces = doubles.length * 2 + singles.length;
    if (spaces !== p) push('Bedspaces', `${p} bedspaces`, `${spaces} from rooms`, false, 'A double/twin room is 2 bedspaces, a single is 1.');
    doubles.forEach((r, i) => {
      const minW = i === 0 ? 2.75 : 2.55;
      push(`${r.name || 'Double ' + (i + 1)} area`, '≥ 11.5 m²', fmt(r.area, 'm²'), num(r.area) >= 11.5);
      push(`${r.name || 'Double ' + (i + 1)} width`, `≥ ${minW.toFixed(2)} m${i === 0 ? ' (main bedroom)' : ''}`, fmt(r.width, 'm'), num(r.width) >= minW);
    });
    singles.forEach((r, i) => {
      push(`${r.name || 'Single ' + (i + 1)} area`, '≥ 7.5 m²', fmt(r.area, 'm²'), num(r.area) >= 7.5,
        'A built-in wardrobe counts towards the area (up to 0.72 m² in a single room).');
      push(`${r.name || 'Single ' + (i + 1)} width`, '≥ 2.15 m', fmt(r.width, 'm'), num(r.width) >= 2.15);
    });
  }

  if (unit.ceilingPct !== undefined && unit.ceilingPct !== '' && unit.ceilingPct !== null) {
    push('Ceiling height', '≥ 2.3 m over at least 75% of GIA', `${unit.ceilingPct}%`, num(unit.ceilingPct) >= 75,
      'Floor area under 1.5 m headroom is left out of the GIA unless used solely for storage.');
  }

  return { pass: out.every(r => r.pass), rows: out };
}

function num(v) { const n = Number(v); return Number.isFinite(n) ? n : -Infinity; }
function fmt(v, unit) { return v === '' || v == null ? '—' : `${Number(v).toFixed(2)} ${unit}`; }
