// One project: overview and every working section, shared with everyone on the project.
import { S, log, go, clockIn, clockOut, userName, logHours, projectFinance, initials, stageTrack } from '../app.js';
import { can } from '../data/permissions.js';
import { PROJECT_TYPES, SIZES, STAGES, buildChecklist, buildTimeline } from '../rules/checklist.js';
import { COUNCILS } from '../rules/validation.js';
import { today, addWeeks, addDays, daysBetween, parseDay, niceDay as niceDayText } from '../rules/dates.js';
import { esc, $, $$, toast, modal, field, money, hours, day, nl2br, confirmBox, saveFile, printOrSave, signaturePad } from './dom.js';
import { sget, sset } from './dom.js';
import { ndssTool, validationTool, bregsTool, partyWallTool } from './tools.js';
import { providersTab, utilitiesTab, formsTab, pickTemplate, extraDates } from './extra.js';
import { emailDialog, signature } from './email.js';
import { invoicesTab, proposalsTab, feeBar } from './money.js';
import { visitsTab } from './visits.js';
import { portalPanel, bindPortalPanel } from './portal.js';
import { requestsTab, approvedVariations } from './requests.js';
import { historyTab } from './history.js';

// Project sections, grouped the way the work runs.
export const NAV_GROUPS = [
  [null, ['overview']],
  ['Design work', ['checklist', 'timeline', 'brief', 'research', 'concept', 'design', 'review', 'revisions', 'visits']],
  ['Client', ['messages', 'requests', 'approvals']],
  ['Planning and regulations', ['pack', 'submissions', 'checkers', 'partywall']],
  ['Suppliers and time', ['providers', 'utilities', 'time']],
  ['Documents', ['documents', 'correspondence', 'forms']],
  ['Fees', ['proposals', 'invoices', 'accounts']],
  [null, ['activity']],
];
export const PROJECT_TABS = [
  ['overview', 'Overview', null],
  ['checklist', 'Checklist', 'checklist'],
  ['timeline', 'Timeline', 'timeline'],
  ['brief', 'Brief', 'brief'],
  ['research', 'Research', 'research'],
  ['concept', 'Concept', 'concept'],
  ['design', 'Design', 'design'],
  ['review', 'Review', 'review'],
  ['revisions', 'Revisions', 'revisions'],
  ['visits', 'Site visits', 'visits'],
  ['messages', 'Messages', null],
  ['requests', 'Client requests', 'requests'],
  ['approvals', 'Approvals', 'approvals'],
  ['pack', 'Planning pack', 'pack'],
  ['submissions', 'Submissions', 'submissions'],
  ['correspondence', 'Correspondence', 'correspondence'],
  ['documents', 'Documents', 'documents'],
  ['providers', 'Providers', 'providers'],
  ['utilities', 'Utilities', 'utilities'],
  ['checkers', 'Checkers', 'checkers'],
  ['partywall', 'Party wall', 'partywall'],
  ['forms', 'Forms & certificates', 'forms'],
  ['time', 'Time', 'time'],
  ['proposals', 'Fee proposals', 'accounts'],
  ['invoices', 'Invoices', 'accounts'],
  ['accounts', 'Accounts', 'accounts'],
  ['activity', 'Change log', null],
];

let P = null; // current project
let D = {};   // its records

async function patch(changes, action, detail = '') {
  P = await S.store.patchProject(P.id, changes);
  if (action) await log(P.id, action, detail);
}
async function putEntry(section, doc, action, detail) {
  const r = await S.store.put('entries', { ...doc, projectId: P.id, section });
  if (action) await log(P.id, action, detail);
  return r;
}
const entries = section => (D.entries || []).filter(e => e.section === section);
const stamp = r => `<span class="stamp">${esc(userName(r.userId))} · ${day(r.updatedAt || r.createdAt)}</span>`;

export async function renderProject(main, id, tab) {
  P = await S.store.getProject(id);
  if (!P) { main.innerHTML = '<section class="page"><h1>Project not found</h1><p>It may have been removed, or you are not on its team.</p><a href="#/projects">Back to projects</a></section>'; return; }
  const [ent, files, logs, act] = await Promise.all([S.store.list('entries', id), S.store.list('files', id), S.store.list('timelogs', id), S.store.list('activity', id)]);
  D = { entries: ent, files, logs, activity: act };
  const tabs = PROJECT_TABS.filter(([, , perm]) => !perm || can(S.me, perm));
  if (!tabs.find(t => t[0] === tab)) tab = 'overview';
  const clocked = S.openLog?.projectId === P.id;
  const openReq = ent.filter(e => e.section === 'clientRequest' && ['new', 'approved', 'declined'].includes(e.status)).length;
  const label = Object.fromEntries(PROJECT_TABS.map(([k, l]) => [k, l]));
  const allowed = new Set(tabs.map(t => t[0]));
  const badge = k => (k === 'requests' && openReq ? ` <span class="count">${openReq}</span>` : '');
  const items = (P.checklist || []).filter(c => !c.managerOnly || S.me.role === 'manager');
  const pct = items.length ? Math.round(items.filter(c => c.done).length / items.length * 100) : 0;
  const groups = NAV_GROUPS.map(([g, keys]) => [g, keys.filter(k => allowed.has(k))]).filter(([, keys]) => keys.length);
  main.innerHTML = `
  <section class="page project-page">
    <a href="#/projects" class="back">Projects</a>
    <header class="titleblock">
      <div class="tb-main"><h1>${esc(P.name)}</h1><p>${esc(P.siteAddress)}</p></div>
      <dl class="tb-cells">
        <div><dt>Project no.</dt><dd class="tb-num">${esc(P.number)}</dd></div>
        <div><dt>Client</dt><dd>${esc(P.client?.name || '')}</dd></div>
        <div><dt>Council</dt><dd>${esc(COUNCILS[P.council]?.name || 'Other')}</dd></div>
        <div><dt>Stage</dt><dd>${esc(P.status || '')}</dd></div>
        <div><dt>Progress</dt><dd>${pct}%</dd></div>
      </dl>
      <div class="tb-actions">${can(S.me, 'time') ? (clocked
        ? '<button class="live" data-pclockout>Clocked in: clock out</button>'
        : `<button class="primary" data-pclockin>${S.openLog ? `Switch clock from ${esc(S.openLog.project?.number || 'other project')}` : 'Clock in'}</button>`) : ''}</div>
    </header>
    ${stageTrack(P)}
    <p id="refresh-hint" class="hint" hidden>Someone on the team has made changes. <a href="#" onclick="location.reload();return false">Refresh</a></p>
    <div class="project-body">
      <nav class="pnav" aria-label="Project sections">${groups.map(([g, keys]) => `<div class="pnav-group">${g ? `<h4>${esc(g)}</h4>` : ''}${keys.map(k => `<a href="#/p/${esc(P.id)}/${k}" class="${k === tab ? 'on' : ''}">${esc(label[k])}${badge(k)}</a>`).join('')}</div>`).join('')}</nav>
      <label class="pnav-select"><span>Section</span><select id="pnav-select">${groups.map(([g, keys]) => `${g ? `<optgroup label="${esc(g)}">` : ''}${keys.map(k => `<option value="${k}"${k === tab ? ' selected' : ''}>${esc(label[k])}${k === 'requests' && openReq ? ` (${openReq})` : ''}</option>`).join('')}${g ? '</optgroup>' : ''}`).join('')}</select></label>
      <div class="project-content"><h2 class="section-title">${esc(label[tab] || 'Overview')}</h2><div id="tab"></div></div>
    </div>
  </section>`;
  $('#pnav-select').addEventListener('change', e => go(`#/p/${P.id}/${e.target.value}`));
  $('[data-pclockin]')?.addEventListener('click', async () => { await clockIn(P); renderProject(main, id, tab); });
  $('[data-pclockout]')?.addEventListener('click', async () => { await clockOut(); renderProject(main, id, tab); });
  const el = $('#tab');
  const fn = TABS[tab] || TABS.overview;
  await fn(el);
}
const rerender = () => go(location.hash);
const api = () => ({ P, D, entries, putEntry, rerender, uploadFrom, filesLinks, bindFiles, stamp, patch });

