// Checkers (NDSS, validation lists, Building Regs) and Party Wall notices.
import { checkUnit, NDSS_GIA } from '../rules/ndss.js';
import { COUNCILS, APP_TYPES, QUESTIONS, requirements, isMajor } from '../rules/validation.js';
import { WORKS, partsFor } from '../rules/buildingregs.js';
import { NOTICE_TYPES, SERVICE_METHODS, RESPONSES, noticeDates, noticeHtml } from '../rules/partywall.js';
import { today } from '../rules/dates.js';
import { esc, $, $$, field, modal, formData, day, printOrSave, toast, confirmBox } from './dom.js';

// ---------------- NDSS ----------------
// Rooms are typed as "D 12.4 x 2.9; D 11.6 x 2.6; S 7.8 x 2.2" (type, area m², width m).
export function parseRooms(text) {
  return String(text || '').split(/[;\n]+/).map(s => s.trim()).filter(Boolean).map((s, i) => {
    const m = s.match(/^([dDsS])\w*\s*([\d.]+)\s*(?:m2|m²)?\s*[x×/,]\s*([\d.]+)/);
    if (!m) return { name: `Room ${i + 1}`, type: 'double', area: NaN, width: NaN, bad: s };
    return { name: `${m[1].toUpperCase() === 'D' ? 'Double' : 'Single'} ${i + 1}`, type: m[1].toUpperCase() === 'D' ? 'double' : 'single', area: Number(m[2]), width: Number(m[3]) };
  });
}

const blankUnit = n => ({ name: `Unit ${n}`, type: '2b4p', storeys: 1, gia: '', storage: '', ceilingPct: 100, rooms: '' });

export function ndssTool(el, { value, onSave, project } = {}) {
  let units = structuredClone(value?.units || [blankUnit(1)]);
  const draw = () => {
    const results = units.map(u => {
      const [b, p] = u.type.match(/\d+/g).map(Number);
      return checkUnit({ bedrooms: b, bedspaces: p, storeys: Number(u.storeys), gia: u.gia, storage: u.storage, ceilingPct: u.ceilingPct, rooms: parseRooms(u.rooms) });
    });
    const passed = results.filter(r => r.pass).length;
    el.innerHTML = `<div class="panel"><div class="panel-head"><h2>Nationally described space standard</h2><span class="pill ${passed === units.length ? 'ok' : 'bad'}">${passed} of ${units.length} pass</span></div>
      <p class="muted small">Enter each dwelling. Bedrooms as <code>D 12.4 x 2.9; S 7.8 x 2.2</code> (D = double or twin, S = single, then area m² × narrowest width m). The first double is checked as the main bedroom (2.75 m wide).</p>
      <div class="scrollx"><table class="table ndss"><thead><tr><th>Unit</th><th>Type</th><th>Storeys</th><th>GIA m²</th><th>Storage m²</th><th>% ≥ 2.3 m high</th><th>Bedrooms</th><th>Result</th><th></th></tr></thead><tbody>
      ${units.map((u, i) => `<tr data-i="${i}">
        <td><input name="name" value="${esc(u.name)}" size="8"></td>
        <td><select name="type">${Object.keys(NDSS_GIA).map(k => `<option${k === u.type ? ' selected' : ''}>${k}</option>`).join('')}</select></td>
        <td><select name="storeys">${[1, 2, 3].map(s => `<option${s == u.storeys ? ' selected' : ''}>${s}</option>`).join('')}</select></td>
        <td><input name="gia" type="number" step="0.1" value="${esc(u.gia)}" size="5"></td>
        <td><input name="storage" type="number" step="0.1" value="${esc(u.storage)}" size="4"></td>
        <td><input name="ceilingPct" type="number" value="${esc(u.ceilingPct)}" size="3"></td>
        <td><input name="rooms" value="${esc(u.rooms)}" placeholder="D 12 x 2.8; S 7.6 x 2.2"></td>
        <td><button class="small ${results[i].pass ? 'okb' : 'badb'}" data-why="${i}">${results[i].pass ? 'Pass' : 'Fail'}</button></td>
        <td><button class="small ghost" data-del="${i}" aria-label="Remove">✕</button></td></tr>`).join('')}
      </tbody></table></div>
      <div class="actions"><button id="addu">+ Add unit</button><button id="add5" class="ghost">+ 5 units</button><span class="spacer"></span>
        <button id="print" class="ghost">Print schedule</button>${onSave ? '<button class="primary" id="save">Save to project</button>' : ''}</div></div>`;
    $$('tr[data-i]', el).forEach(tr => tr.addEventListener('change', e => {
      const i = Number(tr.dataset.i);
      units[i][e.target.name] = e.target.value;
      draw();
    }));
    $$('[data-why]', el).forEach(b => b.addEventListener('click', () => {
      const r = results[b.dataset.why];
      modal(units[b.dataset.why].name, resultTable(r.rows), { submit: null });
    }));
    $$('[data-del]', el).forEach(b => b.addEventListener('click', () => { units.splice(Number(b.dataset.del), 1); if (!units.length) units.push(blankUnit(1)); draw(); }));
    $('#addu', el).addEventListener('click', () => { units.push({ ...units.at(-1), name: `Unit ${units.length + 1}` }); draw(); });
    $('#add5', el).addEventListener('click', () => { for (let k = 0; k < 5; k++) units.push({ ...units.at(-1), name: `Unit ${units.length + 1}` }); draw(); });
    $('#print', el).addEventListener('click', () => printOrSave('NDSS schedule', `<h1>Space standards check (NDSS)</h1>${project ? `<p><b>${esc(project.number)} ${esc(project.name)}</b><br>${esc(project.siteAddress)}</p>` : ''}<p>Checked ${day(today())}. ${passed} of ${units.length} dwellings meet the standard.</p>
      ${units.map((u, i) => `<h2>${esc(u.name)} · ${esc(u.type)} · ${esc(u.storeys)} storey · <span class="${results[i].pass ? 'pass' : 'fail'}">${results[i].pass ? 'PASS' : 'FAIL'}</span></h2>${resultTable(results[i].rows)}`).join('')}`));
    $('#save', el)?.addEventListener('click', () => onSave({ units, checkedAt: today(), passed, total: units.length }));
  };
  draw();
}

