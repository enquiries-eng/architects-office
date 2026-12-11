// Architects Office: app shell, login, projects, users, reports, settings and the clock.
import { openStore, connectionSettings, saveConnectionSettings } from './data/store.js';
import { can, MODULES, DEFAULT_WORKER_PERMS } from './data/permissions.js';
import { PROJECT_TYPES, SIZES, STAGES, buildChecklist, buildTimeline, FOLDERS, MANAGER_FOLDERS } from './rules/checklist.js';
import { COUNCILS } from './rules/validation.js';
import { today } from './rules/dates.js';
import { esc, $, $$, toast, modal, field, money, hours, day, confirmBox, formData } from './ui/dom.js';
import { sget, sset } from './ui/dom.js';
import { renderProject, PROJECT_TABS } from './ui/project.js';
import { ndssTool, validationTool, bregsTool } from './ui/tools.js';
import { renderPortal } from './ui/portal.js';
import { todayPanel } from './ui/today.js';
import { inboxPanels, bindInbox, unreadCount, approvedVariations } from './ui/requests.js';
import { runAutoReminders } from './ui/money.js';
import { invoiceTotals } from './rules/money.js';
import { makeBackup, restoreBackup, lastBackup, setLastBackup } from './data/backup.js';
import { saveFile } from './ui/dom.js';

export const S = { store: null, me: null, users: [], openLog: null, route: [] };
const main = () => $('#main');

// ---------- helpers used across screens ----------
export const userName = id => S.users.find(u => u.id === id)?.name || 'Someone';
export async function log(projectId, action, detail = '') {
  try { await S.store.put('activity', { projectId, action, detail }); } catch (e) { console.warn(e); }
}
export function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
export const logHours = l => ((l.end ? Date.parse(l.end) : Date.now()) - Date.parse(l.start)) / 3600e3;

// ---------- clock ----------
async function findOpenLog() {
  const logs = await S.store.list('timelogs');
  S.openLog = logs.filter(l => l.userId === S.me.id && !l.end).sort((a, b) => b.start.localeCompare(a.start))[0] || null;
  if (S.openLog) S.openLog.project = (await S.store.getProject(S.openLog.projectId)) || null;
}

export async function clockIn(project, stage) {
  if (S.openLog?.projectId === project.id) return;
  if (S.openLog) await clockOut(true);
  const firstOpen = (project.checklist || []).find(c => !c.done);
  const log1 = await S.store.put('timelogs', { projectId: project.id, userId: S.me.id, start: new Date().toISOString(), end: null, stage: stage || firstOpen?.stage || 'General' });
  S.openLog = { ...log1, project };
  await log(project.id, 'Clocked in', S.openLog.stage);
  drawClock(); toast(`Clocked in to ${project.number}`);
}

export async function clockOut(quiet) {
  if (!S.openLog) return;
  const { project, ...rest } = S.openLog;
  await S.store.put('timelogs', { ...rest, end: new Date().toISOString() });
  await log(rest.projectId, 'Clocked out', hours(logHours({ ...rest, end: new Date().toISOString() })));
  S.openLog = null;
  drawClock();
  if (!quiet) toast('Clocked out');
}

function drawClock() {
  const el = $('#clock');
  if (!el) return;
  if (!S.openLog) { el.innerHTML = '<span class="clock-off">Not clocked in</span>'; return; }
  const p = S.openLog.project;
  const secs = Math.max(0, Math.floor((Date.now() - Date.parse(S.openLog.start)) / 1000));
  const hh = String(Math.floor(secs / 3600)).padStart(2, '0'), mm = String(Math.floor(secs / 60) % 60).padStart(2, '0'), ss = String(secs % 60).padStart(2, '0');
  el.innerHTML = `<a href="#/p/${esc(S.openLog.projectId)}" class="clock-on"><span class="dot"></span><span><small>Clocked in to ${esc(p?.number || '')}, ${esc((S.openLog.stage || '').toLowerCase())}</small><b>${hh}:${mm}:${ss}</b></span></a>
    <button class="small" data-clockout>Clock out</button>`;
}
setInterval(drawClock, 1000);

