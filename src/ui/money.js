// Invoices (by stage, numbered, emailed as PDFs, with reminders) and fee proposals that become the appointment.
import { S, log, go, userName, logHours } from '../app.js';
import { SERVICES, estimate, invoiceTotals, nextInvoiceNumber, invoiceState, reminderDue, reminderText, invoiceHtml, proposalHtml, proposalTotals, roundFee, gbp } from '../rules/money.js';
import { templateById, defaults, FORM_CSS } from '../rules/forms.js';
import { today, addDays, daysBetween, niceDay } from '../rules/dates.js';
import { esc, $, $$, toast, modal, field, day, confirmBox, printOrSave } from './dom.js';
import { emailDialog, signature, directSendReady, htmlToPdf, blobToBase64 } from './email.js';
import { formContext } from './extra.js';

const ctxFor = P => ({ project: P, settings: S.store.settings() });
const vatDefault = () => (S.store.settings().vatRegistered ? 20 : 0);

/** Fees agreed for each service: from the latest appointment contract, else an accepted proposal. */
export function feeSchedule(entries) {
  const vars = entries('clientRequest').filter(r => ['approved', 'instructed', 'done'].includes(r.status) && Number(r.fee) > 0)
    .map(r => ({ key: 'var-' + r.id, label: `Additional work: ${(r.feeDescription || r.text).slice(0, 90)}`, fee: Number(r.fee) }));
  return [...baseSchedule(entries), ...vars];
}
function baseSchedule(entries) {
  const appt = entries('form').filter(x => x.templateId === 'appointment' && x.status !== 'void').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (appt) return SERVICES.filter(s => Number(appt.values?.[s.key]) > 0).map(s => ({ key: s.key, label: s.label, fee: Number(appt.values[s.key]) }));
  const prop = entries('proposal').find(p => p.status === 'accepted');
  if (prop) return (prop.lines || []).filter(l => l.included !== false).map(l => ({ key: l.key, label: l.label, fee: Number(l.fee) }));
  return [];
}