// ---------------- overview ----------------
async function overview(el) {
  const items = (P.checklist || []).filter(c => !c.managerOnly || S.me.role === 'manager');
  const done = items.filter(c => c.done).length;
  const pct = items.length ? Math.round(done / items.length * 100) : 0;
  const upcoming = upcomingDates();
  const single = !!S.store.settings().singleUser;
  const fin = S.me.role === 'manager' ? await projectFinance(P, D.logs, entries('accounts'), entries('invoice'), approvedVariations(entries('clientRequest'))) : null;
  el.innerHTML = `<div class="cols2">
    <div>
      <div class="panel"><div class="panel-head"><h2>Project details</h2>${S.me.role === 'manager' || can(S.me, 'newproject') ? '<button class="small" id="edit">Edit</button>' : ''}</div>
        <dl class="dl">
          <dt>Type</dt><dd>${esc(PROJECT_TYPES[P.type] || P.type)}</dd><dt>Size</dt><dd>${esc(SIZES[P.size] || P.size)}</dd>
          <dt>Council</dt><dd>${esc(COUNCILS[P.council]?.name || 'Other')}</dd><dt>Started</dt><dd>${day(P.startDate)}</dd>
          <dt>Description</dt><dd>${nl2br(P.description)}</dd>${P.specifics ? `<dt>Specific notes</dt><dd>${nl2br(P.specifics)}</dd>` : ''}
        </dl></div>
      <div class="panel"><h2>Client</h2><dl class="dl"><dt>Name</dt><dd>${esc(P.client?.name)}</dd><dt>Address</dt><dd>${nl2br(P.client?.address)}</dd>
        <dt>Phone</dt><dd>${esc(P.client?.phone || '—')}</dd><dt>Email</dt><dd>${P.client?.email ? `<a href="mailto:${esc(P.client.email)}">${esc(P.client.email)}</a>` : '—'}</dd></dl></div>
      ${single ? '' : `<div class="panel"><div class="panel-head"><h2>Team</h2>${S.me.role === 'manager' ? '<button class="small" id="team">Change team</button>' : ''}</div>
        <div class="team">${(P.members || []).map(m => `<span class="person"><span class="av">${esc(initials(userName(m)))}</span>${esc(userName(m))}</span>`).join('')}</div></div>`}
      ${can(S.me, 'portal') ? portalPanel(api()) : ''}
    </div>
    <div>
      <div class="panel"><h2>Progress</h2><div class="bar big"><span style="width:${pct}%"></span></div><p>${done} of ${items.length} checklist items done (${pct}%).</p>
        <ul class="next">${items.filter(c => !c.done).slice(0, 4).map(c => `<li><span class="muted">${esc(c.stage)}</span> ${esc(c.label)}</li>`).join('')}</ul>
        ${can(S.me, 'checklist') ? `<a href="#/p/${esc(P.id)}/checklist">Open checklist</a>` : ''}</div>
      ${fin ? `<div class="panel"><div class="panel-head"><h2>Fees billed v. time spent</h2><a class="small" href="#/p/${esc(P.id)}/invoices">Invoices</a></div>${feeBar(fin)}</div>` : ''}
      <div class="panel"><h2>Coming up</h2>${upcoming.length ? `<ul class="dates">${upcoming.map(u => `<li class="${u.late ? 'late' : ''}"><b>${day(u.date)}</b> ${esc(u.text)}</li>`).join('')}</ul>` : '<p class="muted">No dates yet.</p>'}</div>
      <div class="panel"><h2>Recent work by the team</h2>${activityList(D.activity.slice(-8).reverse())}
        <a href="#/p/${esc(P.id)}/activity">Full change log</a></div>
    </div></div>`;
  $('#edit')?.addEventListener('click', editDetails);
  $('#team')?.addEventListener('click', editTeam);
  bindPortalPanel(api());
}

function upcomingDates() {
  const out = [];
  const t = today();
  (P.timeline || []).forEach(ph => { if (ph.end >= t && daysBetween(t, ph.start) <= 21) out.push({ date: ph.end, text: `${ph.name} due to finish` }); });
  entries('submissions').forEach(s => {
    const tg = submissionTarget(s);
    if (!s.decision && tg) out.push({ date: tg, text: `${SUB_KINDS[s.kind]?.label || 'Submission'} decision due (${s.reference || 'no ref'})`, late: tg < t });
  });
  (P.partyWall?.notices || []).forEach(n => {
    if ((n.response || 'awaiting') === 'awaiting' && n.sentDate) {
      const reply = addDays(n.sentDate, 14);
      out.push({ date: reply, text: 'Party wall reply due', late: reply < t });
    }
  });
  entries('approvals').filter(a => a.status === 'pending').forEach(a => out.push({ date: a.requestedAt || t, text: `Awaiting sign-off: ${a.item}`, late: daysBetween(a.requestedAt || t, t) > 14 }));
  out.push(...extraDates(entries));
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
}

function activityList(rows) {
  if (!rows.length) return '<p class="muted">Nothing yet.</p>';
  return `<ul class="activity">${rows.map(a => `<li><span class="av sm">${esc(initials(userName(a.userId)))}</span><div><b>${a.byClient ? 'Client (portal)' : esc(userName(a.userId))}</b> ${esc(a.action)}${a.detail ? `: <span class="muted">${esc(a.detail)}</span>` : ''}<br><small class="muted">${esc(new Date(a.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }))}</small></div></li>`).join('')}</ul>`;
}

async function editDetails() {
  const r = await modal('Project details', `<div class="grid2">
    ${field('Project title', 'name', P.name, { required: true, full: true })}
    ${field('Project address', 'siteAddress', P.siteAddress, { required: true, full: true })}
    ${field('Type', 'type', P.type, { type: 'select', options: PROJECT_TYPES })}
    ${field('Size', 'size', P.size, { type: 'select', options: SIZES })}
    ${field('Council', 'council', P.council, { type: 'select', options: { ...Object.fromEntries(Object.entries(COUNCILS).map(([k, c]) => [k, c.name])), other: 'Other' } })}
    ${field('Status', 'status', P.status, { type: 'select', options: [...STAGES, 'On site', 'Complete', 'On hold'] })}
    ${field('Description', 'description', P.description, { type: 'textarea', full: true })}
    ${field('Specific notes', 'specifics', P.specifics, { type: 'textarea', full: true, rows: 3 })}
    ${field('Client name', 'clientName', P.client?.name, { required: true })}
    ${field('Client phone', 'clientPhone', P.client?.phone)}
    ${field('Client email', 'clientEmail', P.client?.email)}
    ${field('Client address', 'clientAddress', P.client?.address, { type: 'textarea', rows: 3 })}</div>`, { wide: true });
  if (!r) return;
  const changes = { name: r.name, siteAddress: r.siteAddress, type: r.type, size: r.size, council: r.council, status: r.status, description: r.description, specifics: r.specifics, client: { name: r.clientName, phone: r.clientPhone, email: r.clientEmail, address: r.clientAddress } };
  const changed = Object.keys(changes).filter(k => JSON.stringify(changes[k]) !== JSON.stringify(P[k]));
  await patch(changes, 'Edited project details', changed.join(', '));
  rerender();
}

async function editTeam() {
  const r = await modal('Project team', `<div class="checks">${S.users.filter(u => u.active !== false).map(u => `<label class="check"><input type="checkbox" name="members" data-multi value="${esc(u.id)}"${(P.members || []).includes(u.id) ? ' checked' : ''}> <span>${esc(u.name)} <small class="muted">${u.role === 'manager' ? 'Manager' : 'Staff'}</small></span></label>`).join('')}</div>`);
  if (!r) return;
  await patch({ members: r.members }, 'Changed the team', r.members.map(userName).join(', '));
  rerender();
}

// ---------------- checklist ----------------
async function checklist(el) {
  const list = (P.checklist || []).filter(c => !c.managerOnly || S.me.role === 'manager');
  const stages = [...new Set(list.map(c => c.stage))];
  el.innerHTML = `<div class="page-head"><p class="muted">Built from the project description. Tick items off as they're done; the team sees who did what and when.</p>
    <div><button id="add">+ Add item</button> <button id="regen" class="ghost">Add items from description</button></div></div>
    ${stages.map(s => {
      const its = list.filter(c => c.stage === s);
      const d = its.filter(c => c.done).length;
      return `<div class="panel"><div class="panel-head"><h2>${esc(s)}</h2><span class="muted">${d}/${its.length}</span></div>
      <ul class="checklist">${its.map(c => `<li class="${c.done ? 'done' : ''}"><label><input type="checkbox" data-id="${esc(c.id)}"${c.done ? ' checked' : ''}> <span>${esc(c.label)}${c.managerOnly ? ' <small class="pill">manager</small>' : ''}</span></label>
        ${c.done ? `<small class="muted">${esc(userName(c.doneBy))}, ${day(c.doneAt)}</small>` : ''}</li>`).join('')}</ul></div>`;
    }).join('')}`;
  $$('[data-id]', el).forEach(cb => cb.addEventListener('change', async () => {
    const all = structuredClone(P.checklist);
    const c = all.find(x => x.id === cb.dataset.id);
    Object.assign(c, cb.checked ? { done: true, doneBy: S.me.id, doneAt: today() } : { done: false, doneBy: null, doneAt: null });
    const firstOpen = all.find(x => !x.done && (!x.managerOnly));
    await patch({ checklist: all, status: firstOpen ? firstOpen.stage : 'Complete' }, cb.checked ? 'Ticked' : 'Unticked', c.label);
    if (cb.checked && /submitted$/i.test(c.label) && can(S.me, 'submissions')) {
      toast('Now log the submission so its dates are tracked');
      go(`#/p/${P.id}/submissions?new=${/building regs/i.test(c.label) ? 'br' : 'planning'}`);
      return;
    }
    rerender();
  }));
  $('#add').addEventListener('click', async () => {
    const r = await modal('Add checklist item', `${field('Stage', 'stage', 'Planning', { type: 'select', options: STAGES })}${field('Item', 'label', '', { required: true })}${S.me.role === 'manager' ? field('Managers only', 'managerOnly', false, { type: 'checkbox' }) : ''}`);
    if (!r) return;
    const all = [...P.checklist];
    const idx = all.map(c => c.stage).lastIndexOf(r.stage);
    const item = { id: 'c' + Date.now(), stage: r.stage, label: r.label, done: false, managerOnly: !!r.managerOnly };
    if (idx >= 0) all.splice(idx + 1, 0, item); else all.push(item);
    await patch({ checklist: all }, 'Added checklist item', r.label);
    rerender();
  });
  $('#regen').addEventListener('click', async () => {
    const fresh = buildChecklist(P).filter(n => !P.checklist.some(c => c.label === n.label));
    if (!fresh.length) { toast('Nothing new to add'); return; }
    await patch({ checklist: [...P.checklist, ...fresh.map(f => ({ ...f, id: 'c' + Math.random().toString(36).slice(2) }))] }, 'Added checklist items from description', fresh.map(f => f.label).join('; '));
    rerender();
  });
}