// ---------- shell ----------
const ICON = {
  dashboard: '<path d="M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z"/>',
  projects: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  messages: '<path d="M4 6h16v11H8l-4 3z"/>',
  checkers: '<path d="M4 18 18 4l2 2L6 20H4zM14 8l2 2M11 11l2 2M8 14l2 2"/>',
  reports: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  users: '<path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 14c2 .6 3 2.4 3 5"/>',
  settings: '<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/>',
};
export const icon = k => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ''}</svg>`;

function navItems() {
  return [
    ['#/dashboard', 'Dashboard', 'dashboard', true],
    ['#/projects', 'Projects', 'projects', true],
    ['#/messages', 'Messages', 'messages', true],
    ['#/tools', 'Checkers', 'checkers', can(S.me, 'checkers')],
    ['#/reports', 'Reports', 'reports', can(S.me, 'reports')],
    ['#/users', 'Users', 'users', can(S.me, 'users') && !S.store.settings().singleUser],
    ['#/settings', 'Settings', 'settings', true],
  ].filter(n => n[3]);
}

function shell() {
  const practice = S.store.settings().practice || 'Architects Office';
  const items = navItems();
  document.body.innerHTML = `
  <div class="app">
    <aside class="side">
      <a class="brand" href="#/dashboard"><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span><span><b>${esc(practice)}</b>${practice !== 'Architects Office' ? '<small>Architects Office</small>' : ''}</span></a>
      <nav class="mainnav" aria-label="Main">${items.map(([h, l, ic]) => `<a href="${h}" data-nav="${h}">${icon(ic)}<span>${l}</span>${h === '#/messages' ? '<span id="mailbadge" class="mailbadge" hidden></span>' : ''}</a>`).join('')}</nav>
      <div id="clock" class="clock"></div>
      <div class="who"><span class="av">${esc(initials(S.me.name))}</span><span class="who-name">${esc(S.me.name)}<small>${S.me.role === 'manager' ? 'Manager' : 'Staff'}${S.store.mode === 'local' ? ', demo data' : ''}</small></span><button class="small ghost" data-logout>Log out</button></div>
    </aside>
    <main id="main"></main>
  </div>
  <nav class="bottomnav" aria-label="Main">${items.filter(([h]) => ['#/dashboard', '#/projects', '#/messages', '#/tools', '#/settings'].includes(h)).map(([h, l, ic]) => `<a href="${h}" data-nav="${h}">${icon(ic)}<span>${l}</span></a>`).join('')}</nav>`;
  drawClock();
}

document.addEventListener('click', async e => {
  if (e.target.closest('[data-clockout]')) { e.preventDefault(); await clockOut(); if (S.route[0] === 'p') render(); }
  if (e.target.closest('[data-logout]')) {
    e.preventDefault();
    await clockOut(true);
    await S.store.logout();
    S.me = null; location.hash = '#/login'; renderLogin();
  }
});

export async function drawBadge() {
  const b = $('#mailbadge');
  if (!b || !S.me) return;
  const n = await unreadCount();
  b.hidden = !n;
  b.textContent = String(n);
  b.title = `${n} unread message${n === 1 ? '' : 's'}`;
}

// ---------- login ----------
function renderLogin(msg = '') {
  const demo = S.store.mode === 'local';
  document.body.innerHTML = `
  <div class="login">
    <form class="login-card" id="login">
      <div class="brand big"><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span><span><b>Architects Office</b><small>${esc(S.store.settings?.()?.practice && S.store.settings().practice !== 'Architects Office' ? S.store.settings().practice : 'Projects, approvals and time in one place')}</small></span></div>
      ${field('Username', 'username', '', { required: true })}
      ${field('Password', 'password', '', { type: 'password', required: true })}
      <p class="error">${esc(msg)}</p>
      <button class="primary wide" type="submit">Log in</button>
      ${demo ? `<div class="demo-note"><b>Demo mode</b>: data stays on this device.<br>Manager: <code>manager</code> / <code>manager</code><br>Staff: <code>sam</code> / <code>worker</code> or <code>priya</code> / <code>worker</code></div>` : ''}
      <button type="button" class="link" id="conn">Connection settings</button>
    </form>
  </div>`;
  $('#login').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    try {
      S.me = await S.store.login(f.username.value, f.password.value);
      await afterLogin();
      go('#/dashboard');
    } catch (err) { renderLogin(err.message); }
  });
  $('#conn').addEventListener('click', connectionDialog);
}

async function connectionDialog() {
  const c = connectionSettings();
  const r = await modal('Shared database connection', `
    <p class="muted">Leave blank to use demo data on this device. To share projects across the office, enter your Supabase project's details (Supabase → Project settings → API).</p>
    ${field('Project URL', 'url', c.url, { placeholder: 'https://xxxx.supabase.co', full: true })}
    ${field('Anon public key', 'key', c.key, { full: true })}
    ${field('Login domain', 'domain', c.domain, { hint: 'Usernames become username@this-domain behind the scenes.', full: true })}`);
  if (!r) return;
  saveConnectionSettings({ url: r.url.trim(), key: r.key.trim(), domain: r.domain.trim() });
  location.reload();
}

async function afterLogin() {
  S.users = await S.store.listUsers();
  await findOpenLog();
  shell();
  drawBadge();
  runAutoReminders().then(n => { if (n) toast(`${n} payment reminder${n > 1 ? 's' : ''} sent automatically`); }).catch(() => {});
}

// ---------- router ----------
export async function render() {
  const portal = location.hash.match(/^#\/portal\/([0-9a-f]+)/i);
  if (portal) return renderPortal(portal[1]);
  if (!S.me) return renderLogin();
  if (!$('.top')) shell();
  if (!$('#main')) shell();
  S.route = location.hash.split('?')[0].replace(/^#\/?/, '').split('/').filter(Boolean);
  const [page, a, b] = S.route;
  const navKey = !page || page === 'login' ? '#/dashboard' : ['p', 'new'].includes(page) ? '#/projects' : '#/' + page;
  $$('[data-nav]').forEach(n => n.classList.toggle('on', n.dataset.nav === navKey));
  try {
    if (!page || page === 'dashboard' || page === 'login') return await renderDashboard();
    if (page === 'projects') return await renderProjects();
    if (page === 'messages') return await renderMessages();
    if (page === 'new') return await renderNewProject();
    if (page === 'p') return await renderProject(main(), a, b || 'overview');
    if (page === 'tools') return renderTools(a || 'ndss');
    if (page === 'users' && can(S.me, 'users')) return await renderUsers();
    if (page === 'reports' && can(S.me, 'reports')) return await renderReports();
    if (page === 'settings') return renderSettings();
    main().innerHTML = '<section class="page"><h1>Not available</h1><p>You do not have access to this page.</p></section>';
  } catch (err) {
    console.error(err);
    main().innerHTML = `<section class="page"><h1>Something went wrong</h1><p class="error">${esc(err.message)}</p></section>`;
  }
}
window.addEventListener('hashchange', render);

// ---------- projects ----------
const STATUS_ORDER = ['Appointment', 'Survey', 'Research', 'Concept', 'Scheme', 'Planning', 'Building regs', 'On site', 'Complete', 'On hold'];

const STAGE_LIST = STAGES;
export function stageTrack(p, compact = false) {
  const items = (p.checklist || []).filter(c => !c.managerOnly || S.me.role === 'manager');
  const stages = STAGE_LIST.filter(st => items.some(c => c.stage === st));
  const cur = stages.find(st => items.some(c => c.stage === st && !c.done));
  return `<ol class="stagetrack${compact ? ' compact' : ''}" aria-label="Stages">${stages.map(st => {
    const its = items.filter(c => c.stage === st);
    const state = its.every(c => c.done) ? 'done' : st === cur ? 'now' : '';
    return `<li class="${state}" title="${esc(st)}: ${its.filter(c => c.done).length} of ${its.length} done"><span>${esc(st)}</span></li>`;
  }).join('')}</ol>`;
}

async function renderDashboard() {
  const [list, logs, entries] = await Promise.all([S.store.listProjects(), S.store.list('timelogs'), S.store.list('entries')]);
  const live = list.filter(p => !['Complete'].includes(p.status));
  const isMgr = S.me.role === 'manager';
  const monday = (() => { const d = new Date(); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return d.toISOString().slice(0, 10); })();
  const myWeek = logs.filter(l => l.userId === S.me.id && l.start.slice(0, 10) >= monday).reduce((t, l) => t + logHours(l), 0);
  const unpaid = entries.filter(e => e.section === 'invoice' && e.status === 'issued').reduce((t, e) => t + invoiceTotals(e).gross, 0);
  const openReq = entries.filter(e => e.section === 'clientRequest' && ['new', 'approved', 'declined', 'instructed'].includes(e.status)).length;
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  main().innerHTML = `<section class="page dash">
    <div class="page-head"><div><h1>${hello}, ${esc(S.me.name.split(' ')[0])}</h1><p class="muted">${esc(new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))}</p></div>
      ${can(S.me, 'newproject') ? '<a class="button primary" href="#/new">New project</a>' : ''}</div>
    <div class="figures">
      <a href="#/projects"><b>${live.length}</b><span>live project${live.length === 1 ? '' : 's'}</span></a>
      <a href="#/projects"><b>${myWeek.toFixed(1)}</b><span>hours you've logged this week</span></a>
      ${isMgr ? `<a href="#/reports"><b>${money(unpaid)}</b><span>invoiced and not yet paid</span></a>` : ''}
      <a href="#/dashboard" class="${openReq ? 'attn' : ''}"><b>${openReq}</b><span>open client request${openReq === 1 ? '' : 's'}</span></a>
    </div>
    <div class="dash-grid"><div class="dash-main">${await todayPanel()}</div><div class="dash-side">${await inboxPanels()}</div></div>
    <div class="page-head sub"><h2>Your projects</h2><a href="#/projects">All projects</a></div>
    <div class="cards">${live.sort((a, b) => b.number.localeCompare(a.number)).slice(0, 6).map(projectCard).join('') || '<p class="empty">No projects yet.</p>'}</div>
  </section>`;
  bindInbox(() => { renderDashboard(); drawBadge(); });
  drawBadge();
}

async function renderMessages() {
  main().innerHTML = `<section class="page"><div class="page-head"><div><h1>Messages</h1><p class="muted">Direct messages from the team and requests from clients. Each project's Messages section has its full history.</p></div></div>
    <div class="msgpage">${await inboxPanels(30)}</div></section>`;
  bindInbox(() => { renderMessages(); drawBadge(); });
  drawBadge();
}

async function renderProjects() {
  const list = await S.store.listProjects();
  const q = sget('ao.q') || '';
  const showDone = sget('ao.done') === '1';
  const view = sget('ao.view') || 'cards';
  const stage = sget('ao.stage') || '';
  const isMgr = S.me.role === 'manager';
  const filtered = list
    .filter(p => showDone || !['Complete'].includes(p.status))
    .filter(p => !stage || p.status === stage)
    .filter(p => !q || `${p.number} ${p.name} ${p.client?.name} ${p.siteAddress}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.number.localeCompare(a.number));
  main().innerHTML = `
  <section class="page">
    <div class="page-head">
      <div><h1>${S.store.settings().singleUser ? 'Projects' : isMgr ? 'All projects' : 'My projects'}</h1><p class="muted">${S.store.settings().singleUser ? `${filtered.length} shown` : isMgr ? 'As a manager you can see every project.' : 'Projects you are assigned to.'}</p></div>
      ${can(S.me, 'newproject') ? '<a class="button primary" href="#/new">New project</a>' : ''}
    </div>
    <div class="toolbar"><input type="search" id="q" placeholder="Search by number, name, client or address" value="${esc(q)}">
      <select id="stage" aria-label="Stage"><option value="">All stages</option>${[...STAGE_LIST, 'On site', 'Complete', 'On hold'].map(st => `<option${st === stage ? ' selected' : ''}>${esc(st)}</option>`).join('')}</select>
      <label class="check"><input type="checkbox" id="done"${showDone ? ' checked' : ''}> <span>Show completed</span></label>
      <div class="seg" role="group" aria-label="View"><button data-view="cards" class="${view === 'cards' ? 'on' : ''}">Cards</button><button data-view="list" class="${view === 'list' ? 'on' : ''}">List</button></div></div>
    ${view === 'list' ? `<div class="scrollx"><table class="table plist-table"><thead><tr><th>No.</th><th>Project</th><th>Client</th><th>Stages</th><th>Next</th></tr></thead><tbody>
      ${filtered.map(p => { const next = (p.checklist || []).filter(c => !c.managerOnly || isMgr).find(c => !c.done); return `<tr data-href="#/p/${esc(p.id)}"><td><span class="num">${esc(p.number)}</span></td><td><a href="#/p/${esc(p.id)}"><b>${esc(p.name)}</b></a><br><small class="muted">${esc(p.siteAddress)}</small></td>
        <td>${esc(p.client?.name || '')}</td><td>${stageTrack(p, true)}</td><td class="small">${esc(next?.label || 'All done')}</td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">No projects match.</td></tr>'}</tbody></table></div>`
      : `<div class="cards">${filtered.map(projectCard).join('') || '<p class="empty">No projects match.</p>'}</div>`}
  </section>`;
  $('#q').addEventListener('input', e => { sset('ao.q', e.target.value); renderProjects().then(() => { const i = $('#q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); });
  $('#done').addEventListener('change', e => { sset('ao.done', e.target.checked ? '1' : '0'); renderProjects(); });
  $('#stage').addEventListener('change', e => { sset('ao.stage', e.target.value); renderProjects(); });
  $$('[data-view]').forEach(b => b.addEventListener('click', () => { sset('ao.view', b.dataset.view); renderProjects(); }));
  $$('tr[data-href]').forEach(tr => tr.addEventListener('click', e => { if (!e.target.closest('a')) location.hash = tr.dataset.href; }));
}

function projectCard(p) {
  const items = (p.checklist || []).filter(c => !c.managerOnly || S.me.role === 'manager');
  const next = items.find(c => !c.done);
  const clocked = S.openLog?.projectId === p.id;
  return `<a class="card project" href="#/p/${esc(p.id)}">
    <div class="card-top"><span class="num">${esc(p.number)}</span>${clocked ? '<span class="pill live">Clocked in</span>' : ''}<span class="card-stage">${esc(p.status || '')}</span></div>
    <h3>${esc(p.name)}</h3>
    <p class="addr">${esc(p.siteAddress)}</p>
    <p class="muted small">${esc(p.client?.name || '')}</p>
    ${stageTrack(p, true)}
    <p class="next"><span>Next</span> ${esc(next?.label || 'All done')}</p>
    ${S.store.settings().singleUser ? '' : `<div class="avatars">${(p.members || []).map(id => `<span title="${esc(userName(id))}">${esc(initials(userName(id)))}</span>`).join('')}</div>`}
  </a>`;
}
export const initials = n => n.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();

async function renderNewProject() {
  if (!can(S.me, 'newproject')) { main().innerHTML = '<section class="page"><p>You do not have permission to create projects.</p></section>'; return; }
  const number = await S.store.previewNumber();
  const staff = S.users.filter(u => u.active !== false);
  main().innerHTML = `
  <section class="page narrow">
    <a href="#/projects" class="back">Projects</a>
    <h1>New project <span class="num big">${esc(number)}</span></h1>
    <p class="muted">The next project number is allocated when you save. A checklist, timeline and document folders are set up from what you enter.</p>
    <form id="np" class="grid2">
      <h3 class="full">Project</h3>
      ${field('Project title', 'name', '', { required: true, full: true, placeholder: 'e.g. Rear extension and loft conversion' })}
      ${field('Project address', 'siteAddress', '', { required: true, full: true })}
      ${field('Type of project', 'type', 'householder', { type: 'select', options: PROJECT_TYPES })}
      ${field('Size', 'size', 'small', { type: 'select', options: SIZES })}
      ${field('Council', 'council', 'sandwell', { type: 'select', options: { ...Object.fromEntries(Object.entries(COUNCILS).map(([k, c]) => [k, c.name])), other: 'Other' } })}
      ${field('Start date', 'startDate', today(), { type: 'date' })}
      ${field('Describe the project', 'description', '', { type: 'textarea', full: true, rows: 4, hint: 'Words like extension, loft, basement, flats, listed or conservation add the right checklist items.' })}
      ${field('Anything specific to this project', 'specifics', '', { type: 'textarea', full: true, rows: 3 })}
      <h3 class="full">Client</h3>
      ${field('Client name', 'clientName', '', { required: true })}
      ${field('Phone', 'clientPhone')}
      ${field('Email', 'clientEmail', '', { type: 'email' })}
      ${field('Client address', 'clientAddress', '', { type: 'textarea', rows: 3 })}
      ${S.me.role === 'manager' ? `<h3 class="full">Team</h3><div class="full checks">${staff.map(u => `<label class="check"><input type="checkbox" name="members" data-multi value="${esc(u.id)}"${u.id === S.me.id ? ' checked' : ''}> <span>${esc(u.name)}</span></label>`).join('')}</div>` : ''}
      <div class="full actions"><a class="button ghost" href="#/projects">Cancel</a><button class="primary">Create project</button></div>
    </form>
  </section>`;
  $('#np').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    const bad = [...f.querySelectorAll('[required]')].find(x => !x.value.trim());
    if (bad) { bad.focus(); bad.classList.add('invalid'); return; }
    const v = Object.fromEntries(new FormData(f));
    const members = [...f.querySelectorAll('[name=members]:checked')].map(x => x.value);
    if (!members.includes(S.me.id)) members.push(S.me.id);
    const base = { name: v.name, siteAddress: v.siteAddress, type: v.type, size: v.size, council: v.council, description: v.description, specifics: v.specifics, startDate: v.startDate || today() };
    const doc = {
      ...base, status: 'Appointment', members,
      client: { name: v.clientName, address: v.clientAddress, phone: v.clientPhone, email: v.clientEmail },
      checklist: buildChecklist(base), timeline: buildTimeline(base, base.startDate),
      folders: FOLDERS, managerFolders: MANAGER_FOLDERS,
      brief: {}, partyWall: { owners: [], notices: [] },
    };
    f.querySelector('button.primary').disabled = true;
    const p = await S.store.createProject(doc);
    await log(p.id, 'Created project', `${p.number} ${p.name}`);
    toast(`Project ${p.number} created`);
    go(`#/p/${p.id}`);
  });
}

