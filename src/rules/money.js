// Invoices, reminders and fee proposals. Pure functions plus document HTML.
import { addDays, daysBetween, niceDay, today } from './dates.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const br = s => esc(s).replace(/\n/g, '<br>');
const d = s => (s ? esc(niceDay(s)) : '');
export const gbp = n => '£' + (Number(n) || 0).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = v => Number(v) || 0;

// The services in the appointment contract, in order. Keys match the appointment template's fee fields.
export const SERVICES = [
  { key: 'feeSurvey', label: 'Measured survey and existing drawings', stages: ['Survey'] },
  { key: 'feePlanning', label: 'Planning drawings and application', stages: ['Appointment', 'Research', 'Concept', 'Scheme', 'Planning'] },
  { key: 'feeBR', label: 'Building Regulations drawings and application', stages: ['Building regulations'] },
  { key: 'feeConstruction', label: 'Construction drawings and specification', stages: [] },
  { key: 'feePartyWall', label: 'Party wall notices', stages: ['Party wall'] },
  { key: 'feeCA', label: 'Tendering and contract administration', stages: ['Delivery'] },
  { key: 'feePCC', label: "Site inspections and professional consultant's certificate", stages: ['Site visit'] },
];

// Starting hours when there is no history for this kind of project.
const DEFAULT_HOURS = {
  small: { feeSurvey: 6, feePlanning: 20, feeBR: 16, feeConstruction: 10, feePartyWall: 4, feeCA: 12, feePCC: 8 },
  medium: { feeSurvey: 12, feePlanning: 45, feeBR: 35, feeConstruction: 25, feePartyWall: 6, feeCA: 30, feePCC: 12 },
  major: { feeSurvey: 30, feePlanning: 120, feeBR: 90, feeConstruction: 80, feePartyWall: 10, feeCA: 80, feePCC: 24 },
};

/**
 * Average hours per service from past projects of the same type.
 * history: [{ type, hoursByStage: { stage: hours } }]
 */
export function averageHours(history, type) {
  const same = history.filter(h => h.type === type && Object.keys(h.hoursByStage || {}).length);
  const out = {};
  for (const s of SERVICES) {
    if (!s.stages.length || !same.length) continue;
    const tot = same.reduce((t, h) => t + s.stages.reduce((a, st) => a + num(h.hoursByStage[st]), 0), 0);
    if (tot > 0) out[s.key] = Math.round(tot / same.length * 2) / 2;
  }
  return { hours: out, basedOn: same.length };
}

/** Proposal lines: hours from history where there is some, otherwise defaults for the size. */
export function estimate({ type, size, history = [], rate = 50, include }) {
  const avg = averageHours(history, type);
  const def = DEFAULT_HOURS[size] || DEFAULT_HOURS.small;
  const chosen = include || defaultServices(type);
  const lines = SERVICES.filter(s => chosen.includes(s.key)).map(s => {
    const hours = avg.hours[s.key] ?? def[s.key];
    return { key: s.key, label: s.label, hours, fee: roundFee(hours * rate), fromHistory: avg.hours[s.key] != null };
  });
  return { lines, basedOn: avg.basedOn, rate };
}

export function defaultServices(type) {
  if (type === 'survey') return ['feeSurvey'];
  if (type === 'feasibility') return ['feeSurvey', 'feePlanning'];
  const base = ['feeSurvey', 'feePlanning', 'feeBR'];
  if (['householder', 'loft'].includes(type)) base.push('feePartyWall');
  if (['newdwelling', 'flats'].includes(type)) base.push('feePCC');
  return base;
}
export const roundFee = v => Math.max(25, Math.round(num(v) / 25) * 25);

// ---------- invoices ----------
export function invoiceTotals(inv) {
  const net = (inv.lines || []).reduce((t, l) => t + num(l.amount), 0);
  const vat = net * num(inv.vatRate) / 100;
  return { net, vat, gross: net + vat };
}

export function nextInvoiceNumber(existing, prefix = 'INV-') {
  const nums = existing.filter(n => String(n || '').startsWith(prefix)).map(n => parseInt(String(n).slice(prefix.length), 10) || 0);
  return prefix + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0');
}

export function invoiceState(inv, t = today()) {
  if (inv.status === 'void') return { key: 'void', label: 'Void' };
  if (inv.status === 'paid') return { key: 'paid', label: `Paid ${niceDay(inv.paidAt)}` };
  if (inv.status !== 'issued') return { key: 'draft', label: 'Draft' };
  const over = daysBetween(inv.dueDate, t);
  if (over > 0) return { key: 'overdue', label: `Overdue ${over} day${over === 1 ? '' : 's'}`, days: over };
  return { key: 'due', label: `Due ${niceDay(inv.dueDate)}` };
}

export const REMINDER_DAYS = [1, 7, 14];
/** The reminder that should be sent now, if any (1, 7 and 14 days after the due date). */
export function reminderDue(inv, t = today()) {
  const s = invoiceState(inv, t);
  if (s.key !== 'overdue') return null;
  const sent = (inv.reminders || []).map(r => r.stage);
  const due = REMINDER_DAYS.filter(n => s.days >= n && !sent.includes(n));
  return due.length ? Math.max(...due) : null;
}

