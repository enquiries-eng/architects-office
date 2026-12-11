// Client requests and additional-fee approvals ("variations"), plus team direct messages.
// Flow: client comments in the portal → team sees it on the dashboard → a manager prices any extra fee
// → the client approves it in the portal → the manager instructs the team to proceed → done.
import { S, log, go, userName, initials } from '../app.js';
import { can } from '../data/permissions.js';
import { today, niceDay, daysBetween } from '../rules/dates.js';
import { gbp } from '../rules/money.js';
import { esc, $, $$, toast, modal, field, nl2br, confirmBox } from './dom.js';
import { emailDialog, signature } from './email.js';
import { portalLink } from './portal.js';

export const REQ_STATUS = {
  new: { team: 'New from client', client: 'Received', cls: 'bad' },
  quoted: { team: 'Fee sent: waiting for client', client: 'Additional fee proposed: please review', cls: 'warn' },
  approved: { team: 'Client approved: instruct the team', client: 'You approved: waiting for the go-ahead', cls: 'bad' },
  declined: { team: 'Client declined the fee', client: 'You declined the additional fee', cls: 'warn' },
  instructed: { team: 'Go-ahead given: in progress', client: 'Go-ahead given: work in progress', cls: 'ok' },
  done: { team: 'Done', client: 'Completed', cls: 'ok' },
  closed: { team: 'Closed', client: 'Closed', cls: '' },
};
export const OPEN = ['new', 'quoted', 'approved', 'declined', 'instructed'];

/** Approved additional fees, for invoicing and the fee figures. */
export const approvedVariations = list => list.filter(r => r.section === 'clientRequest' && ['approved', 'instructed', 'done'].includes(r.status) && Number(r.fee) > 0);

function thread(r) {
  const msgs = [{ from: 'client', name: r.name, text: r.text, at: r.createdAt }, ...(r.messages || [])];
  return `<div class="thread">${msgs.map(m => `<div class="msg ${m.from === 'client' ? 'in' : 'out'}"><small>${esc(m.from === 'client' ? `${m.name || 'Client'} (client)` : `${m.name || ''} (practice)`)} · ${esc(niceDay(String(m.at || '').slice(0, 10)))}</small><p>${nl2br(m.text)}</p></div>`).join('')}</div>`;
}