// ---------------- timeline ----------------
async function timeline(el) {
  const ph = P.timeline || [];
  const start = ph.reduce((m, x) => (x.start < m ? x.start : m), ph[0]?.start || today());
  const end = ph.reduce((m, x) => (x.end > m ? x.end : m), ph[0]?.end || today());
  const span = Math.max(1, daysBetween(start, end));
  const pos = d => (Math.max(0, Math.min(span, daysBetween(start, d))) / span * 100).toFixed(2);
  const t = today();
  el.innerHTML = `<div class="page-head"><p class="muted">Durations come from the project size and type. Planning and Building Regs use the statutory decision periods. Edit any phase to suit.</p>
    <div><button id="rebuild" class="ghost">Rebuild from size</button></div></div>
    <div class="panel gantt">
      ${ph.map((x, i) => `<div class="grow"><div class="glabel"><b>${esc(x.name)}</b><small>${day(x.start)} → ${day(x.end)} · ${x.weeks} wk</small>${x.note ? `<small class="muted">${esc(x.note)}</small>` : ''}</div>
        <div class="gtrack"><span class="${x.end < t ? 'past' : x.start <= t ? 'now' : ''}" style="left:${pos(x.start)}%;width:${Math.max(1, pos(x.end) - pos(x.start))}%"></span>${t >= start && t <= end ? `<i class="today" style="left:${pos(t)}%">${i === 0 ? '<b>Today</b>' : ''}</i>` : ''}</div>
        <button class="small ghost" data-ph="${i}">Edit</button></div>`).join('')}
    </div>
    <p class="muted small">Expected finish: <b>${day(end)}</b></p>`;
  $$('[data-ph]', el).forEach(b => b.addEventListener('click', async () => {
    const i = Number(b.dataset.ph), x = P.timeline[i];
    const r = await modal(`Edit ${x.name}`, `${field('Start', 'start', x.start, { type: 'date' })}${field('Weeks', 'weeks', x.weeks, { type: 'number', num: true, step: '0.5' })}${field('Shift later phases too', 'shift', true, { type: 'checkbox' })}`);
    if (!r) return;
    const tl = structuredClone(P.timeline);
    const oldEnd = tl[i].end;
    tl[i] = { ...tl[i], start: r.start, weeks: r.weeks, end: addWeeks(r.start, r.weeks) };
    if (r.shift) {
      const delta = daysBetween(oldEnd, tl[i].end);
      for (let j = i + 1; j < tl.length; j++) if (tl[j].start >= oldEnd) { tl[j].start = addDays(tl[j].start, delta); tl[j].end = addDays(tl[j].end, delta); }
    }
    await patch({ timeline: tl }, 'Changed timeline', `${x.name}: ${r.weeks} weeks from ${r.start}`);
    rerender();
  }));
  $('#rebuild').addEventListener('click', async () => {
    if (!await confirmBox('Replace the timeline with standard durations for this project size?', 'Rebuild')) return;
    await patch({ timeline: buildTimeline(P, P.startDate || today()) }, 'Rebuilt timeline');
    rerender();
  });
}

// ---------------- brief ----------------
const BRIEF_FIELDS = [
  ['requirements', 'What the client wants to achieve'], ['accommodation', 'Rooms and accommodation required'],
  ['budget', 'Budget'], ['timescale', 'Timescale and key dates'], ['style', 'Style, materials and precedents they like'],
  ['constraints', 'Known constraints (neighbours, access, covenants, tenants)'], ['mustHave', 'Must haves'], ['niceToHave', 'Nice to haves'],
  ['sustainability', 'Energy and sustainability aims'], ['other', 'Other notes'],
];
async function brief(el) {
  const b = P.brief || {};
  const last = D.activity.filter(a => a.action === 'Updated the design brief').pop();
  el.innerHTML = `<form id="brief" class="panel grid2"><div class="panel-head full"><h2>Client's design brief</h2>${last ? `<span class="stamp">Last changed by ${esc(userName(last.userId))}, ${day(last.createdAt)}</span>` : ''}</div>
    ${BRIEF_FIELDS.map(([k, l]) => field(l, k, b[k] || '', { type: 'textarea', rows: k === 'requirements' ? 5 : 3, full: ['requirements', 'accommodation', 'other'].includes(k) })).join('')}
    <div class="full actions"><button class="primary">Save brief</button></div></form>`;
  $('#brief').addEventListener('submit', async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    const changed = BRIEF_FIELDS.filter(([k]) => (v[k] || '') !== (b[k] || '')).map(([, l]) => l);
    if (!changed.length) { toast('No changes'); return; }
    await patch({ brief: v }, 'Updated the design brief', changed.join('; '));
    toast('Brief saved'); rerender();
  });
}

// ---------------- generic sections ----------------
const SECTIONS = {
  research: {
    intro: 'Background research, discoveries on site and existing drawings.',
    fields: [['kind', 'Type', 'select', ['Planning history', 'Site constraint', 'Existing drawing or record', 'Discovery on site', 'Title and boundaries', 'Other']], ['title', 'Title'], ['date', 'Date', 'date'], ['body', 'Notes', 'textarea']],
    folder: 'Research', group: 'kind',
  },
  concept: {
    intro: 'Concept options and how they developed.',
    fields: [['title', 'Option or idea'], ['status', 'Status', 'select', ['Draft', 'For review', 'Preferred', 'Rejected']], ['body', 'Description', 'textarea']],
    folder: 'Concept', group: 'status',
  },
  design: {
    intro: 'Design execution: plans, elevations, details and specification work.',
    fields: [['title', 'Work item'], ['area', 'Area', 'select', ['Plans', 'Elevations', 'Sections', 'Details', 'Specification', 'Structure', 'Services', 'Landscape']], ['status', 'Status', 'select', ['In progress', 'Ready for review', 'Complete']], ['body', 'Notes', 'textarea']],
    folder: 'Proposed drawings', group: 'area',
  },
  correspondence: {
    intro: 'Every letter, email, call and meeting on this project. Attach copies; they are kept in the Correspondence folder.',
    fields: [['date', 'Date', 'date'], ['direction', 'In or out', 'select', { in: 'Received', out: 'Sent' }], ['method', 'How', 'select', ['Email', 'Letter', 'Phone call', 'Meeting', 'Site visit', 'Portal']], ['with', 'With (person or organisation)'], ['subject', 'Subject'], ['summary', 'Summary', 'textarea']],
    folder: 'Correspondence',
  },
};

function sectionForm(cfg, v = {}) {
  return `<div class="grid2">${cfg.fields.map(([k, l, type, opts]) => field(l, k, v[k] ?? (type === 'date' ? today() : ''), { type: type || 'text', options: opts, full: type === 'textarea', rows: 5 })).join('')}
    <div class="field full"><label>Attach files</label><input type="file" name="upload" multiple><small>Saved to the ${esc(cfg.folder)} folder.</small></div></div>`;
}

async function uploadFrom(form, folder, restricted = false) {
  const input = form.querySelector('input[type=file]');
  const ids = [];
  if (input?.files?.length && !(P.folders || []).includes(folder) && !(P.managerFolders || []).includes(folder)) await patch({ folders: [...(P.folders || []), folder] });
  for (const f of input?.files || []) {
    const doc = await S.store.uploadFile(P.id, folder, f, restricted);
    ids.push(doc.id);
    await log(P.id, 'Uploaded', `${f.name} to ${folder}`);
  }
  return ids;
}

function filesLinks(ids = []) {
  const fs = (D.files || []).filter(f => ids.includes(f.id));
  return fs.length ? `<div class="files">${fs.map(f => `<button class="file" data-file="${esc(f.id)}">📄 ${esc(f.name)}</button>`).join('')}</div>` : '';
}

function bindFiles(el) {
  $$('[data-file]', el).forEach(b => b.addEventListener('click', async e => {
    e.preventDefault();
    const f = D.files.find(x => x.id === b.dataset.file);
    try { const blob = await S.store.fileBlob(f); if (!blob) throw new Error('File not found on this device'); saveFile(f.name, blob); } catch (err) { toast(err.message, 'bad'); }
  }));
}

