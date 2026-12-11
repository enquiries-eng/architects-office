// Client portal: a private link per project where the client sees progress, shared documents and
// drawings, downloads files, and approves or asks for changes with a signature.
import { S, log } from '../app.js';
import { newPortalToken } from '../data/portal.js';
import { niceDay, today } from '../rules/dates.js';
import { esc, $, $$, toast, modal, field, saveFile, printOrSave, signaturePad, confirmBox } from './dom.js';
import { emailDialog, signature } from './email.js';
import { FORM_CSS } from '../rules/forms.js';

export const portalLink = token => `${location.origin}${location.pathname}#/portal/${token}`;

/** Panel on the project overview for turning the portal on and sharing the link. */
export function portalPanel(api) {
  const P = api.P;
  const on = P.portal?.enabled;
  const sharedFiles = (api.D.files || []).filter(f => f.shared).length;
  const sharedForms = api.entries('form').filter(f => f.shared).length;
  const pending = api.entries('approvals').filter(a => a.status === 'pending' && a.approverType === 'client').length;
  return `<div class="panel"><div class="panel-head"><h2>Client portal</h2><span class="pill ${on ? 'ok' : ''}">${on ? 'On' : 'Off'}</span></div>
    <p class="small muted">A private link for ${esc(P.client?.name || 'the client')} to see progress, the drawing register, documents you share, and approve items with a signature.</p>
    ${on ? `<p class="small">Sharing: ${sharedForms} document(s), ${sharedFiles} file(s), drawing register, ${pending} approval(s) waiting.</p>
      <div class="actions"><button class="small" id="pcopy">Copy link</button><button class="small" id="pmail">Email link to client</button><a class="button small ghost" href="#/portal/${esc(P.portal.token)}" target="_blank" rel="noopener">Preview</a><button class="small ghost" id="poff">Turn off</button><button class="small ghost" id="pnew">New link</button></div>
      ${S.store.mode === 'local' ? '<p class="small muted">Demo mode: the link only works in this browser. With the shared database it works for the client anywhere.</p>' : ''}`
      : '<button class="primary small" id="pon">Turn on client portal</button>'}
    <p class="small muted">Share files from Documents, and issued documents from Forms &amp; certificates.</p></div>`;
}

export function bindPortalPanel(api) {
  const P = api.P;
  $('#pon')?.addEventListener('click', async () => { await api.patch({ portal: { enabled: true, token: P.portal?.token || newPortalToken() } }, 'Turned on client portal'); api.rerender(); });
  $('#poff')?.addEventListener('click', async () => { await api.patch({ portal: { ...P.portal, enabled: false } }, 'Turned off client portal'); api.rerender(); });
  $('#pnew')?.addEventListener('click', async () => {
    if (!await confirmBox('Make a new link? The old link stops working.', 'New link')) return;
    await api.patch({ portal: { enabled: true, token: newPortalToken() } }, 'Replaced client portal link'); api.rerender();
  });
  $('#pcopy')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(portalLink(P.portal.token)); toast('Link copied'); } catch { modal('Client portal link', `<p><code style="word-break:break-all">${esc(portalLink(P.portal.token))}</code></p>`, { submit: null }); } });
  $('#pmail')?.addEventListener('click', () => emailDialog({
    api, to: [P.client?.email].filter(Boolean), subject: `${P.name}: your project page`,
    body: `Dear ${P.client?.name || ''},\n\nYou can follow progress on ${P.name}, see the drawings, download documents and approve items here:\n\n${portalLink(P.portal.token)}\n\nPlease keep this link private: anyone with it can see the project page.\n\nKind regards\n${signature()}`,
  }));
}