// ---------- checkers (stand-alone) ----------
function renderTools(tab) {
  const tabs = { ndss: 'Space standards (NDSS)', validation: 'Validation list', bregs: 'Building Regulations' };
  main().innerHTML = `<section class="page">
    <h1>Checkers</h1><p class="muted">Quick checks without a project. Inside a project, results are saved to it.</p>
    <nav class="tabs">${Object.entries(tabs).map(([k, l]) => `<a href="#/tools/${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</nav>
    <div id="tool"></div></section>`;
  const el = $('#tool');
  if (tab === 'validation') validationTool(el, {});
  else if (tab === 'bregs') bregsTool(el, {});
  else ndssTool(el, {});
}

// ---------- users ----------
async function renderUsers() {
  S.users = await S.store.listUsers();
  const projects = await S.store.listProjects();
  main().innerHTML = `<section class="page">
    <div class="page-head"><div><h1>Users and permissions</h1><p class="muted">Managers see everything. Staff see only the projects they are on, and only the parts ticked for them.</p></div>
    <button class="primary" id="add">+ Add user</button></div>
    <table class="table"><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Hourly cost</th><th>Projects</th><th>Can use</th><th></th></tr></thead><tbody>
    ${S.users.map(u => `<tr class="${u.active === false ? 'off' : ''}"><td><b>${esc(u.name)}</b></td><td>${esc(u.username)}</td><td>${u.role === 'manager' ? 'Manager' : 'Staff'}</td><td>${money(u.rate)}</td>
      <td>${u.role === 'manager' ? 'All' : projects.filter(p => (p.members || []).includes(u.id)).map(p => esc(p.number)).join(', ') || '—'}</td>
      <td class="small">${u.role === 'manager' ? 'Everything' : MODULES.filter(m => (u.perms || []).includes(m.key)).length + ' of ' + MODULES.filter(m => !m.managerOnly).length + ' areas'}</td>
      <td><button class="small" data-edit="${esc(u.id)}">Edit</button></td></tr>`).join('')}
    </tbody></table>
    <p class="muted small">Add people to projects from each project's overview page.</p></section>`;
  $('#add').addEventListener('click', () => editUser({ role: 'worker', perms: DEFAULT_WORKER_PERMS, rate: 0 }));
  $$('[data-edit]').forEach(b => b.addEventListener('click', () => editUser(S.users.find(u => u.id === b.dataset.edit))));
}

