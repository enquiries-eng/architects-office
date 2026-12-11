// Providers and subcontractors, utilities and statutory authorities, and forms and certificates.
import { S, log, go, userName } from '../app.js';
import { can } from '../data/permissions.js';
import { TEMPLATES, GROUPS, templateById, defaults, FORM_CSS, gbp } from '../rules/forms.js';
import { today, daysBetween, addMonths } from '../rules/dates.js';
import { emailDialog, signature } from './email.js';
import { esc, $, $$, toast, modal, field, day, nl2br, confirmBox, printOrSave, formData, scopeCss } from './dom.js';

// ---------------- providers ----------------
export const PROVIDER_TYPES = [
  'Contractor', 'Subcontractor', 'Structural engineer', 'Building control (local authority)', 'Building control (registered approver)',
  'Party wall surveyor', 'Quantity surveyor', 'Principal designer', 'Measured / topographical surveyor', 'Drainage survey',
  'Ecologist', 'Arboriculturist', 'Heritage consultant', 'Energy / SAP assessor', 'Fire engineer', 'Acoustic consultant',
  'Mechanical and electrical engineer', 'Planning consultant', 'Warranty provider', 'Other',
];
export const TRADES = ['Groundworks', 'Brickwork', 'Carpentry and joinery', 'Roofing', 'Steel fabrication', 'Scaffolding', 'Electrical', 'Plumbing and heating', 'Plastering', 'Drainage', 'Glazing', 'Kitchens and bathrooms', 'Flooring', 'Decorating', 'Demolition', 'Asbestos removal', 'Other'];
const PROVIDER_STATUS = ['Enquiry sent', 'Quote received', 'Appointed', 'On site', 'Complete', 'Not used'];