function resultTable(rows) {
  return `<table class="table"><thead><tr><th>Check</th><th>Required</th><th>Actual</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.item)}${r.note ? `<br><small class="muted">${esc(r.note)}</small>` : ''}</td><td>${esc(r.required)}</td><td>${esc(r.actual)}</td><td class="${r.pass ? 'pass' : 'fail'}">${r.pass ? '✓' : '✗'}</td></tr>`).join('')}</tbody></table>`;
}

// ---------------- validation ----------------
export function validationTool(el, { value, council, onSave } = {}) {
  const a = { council: value?.council || council || 'sandwell', type: 'full', floodZone: '1', certificate: 'A', ...(value?.answers || {}) };
  if (!COUNCILS[a.council]) a.council = 'sandwell';
  const draw = () => {
    const c = COUNCILS[a.council];
    const reqs = requirements(a.council, a);
    el.innerHTML = `<div class="cols2"><form class="panel" id="vq"><h2>About the application</h2>
      <div class="grid2">${field('Council', 'council', a.council, { type: 'select', options: Object.fromEntries(Object.entries(COUNCILS).map(([k, v]) => [k, v.name])) })}
      ${field('Application type', 'type', a.type, { type: 'select', options: APP_TYPES })}
      ${QUESTIONS.map(q => q.type === 'bool' ? field(q.label, q.key, a[q.key], { type: 'checkbox', full: true }) : q.type === 'select' ? field(q.label, q.key, a[q.key], { type: 'select', options: q.options }) : field(q.label, q.key, a[q.key] ?? '', { type: 'number', num: true })).join('')}</div></form>
      <div class="panel sticky"><div class="panel-head"><h2>${esc(c.name)} needs</h2><span class="pill">${reqs.length} items</span></div>
        ${isMajor({ dwellings: Number(a.dwellings) || 0, floorspace: Number(a.floorspace) || 0, siteHa: Number(a.siteHa) || 0 }) ? '<p class="pill warn">Major application: 13-week determination</p>' : ''}
        <h3>National list</h3><ul class="req">${reqs.filter(r => r.national).map(r => `<li>${esc(r.title)}</li>`).join('')}</ul>
        <h3>${esc(c.name)} local list</h3><ul class="req">${reqs.filter(r => !r.national).map(r => `<li>${esc(r.title)} <small class="pill">${esc(r.code)}</small></li>`).join('') || '<li class="muted">No local items triggered.</li>'}</ul>
        <p class="small muted">Source: ${esc(c.list)}. ${c.checked ? 'Items and codes match the published list.' : 'Uses the shared Black Country triggers. Check the council\'s current list before submitting.'} <a href="${esc(c.url)}" target="_blank" rel="noopener">Open the council's list</a>. Pre-application advice and the council's officers have the final word.</p>
        <div class="actions"><button class="ghost" id="print">Print</button>${onSave ? '<button class="primary" id="save">Save to project</button>' : ''}</div></div></div>`;
    $('#vq', el).addEventListener('change', e => { Object.assign(a, formData(e.currentTarget)); draw(); });
    $('#print', el).addEventListener('click', () => printOrSave('Validation checklist', `<h1>Validation checklist: ${esc(c.name)}</h1><p>${esc(APP_TYPES[a.type])} · checked ${day(today())}</p><table><tr><th>Item</th><th>List</th><th>Provided</th></tr>${reqs.map(r => `<tr><td>${esc(r.title)}</td><td>${esc(r.code)}</td><td>☐</td></tr>`).join('')}</table><p><small>Source: ${esc(c.list)}</small></p>`));
    $('#save', el)?.addEventListener('click', () => onSave({ council: a.council, answers: a, result: reqs, checkedAt: today() }));
  };
  draw();
}

// ---------------- Building Regs ----------------
export function bregsTool(el, { value, onSave } = {}) {
  const sel = { ...(value?.selected || {}) };
  let dwellings = value?.dwellings || 0;
  const draw = () => {
    const r = partsFor(sel, { dwellings });
    el.innerHTML = `<div class="cols2"><form class="panel" id="bq"><h2>What does the work include?</h2>
      <div class="checks">${WORKS.map(w => field(w.label, w.key, sel[w.key], { type: 'checkbox', full: true })).join('')}</div>
      ${field('Number of dwellings', 'dwellings', dwellings, { type: 'number', num: true })}</form>
      <div class="panel sticky"><h2>Approved Documents likely to apply</h2>
      ${r.flags.map(f => `<p class="flag">${esc(f)}</p>`).join('')}
      ${r.parts.length ? `<ul class="parts">${r.parts.map(p => `<li><span class="partcode">${esc(p.part)}</span><div><b>${esc(p.title)}</b><br><small class="muted">${esc(p.reasons.join('; '))}</small></div></li>`).join('')}</ul>` : '<p class="muted">Tick the work involved.</p>'}
      <p class="small muted">England. A screening aid, not a design check: Building Control (or your approved inspector) confirms what applies.</p>
      ${onSave ? '<button class="primary" id="save">Save to project</button>' : ''}</div></div>`;
    $('#bq', el).addEventListener('change', e => {
      const v = formData(e.currentTarget);
      WORKS.forEach(w => { sel[w.key] = !!v[w.key]; });
      dwellings = Number(v.dwellings) || 0;
      draw();
    });
    $('#save', el)?.addEventListener('click', () => onSave({ selected: sel, dwellings, result: r.parts, flags: r.flags, checkedAt: today() }));
  };
  draw();
}

// ---------------- Party wall ----------------
export function partyWallTool(el, { project, practice, onSave, onEmail }) {
  const pw = structuredClone(project.partyWall || { owners: [], notices: [] });
  pw.owners ||= []; pw.notices ||= [];
  const owner = id => pw.owners.find(o => o.id === id) || {};
  const t = today();
  el.innerHTML = `<div class="page-head"><p class="muted">Adjoining owners, notices, service dates and replies under the Party Wall etc. Act 1996. Dates are worked out for you; posted notices allow 2 working days for delivery.</p>
    <div><button id="addo">+ Adjoining owner</button> <button class="primary" id="addn"${pw.owners.length ? '' : ' disabled'}>+ Notice</button></div></div>
    <div class="panel"><h2>Adjoining owners</h2>${pw.owners.length ? `<table class="table"><thead><tr><th>Owner</th><th>Property</th><th>Correspondence address</th><th>Land Registry</th><th></th></tr></thead><tbody>
      ${pw.owners.map(o => `<tr><td><b>${esc(o.name)}</b>${o.email ? `<br><small>${esc(o.email)}</small>` : ''}</td><td>${esc(o.property)}</td><td class="small">${esc(o.address)}</td>
        <td class="small">${o.titleNumber ? `${esc(o.titleNumber)} · ${esc(o.tenure || '')}<br>` : ''}${o.titleChecked ? `<span class="pill ok">Checked ${day(o.titleChecked)}</span>` : `<span class="pill warn">Title not checked</span> <a href="https://search-property-information.service.gov.uk/" target="_blank" rel="noopener">Search ↗</a>`}</td>
        <td><button class="small ghost" data-eo="${esc(o.id)}">Edit</button></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted">Add each adjoining owner (check the freehold and any leaseholders on the Land Registry title).</p>'}</div>
    ${pw.notices.map(n => {
      const d = noticeDates(n, t) || {};
      const o = owner(n.ownerId);
      return `<article class="panel entry"><div class="panel-head"><h3>${esc(NOTICE_TYPES[n.type].label)} → ${esc(o.name)}</h3><span class="pill ${n.response === 'consent' ? 'ok' : (n.response || 'awaiting') === 'awaiting' ? 'warn' : ''}">${esc(RESPONSES[n.response || 'awaiting'])}</span></div>
        <p>${esc(n.works)}</p>
        <div class="timeline-mini"><div><small>Sent</small><b>${day(n.sentDate)}</b><small>${esc(SERVICE_METHODS[n.method]?.label || '')}</small></div><div><small>Served</small><b>${day(d.served)}</b></div>
          <div><small>Reply due</small><b>${day(d.replyBy)}</b></div><div><small>Earliest start</small><b>${day(d.earliestStart)}</b></div>${d.lapses ? `<div><small>Lapses</small><b>${day(d.lapses)}</b></div>` : ''}</div>
        ${(d.flags || []).map(f => `<p class="flag ${f.level}">${esc(f.text)}</p>`).join('')}
        <div class="actions"><button class="small" data-print="${esc(n.id)}">Print notice</button>${onEmail ? `<button class="small" data-email="${esc(n.id)}">Email notice</button>` : ''}<button class="small" data-resp="${esc(n.id)}">Record reply</button><button class="small ghost" data-en="${esc(n.id)}">Edit</button><button class="small ghost" data-dn="${esc(n.id)}">Delete</button></div></article>`;
    }).join('')}`;

  const editOwner = async o => {
    const r = await modal(o ? 'Edit adjoining owner' : 'Add adjoining owner', `${field('Name(s) as on the title', 'name', o?.name || '', { required: true })}${field('Adjoining property', 'property', o?.property || '', { required: true })}
      ${field('Address for service (if different)', 'address', o?.address || '', { type: 'textarea', rows: 3 })}${field('Email (only if they agree to e-service)', 'email', o?.email || '')}
      ${field('Land Registry title number', 'titleNumber', o?.titleNumber || '', { placeholder: 'e.g. WM123456' })}${field('Tenure', 'tenure', o?.tenure || 'Freehold', { type: 'select', options: ['Freehold', 'Leasehold', 'Freehold with leaseholders', 'Unregistered'] })}
      ${field('Title register checked on', 'titleChecked', o?.titleChecked || '', { type: 'date', hint: 'Every owner on the register (and any leaseholder over a year) is an adjoining owner who needs a notice.' })}
      <p class="small"><a href="https://search-property-information.service.gov.uk/" target="_blank" rel="noopener">Search HM Land Registry for the title ↗</a> (small fee per document)</p>`);
    if (!r) return;
    const { _form, ...v } = r;
    if (o) Object.assign(owner(o.id), v); else pw.owners.push({ id: 'o' + Date.now(), ...v, address: v.address || v.property });
    onSave(pw, o ? 'Edited adjoining owner' : 'Added adjoining owner', v.name);
  };
  const editNotice = async n => {
    const r = await modal(n ? 'Edit notice' : 'New party wall notice', `<div class="grid2">
      ${field('Adjoining owner', 'ownerId', n?.ownerId || pw.owners[0]?.id, { type: 'select', options: Object.fromEntries(pw.owners.map(o => [o.id, `${o.name}, ${o.property}`])), full: true })}
      ${field('Notice', 'type', n?.type || 's3', { type: 'select', options: Object.fromEntries(Object.entries(NOTICE_TYPES).map(([k, v]) => [k, v.label])), full: true })}
      ${field('Description of the works', 'works', n?.works || project.description || '', { type: 'textarea', full: true, rows: 4, required: true })}
      ${field('Drawings attached', 'drawings', n?.drawings || '', { full: true, hint: 'Needed for section 6 notices and special foundations.' })}
      ${field('Underpin or strengthen their foundations (s6)', 'underpin', n?.underpin, { type: 'checkbox' })}${field('Special foundations (s3)', 'specialFoundations', n?.specialFoundations, { type: 'checkbox' })}
      ${field('Date sent', 'sentDate', n?.sentDate || today(), { type: 'date' })}${field('Sent by', 'method', n?.method || 'post', { type: 'select', options: Object.fromEntries(Object.entries(SERVICE_METHODS).map(([k, v]) => [k, v.label])) })}
      ${field('Intended start date', 'intendedStart', n?.intendedStart || '', { type: 'date' })}${field("Building owner's surveyor", 'surveyor', n?.surveyor || '')}</div>`, { wide: true });
    if (!r) return;
    const { _form, ...v } = r;
    if (n) Object.assign(pw.notices.find(x => x.id === n.id), v); else pw.notices.push({ id: 'n' + Date.now(), response: 'awaiting', ...v });
    onSave(pw, n ? 'Edited party wall notice' : 'Created party wall notice', `${NOTICE_TYPES[v.type].short} to ${owner(v.ownerId).name}`);
  };

  $('#addo', el).addEventListener('click', () => editOwner(null));
  $('#addn', el).addEventListener('click', () => editNotice(null));
  $$('[data-eo]', el).forEach(b => b.addEventListener('click', () => editOwner(owner(b.dataset.eo))));
  $$('[data-en]', el).forEach(b => b.addEventListener('click', () => editNotice(pw.notices.find(x => x.id === b.dataset.en))));
  $$('[data-dn]', el).forEach(b => b.addEventListener('click', async () => {
    if (!await confirmBox('Delete this notice record?', 'Delete')) return;
    const n = pw.notices.find(x => x.id === b.dataset.dn);
    pw.notices = pw.notices.filter(x => x.id !== n.id);
    onSave(pw, 'Deleted party wall notice', `${NOTICE_TYPES[n.type].short} to ${owner(n.ownerId).name}`);
  }));
  $$('[data-print]', el).forEach(b => b.addEventListener('click', () => {
    const n = pw.notices.find(x => x.id === b.dataset.print);
    printOrSave(`${NOTICE_TYPES[n.type].short} notice ${owner(n.ownerId).name}`, noticeHtml({ notice: n, owner: owner(n.ownerId), project, practice }));
  }));
  $$('[data-email]', el).forEach(b => b.addEventListener('click', () => {
    const n = pw.notices.find(x => x.id === b.dataset.email);
    onEmail(n, owner(n.ownerId), noticeHtml({ notice: n, owner: owner(n.ownerId), project, practice }), NOTICE_TYPES[n.type].label);
  }));
  $$('[data-resp]', el).forEach(b => b.addEventListener('click', async () => {
    const n = pw.notices.find(x => x.id === b.dataset.resp);
    const r = await modal('Record reply', `${field('Reply', 'response', n.response || 'awaiting', { type: 'select', options: RESPONSES })}${field('Date of reply', 'responseDate', n.responseDate || today(), { type: 'date' })}
      ${field('Adjoining owner\'s surveyor', 'theirSurveyor', n.theirSurveyor || '')}${field('Agreed in writing to an earlier start', 'consentToEarlyStart', n.consentToEarlyStart, { type: 'checkbox' })}
      ${field('Date you asked them to appoint a surveyor (s10(4))', 's10RequestDate', n.s10RequestDate || '', { type: 'date' })}${field('Award / notes', 'notes', n.notes || '', { type: 'textarea', rows: 3 })}`);
    if (!r) return;
    const { _form, ...v } = r;
    Object.assign(n, v);
    onSave(pw, 'Recorded party wall reply', `${owner(n.ownerId).name}: ${RESPONSES[v.response]}`);
  }));
}