async function editUser(u) {
  const isNew = !u.id;
  const r = await modal(isNew ? 'Add user' : `Edit ${u.name}`, `<div class="grid2">
    ${field('Full name', 'name', u.name || '', { required: true })}
    ${field('Username', 'username', u.username || '', { required: true })}
    ${field(isNew ? 'Password' : 'New password (leave blank to keep)', 'password', '', { type: 'password', required: isNew })}
    ${field('Role', 'role', u.role, { type: 'select', options: { worker: 'Staff', manager: 'Manager' } })}
    ${field('Hourly cost to the practice (£)', 'rate', u.rate || 0, { type: 'number', num: true, hint: 'Used for profitability. Only managers see this.' })}
    ${field('Account active', 'active', u.active !== false, { type: 'checkbox' })}
    <h3 class="full">Staff can use</h3>
    <div class="full checks cols">${MODULES.filter(m => !m.managerOnly).map(m => `<label class="check"><input type="checkbox" name="perms" data-multi value="${m.key}"${(u.perms || []).includes(m.key) ? ' checked' : ''}> <span>${esc(m.label)}</span></label>`).join('')}</div>
    <p class="full muted small">Accounts, reports and user management are for managers only.</p>
    ${isNew && S.store.mode === 'local' ? '<p class="full flag warn">Demo mode: this login will only work in this browser on this device. Connect the shared database in Settings so staff can log in from their own devices.</p>' : ''}</div>`, { wide: true });
  if (!r) return;
  try {
    await S.store.saveUser({ ...u, name: r.name, username: r.username.trim(), role: r.role, rate: r.rate, perms: r.perms, active: r.active }, r.password);
    toast('Saved'); renderUsers();
  } catch (err) { toast(err.message, 'bad'); }
}

