// Site visit reports with photos and snags. Inspection stages feed the professional consultant's
// certificate; open snags make the defects list for the making good certificate.
import { S } from '../app.js';
import { PCC_STAGES, FORM_CSS } from '../rules/forms.js';
import { today, niceDay } from '../rules/dates.js';
import { esc, $, $$, toast, modal, field, day, nl2br, printOrSave, confirmBox } from './dom.js';
import { emailDialog, signature } from './email.js';

export const VISIT_STAGES = [...PCC_STAGES, 'Pre-start meeting', 'General progress', 'Snagging', 'Practical completion inspection', 'End of rectification period'];

async function photoUrl(fileId, max = 900) {
  const f = await S.store.fileBlob({ id: fileId, path: (await fileDoc(fileId))?.path });
  if (!f) return '';
  const img = await createImageBitmap(f).catch(() => null);
  if (!img) return '';
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}
let FILES = [];
const fileDoc = async id => FILES.find(f => f.id === id);

async function reportHtml(v, P) {
  const s = S.store.settings();
  const pics = [];
  for (const ph of v.photos || []) pics.push({ ...ph, src: await photoUrl(ph.fileId) });
  return `<div class="lh"><b>${esc(s.practice || '')}</b>${s.address ? '<br>' + esc(s.address).replace(/\n/g, '<br>') : ''}</div>
<h1>Site visit report</h1>
<table class="kv"><tr><th>Project</th><td>${esc(P.number)} ${esc(P.name)}</td></tr><tr><th>Site</th><td>${esc(P.siteAddress)}</td></tr>
<tr><th>Date</th><td>${esc(niceDay(v.date))}${v.time ? ' at ' + esc(v.time) : ''}</td></tr><tr><th>Stage inspected</th><td>${esc(v.stage)}</td></tr>
<tr><th>Present</th><td>${esc(v.present || '')}</td></tr><tr><th>Weather</th><td>${esc(v.weather || '')}</td></tr><tr><th>Inspected by</th><td>${esc(v.by || '')}</td></tr></table>
<h3>Observations</h3><p>${nl2br(v.notes || 'None recorded.')}</p>
${(v.snags || []).length ? `<h3>Items to be put right</h3><table class="grid"><tr><th>#</th><th>Location</th><th>Item</th><th>Status</th></tr>${v.snags.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.location || '')}</td><td>${esc(x.text)}</td><td>${x.done ? 'Done ' + esc(niceDay(x.doneAt)) : 'Open'}</td></tr>`).join('')}</table>` : ''}
${pics.length ? `<h3>Photographs</h3><div class="photos">${pics.map((p, i) => `<figure>${p.src ? `<img src="${p.src}" alt="">` : ''}<figcaption>${i + 1}. ${esc(p.caption || '')}</figcaption></figure>`).join('')}</div>` : ''}
<p class="small">This report records what was seen on the day. It is not a guarantee of workmanship and does not take the place of building control inspections.</p>`;
}
const PHOTO_CSS = '.photos{display:grid;grid-template-columns:1fr 1fr;gap:8pt}.photos figure{margin:0;break-inside:avoid;page-break-inside:avoid}.photos img{width:100%;height:auto;border:1px solid #ccc}.photos figcaption{font-size:9pt;color:#444}';

function defectsHtml(P, open) {
  const s = S.store.settings();
  return `<div class="lh"><b>${esc(s.practice || '')}</b></div><h1>Schedule of defects</h1>
<table class="kv"><tr><th>Project</th><td>${esc(P.number)} ${esc(P.name)}</td></tr><tr><th>Site</th><td>${esc(P.siteAddress)}</td></tr><tr><th>Date issued</th><td>${esc(niceDay(today()))}</td></tr></table>
<p>The following items are to be put right by the contractor. Please confirm when each item is complete.</p>
<table class="grid"><tr><th>#</th><th>Location</th><th>Item</th><th>Found</th></tr>${open.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.location || '')}</td><td>${esc(x.text)}</td><td>${esc(niceDay(x.visitDate))}</td></tr>`).join('')}</table>
<p>${open.length} item${open.length === 1 ? '' : 's'}.</p><p>Signed: ______________________ Date: ____________</p>`;
}

export function visitsTab(el, api) {
  const { P, D, entries } = api;
  FILES = D.files || [];
  const list = entries('visit').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const open = list.flatMap(v => (v.snags || []).map((x, i) => ({ ...x, visitId: v.id, i, visitDate: v.date }))).filter(x => !x.done);
  el.innerHTML = `<div class="page-head"><p class="muted">Record each visit with photos and anything to be put right. Stage inspections fill in the professional consultant's certificate; open items make the defects list.</p>
    <button class="primary" id="new">+ New site visit</button></div>
    <div class="panel"><div class="panel-head"><h2>Open items (${open.length})</h2>${open.length ? '<div><button class="small" id="dprint">Print defects list</button> <button class="small" id="demail">Email defects list</button></div>' : ''}</div>
      ${P.defectsListIssued ? `<p class="small muted">Defects list last issued ${day(P.defectsListIssued)}.</p>` : ''}
      ${open.length ? `<ul class="checklist">${open.map(x => `<li><label><input type="checkbox" data-snag="${esc(x.visitId)}:${x.i}"> <span>${x.location ? `<b>${esc(x.location)}</b>: ` : ''}${esc(x.text)}</span></label><small class="muted">${day(x.visitDate)}</small></li>`).join('')}</ul>` : '<p class="muted">Nothing outstanding.</p>'}</div>
    <div class="entries">${list.map(v => `<article class="panel entry"><div class="panel-head"><h3>${day(v.date)} · ${esc(v.stage)}</h3><span class="pill">${(v.photos || []).length} photo${(v.photos || []).length === 1 ? '' : 's'}</span></div>
      <p>${nl2br((v.notes || '').slice(0, 280))}${(v.notes || '').length > 280 ? '…' : ''}</p><div class="thumbs" data-thumbs="${esc(v.id)}"></div>
      <p class="small muted">${(v.snags || []).filter(x => !x.done).length} open item(s) · by ${esc(v.by || '')}</p>
      <div class="actions"><button class="small" data-view="${esc(v.id)}">Report</button><button class="small" data-mail="${esc(v.id)}">Email</button><button class="small ghost" data-edit="${esc(v.id)}">Edit</button></div>${api.stamp(v)}</article>`).join('') || '<p class="empty">No visits recorded yet.</p>'}</div>`;

  // thumbnails
  list.forEach(async v => {
    const box = el.querySelector(`[data-thumbs="${CSS.escape(v.id)}"]`);
    for (const ph of (v.photos || []).slice(0, 4)) {
      const f = FILES.find(x => x.id === ph.fileId);
      const blob = f && await S.store.fileBlob(f).catch(() => null);
      if (blob && box) { const i = document.createElement('img'); i.src = URL.createObjectURL(blob); i.alt = ph.caption || ''; box.appendChild(i); }
    }
  });

  const edit = async v => {
    const r = await modal(v ? 'Edit site visit' : 'New site visit', `<div class="grid2">
      ${field('Date', 'date', v?.date || today(), { type: 'date' })}${field('Time', 'time', v?.time || '', { type: 'time' })}
      ${field('Stage inspected', 'stage', v?.stage || 'General progress', { type: 'select', options: VISIT_STAGES })}${field('Weather', 'weather', v?.weather || '')}
      ${field('Present', 'present', v?.present || '')}${field('Inspected by', 'by', v?.by || S.me.name)}
      ${field('Observations', 'notes', v?.notes || '', { type: 'textarea', rows: 5, full: true })}
      ${field('Items to be put right (one per line: location | item)', 'snags', (v?.snags || []).map(x => `${x.location || ''} | ${x.text}`).join('\n'), { type: 'textarea', rows: 4, full: true, hint: 'For example: Kitchen | Make good plaster around new beam' })}
      ${(v?.photos || []).map((ph, i) => field(`Caption, photo ${i + 1}`, `cap${i}`, ph.caption || '')).join('')}
      <div class="field full"><label>Add photos</label><input type="file" name="upload" accept="image/*" capture="environment" multiple><small>On a phone this opens the camera.</small></div></div>`, { wide: true });
    if (!r) return;
    const photos = (v?.photos || []).map((ph, i) => ({ ...ph, caption: r[`cap${i}`] ?? ph.caption }));
    const ids = await api.uploadFrom(r._form, 'Photos');
    ids.forEach(id => photos.push({ fileId: id, caption: FILES.find(f => f.id === id)?.name || '' }));
    const oldSnags = v?.snags || [];
    const snags = String(r.snags || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
      const [a, b] = l.includes('|') ? l.split('|').map(x => x.trim()) : ['', l];
      const prev = oldSnags.find(x => x.text === b && (x.location || '') === a);
      return prev || { location: a, text: b, done: false };
    });
    const { _form, upload, snags: _s, ...rest } = r;
    Object.keys(rest).filter(k => k.startsWith('cap')).forEach(k => delete rest[k]);
    await api.putEntry('visit', { ...(v || {}), ...rest, snags, photos }, v ? 'Edited site visit' : 'Recorded site visit', `${rest.stage}, ${niceDay(rest.date)}${ids.length ? `, ${ids.length} photo(s)` : ''}`);
    api.rerender();
  };
  $('#new').addEventListener('click', () => edit(null));
  $$('[data-edit]', el).forEach(b => b.addEventListener('click', () => edit(list.find(x => x.id === b.dataset.edit))));
  $$('[data-view]', el).forEach(b => b.addEventListener('click', async () => {
    const v = list.find(x => x.id === b.dataset.view);
    const html = await reportHtml(v, P);
    const r = await modal('Site visit report', `<div class="doc-preview"><style>${scopeCss(FORM_CSS + PHOTO_CSS)}</style>${html}</div>`, { submit: 'Print', wide: true });
    if (r) printOrSave(`${P.number} site visit ${v.date}`, html, FORM_CSS + PHOTO_CSS);
  }));
  $$('[data-mail]', el).forEach(b => b.addEventListener('click', async () => {
    const v = list.find(x => x.id === b.dataset.mail);
    toast('Preparing report…');
    emailDialog({ api, to: [P.client?.email].filter(Boolean), subject: `${P.number} ${P.name}: site visit ${niceDay(v.date)}`,
      body: `Dear ${P.client?.name || ''},\n\nPlease find attached my report of the site visit on ${niceDay(v.date)} (${v.stage.toLowerCase()}).\n\nKind regards\n${signature()}`,
      doc: { title: `Site visit ${v.date}`, html: await reportHtml(v, P), css: FORM_CSS + PHOTO_CSS }, filename: `${P.number} Site visit ${v.date}` });
  }));
  $$('[data-snag]', el).forEach(cb => cb.addEventListener('change', async () => {
    const [id, i] = cb.dataset.snag.split(':');
    const v = structuredClone(list.find(x => x.id === id));
    v.snags[i] = { ...v.snags[i], done: true, doneAt: today(), doneBy: S.me.id };
    await api.putEntry('visit', v, 'Item put right', v.snags[i].text); api.rerender();
  }));
  const issueDefects = async () => { await api.patch({ defectsListIssued: today() }, 'Issued defects list', `${open.length} items`); };
  $('#dprint')?.addEventListener('click', async () => { printOrSave(`${P.number} defects list`, defectsHtml(P, open), FORM_CSS); await issueDefects(); });
  $('#demail')?.addEventListener('click', () => {
    const contractor = entries('provider').find(p => p.type === 'Contractor' && p.email);
    emailDialog({ api, to: [contractor?.email].filter(Boolean), subject: `${P.number} ${P.name}: schedule of defects`,
      body: `Dear ${contractor?.contact || contractor?.company || ''},\n\nPlease find attached the schedule of defects for ${P.siteAddress}. Please arrange for these items to be put right and let me know when they are complete.\n\nKind regards\n${signature()}`,
      doc: { title: 'Schedule of defects', html: defectsHtml(P, open), css: FORM_CSS }, filename: `${P.number} Schedule of defects`, onDone: issueDefects });
  });
}
const scopeCss = css => css.replace(/(^|})\s*([^{}]+)\{/g, (m, a, sel) => `${a} ${sel.split(',').map(x => '.doc-preview ' + x.trim()).join(',')}{`);