// ---------------- the client's page ----------------
export async function renderPortal(token) {
  document.body.innerHTML = '<div class="portal"><p class="muted">Loading…</p></div>';
  let data;
  try { data = await S.store.portalGet(token); } catch (e) { data = null; }
  const root = $('.portal');
  if (!data) { root.innerHTML = '<div class="portal-card"><h1>Link not available</h1><p>This project link has expired or been turned off. Please contact the practice for a new one.</p></div>'; return; }
  const { project: p, settings: s, entries, files } = data;
  const items = p.checklist || [];
  const pct = items.length ? Math.round(items.filter(c => c.done).length / items.length * 100) : 0;
  const stages = [...new Set(items.map(c => c.stage))];
  const pending = entries.filter(e => e.section === 'approvals' && e.status === 'pending');
  const decided = entries.filter(e => e.section === 'approvals' && e.status !== 'pending');
  const drawings = entries.filter(e => e.section === 'drawing');
  const docs = entries.filter(e => e.section === 'form');
  const t = today();
  const next = (p.timeline || []).filter(x => x.end >= t).slice(0, 4);
  root.innerHTML = `
  <header class="portal-head"><div><b>${esc(s.practice || '')}</b><small>${esc([s.phone, s.email].filter(Boolean).join(' · '))}</small></div></header>
  <section class="portal-card"><span class="num">${esc(p.number)}</span><h1>${esc(p.name)}</h1><p class="addr">${esc(p.siteAddress)}</p>
    <p>Prepared for ${esc(p.clientName || '')}</p>
    <div class="bar big"><span style="width:${pct}%"></span></div><p><b>${pct}% complete</b> · current stage: ${esc(p.status || '')}</p>
    <div class="stages">${stages.map(st => { const its = items.filter(c => c.stage === st); const done = its.every(c => c.done); const some = its.some(c => c.done); return `<span class="${done ? 'done' : some ? 'now' : ''}">${esc(st)}</span>`; }).join('')}</div>
    ${next.length ? `<h3>Coming up</h3><ul class="dates">${next.map(x => `<li><b>${esc(niceDay(x.end))}</b> ${esc(x.name)}</li>`).join('')}</ul><p class="small muted">Dates are estimates and depend on council and other approvals.</p>` : ''}</section>
  ${pending.length ? `<section class="portal-card attn"><h2>Waiting for your approval</h2>${pending.map(a => `<div class="appr"><p><b>${esc(a.item)}</b>${a.note ? `<br><span class="muted">${esc(a.note)}</span>` : ''}<br><small class="muted">Requested ${esc(niceDay(a.requestedAt))}</small></p>
    <button class="primary" data-decide="${esc(a.id)}">Review and respond</button></div>`).join('')}</section>` : ''}
  ${docs.length ? `<section class="portal-card"><h2>Documents</h2><ul class="plist">${docs.map(d => `<li><span>${esc(d.title)}${d.issuedAt ? ` <small class="muted">${esc(niceDay(d.issuedAt))}</small>` : ''}</span><button class="small" data-doc="${esc(d.id)}">View</button></li>`).join('')}</ul></section>` : ''}
  ${files.length ? `<section class="portal-card"><h2>Files</h2><ul class="plist">${files.map(f => `<li><span>${esc(f.name)} <small class="muted">${esc(f.folder)}</small></span><button class="small" data-file="${esc(f.id)}">Download</button></li>`).join('')}</ul></section>` : ''}
  ${drawings.length ? `<section class="portal-card"><h2>Drawing register</h2><table class="table"><thead><tr><th>Drawing</th><th>Title</th><th>Current</th><th>Last change</th></tr></thead><tbody>${drawings.map(d => { const c = (d.revs || []).at(-1) || {}; return `<tr><td>${esc(d.number)}</td><td>${esc(d.title)}</td><td>${esc(c.rev || '')}</td><td class="small">${esc(niceDay(c.date))}<br>${esc(c.note || '')}</td></tr>`; }).join('')}</tbody></table></section>` : ''}
  ${decided.length ? `<section class="portal-card"><h2>Your decisions</h2><ul class="plist">${decided.map(a => `<li><span>${esc(a.item)}</span><small>${esc({ approved: 'Approved', changes: 'Changes requested', rejected: 'Not approved' }[a.status] || a.status)} ${esc(niceDay(a.decidedAt))}</small></li>`).join('')}</ul></section>` : ''}
  <footer class="portal-foot">Private project page from ${esc(s.practice || 'your architect')}. Please don't share this link.</footer>`;

  $$('[data-doc]', root).forEach(b => b.addEventListener('click', async () => {
    const d = docs.find(x => x.id === b.dataset.doc);
    const r = await modal(d.title, `<div class="doc-preview"><style>${FORM_CSS.replace(/(^|})\s*([^{}]+)\{/g, (m, a, sel) => `${a} ${sel.split(',').map(x => '.doc-preview ' + x.trim()).join(',')}{`)}</style>${d.sharedHtml}</div>`, { submit: 'Print', wide: true });
    if (r) printOrSave(d.title, d.sharedHtml, FORM_CSS);
  }));
  $$('[data-file]', root).forEach(b => b.addEventListener('click', async () => {
    const f = files.find(x => x.id === b.dataset.file);
    try { saveFile(f.name, await S.store.portalFile(token, f.id)); } catch (e) { toast(e.message, 'bad'); }
  }));
  $$('[data-decide]', root).forEach(b => b.addEventListener('click', async () => {
    const a = pending.find(x => x.id === b.dataset.decide);
    let pad;
    const r = await modal(a.item, `${a.note ? `<p>${esc(a.note)}</p>` : ''}
      <div class="field"><label>Your decision</label><div class="checks">
        <label class="check"><input type="radio" name="status" value="approved" checked> <span>I approve this</span></label>
        <label class="check"><input type="radio" name="status" value="changes"> <span>I'd like changes</span></label></div></div>
      ${field('Comments', 'comments', '', { type: 'textarea', rows: 3 })}${field('Your full name', 'name', p.clientName || '', { required: true })}
      <div class="field"><label>Signature</label><canvas class="sigpad"></canvas><button type="button" class="small ghost" id="clr">Clear</button></div>`,
    { submit: 'Send my decision', onOpen: f => { pad = signaturePad(f.querySelector('canvas')); f.querySelector('#clr').addEventListener('click', () => pad.clear()); } });
    if (!r) return;
    try {
      await S.store.portalApprove(token, a.id, { status: r.status, name: r.name.trim(), comments: r.comments, signature: pad.data() });
      toast('Thank you. Your decision has been sent.');
      renderPortal(token);
    } catch (e) { toast(e.message, 'bad'); }
  }));
}
