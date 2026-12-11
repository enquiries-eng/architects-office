// Email from inside the app. Documents go as A4 PDFs with real, searchable text. Sends directly when the
// shared database's send-email function is set up; otherwise hands the email to the device's own email app.
// Every email is filed in the project's Correspondence, with the PDF kept in the Correspondence folder.
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { S } from '../app.js';
import { today } from '../rules/dates.js';
import { esc, $, $$, toast, saveFile, BASE_DOC_CSS, scopeCss } from './dom.js';

globalThis.html2canvas = globalThis.html2canvas || html2canvas;
const MAX_BYTES = 8 * 1024 * 1024;

// The PDF's built-in fonts cover Western European text only; swap the few symbols the documents use.
const PDF_SAFE = [[/☐/g, '[  ]'], [/☑|✓/g, 'Yes'], [/✗|✕/g, 'No'], [/−/g, '-'], [/≥/g, 'at least '], [/≤/g, 'at most '], [/→/g, 'to'], [/[📄🔒📁●]/gu, '']];
export const pdfSafe = html => PDF_SAFE.reduce((h, [re, to]) => h.replace(re, to), html);

/** Render document HTML to an A4 PDF blob with selectable text. */
export async function htmlToPdf(bodyHtml, extraCss = '') {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;background:#fff';
  host.innerHTML = `<style>${scopeCss(BASE_DOC_CSS + extraCss, '.pdf-doc')}</style><div class="pdf-doc" style="width:174mm;font:10.5pt/1.42 'Times New Roman',Times,Georgia,serif;color:#111;background:#fff">${pdfSafe(bodyHtml)}</div>`;
  document.body.appendChild(host);
  const el = host.querySelector('.pdf-doc');
  try {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    await new Promise((resolve, reject) => {
      try {
        pdf.html(el, { x: 0, y: 0, width: 174, windowWidth: el.offsetWidth, margin: [18, 18, 20, 18], autoPaging: 'text', html2canvas: { backgroundColor: '#ffffff', logging: false }, callback: resolve });
      } catch (e) { reject(e); }
    });
    return pdf.output('blob');
  } finally { host.remove(); }
}