// ---------------- invoices ----------------
export function invoicesTab(el, api) {
  const { P, entries } = api;
  const list = entries('invoice').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const sched = feeSchedule(entries);
  const billedKeys = new Set(list.filter(i => i.status !== 'void').flatMap(i => (i.lines || []).map(l => l.serviceKey)).filter(Boolean));
  const tot = list.filter(i => ['issued', 'paid'].includes(i.status)).reduce((a, i) => { const t = invoiceTotals(i); a.net += t.net; if (i.status === 'paid') a.paid += t.net; return a; }, { net: 0, paid: 0 });
  el.innerHTML = `<div class="page-head"><p class="muted">🔒 Managers only. Invoices are numbered across all projects when issued, emailed as A4 PDFs, and chased 1, 7 and 14 days after the due date.</p>
    <button class="primary" id="new">+ New invoice</button></div>
    <div class="stats"><div><small>Invoiced (excl. VAT)</small><b>${gbp(tot.net)}</b></div><div><small>Paid</small><b>${gbp(tot.paid)}</b></div><div><small>Outstanding</small><b class="${tot.net - tot.paid > 0 ? 'neg' : ''}">${gbp(tot.net - tot.paid)}</b></div></div>
    ${sched.length ? `<div class="panel"><h2>Fee stages</h2><table class="table"><tbody>${sched.map(s => `<tr><td>${esc(s.label)}</td><td>${gbp(s.fee)}</td><td>${billedKeys.has(s.key) ? '<span class="pill ok">Invoiced</span>' : '<span class="pill">Not yet invoiced</span>'}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="hint">No fee stages yet. Accept a fee proposal or fill in the fees on the appointment contract, and its stages appear here to invoice.</p>'}
    <table class="table"><thead><tr><th>Invoice</th><th>Date</th><th>For</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map(i => { const st = invoiceState(i); const t = invoiceTotals(i); return `<tr><td><b>${esc(i.number || 'Draft')}</b></td><td>${day(i.date)}</td>
      <td class="small">${(i.lines || []).map(l => esc(l.description)).join('<br>')}</td><td>${gbp(t.gross)}</td>
      <td><span class="pill ${st.key === 'paid' ? 'ok' : st.key === 'overdue' ? 'bad' : st.key === 'void' ? '' : 'warn'}">${esc(st.label)}</span>${(i.reminders || []).length ? `<br><small class="muted">${i.reminders.length} reminder${i.reminders.length > 1 ? 's' : ''} sent</small>` : ''}</td>
      <td class="actions-cell">${i.status === 'draft' ? `<button class="small" data-edit="${esc(i.id)}">Edit</button> <button class="small primary" data-issue="${esc(i.id)}">Issue</button>` : ''}
        <button class="small ghost" data-view="${esc(i.id)}">View</button>${i.status !== 'draft' && i.status !== 'void' ? ` <button class="small" data-email="${esc(i.id)}">Email</button>` : ''}
        ${i.status === 'issued' ? ` <button class="small" data-paid="${esc(i.id)}">Mark paid</button>` : ''}${st.key === 'overdue' ? ` <button class="small" data-remind="${esc(i.id)}">Send reminder</button>` : ''}
        ${i.status !== 'void' && i.status !== 'paid' ? ` <button class="small ghost" data-void="${esc(i.id)}">Void</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">No invoices yet.</td></tr>'}
    </tbody></table>`;

  const byId = id => list.find(x => x.id === id);
  const editInvoice = async inv => {
    const v = inv || { date: today(), dueDate: addDays(today(), S.store.settings().payDays || 14), vatRate: vatDefault(), clientName: P.client?.name, clientAddress: P.client?.address, clientEmail: P.client?.email, lines: [] };
    const r = await modal(inv ? 'Edit draft invoice' : 'New invoice', `
      ${sched.length ? `<h3>Fee stages</h3><div class="checks">${sched.map(s => `<label class="check"><input type="checkbox" name="stage" data-multi value="${esc(s.key)}"${(v.lines || []).some(l => l.serviceKey === s.key) ? ' checked' : ''}> <span>${esc(s.label)} – ${gbp(s.fee)}${billedKeys.has(s.key) && !(v.lines || []).some(l => l.serviceKey === s.key) ? ' <small class="neg">already invoiced</small>' : ''}</span></label>`).join('')}</div>` : ''}
      ${field('Other lines (one per line: description | amount)', 'other', (v.lines || []).filter(l => !l.serviceKey).map(l => `${l.description} | ${l.amount}`).join('\n'), { type: 'textarea', rows: 3, hint: 'For example: Additional site visit | 120' })}
      <div class="grid2">${field('Invoice date', 'date', v.date, { type: 'date' })}${field('Payment due', 'dueDate', v.dueDate, { type: 'date' })}
      ${field('VAT %', 'vatRate', v.vatRate, { type: 'number', num: true })}${field('Client reference / PO', 'reference', v.reference || '')}
      ${field('Invoice to', 'clientName', v.clientName || '')}${field('Client email', 'clientEmail', v.clientEmail || '')}
      ${field('Address', 'clientAddress', v.clientAddress || '', { type: 'textarea', rows: 3, full: true })}${field('Note on the invoice', 'notes', v.notes || '', { type: 'textarea', rows: 2, full: true })}</div>`, { wide: true });
    if (!r) return;
    const lines = [
      ...sched.filter(s => (r.stage || []).includes(s.key)).map(s => ({ serviceKey: s.key, description: s.label, amount: s.fee })),
      ...String(r.other || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(l => l[0]).map(l => ({ description: l[0], amount: Number(String(l[1] || '').replace(/[£,]/g, '')) || 0 })),
    ];
    if (!lines.length) { toast('Add at least one line', 'bad'); return; }
    const { _form, stage, other, ...rest } = r;
    await api.putEntry('invoice', { ...(inv || { status: 'draft' }), ...rest, lines, restricted: true }, inv ? 'Edited draft invoice' : 'Drafted invoice', lines.map(l => l.description).join(', '));
    api.rerender();
  };
  $('#new').addEventListener('click', () => editInvoice(null));
  $$('[data-edit]', el).forEach(b => b.addEventListener('click', () => editInvoice(byId(b.dataset.edit))));
  $$('[data-view]', el).forEach(b => b.addEventListener('click', async () => {
    const i = byId(b.dataset.view);
    const r = await modal(i.number || 'Draft invoice', `<div class="doc-preview">${scoped()}${invoiceHtml(i, ctxFor(P))}</div>`, { submit: 'Print', wide: true });
    if (r) printOrSave(`${i.number || 'Draft invoice'} ${P.number}`, invoiceHtml(i, ctxFor(P)), FORM_CSS);
  }));
  $$('[data-issue]', el).forEach(b => b.addEventListener('click', async () => {
    const i = byId(b.dataset.issue);
    if (!await confirmBox('Issue this invoice? It gets the next invoice number and can no longer be edited.', 'Issue')) return;
    const all = (await S.store.list('entries')).filter(e => e.section === 'invoice').map(e => e.number);
    const number = nextInvoiceNumber(all, S.store.settings().invoicePrefix || 'INV-');
    const issued = await api.putEntry('invoice', { ...i, status: 'issued', number, issuedAt: today(), issuedBy: S.me.id }, 'Issued invoice', `${number}: ${gbp(invoiceTotals(i).gross)}`);
    toast(`Invoice ${number} issued`);
    sendInvoice(api, issued);
  }));
  $$('[data-email]', el).forEach(b => b.addEventListener('click', () => sendInvoice(api, byId(b.dataset.email))));
  $$('[data-remind]', el).forEach(b => b.addEventListener('click', () => sendReminder(api, byId(b.dataset.remind))));
  $$('[data-paid]', el).forEach(b => b.addEventListener('click', async () => {
    const i = byId(b.dataset.paid);
    const r = await modal(`Mark ${i.number} paid`, `${field('Paid on', 'paidAt', today(), { type: 'date' })}${field('Amount received (£)', 'paidAmount', invoiceTotals(i).gross.toFixed(2), { type: 'number', num: true, step: '0.01' })}`);
    if (!r) return;
    await api.putEntry('invoice', { ...i, status: 'paid', paidAt: r.paidAt, paidAmount: r.paidAmount }, 'Invoice paid', `${i.number}: ${gbp(r.paidAmount)}`);
    api.rerender();
  }));
  $$('[data-void]', el).forEach(b => b.addEventListener('click', async () => {
    const i = byId(b.dataset.void);
    if (!await confirmBox(`Void ${i.number || 'this draft'}? It stays on record but no longer counts.`, 'Void')) return;
    await api.putEntry('invoice', { ...i, status: 'void' }, 'Voided invoice', i.number || 'draft'); api.rerender();
  }));
}
const scoped = () => `<style>${FORM_CSS.replace(/(^|})\s*([^{}]+)\{/g, (m, a, sel) => `${a} ${sel.split(',').map(x => '.doc-preview ' + x.trim()).join(',')}{`)}</style>`;

function sendInvoice(api, inv) {
  const P = api.P;
  emailDialog({
    api, to: [inv.clientEmail || P.client?.email].filter(Boolean), subject: `Invoice ${inv.number}: ${P.name}`,
    body: `Dear ${inv.clientName || ''},\n\nPlease find attached invoice ${inv.number} for ${gbp(invoiceTotals(inv).gross)}, due by ${niceDay(inv.dueDate)}.\n\nKind regards\n${signature()}`,
    doc: { title: `Invoice ${inv.number}`, html: invoiceHtml(inv, ctxFor(P)), css: FORM_CSS }, filename: `Invoice ${inv.number}`,
  });
}

function sendReminder(api, inv) {
  const stage = reminderDue(inv) || invoiceState(inv).days || 1;
  const P = api.P;
  emailDialog({
    api, to: [inv.clientEmail || P.client?.email].filter(Boolean), subject: `Reminder: invoice ${inv.number} (${P.name})`,
    body: `${reminderText(inv, ctxFor(P), stage)}\n${signature()}`,
    doc: { title: `Invoice ${inv.number}`, html: invoiceHtml(inv, ctxFor(P)), css: FORM_CSS }, filename: `Invoice ${inv.number}`,
    onDone: async how => { await api.putEntry('invoice', { ...inv, reminders: [...(inv.reminders || []), { stage, at: today(), how }] }); },
  });
}

/**
 * Automatic reminders: when a manager opens the app and direct email is set up, overdue invoices are
 * chased 1, 7 and 14 days after the due date. Each reminder is filed in Correspondence.
 */
export async function runAutoReminders() {
  const s = S.store.settings();
  if (S.me?.role !== 'manager' || !s.autoReminders || !directSendReady()) return 0;
  const all = (await S.store.list('entries')).filter(e => e.section === 'invoice');
  let sent = 0;
  for (const inv of all) {
    const stage = reminderDue(inv);
    if (!stage || !inv.clientEmail) continue;
    const P = await S.store.getProject(inv.projectId);
    if (!P) continue;
    try {
      const pdf = await htmlToPdf(invoiceHtml(inv, ctxFor(P)), FORM_CSS);
      const body = `${reminderText(inv, ctxFor(P), stage)}\n${signature()}`;
      const subject = `Reminder: invoice ${inv.number} (${P.name})`;
      await S.store.sendEmail({ to: [inv.clientEmail], bcc: s.emailCopy && s.email ? [s.email] : [], replyTo: s.email || undefined, subject, text: body,
        attachments: [{ filename: `Invoice ${inv.number}.pdf`, content: await blobToBase64(pdf) }] });
      await S.store.put('entries', { ...inv, reminders: [...(inv.reminders || []), { stage, at: today(), how: 'auto' }] });
      await S.store.put('entries', { projectId: P.id, section: 'correspondence', date: today(), direction: 'out', method: 'Email', with: inv.clientEmail, subject, summary: body, files: [], emailStatus: 'sent' });
      await log(P.id, 'Sent automatic payment reminder', `${inv.number} (${stage} day${stage > 1 ? 's' : ''} overdue)`);
      sent++;
    } catch (e) { console.warn('Reminder failed', inv.number, e); }
  }
  return sent;
}

// ---------------- fee position on the overview ----------------
export function feeBar(f) {
  const top = Math.max(f.fee, f.invoiced, f.cost, 1);
  const w = v => Math.min(100, v / top * 100).toFixed(1);
  const warn = f.cost > f.fee * 0.8 && f.fee > 0;
  return `<div class="feebar">
    <div><span>Fee agreed</span><div class="fb"><i class="fee" style="width:${w(f.fee)}%"></i></div><b>${gbp(f.fee)}</b></div>
    <div><span>Invoiced</span><div class="fb"><i class="inv" style="width:${w(f.invoiced)}%"></i><i class="paid" style="width:${w(f.paid)}%"></i></div><b>${gbp(f.invoiced)}</b></div>
    <div><span>Time spent (cost)</span><div class="fb"><i class="${warn ? 'over' : 'time'}" style="width:${w(f.cost)}%"></i></div><b>${gbp(f.cost)}</b></div>
    <p class="small muted">${f.hours.toFixed(1)} hours. Paid so far ${gbp(f.paid)}.${warn ? ' <b class="neg">Time cost is over 80% of the fee.</b>' : ''}</p></div>`;
}

// ---------------- fee proposals ----------------
async function history() {
  const [projects, logs] = await Promise.all([S.store.listProjects(), S.store.list('timelogs')]);
  return projects.map(p => {
    const hoursByStage = {};
    logs.filter(l => l.projectId === p.id).forEach(l => { hoursByStage[l.stage || 'General'] = (hoursByStage[l.stage || 'General'] || 0) + logHours(l); });
    return { type: p.type, hoursByStage };
  });
}

export function proposalsTab(el, api) {
  const { P, entries } = api;
  const list = entries('proposal').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const LABEL = { draft: 'Draft', sent: 'Sent', accepted: 'Accepted', declined: 'Declined' };
  el.innerHTML = `<div class="page-head"><p class="muted">🔒 Managers only. Fees are worked out from the hours similar projects really took (or sensible starting hours), at your hourly rate. Accepting a proposal fills in the appointment contract.</p>
    <button class="primary" id="new">+ New fee proposal</button></div>
    <table class="table"><thead><tr><th>Date</th><th>Services</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map(p => `<tr><td>${day(p.date)}</td><td class="small">${(p.lines || []).filter(l => l.included !== false).map(l => esc(l.label)).join('<br>')}</td><td>${gbp(proposalTotals(p).total)}</td>
      <td><span class="pill ${p.status === 'accepted' ? 'ok' : p.status === 'declined' ? 'bad' : 'warn'}">${LABEL[p.status]}</span>${p.status === 'sent' && daysBetween(p.sentAt, today()) > 14 ? '<br><small class="neg">No reply for over 2 weeks</small>' : ''}</td>
      <td class="actions-cell">${['draft', 'sent'].includes(p.status) ? `<button class="small" data-edit="${esc(p.id)}">Edit</button> ` : ''}<button class="small ghost" data-view="${esc(p.id)}">View</button> <button class="small" data-email="${esc(p.id)}">Email</button>
        ${['draft', 'sent'].includes(p.status) ? ` <button class="small primary" data-accept="${esc(p.id)}">Accepted</button> <button class="small ghost" data-decline="${esc(p.id)}">Declined</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">No proposals yet.</td></tr>'}
    </tbody></table>`;
  const byId = id => list.find(x => x.id === id);

  const edit = async p => {
    const s = S.store.settings();
    const rate = p?.rate || s.hourlyRate || 50;
    const est = p ? { lines: p.lines, basedOn: p.basedOn } : estimate({ type: P.type, size: P.size, history: await history(), rate });
    const lines = SERVICES.map(sv => est.lines.find(l => l.key === sv.key) || { key: sv.key, label: sv.label, hours: 0, fee: 0, included: false });
    const r = await modal(p ? 'Edit fee proposal' : 'New fee proposal', `
      <p class="muted small">${est.basedOn ? `Hours are averaged from ${est.basedOn} earlier ${esc(P.type)} project${est.basedOn > 1 ? 's' : ''} where time was recorded; others use starting estimates.` : 'No time history for this kind of project yet, so starting estimates are used. These improve as staff clock time.'} Change anything.</p>
      ${field('Hourly rate (£)', 'rate', rate, { type: 'number', num: true })}
      <table class="table prop"><thead><tr><th></th><th>Service</th><th>Hours</th><th>Fee (£)</th></tr></thead><tbody>
      ${lines.map((l, i) => `<tr data-i="${i}"><td><input type="checkbox" name="inc${i}"${l.included === false || (!p && !est.lines.find(x => x.key === l.key)) ? '' : ' checked'}></td><td>${esc(l.label)}${l.fromHistory ? ' <small class="pill ok">from history</small>' : ''}</td>
        <td><input name="h${i}" type="number" step="0.5" value="${esc(l.hours)}" style="width:6em"></td><td><input name="f${i}" type="number" step="25" value="${esc(l.fee)}" style="width:8em"></td></tr>`).join('')}</tbody></table>
      ${field('Other items (one per line: description | fee)', 'extras', (p?.extras || []).map(x => `${x.label} | ${x.fee}`).join('\n'), { type: 'textarea', rows: 2 })}
      <div class="grid2">${field('Client name', 'clientName', p?.clientName || P.client?.name || '')}${field('Client email', 'clientEmail', p?.clientEmail || P.client?.email || '')}
      ${field('Client address', 'clientAddress', p?.clientAddress || P.client?.address || '', { type: 'textarea', rows: 3, full: true })}
      ${field('Opening paragraph (optional)', 'intro', p?.intro || '', { type: 'textarea', rows: 2, full: true })}
      ${field('Not included', 'exclusions', p?.exclusions || '', { type: 'textarea', rows: 2, full: true, placeholder: 'Leave blank for the standard list' })}
      ${field('Date', 'date', p?.date || today(), { type: 'date' })}${field('Valid until', 'validUntil', p?.validUntil || addDays(today(), 30), { type: 'date' })}</div>`, {
      wide: true, submit: 'Save proposal',
      onOpen: f => f.addEventListener('input', e => {
        const m = e.target.name?.match(/^h(\d+)$|^rate$/);
        if (!m) return;
        const rt = Number(f.rate.value) || 0;
        lines.forEach((_, i) => { if (m[1] === undefined || Number(m[1]) === i) f[`f${i}`].value = roundFee(Number(f[`h${i}`].value) * rt); });
      }),
    });
    if (!r) return;
    const newLines = lines.map((l, i) => ({ key: l.key, label: l.label, hours: Number(r[`h${i}`]) || 0, fee: Number(r[`f${i}`]) || 0, included: !!r[`inc${i}`], fromHistory: l.fromHistory }));
    const extras = String(r.extras || '').split('\n').map(x => x.split('|').map(y => y.trim())).filter(x => x[0]).map(x => ({ label: x[0], fee: Number(String(x[1] || '').replace(/[£,]/g, '')) || 0 }));
    const doc = { ...(p || { status: 'draft', basedOn: est.basedOn }), lines: newLines, extras, rate: Number(r.rate), clientName: r.clientName, clientEmail: r.clientEmail, clientAddress: r.clientAddress, intro: r.intro, exclusions: r.exclusions, date: r.date, validUntil: r.validUntil, restricted: true };
    await api.putEntry('proposal', doc, p ? 'Edited fee proposal' : 'Drafted fee proposal', gbp(proposalTotals(doc).total));
    api.rerender();
  };
  $('#new').addEventListener('click', () => edit(null));
  $$('[data-edit]', el).forEach(b => b.addEventListener('click', () => edit(byId(b.dataset.edit))));
  $$('[data-view]', el).forEach(b => b.addEventListener('click', async () => {
    const p = byId(b.dataset.view);
    const r = await modal('Fee proposal', `<div class="doc-preview">${scoped()}${proposalHtml(p, ctxFor(P))}</div>`, { submit: 'Print', wide: true });
    if (r) printOrSave(`${P.number} fee proposal`, proposalHtml(p, ctxFor(P)), FORM_CSS);
  }));
  $$('[data-email]', el).forEach(b => b.addEventListener('click', () => {
    const p = byId(b.dataset.email);
    emailDialog({
      api, to: [p.clientEmail].filter(Boolean), subject: `Fee proposal: ${P.name}`,
      body: `Dear ${p.clientName || ''},\n\nThank you for your enquiry. Please find attached my fee proposal for ${P.name}, ${P.siteAddress}. I'd be happy to talk it through.\n\nKind regards\n${signature()}`,
      doc: { title: 'Fee proposal', html: proposalHtml(p, ctxFor(P)), css: FORM_CSS }, filename: `${P.number} Fee proposal`,
      onDone: async () => { if (p.status === 'draft') await api.putEntry('proposal', { ...p, status: 'sent', sentAt: today() }); },
    });
  }));
  $$('[data-decline]', el).forEach(b => b.addEventListener('click', async () => {
    const p = byId(b.dataset.decline);
    await api.putEntry('proposal', { ...p, status: 'declined', decidedAt: today() }, 'Fee proposal declined', gbp(proposalTotals(p).total)); api.rerender();
  }));
  $$('[data-accept]', el).forEach(b => b.addEventListener('click', async () => {
    const p = byId(b.dataset.accept);
    if (!await confirmBox('Mark this proposal accepted? The fee is recorded and an appointment contract is drafted with these fees.', 'Accept')) return;
    await api.putEntry('proposal', { ...p, status: 'accepted', decidedAt: today() }, 'Fee proposal accepted', gbp(proposalTotals(p).total));
    const acc = entries('accounts')[0] || { invoices: [], expenses: [] };
    await S.store.put('entries', { ...acc, projectId: P.id, section: 'accounts', restricted: true, feeAgreed: proposalTotals(p).total, basis: 'Staged fixed fee' });
    const t = templateById('appointment');
    const ctx = formContext(api);
    const values = { ...defaults(t, ctx), hourly: p.rate };
    SERVICES.forEach(sv => { values[sv.key] = ''; });
    (p.lines || []).filter(l => l.included !== false).forEach(l => { values[l.key] = l.fee; });
    if ((p.extras || []).length) values.otherServices = p.extras.map(x => `${x.label} | ${x.fee}`).join('\n');
    const doc = await api.putEntry('form', { templateId: 'appointment', number: '', values, status: 'draft', updatedBy: S.me.id }, 'Drafted appointment contract from proposal');
    toast('Appointment contract drafted from the proposal');
    go(`#/p/${P.id}/forms?doc=${doc.id}`);
  }));
}