// ---------- reports ----------
export async function projectFinance(p, logs, accounts, invoiceEntries = [], variations = []) {
  const rate = id => S.users.find(u => u.id === id)?.rate || 0;
  const mine = logs.filter(l => l.projectId === p.id);
  const h = mine.reduce((s, l) => s + logHours(l), 0);
  const cost = mine.reduce((s, l) => s + logHours(l) * rate(l.userId), 0);
  const acc = accounts.find(a => a.projectId === p.id) || {};
  const extra = variations.filter(v => v.projectId === p.id || !v.projectId).reduce((s, v) => s + (Number(v.fee) || 0), 0);
  const fee = (Number(acc.feeAgreed) || 0) + extra;
  const live = invoiceEntries.filter(i => i.projectId === p.id && ['issued', 'paid'].includes(i.status));
  const invoiced = (acc.invoices || []).reduce((s, i) => s + (Number(i.amount) || 0), 0) + live.reduce((s, i) => s + invoiceTotals(i).net, 0);
  const paid = (acc.invoices || []).filter(i => i.paid).reduce((s, i) => s + (Number(i.amount) || 0), 0) + live.filter(i => i.status === 'paid').reduce((s, i) => s + invoiceTotals(i).net, 0);
  const expenses = (acc.expenses || []).reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const byStage = {};
  mine.forEach(l => { byStage[l.stage || 'General'] = (byStage[l.stage || 'General'] || 0) + logHours(l); });
  const byUser = {};
  mine.forEach(l => { byUser[l.userId] = (byUser[l.userId] || 0) + logHours(l); });
  return { hours: h, cost, fee, invoiced, paid, expenses, margin: fee - cost - expenses, perHour: h ? (fee - expenses) / h : 0, byStage, byUser };
}