export const blobToBase64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
const splitAddr = s => String(s || '').split(/[,;\s]+/).map(x => x.trim()).filter(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
export const directSendReady = () => typeof S.store.sendEmail === 'function' && !!S.store.settings().emailEnabled;

/** Everyone on the project with an email address. */
export function projectContacts(P, entries) {
  const out = [];
  if (P.client?.email) out.push({ label: `${P.client.name} (client)`, email: P.client.email });
  entries('provider').filter(p => p.email).forEach(p => out.push({ label: `${p.company} (${p.type.toLowerCase()})`, email: p.email }));
  (P.partyWall?.owners || []).filter(o => o.email).forEach(o => out.push({ label: `${o.name} (adjoining owner)`, email: o.email }));
  entries('utility').filter(u => /@/.test(u.contact || '')).forEach(u => out.push({ label: `${u.provider} (${u.service.toLowerCase()})`, email: splitAddr(u.contact)[0] }));
  const seen = new Set();
  return out.filter(c => c.email && !seen.has(c.email.toLowerCase()) && seen.add(c.email.toLowerCase()));
}

export function signature() {
  const s = S.store.settings();
  return s.emailSignature || [S.me.name, s.practice, s.phone, s.email].filter(Boolean).join('\n');
}

/**
 * Open the email dialog.
 * opts: { api (project helpers), subject, body, to:[], doc: { title, html, css } (attached as PDF), filename }
 */
export async function emailDialog(opts) {
  const { api } = opts;
  const P = api.P;
  const contacts = projectContacts(P, api.entries);
  const projFiles = (api.D.files || []).filter(f => f.size < MAX_BYTES);
  const direct = directSendReady();
  const filename = (opts.filename || `${P.number} ${opts.doc?.title || 'document'}`).replace(/[^\w\- .]+/g, '').trim() + '.pdf';
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<form class="modal wide" novalidate>
    <header><h2>Email</h2><button type="button" class="icon" data-x aria-label="Close">✕</button></header>
    <div class="modal-body">
      <div class="field"><label>To</label><input name="to" value="${esc((opts.to || []).join(', '))}" placeholder="name@example.com, separate several with commas"></div>
      ${contacts.length ? `<div class="chips">${contacts.map(c => `<button type="button" class="chip" data-add="${esc(c.email)}">+ ${esc(c.label)}</button>`).join('')}</div>` : ''}
      <div class="field"><label>Cc</label><input name="cc" value=""></div>
      <div class="field"><label>Subject</label><input name="subject" value="${esc(opts.subject || '')}"></div>
      <div class="field"><label>Message</label><textarea name="body" rows="9">${esc(opts.body || '')}</textarea></div>
      ${opts.doc ? `<label class="check"><input type="checkbox" name="attachDoc" checked> <span>Attach <b>${esc(filename)}</b> (A4 PDF)</span></label>` : ''}
      ${projFiles.length ? `<details class="attach"><summary>Attach files from the project (${projFiles.length})</summary><div class="checks cols">${projFiles.map(f => `<label class="check"><input type="checkbox" name="file" value="${esc(f.id)}"> <span>${esc(f.name)} <small class="muted">${esc(f.folder)}</small></span></label>`).join('')}</div></details>` : ''}
      <p class="muted small">${direct ? 'Sent from the app; replies go to the practice email. A copy is filed in Correspondence.'
        : 'Opens your email app with the PDF ready to attach (on a phone it attaches automatically). A copy is filed in Correspondence. To send straight from the app, set up email sending (Settings).'}</p>
      <p class="error" id="em-err"></p>
    </div>
    <footer><button type="button" class="ghost" data-x>Cancel</button>
      <button type="button" id="em-app"${direct ? ' class="ghost"' : ' class="primary"'}>Open in email app</button>
      ${direct ? '<button type="submit" class="primary" id="em-send">Send now</button>' : ''}</footer></form>`;
  document.body.appendChild(wrap);
  const form = wrap.querySelector('form');
  const close = () => wrap.remove();
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-x]')) close(); });
  $$('[data-add]', wrap).forEach(b => b.addEventListener('click', () => {
    const list = splitAddr(form.to.value);
    if (!list.includes(b.dataset.add)) form.to.value = [...list, b.dataset.add].join(', ');
  }));
  const err = m => { $('#em-err', wrap).textContent = m; };
  const busy = on => $$('footer button', wrap).forEach(b => { b.disabled = on; });

  async function gather() {
    const to = splitAddr(form.to.value), cc = splitAddr(form.cc.value);
    const atts = [];
    if (opts.doc && form.attachDoc?.checked) atts.push({ name: filename, blob: await htmlToPdf(opts.doc.html, opts.doc.css || '') });
    for (const cb of $$('[name=file]:checked', wrap)) {
      const f = projFiles.find(x => x.id === cb.value);
      const blob = await S.store.fileBlob(f);
      if (blob) atts.push({ name: f.name, blob, existingId: f.id });
    }
    if (atts.reduce((t, a) => t + a.blob.size, 0) > MAX_BYTES) throw new Error('Attachments add up to more than 8 MB. Leave some out.');
    return { to, cc, subject: form.subject.value.trim(), body: form.body.value, atts };
  }

  async function file(m, how) {
    const ids = [];
    if (!(P.folders || []).includes('Correspondence')) await api.patch({ folders: [...(P.folders || []), 'Correspondence'] });
    for (const a of m.atts) {
      if (a.existingId) { ids.push(a.existingId); continue; }
      const doc = await S.store.uploadFile(P.id, 'Correspondence', new File([a.blob], a.name, { type: 'application/pdf' }));
      ids.push(doc.id);
    }
    await api.putEntry('correspondence', {
      date: today(), direction: 'out', method: 'Email', with: [...m.to, ...m.cc].join(', '), subject: m.subject,
      summary: m.body + (how === 'sent' ? '' : '\n\n[Opened in the email app: check it was sent.]'), files: ids, emailStatus: how,
    }, how === 'sent' ? 'Sent email' : 'Prepared email', `${m.subject} → ${m.to.join(', ')}`);
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    try {
      busy(true); err('');
      const m = await gather();
      if (!m.to.length) throw new Error('Add at least one valid email address.');
      if (!m.subject) throw new Error('Add a subject.');
      const s = S.store.settings();
      await S.store.sendEmail({
        to: m.to, cc: m.cc, bcc: s.emailCopy && s.email ? [s.email] : [], replyTo: s.email || undefined, subject: m.subject, text: m.body,
        attachments: await Promise.all(m.atts.map(async a => ({ filename: a.name, content: await blobToBase64(a.blob) }))),
      });
      await file(m, 'sent');
      if (opts.onDone) await opts.onDone('sent');
      close(); toast('Email sent and filed in Correspondence'); api.rerender();
    } catch (x) { err(x.message || String(x)); busy(false); }
  });

  $('#em-app', wrap).addEventListener('click', async () => {
    try {
      busy(true); err('');
      const m = await gather();
      await openInEmailApp(m);
      await file(m, 'handed-off');
      if (opts.onDone) await opts.onDone('handed-off');
      close(); toast('Filed in Correspondence'); api.rerender();
    } catch (x) { if (x?.name !== 'AbortError') err(x.message || String(x)); busy(false); }
  });
}

async function openInEmailApp(m) {
  const cap = globalThis.Capacitor;
  if (cap?.isNativePlatform?.() && m.atts.length) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const uris = [];
    for (const a of m.atts) uris.push((await Filesystem.writeFile({ path: a.name, data: await blobToBase64(a.blob), directory: Directory.Cache })).uri);
    await Share.share({ title: m.subject, text: `${m.to.length ? `To: ${m.to.join(', ')}\n\n` : ''}${m.body}`, files: uris, dialogTitle: 'Send by email' });
    return;
  }
  const files = m.atts.map(a => new File([a.blob], a.name, { type: a.blob.type || 'application/pdf' }));
  const touch = matchMedia?.('(pointer:coarse)').matches;
  if (touch && files.length && navigator.canShare?.({ files })) {
    await navigator.share({ files, title: m.subject, text: m.body });
    return;
  }
  for (const a of m.atts) await saveFile(a.name, a.blob);
  const q = new URLSearchParams();
  if (m.cc.length) q.set('cc', m.cc.join(','));
  q.set('subject', m.subject);
  q.set('body', m.body + (m.atts.length ? `\n\n[Attach: ${m.atts.map(a => a.name).join(', ')} from your Downloads folder]` : ''));
  const a = document.createElement('a');
  a.href = `mailto:${m.to.map(encodeURIComponent).join(',')}?${q.toString().replace(/\+/g, '%20')}`;
  document.body.appendChild(a); a.click(); a.remove();
}