export function requestsTab(el, api) {
  const { P, entries } = api;
  const mgr = S.me.role === 'manager';
  const list = entries('clientRequest').sort((a, b) => (OPEN.includes(b.status) - OPEN.includes(a.status)) || b.createdAt.localeCompare(a.createdAt));
  const portalOn = P.portal?.enabled;
  el.innerHTML = `<div class="page-head"><p class="muted">Comments and change requests from the client portal. A manager decides whether there's an additional fee, the client approves it in the portal, then the manager gives the team the go-ahead.</p>
    <button id="add" class="ghost">+ Record a request (phone, email, site)</button></div>
    ${portalOn ? '' : '<p class="hint">The client portal is off for this project. Turn it on from the Overview so the client can send requests and approve fees online.</p>'}
    ${list.map(r => { const st = REQ_STATUS[r.status] || REQ_STATUS.new; const mine = (r.assignees || []).includes(S.me.id); return `<article class="panel entry req ${r.unread ? 'unread' : ''}">
      <div class="panel-head"><h3>${r.unread ? '<span class="newdot" title="New"></span>' : ''}Request from ${esc(r.name || P.client?.name || 'client')} <small class="muted">${esc(niceDay(r.createdAt.slice(0, 10)))}</small></h3><span class="pill ${st.cls}">${esc(st.team)}</span></div>
      ${thread(r)}
      ${r.fee != null && r.status !== 'new' ? `<div class="feebox"><b>Additional fee: ${gbp(r.fee)}${Number(r.vatRate) ? ` + VAT at ${esc(r.vatRate)}%` : ''}</b><br>${nl2br(r.feeDescription || '')}${r.hours ? `<br><small class="muted">Estimated ${esc(r.hours)} hours</small>` : ''}
        ${r.clientDecision ? `<br><small>${r.status === 'declined' ? 'Declined' : 'Approved'} by ${esc(r.clientDecision.name)} on ${esc(niceDay(r.clientDecision.at))}${r.clientDecision.comments ? `: "${esc(r.clientDecision.comments)}"` : ''}</small>${r.clientDecision.signature ? `<br><img class="sig" src="${esc(r.clientDecision.signature)}" alt="Signature">` : ''}` : ''}</div>` : ''}
      ${r.instruction ? `<div class="instruction"><b>Instruction to proceed</b> (${esc(userName(r.instructedBy))}, ${esc(niceDay(r.instructedAt))}) to ${esc((r.assignees || []).map(userName).join(', '))}<br>${nl2br(r.instruction)}</div>` : ''}
      ${(r.notes || []).length ? `<details class="notes"><summary>Team notes (${r.notes.length}) – not shown to the client</summary>${r.notes.map(n => `<p><small class="muted">${esc(userName(n.by))}, ${esc(niceDay(n.at))}</small><br>${nl2br(n.text)}</p>`).join('')}</details>` : ''}
      <div class="actions">
        ${can(S.me, 'requests') && OPEN.includes(r.status) ? `<button class="small" data-reply="${esc(r.id)}">Reply to client</button>` : ''}
        <button class="small ghost" data-note="${esc(r.id)}">Team note</button>
        ${mgr && ['new', 'declined'].includes(r.status) ? `<button class="small primary" data-quote="${esc(r.id)}">Quote additional fee</button><button class="small" data-nofee="${esc(r.id)}">No extra fee</button><button class="small ghost" data-close="${esc(r.id)}">Close, no action</button>` : ''}
        ${mgr && r.status === 'quoted' ? `<button class="small ghost" data-quote="${esc(r.id)}">Change fee</button>` : ''}
        ${mgr && r.status === 'approved' ? `<button class="small primary" data-instruct="${esc(r.id)}">Instruct team to proceed</button>` : ''}
        ${r.status === 'instructed' && (mine || mgr) ? `<button class="small primary" data-done="${esc(r.id)}">Mark done</button>` : ''}
      </div>${!mgr && ['new', 'approved'].includes(r.status) ? '<p class="small muted">A manager will decide on any additional fee.</p>' : ''}</article>`; }).join('') || '<p class="empty">No client requests yet.</p>'}`;

  // Seen: clear the "new" marker once someone on the team has opened the list.
  list.filter(r => r.unread).forEach(r => S.store.put('entries', { ...r, unread: false, seenBy: S.me.id }));

  const byId = id => list.find(x => x.id === id);
  const save = (r, changes, action, detail) => api.putEntry('clientRequest', { ...r, ...changes, unread: false }, action, detail);

  $('#add').addEventListener('click', async () => {
    const r = await modal('Record a client request', `${field('Client name', 'name', P.client?.name || '', { required: true })}${field('What did they ask for?', 'text', '', { type: 'textarea', rows: 4, required: true })}`);
    if (!r) return;
    await api.putEntry('clientRequest', { name: r.name, text: r.text, status: 'new', messages: [], unread: false }, 'Recorded client request', r.text.slice(0, 100));
    api.rerender();
  });
  $$('[data-reply]', el).forEach(b => b.addEventListener('click', async () => {
    const r0 = byId(b.dataset.reply);
    const r = await modal('Reply to client', `${field('Message (the client sees this in the portal)', 'text', '', { type: 'textarea', rows: 5, required: true })}${P.client?.email ? field(`Also email ${P.client.email} to say there's a reply`, 'notify', true, { type: 'checkbox' }) : ''}`);
    if (!r) return;
    await save(r0, { messages: [...(r0.messages || []), { from: 'team', name: S.me.name, text: r.text, at: new Date().toISOString(), by: S.me.id }] }, 'Replied to client request', r.text.slice(0, 100));
    if (r.notify && P.portal?.enabled) notifyClient(api, `We've replied to your message about ${P.name}.\n\n"${r.text}"`);
    api.rerender();
  }));
  $$('[data-note]', el).forEach(b => b.addEventListener('click', async () => {
    const r0 = byId(b.dataset.note);
    const r = await modal('Team note', field('Note (team only)', 'text', '', { type: 'textarea', rows: 4, required: true }));
    if (!r) return;
    await save(r0, { notes: [...(r0.notes || []), { by: S.me.id, at: today(), text: r.text }] }, 'Added note to client request', r.text.slice(0, 100));
    api.rerender();
  }));
  $$('[data-quote]', el).forEach(b => b.addEventListener('click', async () => {
    const r0 = byId(b.dataset.quote);
    const s = S.store.settings();
    const r = await modal('Additional fee', `<p class="muted small">The client sees this in the portal and can approve it with a signature.</p>
      ${field('What the additional work is', 'feeDescription', r0.feeDescription || `Additional work requested: ${r0.text}`, { type: 'textarea', rows: 3, required: true })}
      <div class="grid2">${field('Estimated hours', 'hours', r0.hours || '', { type: 'number', num: true, step: '0.5', hint: `At ${gbp(s.hourlyRate || 50)} an hour` })}${field('Fee (£, excl. VAT)', 'fee', r0.fee ?? '', { type: 'number', num: true, required: true })}
      ${field('VAT %', 'vatRate', r0.vatRate ?? (s.vatRegistered ? 20 : 0), { type: 'number', num: true })}</div>
      ${P.client?.email ? field(`Email ${P.client.email} to ask them to review it`, 'notify', true, { type: 'checkbox' }) : ''}`, {
      submit: 'Send to client',
      onOpen: f => f.hours.addEventListener('input', () => { f.fee.value = Math.round((Number(f.hours.value) || 0) * (s.hourlyRate || 50) / 5) * 5; }),
    });
    if (!r) return;
    await save(r0, { status: 'quoted', fee: Number(r.fee), vatRate: Number(r.vatRate) || 0, hours: r.hours, feeDescription: r.feeDescription, quotedAt: today(), quotedBy: S.me.id, clientDecision: null }, 'Quoted additional fee', `${gbp(r.fee)}: ${r.feeDescription.slice(0, 80)}`);
    if (r.notify && P.portal?.enabled) notifyClient(api, `Thank you for your request. There is an additional fee of ${gbp(r.fee)}${Number(r.vatRate) ? ' plus VAT' : ''} for this work:\n\n${r.feeDescription}\n\nPlease review and approve it, or let us know if you have any questions, on your project page.`);
    api.rerender();
  }));
  $$('[data-nofee]', el).forEach(b => b.addEventListener('click', async () => {
    const r0 = byId(b.dataset.nofee);
    if (!await confirmBox('Accept this request with no additional fee? You can then instruct the team to proceed.', 'No extra fee')) return;
    await save(r0, { status: 'approved', fee: 0, noFee: true, feeDescription: 'No additional fee', quotedAt: today(), quotedBy: S.me.id }, 'Accepted client request, no extra fee', r0.text.slice(0, 100));
    api.rerender();
  }));
  $$('[data-close]', el).forEach(b => b.addEventListener('click', async () => {
    const r0 = byId(b.dataset.close);
    const r = await modal('Close request', field('Reason (team only)', 'reason', '', { type: 'textarea', rows: 2 }));
    if (!r) return;
    await save(r0, { status: 'closed', closedReason: r.reason, closedAt: today() }, 'Closed client request', r.reason);
    api.rerender();
  }));
  $$('[data-instruct]', el).forEach(b => b.addEventListener('click', async () => {
    const r0 = byId(b.dataset.instruct);
    const team = S.users.filter(u => (P.members || []).includes(u.id) && u.active !== false);
    const r = await modal('Instruct the team to proceed', `
      <div class="field"><label>Who should do the work?</label><div class="checks">${team.map(u => `<label class="check"><input type="checkbox" name="assignees" data-multi value="${esc(u.id)}"${u.id !== S.me.id && team.length > 1 ? ' checked' : ''}> <span>${esc(u.name)}</span></label>`).join('')}</div></div>
      ${field('Instruction', 'instruction', `Proceed with: ${r0.feeDescription && !r0.noFee ? r0.feeDescription : r0.text}`, { type: 'textarea', rows: 4, required: true })}
      ${field('Tell the client the work is going ahead (shown in the portal)', 'tellClient', true, { type: 'checkbox' })}`, { submit: 'Give the go-ahead' });
    if (!r) return;
    const assignees = r.assignees?.length ? r.assignees : [S.me.id];
    const msgs = r.tellClient ? [...(r0.messages || []), { from: 'team', name: S.me.name, text: 'Thank you. We are going ahead with this work now.', at: new Date().toISOString(), by: S.me.id }] : r0.messages;
    await save(r0, { status: 'instructed', assignees, instruction: r.instruction, instructedAt: today(), instructedBy: S.me.id, messages: msgs }, 'Instructed team to proceed', `${assignees.map(userName).join(', ')}: ${r.instruction.slice(0, 80)}`);
    for (const to of assignees.filter(id => id !== S.me.id)) {
      await S.store.sendMessage({ to, projectId: P.id, kind: 'instruction', ref: r0.id, body: `Instruction to proceed on ${P.number} ${P.name}${r0.fee ? ` (approved additional fee ${gbp(r0.fee)})` : ''}:\n${r.instruction}` });
    }
    toast('Go-ahead given. The team can see it on their dashboard.');
    api.rerender();
  }));
  $$('[data-done]', el).forEach(b => b.addEventListener('click', async () => {
    const r0 = byId(b.dataset.done);
    await save(r0, { status: 'done', doneAt: today(), doneBy: S.me.id }, 'Completed client request', r0.text.slice(0, 100));
    if (r0.instructedBy && r0.instructedBy !== S.me.id) await S.store.sendMessage({ to: r0.instructedBy, projectId: P.id, kind: 'done', ref: r0.id, body: `Done on ${P.number}: ${r0.feeDescription || r0.text}` });
    api.rerender();
  }));
}

function notifyClient(api, text) {
  const P = api.P;
  emailDialog({ api, to: [P.client?.email].filter(Boolean), subject: `${P.name}: update on your request`,
    body: `Dear ${P.client?.name || ''},\n\n${text}\n\n${portalLink(P.portal.token)}\n\nKind regards\n${signature()}` });
}

// ---------------- dashboard panels ----------------
export async function inboxPanels(limit = 7) {
  const [msgs, projects, entries] = await Promise.all([S.store.listMessages(), S.store.listProjects(), S.store.list('entries')]);
  const pById = Object.fromEntries(projects.map(p => [p.id, p]));
  const incoming = msgs.filter(m => m.to === S.me.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unread = incoming.filter(m => !m.readAt);
  const mgr = S.me.role === 'manager';
  const reqs = entries.filter(e => e.section === 'clientRequest' && OPEN.includes(e.status) && pById[e.projectId]).map(r => {
    const needsMgr = mgr && ['new', 'approved', 'declined'].includes(r.status);
    const mine = r.status === 'instructed' && (r.assignees || []).includes(S.me.id);
    return { r, p: pById[r.projectId], action: needsMgr ? 'Needs your decision' : mine ? 'To do' : '', rank: needsMgr || mine ? 0 : r.status === 'new' ? 1 : 2 };
  }).sort((a, b) => a.rank - b.rank || (b.r.updatedAt || b.r.createdAt).localeCompare(a.r.updatedAt || a.r.createdAt));
  return `<div class="inbox">
    <section class="panel inbox-msgs"><div class="panel-head"><h2>Messages ${unread.length ? `<span class="count">${unread.length}</span>` : ''}</h2><div><button class="small ghost" id="m-sent">Sent</button> <button class="small primary" id="m-new">+ Message</button></div></div>
      ${incoming.length ? `<ul class="mlist">${incoming.slice(0, limit).map(m => `<li class="${m.readAt ? '' : 'unread'} ${m.kind}"><button data-msg="${esc(m.id)}"><span class="av sm">${esc(initials(userName(m.from)))}</span>
        <span class="mtext"><b>${esc(userName(m.from))}</b>${m.kind === 'instruction' ? ' <span class="pill ok">Instruction</span>' : ''}${m.projectId && pById[m.projectId] ? ` <span class="pill">${esc(pById[m.projectId].number)}</span>` : ''}<br>${esc(m.body.slice(0, 110))}${m.body.length > 110 ? '…' : ''}</span>
        <small>${esc(ago(m.createdAt))}</small></button></li>`).join('')}</ul>` : '<p class="muted">No messages.</p>'}</section>
    <section class="panel inbox-reqs"><div class="panel-head"><h2>Client requests ${reqs.filter(x => x.action).length ? `<span class="count">${reqs.filter(x => x.action).length}</span>` : ''}</h2></div>
      ${reqs.length ? `<ul class="mlist">${reqs.slice(0, limit).map(({ r, p, action }) => `<li class="${r.unread ? 'unread' : ''}"><a href="#/p/${esc(p.id)}/requests"><span class="pill ${REQ_STATUS[r.status].cls}">${esc(action || REQ_STATUS[r.status].team)}</span>
        <span class="mtext"><b>${esc(p.number)}</b> ${esc(r.name || '')}: ${esc((r.messages?.at(-1)?.from === 'client' ? r.messages.at(-1).text : r.text).slice(0, 100))}${r.status !== 'new' && r.fee ? ` · ${gbp(r.fee)}` : ''}</span>
        <small>${esc(ago(r.updatedAt || r.createdAt))}</small></a></li>`).join('')}</ul>` : '<p class="muted">No open requests from clients.</p>'}</section></div>`;
}

const ago = iso => {
  const d = daysBetween(String(iso).slice(0, 10), today());
  if (d <= 0) return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return d === 1 ? 'yesterday' : `${d} days ago`;
};

export function bindInbox(refresh) {
  $('#m-new')?.addEventListener('click', () => compose({}, refresh));
  $('#m-sent')?.addEventListener('click', async () => {
    const sent = (await S.store.listMessages()).filter(m => m.from === S.me.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30);
    modal('Sent messages', sent.length ? `<ul class="mlist">${sent.map(m => `<li><span class="mtext"><b>To ${esc(userName(m.to))}</b> <small class="muted">${esc(ago(m.createdAt))}${m.readAt ? ' · read' : ''}</small><br>${nl2br(m.body)}</span></li>`).join('')}</ul>` : '<p class="muted">Nothing sent yet.</p>', { submit: null });
  });
  $$('[data-msg]').forEach(b => b.addEventListener('click', async () => {
    const m = (await S.store.listMessages()).find(x => x.id === b.dataset.msg);
    if (!m) return;
    if (!m.readAt) await S.store.markRead(m.id);
    const projects = await S.store.listProjects();
    const p = projects.find(x => x.id === m.projectId);
    const r = await modal(`From ${userName(m.from)}`, `<p class="muted small">${esc(new Date(m.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }))}${p ? ` · ${esc(p.number)} ${esc(p.name)}` : ''}</p><p>${nl2br(m.body)}</p>
      ${p ? `<p><a href="#/p/${esc(p.id)}/${m.ref ? 'requests' : ''}" data-x>Open ${esc(p.number)}</a></p>` : ''}`, { submit: 'Reply' });
    if (r) compose({ to: m.from, projectId: m.projectId }, refresh); else refresh();
  }));
}

export async function compose({ to = '', projectId = '' }, refresh) {
  const projects = await S.store.listProjects();
  const people = S.users.filter(u => u.id !== S.me.id && u.active !== false);
  if (!people.length) { toast('There is no one else on the team yet. Add people under Users.'); return; }
  const r = await modal('New message', `${field('To', 'to', to || people[0].id, { type: 'select', options: Object.fromEntries(people.map(u => [u.id, u.name])) })}
    ${field('About project (optional)', 'projectId', projectId || '', { type: 'select', options: { '': '— none —', ...Object.fromEntries(projects.map(p => [p.id, `${p.number} ${p.name}`])) } })}
    ${field('Message', 'body', '', { type: 'textarea', rows: 5, required: true })}`, { submit: 'Send' });
  if (!r) return;
  await S.store.sendMessage({ to: r.to, projectId: r.projectId || null, body: r.body.trim() });
  if (r.projectId) await log(r.projectId, 'Sent a message', `to ${userName(r.to)}`);
  toast(`Sent to ${userName(r.to)}`);
  refresh();
}

export async function unreadCount() {
  try { return (await S.store.listMessages()).filter(m => m.to === S.me.id && !m.readAt).length; } catch { return 0; }
}
