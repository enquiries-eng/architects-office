import test from 'node:test';
import assert from 'node:assert/strict';
import { estimate, averageHours, invoiceTotals, nextInvoiceNumber, invoiceState, reminderDue, roundFee, proposalTotals } from '../src/rules/money.js';
import { portalRaw } from '../src/data/portal.js';

test('invoice numbers and totals', () => {
  assert.equal(nextInvoiceNumber(['INV-0003', 'INV-0010', 'X-1']), 'INV-0011');
  assert.equal(nextInvoiceNumber([]), 'INV-0001');
  const t = invoiceTotals({ lines: [{ amount: 450 }, { amount: 950 }], vatRate: 20 });
  assert.deepEqual(t, { net: 1400, vat: 280, gross: 1680 });
});

test('overdue and reminders at 1, 7 and 14 days', () => {
  const inv = { status: 'issued', dueDate: '2026-12-01', reminders: [] };
  assert.equal(invoiceState(inv, '2026-11-30').key, 'due');
  assert.equal(invoiceState(inv, '2026-12-09').days, 8);
  assert.equal(reminderDue(inv, '2026-12-02'), 1);
  assert.equal(reminderDue({ ...inv, reminders: [{ stage: 1 }] }, '2026-12-09'), 7);
  assert.equal(reminderDue({ ...inv, reminders: [{ stage: 1 }, { stage: 7 }] }, '2026-12-09'), null);
  assert.equal(reminderDue({ ...inv, status: 'paid' }, '2026-12-20'), null);
});

test('proposal hours come from history, else defaults', () => {
  const history = [
    { type: 'loft', hoursByStage: { Survey: 8, Concept: 6, Scheme: 10, Planning: 4, 'Building regulations': 20 } },
    { type: 'loft', hoursByStage: { Survey: 6, Planning: 10, 'Building regulations': 16 } },
    { type: 'flats', hoursByStage: { Survey: 40 } },
  ];
  const avg = averageHours(history, 'loft');
  assert.equal(avg.basedOn, 2);
  assert.equal(avg.hours.feeSurvey, 7);
  assert.equal(avg.hours.feePlanning, 15);
  const e = estimate({ type: 'loft', size: 'small', history, rate: 50 });
  assert.equal(e.lines.find(l => l.key === 'feeBR').fee, 900);
  assert.equal(e.lines.find(l => l.key === 'feePartyWall').fromHistory, false);
  assert.equal(roundFee(337), 325);
  assert.equal(proposalTotals({ lines: [{ fee: 500 }, { fee: 300, included: false }], extras: [{ fee: 100 }] }).total, 600);
});

test('portal shows only whitelisted information', () => {
  const p = { id: 'p', number: '26-001', name: 'X', siteAddress: 'A', client: { name: 'C', email: 'c@x.com', phone: '1' }, brief: { budget: '£60k' },
    checklist: [{ stage: 'Appointment', label: 'Fee proposal issued', managerOnly: true, done: true }, { stage: 'Survey', label: 'Survey complete', done: true }],
    partyWall: { owners: [{ name: 'Neighbour' }] }, timeline: [] };
  const raw = portalRaw(p, [
    { section: 'approvals', approverType: 'client', id: 'a', item: 'Plans', status: 'pending', comments: '' },
    { section: 'approvals', approverType: 'senior', id: 'b', item: 'Internal' },
    { section: 'review', id: 'c', comments: 'internal' },
    { section: 'form', id: 'd', shared: false, sharedHtml: 'x' },
    { section: 'form', id: 'e', shared: true, sharedHtml: '<p>doc</p>', sharedTitle: 'Cert', values: { secret: 1 } },
    { section: 'clientRequest', id: 'f', text: 'Move window', status: 'quoted', fee: 300, notes: [{ text: 'internal margin thoughts' }], hours: 6, messages: [{ from: 'team', name: 'A', text: 'Hi', at: 'x' }] },
  ], [], { practice: 'P', paymentDetails: 'bank' });
  const json = JSON.stringify(raw);
  for (const bad of ['£60k', 'Neighbour', 'internal', 'Internal', 'bank', 'Fee proposal issued', 'secret', 'c@x.com', 'margin', '"hours"']) assert.ok(!json.includes(bad), bad);
  assert.equal(raw.entries.length, 3);
  assert.equal(raw.entries.find(e => e.section === 'clientRequest').fee, 300);
});
