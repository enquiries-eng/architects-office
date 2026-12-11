// Everything said on a project, in one timeline: team messages you sent or received about it,
// client portal conversations, and emails, letters, calls and meetings from Correspondence.
import { S, userName } from '../app.js';
import { niceDay } from '../rules/dates.js';
import { esc, $, $$, nl2br, printOrSave } from './dom.js';
import { compose } from './requests.js';

const KINDS = { team: 'Team message', client: 'Client portal', corr: 'Email / letter / call' };

async function items(api) {
  const { P, entries } = api;
  const out = [];
  const msgs = (await S.store.listMessages()).filter(m => m.projectId === P.id);
  for (const m of msgs) {
    out.push({ kind: 'team', at: m.createdAt, dir: m.from === S.me.id ? 'out' : 'in', who: m.from === S.me.id ? `You → ${userName(m.to)}` : `${userName(m.from)} → you`,
      label: m.kind === 'instruction' ? 'Instruction to proceed' : m.kind === 'done' ? 'Work done' : '', text: m.body, read: m.from === S.me.id ? (m.readAt ? 'Read' : 'Not read yet') : '' });
  }
  for (const r of entries('clientRequest')) {
    out.push({ kind: 'client', at: r.createdAt, dir: 'in', who: `${r.name || 'Client'} (client)`, label: 'New request', text: r.text, link: 'requests' });
    for (const m of r.messages || []) out.push({ kind: 'client', at: m.at, dir: m.from === 'client' ? 'in' : 'out', who: m.from === 'client' ? `${m.name || 'Client'} (client)` : `${m.name || 'Practice'} → client`, text: m.text, link: 'requests' });
    if (r.quotedAt && r.fee != null) out.push({ kind: 'client', at: r.quotedAt + 'T12:00:00Z', dir: 'out', who: `${userName(r.quotedBy)} → client`, label: 'Additional fee proposed', text: `£${Number(r.fee).toFixed(2)}: ${r.feeDescription || ''}`, link: 'requests' });
    if (r.clientDecision) out.push({ kind: 'client', at: r.clientDecision.at + 'T12:00:00Z', dir: 'in', who: `${r.clientDecision.name} (client)`, label: r.status === 'declined' ? 'Fee declined' : 'Fee approved and signed', text: r.clientDecision.comments || '', link: 'requests' });
  }
  for (const c of entries('correspondence')) {
    out.push({ kind: 'corr', at: (c.date || c.createdAt.slice(0, 10)) + (c.date ? 'T12:00:00Z' : ''), dir: c.direction === 'in' ? 'in' : 'out', who: `${c.direction === 'in' ? 'From' : 'To'} ${c.with || ''}`,
      label: [c.method, c.subject].filter(Boolean).join(': '), text: c.summary || '', files: (c.files || []).length, link: 'correspondence' });
  }
  return out.filter(x => x.at).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

const when = at => `${niceDay(String(at).slice(0, 10))}${/T\d\d:\d\d/.test(at) && !String(at).includes('T12:00:00') ? ' ' + new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''}`;

export async function historyTab(el, api) {
  const all = await items(api);
  let kind = '', q = '';
  const counts = Object.fromEntries(Object.keys(KINDS).map(k => [k, all.filter(x => x.kind === k).length]));
  el.innerHTML = `<div class="page-head"><p class="muted">Every message about this project, newest first: team messages you sent or received, conversations with the client through the portal, and emails, letters, calls and meetings from Correspondence.</p>
    <div><button id="h-print" class="ghost">Print / save as PDF</button> <button class="primary" id="h-new">+ Message about this project</button></div></div>
    <div class="toolbar"><div class="tabs sub" id="h-kinds"><a href="#" data-k="" class="on">All (${all.length})</a>${Object.entries(KINDS).map(([k, l]) => `<a href="#" data-k="${k}">${l} (${counts[k]})</a>`).join('')}</div>
      <input type="search" id="h-q" placeholder="Search messages"></div>
    <div id="h-list"></div>
    <p class="small muted">Team messages are private between sender and recipient, so you see the ones you sent or received.</p>`;
  const list = () => all.filter(x => (!kind || x.kind === kind) && (!q || `${x.who} ${x.label} ${x.text}`.toLowerCase().includes(q)));
  const draw = () => {
    const rows = list();
    $('#h-list').innerHTML = rows.length ? `<ol class="hist">${rows.map(x => `<li class="${x.dir} k-${x.kind}"><div class="hmeta"><span class="pill ${x.kind === 'client' ? 'warn' : x.kind === 'team' ? 'ok' : ''}">${KINDS[x.kind]}</span> <b>${esc(x.who)}</b> <small class="muted">${esc(when(x.at))}</small>${x.read ? ` <small class="muted">· ${esc(x.read)}</small>` : ''}</div>
      ${x.label ? `<div class="hlabel">${esc(x.label)}</div>` : ''}${x.text ? `<p>${nl2br(x.text)}</p>` : ''}${x.files ? `<small class="muted">📎 ${x.files} attachment(s)</small> ` : ''}${x.link ? `<a class="small" href="#/p/${esc(api.P.id)}/${x.link}">Open →</a>` : ''}</li>`).join('')}</ol>` : '<p class="empty">Nothing matches.</p>';
  };
  draw();
  $$('#h-kinds a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); kind = a.dataset.k; $$('#h-kinds a').forEach(x => x.classList.toggle('on', x === a)); draw(); }));
  $('#h-q').addEventListener('input', e => { q = e.target.value.toLowerCase().trim(); draw(); });
  $('#h-new').addEventListener('click', () => compose({ projectId: api.P.id }, api.rerender));
  $('#h-print').addEventListener('click', () => {
    const rows = list();
    printOrSave(`${api.P.number} message history`, `<h1>Message history</h1><p><b>${esc(api.P.number)} ${esc(api.P.name)}</b><br>${esc(api.P.siteAddress)}<br>Printed ${esc(niceDay(new Date().toISOString().slice(0, 10)))} by ${esc(S.me.name)}${kind ? ` · ${esc(KINDS[kind])} only` : ''}</p>
      <table><tr><th>Date</th><th>Type</th><th>From / to</th><th>Message</th></tr>${rows.map(x => `<tr><td>${esc(when(x.at))}</td><td>${esc(KINDS[x.kind])}</td><td>${esc(x.who)}</td><td>${x.label ? `<b>${esc(x.label)}</b><br>` : ''}${nl2br(x.text)}</td></tr>`).join('')}</table>`);
  });
}