function genericSection(name) {
  const cfg = SECTIONS[name];
  return async el => {
    let list = entries(name).sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt));
    const groups = cfg.group ? [...new Set(list.map(x => x[cfg.group] || 'Other'))] : [null];
    el.innerHTML = `<div class="page-head"><p class="muted">${esc(cfg.intro)}</p><div>${name === 'correspondence' ? '<button id="write">✉ Write email</button> ' : ''}<button class="primary" id="add">+ Add</button></div></div>
      ${list.length ? groups.map(g => `${g ? `<h2 class="group">${esc(g)}</h2>` : ''}<div class="entries">${list.filter(x => !g || (x[cfg.group] || 'Other') === g).map(x => `
        <article class="panel entry"><div class="panel-head"><h3>${name === 'correspondence' ? `<span class="pill ${x.direction === 'in' ? '' : 'out'}">${x.direction === 'in' ? 'In' : 'Out'}</span> ` : ''}${esc(x.title || x.subject || '(untitled)')}</h3>
        <div>${x.status ? `<span class="pill">${esc(x.status)}</span>` : ''} <button class="small ghost" data-edit="${esc(x.id)}">Edit</button></div></div>
        ${name === 'correspondence' ? `<p class="muted small">${day(x.date)} · ${esc(x.method)} · ${x.direction === 'in' ? 'from' : 'to'} ${esc(x.with)}${x.emailStatus === 'sent' ? ' · <span class="pill ok">sent from app</span>' : x.emailStatus ? ' · <span class="pill warn">opened in email app</span>' : ''}</p>` : x.date ? `<p class="muted small">${day(x.date)}</p>` : ''}
        <p>${nl2br(x.body || x.summary || '')}</p>${filesLinks(x.files)}${stamp(x)}</article>`).join('')}</div>`).join('') : '<p class="empty">Nothing recorded yet.</p>'}`;
    bindFiles(el);
    const edit = async x => {
      const r = await modal(x ? 'Edit' : 'Add', sectionForm(cfg, x || {}), { wide: true });
      if (!r) return;
      const { _form, upload, ...v } = r;
      const newFiles = await uploadFrom(_form, cfg.folder);
      await putEntry(name, { ...(x || {}), ...v, files: [...(x?.files || []), ...newFiles] }, x ? `Edited ${name}` : `Added to ${name}`, v.title || v.subject || '');
      rerender();
    };
    $('#add').addEventListener('click', () => edit(null));
    $('#write')?.addEventListener('click', () => emailDialog({ api: api(), to: [], subject: `${P.number} ${P.name}: `, body: `\n\nKind regards\n${signature()}` }));
    $$('[data-edit]', el).forEach(b => b.addEventListener('click', () => edit(list.find(x => x.id === b.dataset.edit))));
  };
}

// ---------------- review ----------------
async function review(el) {
  const list = entries('review').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  el.innerHTML = `<div class="page-head"><p class="muted">Feedback from the client or a senior member of staff, with actions to close out.</p><button class="primary" id="add">+ Record feedback</button></div>
  ${list.map(x => {
    const acts = x.actions || [];
    const open = acts.filter(a => !a.done).length;
    return `<article class="panel entry"><div class="panel-head"><h3><span class="pill ${x.from === 'Client' ? '' : 'out'}">${esc(x.from)}</span> ${esc(x.about)}</h3><span class="pill ${open ? 'warn' : 'ok'}">${open ? `${open} open` : 'Closed'}</span></div>
      <p class="muted small">${esc(x.reviewer)} · ${day(x.date)}</p><p>${nl2br(x.comments)}</p>
      ${acts.length ? `<ul class="checklist">${acts.map((a, i) => `<li class="${a.done ? 'done' : ''}"><label><input type="checkbox" data-act="${esc(x.id)}:${i}"${a.done ? ' checked' : ''}> <span>${esc(a.text)}</span></label>${a.done ? `<small class="muted">${esc(userName(a.by))}, ${day(a.at)}</small>` : ''}</li>`).join('')}</ul>` : ''}
      ${stamp(x)}</article>`;
  }).join('') || '<p class="empty">No feedback recorded yet.</p>'}`;
  $('#add').addEventListener('click', async () => {
    const r = await modal('Record feedback', `<div class="grid2">${field('From', 'from', 'Client', { type: 'select', options: ['Client', 'Senior review', 'Consultant', 'Council officer'] })}
      ${field('Who', 'reviewer', '')}${field('Date', 'date', today(), { type: 'date' })}${field('About (drawing, stage or item)', 'about', '', { required: true })}
      ${field('Comments', 'comments', '', { type: 'textarea', full: true })}${field('Actions (one per line)', 'actions', '', { type: 'textarea', full: true, rows: 4 })}</div>`, { wide: true });
    if (!r) return;
    const { _form, ...v } = r;
    await putEntry('review', { ...v, actions: v.actions.split('\n').map(s => s.trim()).filter(Boolean).map(text => ({ text, done: false })) }, 'Recorded feedback', `${v.from}: ${v.about}`);
    rerender();
  });
  $$('[data-act]', el).forEach(cb => cb.addEventListener('change', async () => {
    const [id, i] = cb.dataset.act.split(':');
    const x = structuredClone(list.find(e => e.id === id));
    x.actions[i] = { ...x.actions[i], done: cb.checked, by: S.me.id, at: today() };
    await putEntry('review', x, cb.checked ? 'Closed review action' : 'Reopened review action', x.actions[i].text);
    rerender();
  }));
}