async function renderReports() {
  S.users = await S.store.listUsers();
  const projects = await S.store.listProjects();
  const logs = await S.store.list('timelogs');
  const allEntries = await S.store.list('entries');
  const accounts = allEntries.filter(e => e.section === 'accounts');
  const invoiceEntries = allEntries.filter(e => e.section === 'invoice');
  const rows = [];
  const vars = approvedVariations(allEntries);
  for (const p of projects) rows.push({ p, f: await projectFinance(p, logs, accounts, invoiceEntries, vars.filter(v => v.projectId === p.id)) });
  const tot = rows.reduce((a, { f }) => ({ hours: a.hours + f.hours, cost: a.cost + f.cost, fee: a.fee + f.fee, margin: a.margin + f.margin }), { hours: 0, cost: 0, fee: 0, margin: 0 });
  // Average hours per stage by project type, for pricing.
  const types = {};
  rows.forEach(({ p, f }) => {
    const t = (types[p.type] ||= { n: 0, stages: {} });
    t.n++;
    Object.entries(f.byStage).forEach(([s, h]) => { t.stages[s] = (t.stages[s] || 0) + h; });
  });
  const maxH = Math.max(1, ...rows.map(r => r.f.hours));
  const seen = new Set(Object.values(types).flatMap(t => Object.keys(t.stages)));
  const cols = [...STAGES.filter(s => seen.has(s)), ...[...seen].filter(s => !STAGES.includes(s))];
  main().innerHTML = `<section class="page">
    <h1>Profitability</h1>
    <p class="muted">Time comes from staff clocking in and out of projects. Cost uses each person's hourly cost; fees and invoices come from each project's Accounts tab.</p>
    <div class="stats">
      <div><small>Hours logged</small><b>${hours(tot.hours)}</b></div>
      <div><small>Staff cost</small><b>${money(tot.cost)}</b></div>
      <div><small>Fees agreed</small><b>${money(tot.fee)}</b></div>
      <div><small>Margin</small><b class="${tot.margin < 0 ? 'neg' : 'pos'}">${money(tot.margin)}</b></div>
    </div>
    <table class="table"><thead><tr><th>Project</th><th>Hours</th><th></th><th>Staff cost</th><th>Fee</th><th>Invoiced</th><th>Margin</th><th>Fee per hour</th></tr></thead><tbody>
    ${rows.map(({ p, f }) => `<tr><td><a href="#/p/${esc(p.id)}/accounts"><b>${esc(p.number)}</b> ${esc(p.name)}</a><br><small class="muted">${esc(PROJECT_TYPES[p.type] || '')}</small></td>
      <td>${hours(f.hours)}</td><td class="barcell"><div class="bar"><span style="width:${(f.hours / maxH * 100).toFixed(0)}%"></span></div></td>
      <td>${money(f.cost)}</td><td>${money(f.fee)}</td><td>${money(f.invoiced)}</td>
      <td class="${f.margin < 0 ? 'neg' : 'pos'}">${money(f.margin)}</td><td>${f.hours ? money(f.perHour) : '—'}</td></tr>`).join('')}
    </tbody></table>
    <h2>Average hours per stage, by project type</h2>
    <p class="muted">Use this to check whether fees match the time each kind of job really takes.</p>
    <div class="scrollx"><table class="table"><thead><tr><th>Type</th><th>Projects</th>${cols.map(s => `<th>${esc(s)}</th>`).join('')}</tr></thead><tbody>
    ${Object.entries(types).map(([t, d]) => `<tr><td>${esc(PROJECT_TYPES[t] || t)}</td><td>${d.n}</td>${cols.map(s => `<td>${d.stages[s] ? (d.stages[s] / d.n).toFixed(1) + ' h' : '—'}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div></section>`;
}

// ---------- settings ----------
function renderSettings() {
  const s = S.store.settings();
  main().innerHTML = `<section class="page narrow"><h1>Settings</h1>
    ${S.me.role === 'manager' ? `<form id="set" class="grid2"><h3 class="full">Practice</h3>
      ${field('Practice name (shown in the header and on documents)', 'practice', s.practice || '', { full: true })}
      ${field('Practice address', 'address', s.address || '', { type: 'textarea', rows: 3, full: true })}
      ${field('Phone', 'phone', s.phone || '')}${field('Email', 'email', s.email || '')}
      <h3 class="full">For contracts and certificates</h3>
      ${field('Signatory name', 'signatory', s.signatory || '')}${field('Qualifications', 'qualifications', s.qualifications || '')}
      ${field('Professional body and membership no.', 'body', s.body || '')}${field('Professional indemnity insurer', 'piInsurer', s.piInsurer || '')}
      ${field('PI cover (£, each and every claim)', 'piCover', s.piCover || '', { type: 'number', num: true })}${field('Liability limit in appointments (£)', 'liabilityCap', s.liabilityCap || '', { type: 'number', num: true })}
      ${field('Hourly rate for extra work (£)', 'hourlyRate', s.hourlyRate || '', { type: 'number', num: true })}${field('Days to pay invoices', 'payDays', s.payDays || 14, { type: 'number', num: true })}
      ${field('Usual party wall surveyor', 'pwSurveyor', s.pwSurveyor || '')}${field('VAT registered', 'vatRegistered', s.vatRegistered, { type: 'checkbox' })}
      <h3 class="full">Invoices</h3>
      ${field('Invoice number prefix', 'invoicePrefix', s.invoicePrefix || 'INV-')}${field('VAT registration number', 'vatNumber', s.vatNumber || '')}
      ${field('Payment details printed on invoices (bank, sort code, account)', 'paymentDetails', s.paymentDetails || '', { type: 'textarea', rows: 3, full: true })}
      ${field('Send payment reminders automatically (1, 7 and 14 days overdue; needs direct email sending)', 'autoReminders', s.autoReminders, { type: 'checkbox', full: true })}
      <h3 class="full">Working alone</h3>
      ${field('Single-user mode: hide team features (Users page, team panels, avatars)', 'singleUser', s.singleUser, { type: 'checkbox', full: true })}
      <h3 class="full">Email</h3>
      ${field('Email signature', 'emailSignature', s.emailSignature || '', { type: 'textarea', rows: 4, full: true, hint: 'Leave blank to use your name, the practice name, phone and email.' })}
      ${field('Send a copy of every email to the practice email', 'emailCopy', s.emailCopy, { type: 'checkbox', full: true })}
      ${S.store.mode === 'supabase' ? field('Direct sending is set up (send-email function and Resend; see README)', 'emailEnabled', s.emailEnabled, { type: 'checkbox', full: true })
        : '<p class="full muted small">In demo mode, emails open in your own email app. Sending straight from the app needs the shared database and email sending set up (see README).</p>'}
      <div class="full actions"><button class="primary">Save</button></div></form>` : ''}
    ${S.store.mode === 'supabase' ? `<form id="pw" class="grid2"><h3 class="full">Your password</h3>${field('New password', 'password', '', { type: 'password', required: true })}<div class="actions"><button class="primary">Change password</button></div></form>` : ''}
    ${S.me.role === 'manager' ? `<h3>Backup</h3>
    <p>Download everything (projects, records, users, settings and every file) as one zip. Keep it somewhere safe, such as an external drive or cloud storage. ${lastBackup() ? `Last downloaded on this device: <b>${day(lastBackup())}</b>.` : '<b>No backup downloaded on this device yet.</b>'}</p>
    <div class="actions"><button class="primary" id="backup">Download backup</button>${S.store.mode === 'local' ? '<label class="button ghost">Restore from backup<input type="file" id="restore" accept=".zip" hidden></label>' : ''}</div>
    ${S.store.mode === 'supabase' ? '<p class="small muted">With the shared database, also turn on Supabase\'s own daily backups (paid plans), or keep downloading this zip weekly.</p>' : ''}` : ''}
    <h3>Connection</h3>
    <p>${S.store.mode === 'local' ? 'Demo mode: data is kept on this device only.' : 'Connected to the shared office database.'}</p>
    <button id="conn">Connection settings</button>
    ${S.store.mode === 'local' ? '<button id="reset" class="ghost">Reset demo data</button>' : ''}
  </section>`;
  $('#set')?.addEventListener('submit', async e => { e.preventDefault(); await S.store.saveSettings(formData(e.target)); toast('Saved'); shell(); renderSettings(); });
  $('#pw')?.addEventListener('submit', async e => { e.preventDefault(); try { await S.store.changeOwnPassword(e.target.password.value); toast('Password changed'); } catch (err) { toast(err.message, 'bad'); } });
  $('#backup')?.addEventListener('click', async e => {
    const b = e.target; b.disabled = true; b.textContent = 'Preparing…';
    try {
      const r = await makeBackup(S.store, (i, n) => { b.textContent = `Adding files ${i}/${n}…`; });
      await saveFile(`architects-office-backup-${today()}.zip`, r.blob);
      setLastBackup(today());
      toast(`Backup saved: ${r.counts.projects} projects, ${r.counts.files} files${r.missing.length ? `, ${r.missing.length} file(s) missing` : ''}`);
      renderSettings();
    } catch (err) { toast(err.message, 'bad'); b.disabled = false; b.textContent = 'Download backup'; }
  });
  $('#restore')?.addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f || !await confirmBox('Replace ALL data on this device with this backup? You will need to log in again.', 'Restore')) return;
    try { const r = await restoreBackup(S.store, f); toast(`Restored ${r.projects} projects`); setTimeout(() => location.reload(), 800); } catch (err) { toast(err.message, 'bad'); }
  });
  $('#conn').addEventListener('click', connectionDialog);
  $('#reset')?.addEventListener('click', async () => {
    if (!await confirmBox('Delete all demo data on this device and start again?', 'Reset')) return;
    try { localStorage.removeItem('ao.db.v1'); localStorage.removeItem('ao.session'); } catch { /* ignore */ }
    location.hash = ''; location.reload();
  });
}

// Live updates: when someone else changes something, refresh the screen unless you're typing.
let pending = null;
function onRemoteChange(what) {
  if (!S.me) return;
  clearTimeout(pending);
  pending = setTimeout(() => {
    const typing = document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
    if (document.querySelector('.modal-wrap') || typing) { const b = $('#refresh-hint'); if (b) b.hidden = false; return; }
    drawBadge();
    if (what?.remote) render();
  }, 400);
}

// ---------- start ----------
(async function start() {
  S.store = await openStore();
  S.store.onChange(onRemoteChange);
  if (/^#\/portal\//.test(location.hash)) { render(); return; }
  try { S.me = await S.store.init(); } catch { S.me = null; }
  if (S.me) { await afterLogin(); render(); } else renderLogin();
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !globalThis.Capacitor && !location.hostname.endsWith('claude.ai') && !location.hostname.includes('claudeusercontent')) {
    try { navigator.serviceWorker.register('./sw.js').catch(() => {}); } catch { /* not allowed here */ }
  }
})();

export { PROJECT_TABS, STATUS_ORDER };