export function reminderText(inv, ctx, stage) {
  const tot = invoiceTotals(inv);
  const tone = stage >= 14
    ? `This invoice is now ${stage} days overdue. Please arrange payment within 7 days, or contact me if there is a problem with it.`
    : stage >= 7 ? 'I have not yet received payment and would be grateful if you could arrange it as soon as possible.'
      : 'This is a friendly reminder that the invoice below was due for payment yesterday.';
  return `Dear ${inv.clientName || ''},\n\n${tone}\n\nInvoice ${inv.number}, dated ${niceDay(inv.date)}, for ${gbp(tot.gross)}, due on ${niceDay(inv.dueDate)}.\nProject: ${ctx.project.number} ${ctx.project.name}\n\n${ctx.settings?.paymentDetails ? 'Payment details:\n' + ctx.settings.paymentDetails + '\n\n' : ''}If you have already paid, thank you, and please ignore this email.\n\nKind regards`;
}

const letterhead = s => `<div class="lh"><b>${esc(s.practice || 'Architects Office')}</b>${s.address ? `<br>${br(s.address)}` : ''}${s.phone || s.email ? `<br>${esc([s.phone, s.email].filter(Boolean).join(' · '))}` : ''}</div>`;

export function invoiceHtml(inv, ctx) {
  const s = ctx.settings || {};
  const t = invoiceTotals(inv);
  return `${letterhead(s)}<h1>Invoice</h1>
<table class="kv"><tr><th>Invoice number</th><td><b>${esc(inv.number)}</b></td></tr><tr><th>Date</th><td>${d(inv.date)}</td></tr><tr><th>Payment due</th><td>${d(inv.dueDate)}</td></tr>
${inv.reference ? `<tr><th>Your reference</th><td>${esc(inv.reference)}</td></tr>` : ''}<tr><th>To</th><td>${esc(inv.clientName)}<br>${br(inv.clientAddress)}</td></tr>
<tr><th>Project</th><td>${esc(ctx.project.number)} ${esc(ctx.project.name)}<br>${esc(ctx.project.siteAddress)}</td></tr></table>
<table class="fees">${(inv.lines || []).map(l => `<tr><td>${esc(l.description)}</td><td class="r">${gbp(l.amount)}</td></tr>`).join('')}
<tr><td>Subtotal</td><td class="r">${gbp(t.net)}</td></tr>${num(inv.vatRate) ? `<tr><td>VAT at ${esc(inv.vatRate)}%</td><td class="r">${gbp(t.vat)}</td></tr>` : ''}
<tr class="tot"><td>Total due</td><td class="r">${gbp(t.gross)}</td></tr></table>
${num(inv.vatRate) ? (s.vatNumber ? `<p class="small">VAT registration number ${esc(s.vatNumber)}</p>` : '') : '<p class="small">No VAT is charged: the practice is not VAT registered.</p>'}
<p>Please pay by ${d(inv.dueDate)}${s.paymentDetails ? ' to:' : '.'}</p>${s.paymentDetails ? `<div class="box">${br(s.paymentDetails)}<br>Reference: ${esc(inv.number)}</div>` : ''}
${inv.notes ? `<p>${br(inv.notes)}</p>` : ''}<p class="small">Thank you for your business.</p>`;
}

// ---------- proposals ----------
export function proposalTotals(p) {
  const fees = (p.lines || []).filter(l => l.included !== false).reduce((t, l) => t + num(l.fee), 0);
  const extras = (p.extras || []).reduce((t, l) => t + num(l.fee), 0);
  return { total: fees + extras };
}

export function proposalHtml(p, ctx) {
  const s = ctx.settings || {};
  const tot = proposalTotals(p);
  const lines = (p.lines || []).filter(l => l.included !== false);
  return `${letterhead(s)}<p>${esc(p.clientName)}<br>${br(p.clientAddress)}</p><p>${d(p.date)}</p>
<h1>Fee proposal</h1><p class="sub">${esc(ctx.project.name)}, ${esc(ctx.project.siteAddress)}</p>
<p>Dear ${esc(p.clientName)},</p>
<p>Thank you for asking me to quote for this project. ${p.intro ? br(p.intro) : `I understand you would like ${esc(String(ctx.project.description || '').replace(/\.$/, '').toLowerCase())}.`} My proposed services and fees are set out below.</p>
<table class="fees">${lines.map(l => `<tr><td><b>${esc(l.label)}</b>${l.note ? `<br><span class="small">${esc(l.note)}</span>` : ''}</td><td class="r">${gbp(l.fee)}</td></tr>`).join('')}
${(p.extras || []).map(l => `<tr><td>${esc(l.label)}</td><td class="r">${gbp(l.fee)}</td></tr>`).join('')}
<tr class="tot"><td>Total fee</td><td class="r">${gbp(tot.total)}</td></tr></table>
<p>${s.vatRegistered ? 'VAT will be added at the standard rate.' : 'No VAT is charged: the practice is not VAT registered.'} Each stage is invoiced when it is complete, with payment due within ${esc(s.payDays || 14)} days. Extra work you ask for is charged at ${gbp(p.rate || s.hourlyRate || 50)} an hour, and I will always tell you before starting it.</p>
<p><b>Not included:</b> ${esc(p.exclusions || 'council planning and Building Regulations fees, structural engineer, specialist surveys (topographical, drainage, trees, bats, asbestos), party wall surveyor fees, and utility company charges.')}</p>
<p>This proposal is valid until ${d(p.validUntil)}. If you would like to go ahead, please reply to confirm and I will send the appointment contract for signature.</p>
<p>Kind regards</p><p>${esc(s.signatory || '')}<br>${esc(s.practice || '')}</p>`;
}

/** Fee position for the "billed v time" bar. */
export function feePosition({ fee, invoiced, paid, timeCost }) {
  const top = Math.max(fee, invoiced, timeCost, 1);
  return { fee, invoiced, paid, timeCost, pct: v => Math.min(100, v / top * 100), warn: timeCost > invoiced && timeCost > fee * 0.8 };
}
