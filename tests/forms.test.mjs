import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, defaults, interimSums, previousCertified } from '../src/rules/forms.js';

const ctx = {
  project: { number: '26-001', name: 'Side extension', siteAddress: '14 Elm Road', description: 'Two storey side extension', type: 'householder', client: { name: 'J Carter', address: '14 Elm Road' } },
  settings: { practice: 'Test Practice', payDays: 14 }, owners: [{ id: 'o1', name: 'P Jones', property: '12 Elm Road' }], providers: [{ id: 'p1', type: 'Contractor', company: 'Builders Ltd' }],
  docs: [
    { templateId: 'interim', number: '1', status: 'issued', values: { amountCertified: 9500 } },
    { templateId: 'interim', number: '2', status: 'void', values: { amountCertified: 1000 } },
  ],
};

test('every template renders from its defaults', () => {
  for (const t of TEMPLATES) {
    const v = defaults(t, ctx);
    if ('owner' in v) v.owner = 'o1';
    const html = t.render(v, ctx, { number: '3' });
    assert.ok(html.length > 200, t.id);
    assert.ok(!/undefined|NaN/.test(html), `${t.id} shows undefined/NaN`);
  }
  assert.equal(new Set(TEMPLATES.map(t => t.id)).size, TEMPLATES.length);
});

test('interim certificate sums', () => {
  const prev = previousCertified(ctx, 3);
  assert.equal(prev, 9500); // void and draft certificates ignored
  const s = interimSums({ grossValuation: 20000, retentionPct: 5 }, prev);
  assert.equal(s.retention, 1000);
  assert.equal(s.due, 9500);
});

test('appointment contract adds cancellation only for consumers off premises', () => {
  const t = TEMPLATES.find(x => x.id === 'appointment');
  const v = { ...defaults(t, ctx), feePlanning: 1200 };
  assert.ok(t.render({ ...v, consumer: true, offPremises: true }, ctx, {}).includes('right to cancel'));
  assert.ok(!t.render({ ...v, consumer: false, offPremises: true }, ctx, {}).includes('right to cancel'));
  assert.ok(t.render(v, ctx, {}).includes('£1,200.00'));
});

test('practical completion sets rectification end', () => {
  const t = TEMPLATES.find(x => x.id === 'pc');
  assert.equal(t.compute({ pcDate: '2027-03-15', rectMonths: 6 }).rectEnd, '2027-09-15');
});
