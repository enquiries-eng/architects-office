import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, addWorkingDays } from '../src/rules/dates.js';
import { checkUnit, giaMin } from '../src/rules/ndss.js';
import { noticeDates } from '../src/rules/partywall.js';
import { partsFor } from '../src/rules/buildingregs.js';
import { requirements } from '../src/rules/validation.js';
import { buildChecklist, buildTimeline, nextProjectNumber } from '../src/rules/checklist.js';

test('dates', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-12-11', 2), '2027-02-11');
  assert.equal(addWorkingDays('2026-12-24', 2), '2026-12-30'); // skips 25th, weekend, 28th
});

test('NDSS figures', () => {
  assert.equal(giaMin(2, 4, 1), 70);
  assert.equal(giaMin(3, 5, 2), 93);
  assert.equal(giaMin(1, 1, 1, true), 37);
  assert.equal(giaMin(1, 1, 2), null);
});

test('NDSS check fails a narrow main bedroom', () => {
  const r = checkUnit({ bedrooms: 2, bedspaces: 3, storeys: 1, gia: 62, storage: 2,
    rooms: [{ type: 'double', area: 12, width: 2.6 }, { type: 'single', area: 8, width: 2.2 }], ceilingPct: 100 });
  assert.equal(r.pass, false);
  assert.ok(r.rows.find(x => /width/.test(x.item) && !x.pass));
});

test('party wall dates', () => {
  const d = noticeDates({ type: 's3', sentDate: '2026-12-11', method: 'post', response: 'awaiting' }, '2026-12-11');
  assert.equal(d.served, '2026-12-15');
  assert.equal(d.replyBy, '2026-12-29');
  assert.equal(d.earliestStart, '2027-02-15');
  assert.equal(d.lapses, '2027-12-15');
  const late = noticeDates({ type: 's6', sentDate: '2026-11-01', method: 'hand', response: 'awaiting' }, '2026-12-11');
  assert.ok(late.flags.some(f => f.level === 'warn'));
});

test('building regs screening', () => {
  const r = partsFor({ loft: true, electrics: true });
  const parts = r.parts.map(p => p.part);
  for (const p of ['A', 'B', 'K', 'L', 'P']) assert.ok(parts.includes(p), p);
  const hrb = partsFor({ newDwelling: true, tall: true }, { dwellings: 20 });
  assert.ok(hrb.flags[0].includes('Higher-risk'));
});

test('validation lists', () => {
  const r = requirements('sandwell', { type: 'full', dwellings: 12, newBuildings: true, floodZone: '2' });
  const keys = r.map(x => x.key);
  for (const k of ['affordable', 'fra', 'suds', 'das', 'cil', 'bng']) assert.ok(keys.includes(k), k);
  assert.equal(r.find(x => x.key === 'affordable').code, 'M10');
  const hh = requirements('walsall', { type: 'householder', newBuildings: true });
  assert.ok(!hh.find(x => x.key === 'bng'));
  const brum = requirements('birmingham', { type: 'cou', dwellings: 3 });
  assert.ok(brum.find(x => x.key === 'ndssStatement'));
});

test('checklist, timeline, numbering', () => {
  const p = { type: 'householder', size: 'small', description: 'Two storey side extension to a semi' };
  const c = buildChecklist(p);
  assert.ok(c.find(i => i.label === 'Survey complete'));
  assert.ok(c.find(i => i.stage === 'Party wall'));
  const t = buildTimeline(p, '2027-01-04');
  assert.ok(t.find(x => x.name === 'Planning determination').weeks === 8);
  assert.equal(nextProjectNumber(['26-001', '26-014', '25-120'], 2026), '26-015');
  assert.equal(nextProjectNumber([], 2027), '27-001');
});