export function providersTab(el, api) {
  const { P, entries } = api;
  const list = entries('provider');
  const t = today();
  const types = PROVIDER_TYPES.filter(ty => list.some(p => p.type === ty));
  el.innerHTML = `<div class="page-head"><p class="muted">Consultants, contractors and subcontractors on this project: who was asked, quotes, appointments and insurance.</p>
    <div><button id="reuse" class="ghost">+ From another project</button> <button class="primary" id="add">+ Add provider</button></div></div>
    ${list.length ? types.map(ty => `<h2 class="group">${esc(ty)}</h2><div class="entries">${list.filter(p => p.type === ty).map(p => {
      const insLate = p.insuranceExpiry && p.insuranceExpiry < t;
      return `<article class="panel entry"><div class="panel-head"><h3>${esc(p.company)}${p.trade ? ` <small class="muted">${esc(p.trade)}</small>` : ''}</h3>
        <span class="pill ${p.status === 'Appointed' || p.status === 'On site' ? 'ok' : p.status === 'Not used' ? '' : p.status === 'Complete' ? 'out' : 'warn'}">${esc(p.status)}</span></div>
        <p class="small">${esc(p.contact || '')}${p.phone ? ` · ${esc(p.phone)}` : ''}${p.email ? ` · <a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ''}</p>
        ${p.scope ? `<p>${nl2br(p.scope)}</p>` : ''}
        <div class="timeline-mini">${p.quote ? `<div><small>Quote</small><b>${gbp(p.quote)}</b><small>${day(p.quoteDate)}</small></div>` : ''}${p.appointedDate ? `<div><small>Appointed</small><b>${day(p.appointedDate)}</b></div>` : ''}
          ${p.insuranceExpiry ? `<div><small>Insurance expires</small><b class="${insLate ? 'neg' : ''}">${day(p.insuranceExpiry)}</b></div>` : ''}</div>
        ${insLate ? '<p class="flag bad">Insurance certificate has expired. Ask for a current one.</p>' : ''}
        ${api.filesLinks(p.files)}<div class="actions"><button class="small ghost" data-edit="${esc(p.id)}">Edit</button></div>${api.stamp(p)}</article>`;
    }).join('')}</div>`).join('') : '<p class="empty">No providers recorded yet.</p>'}`;
  api.bindFiles(el);
  const edit = async (p, preset = {}) => {
    const v = { status: 'Enquiry sent', type: 'Contractor', ...preset, ...(p || {}) };
    const r = await modal(p ? `Edit ${p.company}` : 'Add provider', `<div class="grid2">
      ${field('Type', 'type', v.type, { type: 'select', options: PROVIDER_TYPES })}${field('Trade (subcontractors)', 'trade', v.trade || '', { type: 'select', options: ['', ...TRADES] })}
      ${field('Company / name', 'company', v.company || '', { required: true })}${field('Contact person', 'contact', v.contact || '')}
      ${field('Phone', 'phone', v.phone || '')}${field('Email', 'email', v.email || '')}
      ${field('Address', 'address', v.address || '', { type: 'textarea', rows: 2, full: true })}
      ${field('Scope of their work', 'scope', v.scope || '', { type: 'textarea', rows: 3, full: true })}
      ${field('Status', 'status', v.status, { type: 'select', options: PROVIDER_STATUS })}${field('Quote (£)', 'quote', v.quote || '', { type: 'number', num: true })}
      ${field('Quote date', 'quoteDate', v.quoteDate || '', { type: 'date' })}${field('Appointed on', 'appointedDate', v.appointedDate || '', { type: 'date' })}
      ${field('Insurance (PI / public liability)', 'insurance', v.insurance || '')}${field('Insurance expires', 'insuranceExpiry', v.insuranceExpiry || '', { type: 'date' })}
      ${field('Notes', 'notes', v.notes || '', { type: 'textarea', rows: 2, full: true })}
      <div class="field full"><label>Attach quote, appointment or insurance certificate</label><input type="file" name="upload" multiple></div></div>`, { wide: true });
    if (!r) return;
    const { _form, upload, ...vals } = r;
    const ids = await api.uploadFrom(_form, 'Consultants and contractors');
    await api.putEntry('provider', { ...(p || {}), ...vals, files: [...(p?.files || []), ...ids] }, p ? 'Edited provider' : 'Added provider', `${vals.type}: ${vals.company} (${vals.status})`);
    api.rerender();
  };
  $('#add').addEventListener('click', () => edit(null));
  $$('[data-edit]', el).forEach(b => b.addEventListener('click', () => edit(list.find(x => x.id === b.dataset.edit))));
  $('#reuse').addEventListener('click', async () => {
    const all = (await S.store.list('entries')).filter(e => e.section === 'provider' && e.projectId !== P.id);
    const seen = new Map();
    all.forEach(p => { const k = (p.type + '|' + p.company).toLowerCase(); if (!seen.has(k)) seen.set(k, p); });
    const opts = [...seen.values()].sort((a, b) => a.company.localeCompare(b.company));
    if (!opts.length) { toast('No providers on other projects yet'); return; }
    const r = await modal('Add from another project', field('Provider', 'pick', '', { type: 'select', options: Object.fromEntries(opts.map(o => [o.id, `${o.company} (${o.type})`])) }));
    if (!r) return;
    const src = opts.find(o => o.id === r.pick);
    const { id, projectId, files, createdAt, updatedAt, userId, quote, quoteDate, appointedDate, scope, status, ...rest } = src;
    edit(null, rest);
  });
}

// ---------------- utilities and statutory ----------------
export const SERVICES = {
  'Water supply': ['Severn Trent Water', 'South Staffs Water'],
  'Sewer connection (section 106)': ['Severn Trent Water'],
  'Build over / near a public sewer': ['Severn Trent Water'],
  'Electricity': ['National Grid Electricity Distribution', 'Independent connection provider'],
  'Gas': ['Cadent', 'Independent gas transporter'],
  'Telecoms / broadband': ['Openreach', 'Virgin Media O2', 'Other fibre network'],
  'Highways (dropped kerb, section 278 / 38)': ['Council highways'],
  'Scaffold / skip / hoarding licence': ['Council highways'],
  'Street naming and numbering': ['Council'],
  'Environment Agency': ['Environment Agency'],
  'Other': [],
};
const UT_STATUS = ['Not started', 'Enquiry sent', 'Quote received', 'Quote accepted / paid', 'Works booked', 'Connected / complete', 'Not needed'];

export function utilityFlags(u, t = today()) {
  const f = [];
  if (u.quoteExpiry && u.quoteExpiry < t && ['Quote received'].includes(u.status)) f.push('Quote has expired');
  if (u.applied && u.status === 'Enquiry sent' && daysBetween(u.applied, t) > 21) f.push(`No response after ${daysBetween(u.applied, t)} days: chase it`);
  return f;
}

export function utilitiesTab(el, api) {
  const list = api.entries('utility').sort((a, b) => a.service.localeCompare(b.service));
  el.innerHTML = `<div class="page-head"><p class="muted">Applications to water, sewerage, electricity, gas and telecoms providers and other statutory bodies, with references, quotes and dates.</p>
    <button class="primary" id="add">+ Add application</button></div>
    <div class="scrollx"><table class="table"><thead><tr><th>Service</th><th>Provider and ref</th><th>Status</th><th>Applied</th><th>Quote</th><th>Works / connection</th><th></th></tr></thead><tbody>
    ${list.map(u => { const fl = utilityFlags(u); return `<tr><td><b>${esc(u.service)}</b>${u.kind ? `<br><small class="muted">${esc(u.kind)}</small>` : ''}</td>
      <td>${esc(u.provider)}${u.reference ? `<br><small>${esc(u.reference)}</small>` : ''}</td>
      <td><span class="pill ${u.status === 'Connected / complete' ? 'ok' : u.status === 'Not needed' ? '' : 'warn'}">${esc(u.status)}</span>${fl.map(x => `<br><small class="neg">${esc(x)}</small>`).join('')}</td>
      <td>${day(u.applied)}</td><td>${u.quote ? `${gbp(u.quote)}<br><small>valid to ${day(u.quoteExpiry)}</small>` : '—'}</td>
      <td>${u.worksDate ? day(u.worksDate) : '—'}${u.completed ? `<br><small>done ${day(u.completed)}</small>` : ''}</td>
      <td><button class="small ghost" data-edit="${esc(u.id)}">Edit</button>${u.files?.length ? ` <small>📄 ${u.files.length}</small>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">No applications yet.</td></tr>'}
    </tbody></table></div>
    <p class="muted small">Water supply in the Black Country is split between Severn Trent and South Staffs Water depending on the address; Severn Trent handles sewers. Check the provider for each site.</p>`;
  const edit = async u => {
    const v = { service: 'Water supply', status: 'Not started', ...(u || {}) };
    const r = await modal(u ? 'Edit application' : 'Add application', `<div class="grid2">
      ${field('Service', 'service', v.service, { type: 'select', options: Object.keys(SERVICES) })}
      <div class="field"><label>Provider / authority</label><input name="provider" list="prov" value="${esc(v.provider || '')}" required><datalist id="prov"></datalist></div>
      ${field('Type of application', 'kind', v.kind || '', { type: 'select', options: ['', 'Pre-development enquiry', 'New connection', 'Alteration / diversion', 'Disconnection', 'Agreement / licence', 'Other'] })}
      ${field('Their reference', 'reference', v.reference || '')}
      ${field('Status', 'status', v.status, { type: 'select', options: UT_STATUS })}${field('Applied on', 'applied', v.applied || today(), { type: 'date' })}
      ${field('Quote (£)', 'quote', v.quote || '', { type: 'number', num: true })}${field('Quote valid until', 'quoteExpiry', v.quoteExpiry || '', { type: 'date' })}
      ${field('Quote accepted / paid on', 'accepted', v.accepted || '', { type: 'date' })}${field('Works / connection date', 'worksDate', v.worksDate || '', { type: 'date' })}
      ${field('Completed on', 'completed', v.completed || '', { type: 'date' })}${field('Contact', 'contact', v.contact || '')}
      ${field('Notes', 'notes', v.notes || '', { type: 'textarea', rows: 3, full: true })}
      <div class="field full"><label>Attach application, quote or correspondence</label><input type="file" name="upload" multiple></div></div>`, {
      wide: true,
      onOpen: f => {
        const fill = () => { $('#prov', f).innerHTML = (SERVICES[f.service.value] || []).map(x => `<option value="${esc(x)}">`).join(''); };
        f.service.addEventListener('change', fill); fill();
      },
    });
    if (!r) return;
    const { _form, upload, ...vals } = r;
    const ids = await api.uploadFrom(_form, 'Utilities and statutory');
    await api.putEntry('utility', { ...(u || {}), ...vals, files: [...(u?.files || []), ...ids] }, u ? 'Updated utility application' : 'Added utility application', `${vals.service} – ${vals.provider}: ${vals.status}`);
    api.rerender();
  };
  $('#add').addEventListener('click', () => edit(null));
  $$('[data-edit]', el).forEach(b => b.addEventListener('click', () => edit(list.find(x => x.id === b.dataset.edit))));
}

// ---------------- forms and certificates ----------------
export function formContext(api) {
  const { P, entries } = api;
  const docs = entries('form');
  const lastCA = docs.filter(x => ['interim', 'pc', 'mgd', 'final'].includes(x.templateId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const pc = docs.filter(x => x.templateId === 'pc' && x.status !== 'void').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return {
    project: P, settings: S.store.settings(), owners: P.partyWall?.owners || [], providers: entries('provider'), docs,
    lastContract: lastCA?.values, pc: pc?.values, pcIssued: pc?.status === 'issued',
    notices: P.partyWall?.notices || [], drawings: entries('drawing'), visits: entries('visit'),
    lastSchedule: docs.filter(x => x.templateId === 'pw_schedule').map(x => x.values?.date).filter(Boolean).sort().pop() || '',
  };
}

const STATUS_LABEL = { draft: 'Draft', issued: 'Issued', void: 'Void' };

export function formsTab(el, api) {
  const docId = new URLSearchParams(location.hash.split('?')[1] || '').get('doc');
  if (docId) return formEditor(el, api, docId);
  const ctx = formContext(api);
  const docs = ctx.docs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  el.innerHTML = `<div class="page-head"><p class="muted">Appointment contract, party wall forms, certificates and the professional consultant's certificate. Each fills in from the project and practice details; complete the rest, issue it and print it.</p>
    <button class="primary" id="new">+ New from template</button></div>
    ${GROUPS.map(g => { const ds = docs.filter(x => templateById(x.templateId)?.group === g); return ds.length ? `<h2 class="group">${esc(g)}</h2>
      <table class="table"><thead><tr><th>Document</th><th>Details</th><th>Status</th><th>Last changed</th><th></th></tr></thead><tbody>${ds.map(x => { const t = templateById(x.templateId); return `<tr>
        <td><b>${esc(t.title)}${x.number ? ` No. ${esc(x.number)}` : ''}</b></td><td>${esc(t.summary?.(x.values, ctx, x) || '')}</td>
        <td><span class="pill ${x.status === 'issued' ? 'ok' : x.status === 'void' ? 'bad' : 'warn'}">${STATUS_LABEL[x.status]}</span>${x.issuedAt ? `<br><small>${day(x.issuedAt)}</small>` : ''}</td>
        <td class="small">${esc(userName(x.updatedBy || x.userId))}, ${day(x.updatedAt || x.createdAt)}</td>
        <td><a class="button small" href="#/p/${esc(P_id(api))}/forms?doc=${esc(x.id)}">Open</a></td></tr>`; }).join('')}</tbody></table>` : ''; }).join('') || '<p class="empty">No forms yet. Start one from a template.</p>'}`;
  $('#new').addEventListener('click', () => pickTemplate(api));
}
const P_id = api => api.P.id;

export async function pickTemplate(api, group) {
  const ctx = formContext(api);
  const r = await modal('New from template', GROUPS.filter(g => !group || g === group).map(g => `<h3>${esc(g)}</h3><div class="tpl-list">${TEMPLATES.filter(t => t.group === g).map(t => `
    <label class="tpl"><input type="radio" name="tpl" value="${t.id}"><span><b>${esc(t.title)}</b><small>${esc(t.blurb)}</small></span></label>`).join('')}</div>`).join(''), { submit: 'Create', wide: true });
  if (!r?.tpl) return;
  const t = templateById(r.tpl);
  const number = t.numbered ? String(ctx.docs.filter(x => x.templateId === t.id).length + 1) : '';
  const doc = await api.putEntry('form', { templateId: t.id, number, values: defaults(t, ctx), status: 'draft', updatedBy: S.me.id }, 'Started form', `${t.title}${number ? ' No. ' + number : ''}`);
  go(`#/p/${api.P.id}/forms?doc=${doc.id}`);
}

function formEditor(el, api, docId) {
  const ctx = formContext(api);
  const doc = ctx.docs.find(x => x.id === docId);
  if (!doc) { el.innerHTML = '<p>Form not found.</p>'; return; }
  const t = templateById(doc.templateId);
  let values = { ...defaults(t, ctx), ...doc.values };
  const fieldHtml = f => {
    if (f.section) return `<h3 class="full">${esc(f.section)}</h3>`;
    const val = values[f.k];
    if (f.type === 'owner') return field(f.label, f.k, val || '', { type: 'select', options: { '': '— choose —', ...Object.fromEntries(ctx.owners.map(o => [o.id, `${o.name}, ${o.property}`])) }, hint: ctx.owners.length ? '' : 'Add adjoining owners on the Party wall tab, or type the name below.' });
    if (f.type === 'provider') return field(f.label, f.k, val || '', { type: 'select', options: { '': '— choose —', ...Object.fromEntries(ctx.providers.filter(p => !f.filter || p.type === f.filter).map(p => [p.id, p.company])) }, hint: 'From the Providers tab.' });
    return field(f.label, f.k, val ?? '', { type: f.type || 'text', options: f.options, num: f.type === 'number', step: f.type === 'number' ? 'any' : undefined, full: f.type === 'textarea' || f.full, rows: 4, hint: f.hint });
  };
  el.innerHTML = `<a href="#/p/${esc(api.P.id)}/forms" class="back">← All forms</a>
    <div class="page-head"><h2>${esc(t.title)}${doc.number ? ` No. ${esc(doc.number)}` : ''} <span class="pill ${doc.status === 'issued' ? 'ok' : doc.status === 'void' ? 'bad' : 'warn'}">${STATUS_LABEL[doc.status]}</span></h2>
      <div class="actions"><button id="save">Save</button>${doc.status === 'draft' ? '<button class="primary" id="issue">Save and mark issued</button>' : ''}<button id="print">Print</button><button id="email">Email</button>${doc.status === 'issued' && can(S.me, 'portal') ? `<button id="share" class="${doc.shared ? 'okb' : ''}">${doc.shared ? 'Shared with client ✓' : 'Share with client'}</button>` : ''}
      ${doc.status !== 'void' && S.me.role === 'manager' ? '<button class="ghost" id="void">Void</button>' : ''}</div></div>
    ${doc.status === 'issued' ? `<p class="hint">Issued ${day(doc.issuedAt)} by ${esc(userName(doc.issuedBy))}. Changes after issue are recorded in the change log.</p>` : ''}
    <p class="muted small">These are the practice's own plain-English templates, not a copy of any published standard form. Have the appointment contract and certificates checked by your solicitor or professional body before first use.</p>
    <div class="form-edit"><form id="ff" class="panel grid2">${t.fields.map(fieldHtml).join('')}</form>
      <div class="panel preview"><div class="doc-preview" id="pv"></div></div></div>`;
  const form = $('#ff');
  const draw = () => { $('#pv').innerHTML = `<style>${scopeCss(FORM_CSS, '.doc-preview')}</style>${t.render(values, ctx, doc)}`; };
  draw();
  form.addEventListener('input', () => { values = { ...values, ...formData(form) }; draw(); });
  form.addEventListener('change', () => { values = { ...values, ...formData(form) }; draw(); });
  const save = async (extra = {}, action = 'Saved form') => {
    values = { ...values, ...formData(form) };
    const computed = t.compute ? t.compute(values, ctx, doc) : {};
    const changed = Object.keys(values).filter(k => JSON.stringify(values[k]) !== JSON.stringify(doc.values?.[k])).map(k => t.fields.find(f => f.k === k)?.label || k);
    await api.putEntry('form', { ...doc, values: { ...values, ...computed }, updatedBy: S.me.id, ...extra }, action, `${t.title}${doc.number ? ' No. ' + doc.number : ''}${changed.length && action === 'Saved form' ? ': ' + changed.slice(0, 4).join(', ') + (changed.length > 4 ? '…' : '') : ''}`);
  };
  $('#save').addEventListener('click', async () => { await save(); toast('Saved'); api.rerender(); });
  $('#issue')?.addEventListener('click', async () => {
    if (!await confirmBox(`Mark this ${t.title.toLowerCase()} as issued today?`, 'Issue')) return;
    await save({ status: 'issued', issuedAt: today(), issuedBy: S.me.id }, 'Issued');
    toast('Issued'); api.rerender();
  });
  $('#void')?.addEventListener('click', async () => {
    if (!await confirmBox('Void this document? It stays on record but no longer counts.', 'Void')) return;
    await save({ status: 'void' }, 'Voided'); api.rerender();
  });
  $('#share')?.addEventListener('click', async () => {
    const v = { ...values, ...formData(form) };
    const shared = !doc.shared;
    await api.putEntry('form', { ...doc, shared, sharedHtml: shared ? t.render(v, ctx, doc) : '', sharedTitle: `${t.title}${doc.number ? ' No. ' + doc.number : ''}` }, shared ? 'Shared with client' : 'Stopped sharing with client', t.title);
    toast(shared ? 'Shared on the client portal' : 'No longer shared'); api.rerender();
  });
  $('#email').addEventListener('click', () => {
    const v = { ...values, ...formData(form) };
    const ownerRec = ctx.owners.find(o => o.id === v.owner);
    const contractor = ctx.providers.find(p => p.id === v.contractor);
    const to = t.group === 'Party wall' ? [ownerRec?.email] : t.group === 'Contract administration' ? [api.P.client?.email, contractor?.email] : t.id === 'appointment' ? [api.P.client?.email] : [];
    const name = t.group === 'Party wall' ? (ownerRec?.name || v.ownerName || '') : t.id === 'pcc' ? '' : (api.P.client?.name || '');
    const title = `${t.title}${doc.number ? ' No. ' + doc.number : ''}`;
    const intro = t.group === 'Party wall'
      ? `Please find attached a ${t.title.replace(/ \(.*\)/, '').toLowerCase()} under the Party Wall etc. Act 1996 about proposed work at ${api.P.siteAddress}.${/notice/i.test(t.title) ? ' Please read it and reply within 14 days using the acknowledgement form.' : ''}`
      : t.id === 'appointment' ? `Please find attached our appointment contract for ${api.P.name}, ${api.P.siteAddress}. Please read it, sign it and return a copy. Do get in touch if you have any questions.`
      : `Please find attached the ${title.toLowerCase()} for ${api.P.name}, ${api.P.siteAddress}.`;
    emailDialog({ api, to: to.filter(Boolean), subject: `${api.P.number} ${api.P.name}: ${title}`, body: `Dear ${name || 'Sir or Madam'},\n\n${intro}\n\nKind regards\n${signature()}`,
      doc: { title, html: t.render(v, ctx, doc), css: FORM_CSS } });
  });
  $('#print').addEventListener('click', () => printOrSave(`${api.P.number} ${t.title}${doc.number ? ' ' + doc.number : ''}`, t.render({ ...values, ...formData(form) }, ctx, doc), FORM_CSS));
}

// Dates for the project overview.
export function extraDates(entries, t = today()) {
  const out = [];
  entries('utility').forEach(u => {
    if (u.worksDate && !u.completed && u.worksDate >= t) out.push({ date: u.worksDate, text: `${u.service} works (${u.provider})` });
    if (u.quoteExpiry && u.status === 'Quote received') out.push({ date: u.quoteExpiry, text: `${u.service} quote expires`, late: u.quoteExpiry < t });
  });
  entries('provider').forEach(p => {
    if (p.insuranceExpiry && ['Appointed', 'On site'].includes(p.status) && daysBetween(t, p.insuranceExpiry) < 30) out.push({ date: p.insuranceExpiry, text: `${p.company} insurance expires`, late: p.insuranceExpiry < t });
  });
  const pc = entries('form').find(x => x.templateId === 'pc' && x.status === 'issued');
  if (pc?.values?.rectEnd && !entries('form').some(x => x.templateId === 'mgd' && x.status === 'issued')) out.push({ date: pc.values.rectEnd, text: 'Rectification period ends: inspect defects', late: pc.values.rectEnd < t });
  return out;
}