// ---------------- revisions ----------------
const REV_STATUS = { P: 'Preliminary / planning', T: 'Tender', C: 'Construction', A: 'As built' };
export function nextRev(revs, prefix = 'P') {
  const same = (revs || []).filter(r => r.rev?.startsWith(prefix)).map(r => Number(r.rev.slice(1)) || 0);
  return prefix + String((same.length ? Math.max(...same) : 0) + 1).padStart(2, '0');
}
async function revisions(el) {
  const list = entries('drawing').sort((a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true }));
  el.innerHTML = `<div class="page-head"><p class="muted">Drawing register. Each revision records who changed what and why, so there's one current version.</p>
    <div><button id="issue" class="ghost">Print issue sheet</button> <button id="mailissue" class="ghost">Email issue sheet</button> <button class="primary" id="add">+ Add drawing</button></div></div>
    <table class="table"><thead><tr><th>No.</th><th>Title</th><th>Scale / size</th><th>Current</th><th>Last change</th><th></th></tr></thead><tbody>
    ${list.map(d => { const cur = (d.revs || []).at(-1); return `<tr><td><b>${esc(d.number)}</b></td><td>${esc(d.title)}</td><td>${esc(d.scale || '')} ${esc(d.size || '')}</td>
      <td>${cur ? `<span class="pill">${esc(cur.rev)}</span> <small>${esc(REV_STATUS[cur.rev[0]] || '')}</small>` : '—'}</td>
      <td class="small">${cur ? `${day(cur.date)} · ${esc(userName(cur.by))}<br>${esc(cur.note)}` : ''}</td>
      <td><button class="small" data-rev="${esc(d.id)}">New revision</button> <button class="small ghost" data-hist="${esc(d.id)}">History</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">No drawings registered.</td></tr>'}
    </tbody></table>`;
  $('#add').addEventListener('click', async () => {
    const r = await modal('Add drawing', `<div class="grid2">${field('Drawing number', 'number', `${P.number}-${String(list.length + 1).padStart(2, '0')}`, { required: true })}${field('Title', 'title', '', { required: true })}
      ${field('Scale', 'scale', '1:100')}${field('Sheet', 'size', 'A3', { type: 'select', options: ['A4', 'A3', 'A2', 'A1', 'A0'] })}${field('First revision note', 'note', 'First issue', { full: true })}</div>`);
    if (!r) return;
    await putEntry('drawing', { number: r.number, title: r.title, scale: r.scale, size: r.size, revs: [{ rev: 'P01', date: today(), by: S.me.id, note: r.note }] }, 'Added drawing', `${r.number} ${r.title} P01`);
    rerender();
  });
  $$('[data-rev]', el).forEach(b => b.addEventListener('click', async () => {
    const d = list.find(x => x.id === b.dataset.rev);
    const r = await modal(`New revision of ${d.number}`, `${field('Status', 'prefix', (d.revs.at(-1)?.rev || 'P')[0], { type: 'select', options: REV_STATUS })}
      ${field('What changed and why', 'note', '', { type: 'textarea', required: true })}${field('Needs client approval', 'approval', true, { type: 'checkbox' })}`);
    if (!r) return;
    const rev = nextRev(d.revs, r.prefix);
    await putEntry('drawing', { ...d, revs: [...d.revs, { rev, date: today(), by: S.me.id, note: r.note }] }, 'Revised drawing', `${d.number} → ${rev}: ${r.note}`);
    if (r.approval) await putEntry('approvals', { item: `${d.number} ${d.title} rev ${rev}`, approverType: 'client', status: 'pending', requestedAt: today(), requestedBy: S.me.id, note: r.note }, 'Requested approval', `${d.number} rev ${rev}`);
    rerender();
  }));
  $$('[data-hist]', el).forEach(b => b.addEventListener('click', () => {
    const d = list.find(x => x.id === b.dataset.hist);
    modal(`${d.number} ${d.title}`, `<table class="table"><thead><tr><th>Rev</th><th>Date</th><th>By</th><th>Change</th></tr></thead><tbody>${[...d.revs].reverse().map(r => `<tr><td>${esc(r.rev)}</td><td>${day(r.date)}</td><td>${esc(userName(r.by))}</td><td>${esc(r.note)}</td></tr>`).join('')}</tbody></table>`, { submit: null });
  }));
  const issueHtml = () => `<h1>Drawing issue sheet</h1><p><b>${esc(P.number)} ${esc(P.name)}</b><br>${esc(P.siteAddress)}<br>Client: ${esc(P.client?.name)}<br>Date: ${day(today())}</p>
    <table><tr><th>Drawing</th><th>Title</th><th>Scale</th><th>Size</th><th>Rev</th><th>Status</th></tr>${list.map(d => { const c = d.revs.at(-1); return `<tr><td>${esc(d.number)}</td><td>${esc(d.title)}</td><td>${esc(d.scale)}</td><td>${esc(d.size)}</td><td>${esc(c?.rev)}</td><td>${esc(REV_STATUS[c?.rev?.[0]] || '')}</td></tr>`; }).join('')}</table>`;
  $('#mailissue').addEventListener('click', () => emailDialog({ api: api(), to: [P.client?.email].filter(Boolean), subject: `${P.number} ${P.name}: drawing issue`,
    body: `Dear ${P.client?.name || ''},\n\nPlease find attached the current drawing issue sheet for ${P.name}. The drawings listed are attached or will follow.\n\nKind regards\n${signature()}`, doc: { title: 'Drawing issue sheet', html: issueHtml() } }));
  $('#issue').addEventListener('click', () => printOrSave(`${P.number} drawing issue sheet`, `<h1>Drawing issue sheet</h1><p><b>${esc(P.number)} ${esc(P.name)}</b><br>${esc(P.siteAddress)}<br>Client: ${esc(P.client?.name)}<br>Date: ${day(today())}</p>
    <table><tr><th>Drawing</th><th>Title</th><th>Scale</th><th>Size</th><th>Rev</th><th>Status</th></tr>${list.map(d => { const c = d.revs.at(-1); return `<tr><td>${esc(d.number)}</td><td>${esc(d.title)}</td><td>${esc(d.scale)}</td><td>${esc(d.size)}</td><td>${esc(c?.rev)}</td><td>${esc(REV_STATUS[c?.rev?.[0]] || '')}</td></tr>`; }).join('')}</table>`));
}

// ---------------- approvals ----------------
const APPROVAL_STATUS = { pending: 'Awaiting decision', approved: 'Approved', changes: 'Changes requested', rejected: 'Not approved' };
async function approvals(el) {
  const list = entries('approvals').sort((a, b) => (b.requestedAt || b.createdAt).localeCompare(a.requestedAt || a.createdAt));
  el.innerHTML = `<div class="page-head"><p class="muted">Client and senior sign-offs, with a signature where you can get one. Nothing gets lost in email.</p><button class="primary" id="add">+ Request sign-off</button></div>
    <table class="table"><thead><tr><th>Item</th><th>From</th><th>Requested</th><th>Status</th><th>Decision</th><th></th></tr></thead><tbody>
    ${list.map(a => `<tr><td><b>${esc(a.item)}</b>${a.note ? `<br><small class="muted">${esc(a.note)}</small>` : ''}</td><td>${a.approverType === 'senior' ? 'Senior' : 'Client'}${a.approverName ? `<br><small>${esc(a.approverName)}</small>` : ''}</td>
      <td>${day(a.requestedAt || a.createdAt)}</td><td><span class="pill ${a.status === 'approved' ? 'ok' : a.status === 'pending' ? 'warn' : 'bad'}">${esc(APPROVAL_STATUS[a.status] || a.status)}</span></td>
      <td class="small">${a.decidedAt ? `${day(a.decidedAt)} · ${esc(a.method || '')}<br>${esc(a.comments || '')}` : ''}${a.signature ? `<br><img class="sig" src="${esc(a.signature)}" alt="Signature">` : ''}</td>
      <td>${a.status === 'pending' ? `<button class="small primary" data-decide="${esc(a.id)}">Record decision</button> <button class="small" data-ask="${esc(a.id)}">Email request</button>` : `<button class="small ghost" data-print="${esc(a.id)}">Print</button> <button class="small ghost" data-mail="${esc(a.id)}">Email</button>`}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">No sign-offs yet.</td></tr>'}
    </tbody></table>`;
  $('#add').addEventListener('click', async () => {
    const r = await modal('Request sign-off', `${field('What needs signing off', 'item', '', { required: true, placeholder: 'e.g. Scheme drawings 101–106 rev P03' })}
      ${field('From', 'approverType', 'client', { type: 'select', options: { client: 'Client', senior: 'Senior member of staff' } })}${field('Name', 'approverName', P.client?.name || '')}${field('Notes', 'note', '', { type: 'textarea', rows: 2 })}`);
    if (!r) return;
    const { _form, ...v } = r;
    await putEntry('approvals', { ...v, status: 'pending', requestedAt: today(), requestedBy: S.me.id }, 'Requested sign-off', v.item);
    rerender();
  });
  $$('[data-decide]', el).forEach(b => b.addEventListener('click', async () => {
    const a = list.find(x => x.id === b.dataset.decide);
    let pad;
    const r = await modal(`Sign-off: ${a.item}`, `<div class="grid2">${field('Decision', 'status', 'approved', { type: 'select', options: { approved: 'Approved', changes: 'Changes requested', rejected: 'Not approved' } })}
      ${field('Name', 'approverName', a.approverName || '')}${field('Date', 'decidedAt', today(), { type: 'date' })}${field('How', 'method', 'Signed in person', { type: 'select', options: ['Signed in person', 'Email', 'Letter', 'Phone (confirmed in writing)', 'Meeting'] })}
      ${field('Comments', 'comments', '', { type: 'textarea', full: true, rows: 3 })}
      <div class="field full"><label>Signature (optional)</label><canvas class="sigpad"></canvas><button type="button" class="small ghost" id="clr">Clear</button></div></div>`, { wide: true, onOpen: f => { pad = signaturePad(f.querySelector('canvas')); f.querySelector('#clr').addEventListener('click', () => pad.clear()); } });
    if (!r) return;
    const { _form, ...v } = r;
    await putEntry('approvals', { ...a, ...v, signature: pad.data(), decidedBy: S.me.id }, 'Recorded sign-off', `${a.item}: ${APPROVAL_STATUS[v.status]}`);
    rerender();
  }));
  const approvalHtml = a => `<h1>Record of approval</h1><p><b>${esc(P.number)} ${esc(P.name)}</b><br>${esc(P.siteAddress)}</p>
      <table><tr><th>Item</th><td>${esc(a.item)}</td></tr><tr><th>Decision</th><td>${esc(APPROVAL_STATUS[a.status])}</td></tr><tr><th>By</th><td>${esc(a.approverName)}</td></tr>
      <tr><th>Date</th><td>${day(a.decidedAt)}</td></tr><tr><th>How</th><td>${esc(a.method)}</td></tr><tr><th>Comments</th><td>${nl2br(a.comments)}</td></tr></table>
      ${a.signature ? `<p><img src="${a.signature}" style="max-width:300px"></p>` : ''}<p>Recorded by ${esc(userName(a.decidedBy))}.</p>`;
  $$('[data-ask]', el).forEach(b => b.addEventListener('click', () => {
    const a = list.find(x => x.id === b.dataset.ask);
    emailDialog({ api: api(), to: a.approverType === 'client' ? [P.client?.email].filter(Boolean) : [], subject: `${P.number} ${P.name}: approval needed – ${a.item}`,
      body: `Dear ${a.approverName || P.client?.name || ''},\n\nPlease could you review the following and confirm by replying to this email whether you approve it, or what changes you would like:\n\n${a.item}${a.note ? '\n' + a.note : ''}\n\nKind regards\n${signature()}` });
  }));
  $$('[data-mail]', el).forEach(b => b.addEventListener('click', () => {
    const a = list.find(x => x.id === b.dataset.mail);
    emailDialog({ api: api(), to: [P.client?.email].filter(Boolean), subject: `${P.number} ${P.name}: record of approval – ${a.item}`,
      body: `Dear ${a.approverName || P.client?.name || ''},\n\nFor your records, please find attached confirmation of your decision on ${a.item}.\n\nKind regards\n${signature()}`, doc: { title: `Approval ${a.item}`, html: approvalHtml(a) } });
  }));
  $$('[data-print]', el).forEach(b => b.addEventListener('click', () => {
    const a = list.find(x => x.id === b.dataset.print);
    printOrSave(`Sign-off ${a.item}`, `<h1>Record of approval</h1><p><b>${esc(P.number)} ${esc(P.name)}</b><br>${esc(P.siteAddress)}</p>
      <table><tr><th>Item</th><td>${esc(a.item)}</td></tr><tr><th>Decision</th><td>${esc(APPROVAL_STATUS[a.status])}</td></tr><tr><th>By</th><td>${esc(a.approverName)}</td></tr>
      <tr><th>Date</th><td>${day(a.decidedAt)}</td></tr><tr><th>How</th><td>${esc(a.method)}</td></tr><tr><th>Comments</th><td>${nl2br(a.comments)}</td></tr></table>
      ${a.signature ? `<p><img src="${a.signature}" style="max-width:300px"></p>` : ''}<p>Recorded by ${esc(userName(a.decidedBy))}.</p>`);
  }));
}

// ---------------- planning pack ----------------
async function pack(el) {
  const v = P.validation;
  const reqs = v?.result || [];
  const ticks = P.pack?.ticks || {};
  const drawings = entries('drawing');
  const ready = reqs.length && reqs.every(r => ticks[r.key]);
  el.innerHTML = `<div class="page-head"><p class="muted">Finalising the scheme for planning: everything the council's validation list asks for, ticked off before it goes in.</p></div>
    ${!reqs.length ? `<div class="panel"><p>Run the validation list check first, so the pack knows what ${esc(COUNCILS[P.council]?.name || 'the council')} needs.</p><a class="button primary" href="#/p/${esc(P.id)}/checkers/validation">Open validation check</a></div>` : `
    <div class="panel"><div class="panel-head"><h2>Validation requirements · ${esc(COUNCILS[v.council]?.name || '')}</h2><span class="pill ${ready ? 'ok' : 'warn'}">${reqs.filter(r => ticks[r.key]).length}/${reqs.length} ready</span></div>
      <ul class="checklist">${reqs.map(r => `<li class="${ticks[r.key] ? 'done' : ''}"><label><input type="checkbox" data-k="${esc(r.key)}"${ticks[r.key] ? ' checked' : ''}> <span>${esc(r.title)} <small class="pill">${esc(r.code)}</small></span></label>${ticks[r.key] ? `<small class="muted">${esc(userName(ticks[r.key].by))}, ${day(ticks[r.key].at)}</small>` : ''}</li>`).join('')}</ul>
      <a href="#/p/${esc(P.id)}/checkers/validation">Change the answers</a></div>`}
    <div class="panel"><h2>Drawings in the pack</h2>${drawings.length ? `<ul>${drawings.map(d => `<li>${esc(d.number)} ${esc(d.title)} <b>${esc(d.revs?.at(-1)?.rev)}</b></li>`).join('')}</ul>` : '<p class="muted">No drawings in the register yet.</p>'}</div>
    <div class="panel"><h2>Sign-offs</h2>${entries('approvals').filter(a => a.status === 'pending').length ? `<p class="warn-text">There are sign-offs still waiting. <a href="#/p/${esc(P.id)}/approvals">See approvals</a></p>` : '<p>No sign-offs outstanding.</p>'}</div>
    ${P.pack?.issuedAt ? `<p class="ok-text">Pack marked as issued on ${day(P.pack.issuedAt)} by ${esc(userName(P.pack.issuedBy))}.</p>` : `<button class="primary" id="issue"${ready ? '' : ' disabled'}>Mark pack as complete and log the submission</button>`}`;
  $$('[data-k]', el).forEach(cb => cb.addEventListener('change', async () => {
    const t = { ...(P.pack?.ticks || {}) };
    if (cb.checked) t[cb.dataset.k] = { by: S.me.id, at: today() }; else delete t[cb.dataset.k];
    await patch({ pack: { ...(P.pack || {}), ticks: t } }, cb.checked ? 'Pack item ready' : 'Pack item unticked', reqs.find(r => r.key === cb.dataset.k)?.title);
    rerender();
  }));
  $('#issue')?.addEventListener('click', async () => {
    await patch({ pack: { ...(P.pack || {}), issuedAt: today(), issuedBy: S.me.id } }, 'Planning pack complete');
    go(`#/p/${P.id}/submissions?new=planning`);
  });
}

// ---------------- submissions ----------------
const SUB_KINDS = {
  planning: { label: 'Planning application', weeks: s => (s.major ? 13 : 8), from: 'validatedDate' },
  householder: { label: 'Householder application', weeks: () => 8, from: 'validatedDate' },
  lbc: { label: 'Listed building consent', weeks: () => 8, from: 'validatedDate' },
  prior: { label: 'Prior approval (larger home extension)', days: 42, from: 'validatedDate' },
  ldc: { label: 'Lawful development certificate', weeks: () => 8, from: 'validatedDate', note: 'No statutory period; 8 weeks is the usual target' },
  conditions: { label: 'Discharge of conditions', weeks: () => 8, from: 'validatedDate' },
  nma: { label: 'Non-material amendment', days: 28, from: 'validatedDate' },
  br: { label: 'Building regulations (full plans)', weeks: () => 5, from: 'submittedDate', note: '5 weeks, or 2 months if you agree an extension' },
  other: { label: 'Other', weeks: () => 8, from: 'submittedDate' },
};
export function submissionTarget(s) {
  const k = SUB_KINDS[s.kind] || SUB_KINDS.other;
  const base = s[k.from] || s.submittedDate;
  if (!base) return '';
  if (s.agreedTarget) return s.agreedTarget;
  return k.days ? addDays(base, k.days) : addWeeks(base, k.weeks(s));
}
async function submissions(el) {
  const list = entries('submissions').sort((a, b) => (b.submittedDate || '').localeCompare(a.submittedDate || ''));
  const t = today();
  el.innerHTML = `<div class="page-head"><p class="muted">Everything sent to the council, with submission, validation and decision dates, and every reply.</p><button class="primary" id="add">+ Log a submission</button></div>
    ${list.map(s => {
      const tg = submissionTarget(s);
      const late = !s.decision && tg && tg < t;
      return `<article class="panel entry"><div class="panel-head"><h3>${esc(SUB_KINDS[s.kind]?.label || s.kind)} ${s.reference ? `· ${esc(s.reference)}` : ''}</h3>
        <span class="pill ${s.decision ? (s.decision === 'Approved' ? 'ok' : 'bad') : late ? 'bad' : 'warn'}">${esc(s.decision || (late ? 'Overdue' : 'Pending'))}</span></div>
        <div class="timeline-mini">
          <div><small>Submitted</small><b>${day(s.submittedDate)}</b></div><div><small>Validated</small><b>${day(s.validatedDate)}</b></div>
          <div><small>Decision due</small><b class="${late ? 'neg' : ''}">${day(tg)}</b></div><div><small>Decision</small><b>${day(s.decisionDate)}</b></div></div>
        <p class="muted small">${esc(s.authority || '')}${s.portalRef ? ` · Planning Portal ${esc(s.portalRef)}` : ''}${s.officer ? ` · Case officer ${esc(s.officer)}` : ''}${SUB_KINDS[s.kind]?.note ? ' · ' + esc(SUB_KINDS[s.kind].note) : ''}</p>
        ${(s.replies || []).length ? `<h4>Replies and correspondence</h4><ul class="dates">${s.replies.map(r => `<li><b>${day(r.date)}</b> ${esc(r.summary)}</li>`).join('')}</ul>` : ''}
        <div class="actions"><button class="small" data-reply="${esc(s.id)}">+ Add reply</button> <button class="small ghost" data-edit="${esc(s.id)}">Edit dates / decision</button>
          ${COUNCILS[P.council]?.publicAccess && s.kind !== 'br' ? `<a class="button small ghost" href="${esc(COUNCILS[P.council].publicAccess)}" target="_blank" rel="noopener">${esc(COUNCILS[P.council].name)} planning search</a>` : ''}
          ${s.reference ? `<button class="small ghost" data-copy="${esc(s.reference)}">Copy ref</button>` : ''}<a class="button small ghost" href="https://www.planningportal.co.uk/applications" target="_blank" rel="noopener">Planning Portal</a>
          ${!s.decision ? `<button class="small${late ? ' primary' : ''}" data-chase="${esc(s.id)}">Email case officer</button>` : ''}</div>${stamp(s)}</article>`;
    }).join('') || '<p class="empty">Nothing submitted yet.</p>'}`;
  const edit = async (s, kind) => {
    const r = await modal(s ? 'Edit submission' : 'Log a submission', `<div class="grid2">${field('Type', 'kind', s?.kind || kind || 'planning', { type: 'select', options: Object.fromEntries(Object.entries(SUB_KINDS).map(([k, v]) => [k, v.label])) })}
      ${field('Council / body', 'authority', s?.authority || COUNCILS[P.council]?.name || '')}${field('Council reference', 'reference', s?.reference || '', { hint: COUNCILS[P.council]?.refHint || '' })}
      ${field('Planning Portal reference', 'portalRef', s?.portalRef || '', { placeholder: 'PP-12345678' })}${field('Case officer', 'officer', s?.officer || '')}${field('Case officer email', 'officerEmail', s?.officerEmail || '')}
      ${field('Major application (13 weeks)', 'major', s?.major ?? P.size === 'major', { type: 'checkbox' })}
      ${field('Date submitted', 'submittedDate', s?.submittedDate || today(), { type: 'date' })}${field('Date validated', 'validatedDate', s?.validatedDate || '', { type: 'date' })}
      ${field('Extension of time agreed to', 'agreedTarget', s?.agreedTarget || '', { type: 'date' })}
      ${field('Decision', 'decision', s?.decision || '', { type: 'select', options: ['', 'Approved', 'Approved with conditions', 'Refused', 'Withdrawn', 'Not required'] })}${field('Decision date', 'decisionDate', s?.decisionDate || '', { type: 'date' })}</div>`, { wide: true });
    if (!r) return;
    const { _form, ...v } = r;
    await putEntry('submissions', { ...(s || { replies: [] }), ...v }, s ? 'Updated submission' : 'Logged submission', `${SUB_KINDS[v.kind].label} ${v.reference}${v.decision ? ': ' + v.decision : ''}`);
    rerender();
  };
  $('#add').addEventListener('click', () => edit(null));
  $$('[data-edit]', el).forEach(b => b.addEventListener('click', () => edit(list.find(x => x.id === b.dataset.edit))));
  $$('[data-copy]', el).forEach(b => b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Reference copied: paste it into the council search'); } catch { toast(b.dataset.copy); } }));
  $$('[data-chase]', el).forEach(b => b.addEventListener('click', () => {
    const s = list.find(x => x.id === b.dataset.chase);
    const tg = submissionTarget(s);
    emailDialog({ api: api(), to: [s.officerEmail].filter(Boolean), subject: `${s.reference || 'Application'}: ${P.siteAddress}`,
      body: `Dear ${s.officer || 'Sir or Madam'},\n\n${s.reference || 'Our application'}, ${P.siteAddress}\n\n${tg && tg < today() ? `The determination date for this application was ${niceDayText(tg)}. ` : ''}Could you let me know how the application is progressing, whether you need anything further from us, and when we can expect a decision?\n\nKind regards\n${signature()}` });
  }));
  $$('[data-reply]', el).forEach(b => b.addEventListener('click', async () => {
    const s = list.find(x => x.id === b.dataset.reply);
    const r = await modal('Add a reply', `${field('Date', 'date', today(), { type: 'date' })}${field('What was said', 'summary', '', { type: 'textarea', required: true })}<div class="field"><label>Attach a copy</label><input type="file" name="upload" multiple></div>`);
    if (!r) return;
    const ids = await uploadFrom(r._form, 'Correspondence');
    await putEntry('submissions', { ...s, replies: [...(s.replies || []), { date: r.date, summary: r.summary, files: ids, by: S.me.id }] }, 'Logged council reply', `${s.reference}: ${r.summary.slice(0, 80)}`);
    rerender();
  }));
  const want = new URLSearchParams(location.hash.split('?')[1] || '').get('new');
  if (want) { history.replaceState(null, '', location.hash.split('?')[0]); edit(null, want); }
}

// ---------------- documents ----------------
async function documents(el) {
  const mgr = S.me.role === 'manager';
  const folders = [...(P.folders || []), ...(mgr ? (P.managerFolders || []) : [])];
  const active = sget('ao.folder.' + P.id) || folders[0];
  const isRestricted = f => (P.managerFolders || []).includes(f);
  const files = (D.files || []).filter(f => f.folder === active);
  const count = f => (D.files || []).filter(x => x.folder === f).length;
  el.innerHTML = `<div class="docs"><aside class="folders">${folders.map(f => `<button class="${f === active ? 'on' : ''}" data-folder="${esc(f)}">${isRestricted(f) ? '🔒' : '📁'} ${esc(f)} <small>${count(f)}</small></button>`).join('')}
      ${mgr ? '<button class="ghost small" id="newfolder">+ Folder</button>' : ''}</aside>
    <div class="folder"><div class="panel-head"><h2>${esc(active)}</h2><label class="button primary">Upload<input type="file" id="up" multiple hidden></label></div>
      ${isRestricted(active) ? '<p class="muted small">Only managers can see this folder.</p>' : ''}
      <table class="table"><thead><tr><th>Name</th><th>Size</th><th>Added</th><th></th></tr></thead><tbody>
      ${files.map(f => `<tr><td><button class="link" data-file="${esc(f.id)}">${esc(f.name)}</button></td><td>${(f.size / 1024).toFixed(0)} KB</td><td class="small">${esc(userName(f.userId))}, ${day(f.createdAt)}</td>
        <td>${!isRestricted(active) && can(S.me, 'portal') ? `<button class="small ${f.shared ? 'okb' : 'ghost'}" data-share="${esc(f.id)}" title="Show on the client portal">${f.shared ? 'Shared ✓' : 'Share with client'}</button> ` : ''}${mgr || f.userId === S.me.id ? `<button class="small ghost" data-del="${esc(f.id)}">Delete</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Empty folder</td></tr>'}</tbody></table></div></div>`;
  $$('[data-folder]', el).forEach(b => b.addEventListener('click', () => { sset('ao.folder.' + P.id, b.dataset.folder); rerender(); }));
  bindFiles(el);
  $('#up').addEventListener('change', async e => {
    for (const f of e.target.files) {
      await S.store.uploadFile(P.id, active, f, isRestricted(active));
      await log(P.id, 'Uploaded', `${f.name} to ${active}`);
    }
    toast('Uploaded'); rerender();
  });
  $$('[data-share]', el).forEach(b => b.addEventListener('click', async () => {
    const f = D.files.find(x => x.id === b.dataset.share);
    await S.store.put('files', { ...f, shared: !f.shared });
    await log(P.id, f.shared ? 'Stopped sharing with client' : 'Shared with client', f.name);
    rerender();
  }));
  $$('[data-del]', el).forEach(b => b.addEventListener('click', async () => {
    const f = D.files.find(x => x.id === b.dataset.del);
    if (!await confirmBox(`Delete ${f.name}?`, 'Delete')) return;
    await S.store.remove('files', f.id);
    await log(P.id, 'Deleted file', `${f.name} from ${f.folder}`);
    rerender();
  }));
  $('#newfolder')?.addEventListener('click', async () => {
    const r = await modal('New folder', `${field('Folder name', 'name', '', { required: true })}${field('Managers only', 'restricted', false, { type: 'checkbox' })}`);
    if (!r) return;
    if (r.restricted) await patch({ managerFolders: [...(P.managerFolders || []), r.name] }, 'Added folder', r.name);
    else await patch({ folders: [...(P.folders || []), r.name] }, 'Added folder', r.name);
    rerender();
  });
}

// ---------------- checkers ----------------
async function checkers(el) {
  const sub = (location.hash.split('/')[4] || 'ndss').split('?')[0];
  el.innerHTML = `<nav class="tabs sub">${[['ndss', 'Space standards (NDSS)'], ['validation', 'Validation list'], ['bregs', 'Building Regulations']].map(([k, l]) => `<a href="#/p/${esc(P.id)}/checkers/${k}" class="${k === sub ? 'on' : ''}">${l}</a>`).join('')}</nav><div id="tool"></div>`;
  const t = $('#tool');
  if (sub === 'validation') validationTool(t, { value: P.validation, council: P.council, onSave: async v => { await patch({ validation: v }, 'Saved validation check', `${COUNCILS[v.council]?.name}: ${v.result.length} items`); toast('Saved to project. See Planning pack.'); } });
  else if (sub === 'bregs') bregsTool(t, { value: P.buildingRegs, onSave: async v => { await patch({ buildingRegs: v }, 'Saved Building Regs screening', v.result.map(p => p.part).join(', ')); toast('Saved to project'); } });
  else ndssTool(t, { value: P.ndss, onSave: async v => { await patch({ ndss: v }, 'Saved NDSS check', `${v.units.length} units`); toast('Saved to project'); }, project: P });
}

// ---------------- party wall ----------------
async function partywall(el) {
  const forms = document.createElement('div');
  partyWallTool(el, {
    project: P, practice: S.store.settings().practice,
    onSave: async (pw, action, detail) => { await patch({ partyWall: pw }, action, detail); rerender(); },
    onEmail: (n, o, html, title) => emailDialog({ api: api(), to: [o.email].filter(Boolean), subject: `${P.number} Party wall notice: ${o.property || o.address || ''}`,
      body: `Dear ${o.name || 'Sir or Madam'},\n\nPlease find attached a ${title.toLowerCase()} under the Party Wall etc. Act 1996, about proposed work at ${P.siteAddress}. Please read it and reply within 14 days using the acknowledgement form.\n\nKind regards\n${signature()}`,
      doc: { title: `${title} ${o.name || ''}`, html } }),
  });
  if (can(S.me, 'forms')) {
    forms.className = 'panel';
    forms.innerHTML = '<div class="panel-head"><h2>Party wall forms</h2><button class="primary small" id="pwforms">+ New party wall form</button></div><p class="muted small">Notices (sections 1, 3 and 6), acknowledgement, consent, counter notice (s4), request to appoint a surveyor (s10(4)), appointment of surveyor, notice of entry (s8) and schedule of condition. Saved under Forms &amp; certificates.</p>';
    el.appendChild(forms);
    $('#pwforms').addEventListener('click', () => pickTemplate(api(), 'Party wall'));
  }
}

// ---------------- time ----------------
async function time(el) {
  const mgr = S.me.role === 'manager';
  const logs = D.logs.filter(l => mgr || l.userId === S.me.id).sort((a, b) => b.start.localeCompare(a.start));
  const byUser = {}; const byStage = {};
  D.logs.forEach(l => { byUser[l.userId] = (byUser[l.userId] || 0) + logHours(l); byStage[l.stage || 'General'] = (byStage[l.stage || 'General'] || 0) + logHours(l); });
  const clocked = S.openLog?.projectId === P.id;
  el.innerHTML = `<div class="cols2"><div class="panel"><h2>Clock</h2>
      ${clocked ? `<p>You've been on this project since ${esc(new Date(S.openLog.start).toLocaleTimeString('en-GB', { timeStyle: 'short' }))}, on <b>${esc(S.openLog.stage)}</b>.</p><button class="live" id="out">Clock out</button>`
        : `<p>Clock in when you start work on this project. If you're clocked into another project, it's closed automatically.</p>
          <div class="row">${field('Working on', 'stage', (P.checklist || []).find(c => !c.done)?.stage || 'General', { type: 'select', options: [...STAGES, 'General', 'Site visit', 'Meeting', 'Admin'] })}<button class="primary" id="in">Clock in</button></div>`}
      <button class="ghost small" id="manual">+ Add time by hand</button></div>
    <div class="panel"><h2>Totals</h2><dl class="dl">${(mgr ? Object.entries(byUser) : Object.entries(byUser).filter(([u]) => u === S.me.id)).map(([u, h]) => `<dt>${esc(userName(u))}</dt><dd>${hours(h)}</dd>`).join('')}</dl>
      ${mgr ? `<h3>By stage</h3><dl class="dl">${Object.entries(byStage).map(([s, h]) => `<dt>${esc(s)}</dt><dd>${hours(h)}</dd>`).join('')}</dl>` : ''}</div></div>
    <table class="table"><thead><tr><th>Who</th><th>Date</th><th>From – to</th><th>Stage</th><th>Hours</th><th></th></tr></thead><tbody>
    ${logs.map(l => `<tr><td>${esc(userName(l.userId))}</td><td>${day(l.start)}</td><td>${esc(new Date(l.start).toLocaleTimeString('en-GB', { timeStyle: 'short' }))} – ${l.end ? esc(new Date(l.end).toLocaleTimeString('en-GB', { timeStyle: 'short' })) : '<b>running</b>'}</td>
      <td>${esc(l.stage || '')}${l.note ? `<br><small class="muted">${esc(l.note)}</small>` : ''}</td><td>${hours(logHours(l))}</td><td>${mgr || l.userId === S.me.id ? `<button class="small ghost" data-del="${esc(l.id)}">Remove</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">No time recorded.</td></tr>'}</tbody></table>`;
  $('#in')?.addEventListener('click', async () => { await clockIn(P, $('[name=stage]', el).value); rerender(); });
  $('#out')?.addEventListener('click', async () => { await clockOut(); rerender(); });
  $('#manual').addEventListener('click', async () => {
    const r = await modal('Add time', `<div class="grid2">${mgr ? field('Who', 'userId', S.me.id, { type: 'select', options: Object.fromEntries(S.users.filter(u => (P.members || []).includes(u.id)).map(u => [u.id, u.name])) }) : ''}
      ${field('Date', 'date', today(), { type: 'date' })}${field('Start time', 'from', '09:00', { type: 'time' })}${field('Hours', 'hrs', 1, { type: 'number', num: true, step: '0.25' })}
      ${field('Stage', 'stage', 'General', { type: 'select', options: [...STAGES, 'General', 'Site visit', 'Meeting', 'Admin'] })}${field('Note', 'note', '', { full: true })}</div>`);
    if (!r) return;
    const start = new Date(`${r.date}T${r.from}:00`);
    await S.store.put('timelogs', { projectId: P.id, userId: r.userId || S.me.id, start: start.toISOString(), end: new Date(start.getTime() + r.hrs * 3600e3).toISOString(), stage: r.stage, note: r.note, manual: true });
    await log(P.id, 'Added time by hand', `${userName(r.userId || S.me.id)}: ${r.hrs} h on ${r.stage}`);
    rerender();
  });
  $$('[data-del]', el).forEach(b => b.addEventListener('click', async () => {
    if (!await confirmBox('Remove this time entry?', 'Remove')) return;
    await S.store.remove('timelogs', b.dataset.del); await log(P.id, 'Removed time entry'); rerender();
  }));
}

// ---------------- accounts (managers) ----------------
async function accounts(el) {
  if (S.me.role !== 'manager') { el.innerHTML = '<p>Managers only.</p>'; return; }
  let acc = entries('accounts')[0] || { feeAgreed: 0, basis: 'Fixed fee', invoices: [], expenses: [] };
  const f = await projectFinance(P, D.logs, entries('accounts'), entries('invoice'), approvedVariations(entries('clientRequest')));
  el.innerHTML = `<p class="muted">🔒 Only managers can see this tab and the accounts folders.</p>
    <div class="stats"><div><small>Fee agreed</small><b>${money(f.fee)}</b></div><div><small>Hours</small><b>${hours(f.hours)}</b></div><div><small>Staff cost</small><b>${money(f.cost)}</b></div>
      <div><small>Margin after costs</small><b class="${f.margin < 0 ? 'neg' : 'pos'}">${money(f.margin)}</b></div><div><small>Fee per hour worked</small><b>${f.hours ? money(f.perHour) : '—'}</b></div></div>
    <div class="cols2"><form class="panel" id="fee"><h2>Fee</h2>${field('Fee agreed (£)', 'feeAgreed', acc.feeAgreed, { type: 'number', num: true })}${field('Basis', 'basis', acc.basis, { type: 'select', options: ['Fixed fee', 'Hourly', 'Percentage of build cost', 'Staged fixed fee'] })}
      ${field('Notes', 'notes', acc.notes || '', { type: 'textarea', rows: 2 })}<button class="primary">Save fee</button></form>
    <div class="panel"><h2>Hours by person</h2><dl class="dl">${Object.entries(f.byUser).map(([u, h]) => `<dt>${esc(userName(u))}</dt><dd>${hours(h)} · ${money(h * (S.users.find(x => x.id === u)?.rate || 0))}</dd>`).join('') || '<dd>None yet</dd>'}</dl></div></div>
    <p class="hint">Raise, email and chase invoices on the <a href="#/p/${esc(P.id)}/invoices">Invoices</a> tab. The list below is for invoices recorded by hand before that.</p>
    <div class="panel"><div class="panel-head"><h2>Invoices recorded by hand</h2><button class="small" id="inv">+ Invoice</button></div>
      <table class="table"><thead><tr><th>No.</th><th>Date</th><th>Amount</th><th>Paid</th><th></th></tr></thead><tbody>${(acc.invoices || []).map((i, n) => `<tr><td>${esc(i.no)}</td><td>${day(i.date)}</td><td>${money(i.amount)}</td><td>${i.paid ? `Paid ${day(i.paidDate)}` : `<span class="pill warn">Due ${day(addDays(i.date, 14))}</span>`}</td><td>${i.paid ? '' : `<button class="small" data-paid="${n}">Mark paid</button>`}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">No invoices</td></tr>'}</tbody></table>
      <p class="muted small">Invoiced ${money(f.invoiced)} of ${money(f.fee)}; paid ${money(f.paid)}.</p></div>
    <div class="panel"><div class="panel-head"><h2>Expenses</h2><button class="small" id="exp">+ Expense</button></div>
      <table class="table"><tbody>${(acc.expenses || []).map(x => `<tr><td>${day(x.date)}</td><td>${esc(x.what)}</td><td>${money(x.amount)}</td></tr>`).join('') || '<tr><td class="empty">No expenses</td></tr>'}</tbody></table></div>`;
  const save = async (a, action, detail) => { await S.store.put('entries', { ...a, projectId: P.id, section: 'accounts', restricted: true }); await log(P.id, action, detail); rerender(); };
  $('#fee').addEventListener('submit', async e => { e.preventDefault(); await save({ ...acc, feeAgreed: Number(e.target.feeAgreed.value) || 0, basis: e.target.basis.value, notes: e.target.notes.value }, 'Updated fee', ''); });
  $('#inv').addEventListener('click', async () => {
    const r = await modal('Add invoice', `${field('Invoice number', 'no', `${P.number}/${(acc.invoices || []).length + 1}`)}${field('Date', 'date', today(), { type: 'date' })}${field('Amount (£)', 'amount', '', { type: 'number', num: true, required: true })}`);
    if (r) await save({ ...acc, invoices: [...(acc.invoices || []), { no: r.no, date: r.date, amount: r.amount, paid: false }] }, 'Added invoice', r.no);
  });
  $('#exp').addEventListener('click', async () => {
    const r = await modal('Add expense', `${field('Date', 'date', today(), { type: 'date' })}${field('What for', 'what', '', { required: true })}${field('Amount (£)', 'amount', '', { type: 'number', num: true, required: true })}`);
    if (r) await save({ ...acc, expenses: [...(acc.expenses || []), { date: r.date, what: r.what, amount: r.amount }] }, 'Added expense', r.what);
  });
  $$('[data-paid]', el).forEach(b => b.addEventListener('click', async () => {
    const inv = structuredClone(acc.invoices); inv[b.dataset.paid] = { ...inv[b.dataset.paid], paid: true, paidDate: today() };
    await save({ ...acc, invoices: inv }, 'Invoice paid', inv[b.dataset.paid].no);
  }));
}

// ---------------- change log ----------------
async function activity(el) {
  const rows = [...D.activity].reverse();
  const who = [...new Set(rows.map(r => r.userId))];
  el.innerHTML = `<div class="page-head"><p class="muted">Every change made on this project, by whom and when. Visible to everyone on the team.</p>
    <select id="who"><option value="">Everyone</option>${who.map(u => `<option value="${esc(u)}">${esc(userName(u))}</option>`).join('')}</select></div><div class="panel" id="list">${activityList(rows)}</div>`;
  $('#who').addEventListener('change', e => { $('#list').innerHTML = activityList(rows.filter(r => !e.target.value || r.userId === e.target.value)); });
}

const TABS = {
  overview, checklist, timeline, brief, research: genericSection('research'), concept: genericSection('concept'), design: genericSection('design'),
  review, revisions, approvals, pack, submissions, correspondence: genericSection('correspondence'), documents, checkers, partywall, time, accounts, activity,
  providers: el => providersTab(el, api()), utilities: el => utilitiesTab(el, api()), forms: el => formsTab(el, api()),
  invoices: el => (S.me.role === 'manager' ? invoicesTab(el, api()) : (el.innerHTML = '<p>Managers only.</p>')),
  proposals: el => (S.me.role === 'manager' ? proposalsTab(el, api()) : (el.innerHTML = '<p>Managers only.</p>')),
  visits: el => visitsTab(el, api()),
  requests: el => requestsTab(el, api()),
  messages: el => historyTab(el, api()),
};
