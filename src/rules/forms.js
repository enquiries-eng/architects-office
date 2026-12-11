// Fill-in templates: appointment contract, Party Wall forms, contract administration certificates
// and the professional consultant's certificate. Wording is the practice's own plain-English text;
// it is not a copy of any published standard form. Have it reviewed before relying on it.
import { addDays, addMonths, today, niceDay } from './dates.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const br = s => esc(s).replace(/\n/g, '<br>');
const d = s => (s ? esc(niceDay(s)) : '__________');
const blank = (s, w = 20) => (s ? esc(s) : '_'.repeat(w));
export const gbp = n => '£' + (Number(n) || 0).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = v => Number(v) || 0;

// ---------- shared pieces ----------
function letterhead(ctx) {
  const s = ctx.settings || {};
  return `<div class="lh"><b>${esc(s.practice || 'Architects Office')}</b>${s.address ? `<br>${br(s.address)}` : ''}${s.phone || s.email ? `<br>${esc([s.phone, s.email].filter(Boolean).join(' · '))}` : ''}</div>`;
}
function projectBlock(ctx, extra = []) {
  const p = ctx.project;
  const rows = [['Project', `${p.number} ${p.name}`], ['Site', p.siteAddress], ...extra];
  return kv(rows);
}
function kv(rows) {
  return `<table class="kv">${rows.filter(r => r).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v === undefined ? '' : typeof v === 'string' && v.startsWith('<') ? v : br(v)}</td></tr>`).join('')}</table>`;
}
function signature(label, name, extra = '') {
  return `<div class="sign"><p>Signed: ______________________________ Date: ____________</p><p>${esc(label)}${name ? `: ${esc(name)}` : ''}${extra ? `<br>${esc(extra)}` : ''}</p></div>`;
}
const owner = (ctx, id) => (ctx.owners || []).find(o => o.id === id) || {};
const provider = (ctx, id) => (ctx.providers || []).find(o => o.id === id) || {};
const contractorName = (ctx, v) => v.contractorText || provider(ctx, v.contractor).company || '';

// Contract fields shared by every certificate.
const CONTRACT_FIELDS = [
  { k: 'contractForm', label: 'Building contract', def: ctx => ctx.lastContract?.contractForm || 'JCT Minor Works Building Contract 2024', hint: 'Name the form and edition used, or "Practice short form building contract".' },
  { k: 'contractDate', label: 'Date of contract', type: 'date', def: ctx => ctx.lastContract?.contractDate || '' },
  { k: 'employer', label: 'Employer (client)', def: ctx => ctx.project.client?.name || '' },
  { k: 'contractor', label: 'Contractor', type: 'provider', filter: 'Contractor', def: ctx => ctx.lastContract?.contractor || (ctx.providers || []).find(p => p.type === 'Contractor')?.id || '' },
  { k: 'contractorText', label: 'or contractor name typed in', def: ctx => ctx.lastContract?.contractorText || '' },
  { k: 'contractSum', label: 'Contract sum (£, excl. VAT)', type: 'number', def: ctx => ctx.lastContract?.contractSum || '' },
];
const contractRows = (ctx, v) => [
  ['Building contract', v.contractForm], ['Dated', d(v.contractDate)], ['Employer', v.employer], ['Contractor', contractorName(ctx, v)],
  ['Contract sum', v.contractSum ? gbp(v.contractSum) + ' excl. VAT' : '—'],
];

// ---------- certificate maths ----------
/** Interim certificate sums. previous = total of earlier certificates on this contract. */
export function interimSums(v, previous) {
  const gross = num(v.grossValuation);
  const retention = gross * num(v.retentionPct) / 100;
  const net = gross - retention;
  const due = net - previous;
  return { gross, retention, net, previous, due };
}
export function previousCertified(ctx, upToNumber) {
  return (ctx.docs || []).filter(x => x.templateId === 'interim' && x.status === 'issued' && Number(x.number) < Number(upToNumber))
    .reduce((s, x) => s + num(x.values?.amountCertified), 0);
}

export const PCC_STAGES = ['Foundations', 'Damp-proof course and oversite', 'Superstructure to wall plate', 'Roof structure and covering', 'Drainage', 'First fix / pre-plaster', 'Completion'];

// ---------- templates ----------
export const GROUPS = ['Appointment', 'Party wall', 'Contract administration', 'Professional consultant'];

export const TEMPLATES = [
  // ===== Appointment =====
  {
    id: 'appointment', group: 'Appointment', title: 'Appointment contract',
    blurb: 'Agreement between the client and the practice for survey, planning, Building Regulations and construction drawings, with fees and terms.',
    fields: [
      { section: 'Client' },
      { k: 'clientName', label: 'Client name(s)', def: ctx => ctx.project.client?.name || '' },
      { k: 'clientAddress', label: 'Client address', type: 'textarea', def: ctx => ctx.project.client?.address || '' },
      { k: 'consumer', label: 'Client is a private individual (not a business)', type: 'checkbox', def: ctx => ['householder', 'loft'].includes(ctx.project.type) },
      { k: 'offPremises', label: 'Agreed away from our office or at a distance (adds the 14-day cancellation right)', type: 'checkbox', def: () => true },
      { section: 'Services and fees (£, leave blank if not included)' },
      { k: 'feeSurvey', label: 'Measured survey and existing drawings', type: 'number', def: () => '' },
      { k: 'feePlanning', label: 'Planning drawings and application', type: 'number', def: () => '' },
      { k: 'feeBR', label: 'Building Regulations drawings and application', type: 'number', def: () => '' },
      { k: 'feeConstruction', label: 'Construction drawings and specification', type: 'number', def: () => '' },
      { k: 'feePartyWall', label: 'Party wall notices', type: 'number', def: () => '' },
      { k: 'feeCA', label: 'Tendering and contract administration', type: 'number', def: () => '' },
      { k: 'feePCC', label: "Site inspections and professional consultant's certificate", type: 'number', def: () => '' },
      { k: 'otherServices', label: 'Other services (one per line: description | fee)', type: 'textarea', def: () => '' },
      { k: 'hourly', label: 'Hourly rate for extra work (£)', type: 'number', def: ctx => ctx.settings?.hourlyRate || 50 },
      { k: 'vat', label: 'VAT', type: 'select', options: ['VAT will be added at the standard rate', 'The practice is not VAT registered; no VAT is charged'], def: ctx => ctx.settings?.vatRegistered ? 'VAT will be added at the standard rate' : 'The practice is not VAT registered; no VAT is charged' },
      { section: 'Payment and liability' },
      { k: 'payDays', label: 'Days to pay each invoice', type: 'number', def: ctx => ctx.settings?.payDays || 14 },
      { k: 'interest', label: 'Late payment interest (% over Bank of England base rate)', type: 'number', def: () => 8 },
      { k: 'liabilityCap', label: 'Liability limit (£)', type: 'number', def: ctx => ctx.settings?.liabilityCap || 250000 },
      { k: 'piInsurer', label: 'Professional indemnity insurer', def: ctx => ctx.settings?.piInsurer || '' },
      { k: 'piCover', label: 'PI cover (£, each and every claim)', type: 'number', def: ctx => ctx.settings?.piCover || '' },
      { k: 'principalDesigner', label: 'We act as principal designer (CDM 2015 and Building Regulations) for this project', type: 'checkbox', def: () => false },
      { k: 'start', label: 'Services start on', type: 'date', def: () => today() },
      { k: 'notes', label: 'Anything else agreed', type: 'textarea', def: () => '' },
    ],
    summary: v => `${v.clientName}`,
    render(v, ctx) {
      const s = ctx.settings || {};
      const p = ctx.project;
      const svc = [
        ['feeSurvey', 'Measured survey and existing drawings', 'Visit the property, take measurements and photographs, and prepare existing floor plans, elevations and sections at suitable scales.'],
        ['feePlanning', 'Planning drawings and application', 'Develop the design brief into proposals, prepare proposed plans and elevations, a location and block plan, and the statements the council needs; submit the application and deal with the planning officer until a decision is issued.'],
        ['feeBR', 'Building Regulations drawings and application', 'Prepare drawings and notes showing how the work meets the Building Regulations, co-ordinate the structural engineer\'s information, and submit a full plans application to building control.'],
        ['feeConstruction', 'Construction drawings and specification', 'Prepare the further details and specification a builder needs to price and build the work.'],
        ['feePartyWall', 'Party wall notices', 'Identify the adjoining owners, prepare and serve notices under the Party Wall etc. Act 1996 and record the replies. Acting as a party wall surveyor is not included unless listed.'],
        ['feeCA', 'Tendering and contract administration', 'Obtain prices from builders, prepare the building contract, inspect the work at intervals, and issue instructions and certificates under the contract.'],
        ['feePCC', "Site inspections and professional consultant's certificate", "Inspect the work at the key stages and, if the work has been carried out satisfactorily, sign a professional consultant's certificate for the lender."],
      ].filter(([k]) => v[k] !== '' && v[k] != null);
      const others = String(v.otherServices || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(l => l[0]);
      const total = svc.reduce((t, [k]) => t + num(v[k]), 0) + others.reduce((t, l) => t + num(l[1]), 0);
      let n = 0;
      const c = (title, body) => `<h3>${++n}. ${esc(title)}</h3>${body}`;
      return `${letterhead(ctx)}<h1>Appointment contract</h1><p class="sub">Agreement for architectural services</p>
${kv([['Client', v.clientName], ['Client address', v.clientAddress], ['Practice', s.practice || ''], ['Practice address', s.address || ''], ['Project', `${p.number} ${p.name}`], ['Property', p.siteAddress], ['Services start', d(v.start)]])}
${c('The services', `<p>We will provide the following services for the project described above:</p><ol class="svc">${svc.map(([, t, desc]) => `<li><b>${esc(t)}</b>: ${esc(desc)}</li>`).join('')}${others.map(l => `<li><b>${esc(l[0])}</b></li>`).join('')}</ol>`)}
${c('What is not included', `<p>Unless listed above, the services do not include: structural, drainage, mechanical or electrical engineering design; specialist surveys (for example topographical, drainage, tree, bat or asbestos surveys); acting as a party wall surveyor; work after a refusal or an appeal; changes to the design after you have approved a stage; or site supervision. We can arrange or carry out any of these for an extra fee agreed with you first.</p><p>Council planning fees, Building Regulations charges, party wall surveyors' fees, utility company charges and other third-party costs are paid by you directly.</p>`)}
${c('Fees', `<table class="fees">${svc.map(([k, t]) => `<tr><td>${esc(t)}</td><td class="r">${gbp(v[k])}</td></tr>`).join('')}${others.map(l => `<tr><td>${esc(l[0])}</td><td class="r">${l[1] ? gbp(l[1]) : 'by agreement'}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="r">${gbp(total)}</td></tr></table>
<p>${esc(v.vat)}. Extra work you ask for, or work needed because of changes outside our control, is charged at ${gbp(v.hourly)} an hour, and we will tell you before starting it. Printing, copying and travel within 25 miles are included.</p>`)}
${c('Payment', `<p>We will invoice at the end of each stage of the services (or monthly if a stage lasts longer than a month). Each invoice is due on the date it is issued, and the final date for payment is ${esc(v.payDays)} days after that. If you intend to pay less than an invoice, you must tell us in writing, before the final date for payment, how much you will pay and why. We may charge interest on late payments at ${esc(v.interest)}% a year above the Bank of England base rate, and we may suspend the services after giving you 7 days' written notice if an invoice remains unpaid.</p>`)}
${c('Your responsibilities', `<p>You agree to: give us the information we reasonably need, including deeds, boundaries and any restrictions you know about; make decisions and approvals in good time; give us access to the property; appoint other consultants and builders that the project needs; and pay statutory fees.</p>
<p>As the client under the Construction (Design and Management) Regulations 2015 and Part 2A of the Building Regulations 2010, you are responsible for making suitable arrangements for the project to be managed safely and in line with the Building Regulations. ${v.consumer ? 'As a domestic client, most of these duties pass by law to the builder or the designer in control of the project.' : 'Where more than one contractor will work on the project, you must appoint a principal designer and a principal contractor in writing.'} ${v.principalDesigner ? 'We will act as principal designer for the design work.' : 'We are not appointed as principal designer unless this is agreed in writing.'}</p>`)}
${c('Our responsibilities', `<p>We will carry out the services with the reasonable skill, care and diligence expected of a competent architectural designer, keep you informed of progress, and design to comply with the planning and Building Regulations requirements in force when the work is done. We cannot guarantee that the council or building control will approve an application, or how long they will take.</p>`)}
${c('Copyright', `<p>We keep the copyright in the drawings and documents we produce. Once our fees are paid, you have a licence to use them to build the project at the property above. They may not be used for any other site or purpose without our written agreement.</p>`)}
${c('Liability and insurance', `<p>Our total liability to you for any loss arising from this appointment is limited to ${gbp(v.liabilityCap)}, and to the share of any loss that is fairly ours when others are also responsible. Nothing limits liability for death or personal injury caused by negligence, or for fraud. No claim may be brought more than six years after the services are completed.</p>
<p>We hold professional indemnity insurance${v.piInsurer ? ` with ${esc(v.piInsurer)}` : ''}${v.piCover ? ` of ${gbp(v.piCover)} for each and every claim` : ''}, and will keep it in place for six years after the services are completed while it is available at reasonable rates.</p>`)}
${c('Ending the appointment', `<p>Either of us may end this appointment by giving the other reasonable written notice (at least 7 days), stating the reason. You will pay for the services provided up to the date it ends, and any costs we have already committed to on your behalf.</p>`)}
${c('Disputes', `<p>If a disagreement arises, we will first try to settle it by talking. Either of us may refer a dispute to adjudication at any time, using the Scheme for Construction Contracts, or to the courts of England and Wales.</p>`)}
${v.consumer && v.offPremises ? c('Your right to cancel', `<p>You have the right to cancel this contract within 14 days of the day you sign it, without giving any reason. To cancel, tell us clearly in writing (a letter or email is fine; you may use the form below). If you ask us to start work during those 14 days and then cancel, you will pay for the services provided up to the time you tell us you are cancelling.</p>
<p>☐ I ask you to start the services within the 14-day cancellation period. Initials: ______</p>
<div class="box"><b>Cancellation form</b><br>To: ${esc(s.practice || '')}${s.address ? ', ' + esc(s.address.replace(/\n/g, ', ')) : ''}${s.email ? ', ' + esc(s.email) : ''}<br>I/We hereby give notice that I/we cancel my/our contract for architectural services at ${esc(p.siteAddress)}, agreed on ____________.<br>Name(s): ______________________ Address: ______________________<br>Signed: ______________________ Date: ____________</div>`) : ''}
${c('Your information', `<p>We use your personal information only to provide the services and keep records as the law requires, and share it only with councils, consultants, builders and others involved in the project.</p>`)}
${v.notes ? c('Also agreed', `<p>${br(v.notes)}</p>`) : ''}
${c('Agreement', `<p>This document is the whole agreement between us for these services. Any change must be agreed in writing.</p>`)}
<div class="two">${signature('For the client', v.clientName)}${signature('For the practice', s.signatory || s.practice || '')}</div>`;
    },
  },

  // ===== Party wall =====
  ...['s1', 's3', 's6'].map(t => ({
    id: 'pw_' + t, group: 'Party wall',
    title: { s1: 'Line of junction notice (section 1)', s3: 'Party structure notice (section 3)', s6: 'Notice of adjacent excavation (section 6)' }[t],
    blurb: { s1: 'New wall on or astride the boundary. One month\'s notice.', s3: 'Work to a party wall, floor or structure under section 2. Two months\' notice.', s6: 'Excavating within 3 m (or 6 m) of a neighbour\'s building. One month\'s notice.' }[t],
    fields: [
      { k: 'owner', label: 'Adjoining owner', type: 'owner' },
      { k: 'ownerName', label: 'or adjoining owner name typed in', def: () => '' },
      { k: 'ownerAddress', label: 'Adjoining property / address for service', type: 'textarea', def: () => '' },
      { k: 'buildingOwner', label: 'Building owner', def: ctx => ctx.project.client?.name || '' },
      { k: 'boAddress', label: 'Building owner address', type: 'textarea', def: ctx => ctx.project.client?.address || '' },
      t === 's1' ? { k: 'wallType', label: 'The wall will be', type: 'select', options: ['a party wall (astride the line of junction)', 'a party fence wall (astride the line of junction)', 'built wholly on the building owner\'s land'], def: () => 'a party wall (astride the line of junction)' } : null,
      { k: 'works', label: 'Description of the proposed works', type: 'textarea', def: ctx => ctx.project.description || '' },
      t === 's6' ? { k: 'distance', label: 'Excavation', type: 'select', options: ['within 3 metres of your building or structure and deeper than its foundations (section 6(1))', 'within 6 metres of your building or structure, cutting a line drawn down at 45° from the bottom of its foundations (section 6(2))'], def: () => 'within 3 metres of your building or structure and deeper than its foundations (section 6(1))' } : null,
      t === 's6' ? { k: 'underpin', label: 'We propose to underpin or otherwise safeguard your foundations', type: 'checkbox', def: () => false } : null,
      t === 's3' ? { k: 'clauses', label: 'Section 2(2) work (e.g. 2(2)(a) raise, 2(2)(f) cut into for a beam)', def: () => '' } : null,
      t === 's3' ? { k: 'special', label: 'The work includes special foundations', type: 'checkbox', def: () => false } : null,
      t !== 's1' ? { k: 'drawings', label: 'Drawings enclosed', def: () => '' } : null,
      { k: 'served', label: 'Date of notice', type: 'date', def: () => today() },
      { k: 'start', label: 'Intended start date', type: 'date', def: v => '' },
      { k: 'surveyor', label: "Building owner's surveyor (if a dispute arises)", def: ctx => ctx.settings?.pwSurveyor || '' },
    ].filter(Boolean),
    summary: (v, ctx) => owner(ctx, v.owner).name || v.ownerName,
    render(v, ctx) {
      const o = owner(ctx, v.owner);
      const name = o.name || v.ownerName, addr = v.ownerAddress || o.address || o.property;
      const months = t === 's3' ? 2 : 1;
      const earliest = v.served ? addMonths(v.served, months) : '';
      return `${letterhead(ctx)}<h1>Party Wall etc. Act 1996</h1><h2>${esc(this.title)}</h2>
${kv([['To (adjoining owner)', name], ['Of', addr], ['From (building owner)', v.buildingOwner], ['Of', v.boAddress], ['Building owner\'s property', ctx.project.siteAddress]])}
<p>I/We, the building owner, give you notice under section ${t.slice(1)} of the Party Wall etc. Act 1996 that ${t === 's1' ? `I/we intend to build a new wall on the line of junction between our properties, to be ${esc(v.wallType)}.` : t === 's3' ? `I/we intend to carry out the following work to the party wall/structure between our properties${v.clauses ? `, under section ${esc(v.clauses)} of the Act` : ''}.` : `I/we intend to excavate, or excavate for and build, ${esc(v.distance)}.`}</p>
<div class="box"><b>Proposed works</b><br>${br(v.works)}</div>
${t === 's6' ? `<p>Plans and sections showing the site and depth of the excavation and the site of any proposed building are enclosed${v.drawings ? `: ${esc(v.drawings)}` : ''}. I/We ${v.underpin ? 'propose' : 'do not propose'} to underpin or otherwise strengthen or safeguard the foundations of your building or structure.</p>` : ''}
${t === 's3' ? `<p>${v.special ? 'The work includes special foundations; plans, sections and details are enclosed.' : 'The work does not include special foundations.'}${v.drawings ? ` Drawings enclosed: ${esc(v.drawings)}.` : ''}</p>` : ''}
<p>The work is intended to start on ${d(v.start)}, which is not before ${d(earliest)}, unless you agree in writing to an earlier start.</p>
${t === 's1' ? '<p>Please reply within 14 days. If you do not consent within 14 days, the wall will be built wholly on my/our land.</p>' : `<p>Please reply within 14 days of the date of service, using the enclosed acknowledgement. If you do not reply within 14 days, a dispute is treated as having arisen and surveyors will need to be appointed under section 10 of the Act.${v.surveyor ? ` If a dispute arises, the surveyor I/we would appoint, or suggest you agree to as the agreed surveyor, is ${esc(v.surveyor)}.` : ''}</p>`}
${t !== 's1' ? '<p>This notice ceases to have effect if the work has not begun within 12 months of the day it was served, or is not then prosecuted with due diligence.</p>' : ''}
<p>Date of notice: ${d(v.served)}</p>
${signature('Building owner', v.buildingOwner, `or ${(ctx.settings || {}).practice || 'agent'} on behalf of the building owner`)}`;
    },
  })),
  {
    id: 'pw_ack', group: 'Party wall', title: 'Acknowledgement and reply to a notice',
    blurb: 'For the adjoining owner to consent, or dissent and name a surveyor.',
    fields: [
      { k: 'owner', label: 'Adjoining owner', type: 'owner' }, { k: 'ownerName', label: 'or name typed in', def: () => '' },
      { k: 'noticeType', label: 'Notice', type: 'select', options: ['section 1 (line of junction)', 'section 3 (party structure)', 'section 6 (adjacent excavation)'], def: () => 'section 3 (party structure)' },
      { k: 'noticeDate', label: 'Date of the notice', type: 'date', def: () => today() },
      { k: 'buildingOwner', label: 'Building owner', def: ctx => ctx.project.client?.name || '' },
      { k: 'agreed', label: 'Proposed agreed surveyor', def: ctx => ctx.settings?.pwSurveyor || '' },
    ],
    summary: (v, ctx) => owner(ctx, v.owner).name || v.ownerName,
    render(v, ctx) {
      const o = owner(ctx, v.owner);
      return `${letterhead(ctx)}<h1>Acknowledgement of notice</h1><p class="sub">Party Wall etc. Act 1996</p>
${kv([['Building owner', v.buildingOwner], ['Property', ctx.project.siteAddress], ['Adjoining owner', o.name || v.ownerName], ['Adjoining property', o.property || o.address || '']])}
<p>I/We acknowledge receipt of the notice under ${esc(v.noticeType)} dated ${d(v.noticeDate)} and (tick one):</p>
${v.noticeType.startsWith('section 1') ? '<p>☐ consent to the wall being built on the line of junction<br>☐ do not consent</p>'
    : `<p>☐ <b>consent</b> to the proposed works (a schedule of condition may still be agreed)<br><br>☐ <b>dissent</b>, and agree to the appointment of ${blank(v.agreed, 30)} as the agreed surveyor<br><br>☐ <b>dissent</b>, and appoint my/our own surveyor:<br>Name: ______________________ Address: ______________________</p>`}
${signature('Adjoining owner', o.name || v.ownerName)}
<p class="small">Please return this form within 14 days of receiving the notice. Each adjoining owner should sign.</p>`;
    },
  },
  {
    id: 'pw_consent', group: 'Party wall', title: 'Letter of consent with schedule of condition',
    blurb: 'Adjoining owner consents on condition that a schedule of condition is taken first.',
    fields: [
      { k: 'owner', label: 'Adjoining owner', type: 'owner' }, { k: 'ownerName', label: 'or name typed in', def: () => '' },
      { k: 'noticeDate', label: 'Date of the notice', type: 'date', def: () => today() },
      { k: 'buildingOwner', label: 'Building owner', def: ctx => ctx.project.client?.name || '' },
      { k: 'conditions', label: 'Conditions', type: 'textarea', def: () => 'A schedule of condition of my/our property is prepared before the work starts, and a copy given to me/us.\nAny damage caused by the work is made good at the building owner\'s cost.\nI/We are given reasonable notice before any access to my/our property is needed.' },
    ],
    summary: (v, ctx) => owner(ctx, v.owner).name || v.ownerName,
    render(v, ctx) {
      const o = owner(ctx, v.owner);
      return `<p>${esc(o.name || v.ownerName)}<br>${br(o.property || o.address || '')}</p><p>Date: ____________</p><p>To: ${esc(v.buildingOwner)}<br>${esc(ctx.project.siteAddress)}</p>
<h2>Party Wall etc. Act 1996: consent to works</h2>
<p>I/We have received your notice dated ${d(v.noticeDate)} and consent to the works described in it, on the following conditions:</p>
<ol>${String(v.conditions).split('\n').filter(Boolean).map(l => `<li>${esc(l)}</li>`).join('')}</ol>
<p>Consenting does not take away my/our right to have any damage made good under section 7 of the Act.</p>
${signature('Adjoining owner', o.name || v.ownerName)}`;
    },
  },
  {
    id: 'pw_s4', group: 'Party wall', title: 'Counter notice (section 4)',
    blurb: 'Adjoining owner asks for extra work (chimney copings, deeper foundations). Within one month of a section 3 notice.',
    fields: [
      { k: 'owner', label: 'Adjoining owner giving the counter notice', type: 'owner' }, { k: 'ownerName', label: 'or name typed in', def: () => '' },
      { k: 'buildingOwner', label: 'To building owner', def: ctx => ctx.project.client?.name || '' },
      { k: 'noticeDate', label: 'Date of the party structure notice', type: 'date', def: () => today() },
      { k: 'requirements', label: 'Works required (with plans, sections and particulars)', type: 'textarea', def: () => '' },
      { k: 'date', label: 'Date of counter notice', type: 'date', def: () => today() },
    ],
    summary: (v, ctx) => owner(ctx, v.owner).name || v.ownerName,
    render(v, ctx) {
      const o = owner(ctx, v.owner);
      return `<h1>Party Wall etc. Act 1996</h1><h2>Counter notice (section 4)</h2>
${kv([['To (building owner)', v.buildingOwner], ['Building owner\'s property', ctx.project.siteAddress], ['From (adjoining owner)', o.name || v.ownerName], ['Adjoining property', o.property || o.address || '']])}
<p>In response to your party structure notice dated ${d(v.noticeDate)}, I/we require the following additional works to be carried out under section 4 of the Act:</p>
<div class="box">${br(v.requirements)}</div>
<p>This counter notice is served within one month of the service of the party structure notice. Plans, sections and particulars of the work required are enclosed.</p>
<p>Date: ${d(v.date)}</p>${signature('Adjoining owner', o.name || v.ownerName)}`;
    },
  },
  {
    id: 'pw_s10', group: 'Party wall', title: 'Request to appoint a surveyor (section 10(4))',
    blurb: 'After a deemed dispute: asks the adjoining owner to appoint a surveyor within 10 days.',
    fields: [
      { k: 'owner', label: 'Adjoining owner', type: 'owner' }, { k: 'ownerName', label: 'or name typed in', def: () => '' },
      { k: 'noticeDate', label: 'Date of the original notice', type: 'date', def: () => today() },
      { k: 'buildingOwner', label: 'Building owner', def: ctx => ctx.project.client?.name || '' },
      { k: 'surveyor', label: "Building owner's surveyor", def: ctx => ctx.settings?.pwSurveyor || '' },
      { k: 'date', label: 'Date of this request', type: 'date', def: () => today() },
    ],
    summary: (v, ctx) => owner(ctx, v.owner).name || v.ownerName,
    render(v, ctx) {
      const o = owner(ctx, v.owner);
      return `${letterhead(ctx)}<p>To: ${esc(o.name || v.ownerName)}<br>${br(o.property || o.address || '')}</p><p>Date: ${d(v.date)}</p>
<h2>Party Wall etc. Act 1996: request to appoint a surveyor under section 10(4)</h2>
<p>Notice was served on you on behalf of ${esc(v.buildingOwner)} on ${d(v.noticeDate)} about work at ${esc(ctx.project.siteAddress)}. As you have not consented, a dispute is treated as having arisen.</p>
<p>The building owner has appointed ${blank(v.surveyor, 30)} as their surveyor. Under section 10(4) of the Act, we now ask you to appoint a surveyor within 10 days of receiving this request. You may agree to the building owner's surveyor acting as the agreed surveyor, or appoint your own.</p>
<p>If you do not appoint a surveyor within 10 days, the building owner may appoint a surveyor on your behalf.</p>
${signature('For the building owner', (ctx.settings || {}).practice || '')}`;
    },
  },
  {
    id: 'pw_appoint', group: 'Party wall', title: 'Appointment of a surveyor (section 10)',
    blurb: 'Written appointment of a party wall surveyor by the building owner or adjoining owner.',
    fields: [
      { k: 'by', label: 'Appointed by', type: 'select', options: ['Building owner', 'Adjoining owner'], def: () => 'Building owner' },
      { k: 'appointer', label: 'Name of the owner making the appointment', def: ctx => ctx.project.client?.name || '' },
      { k: 'surveyor', label: 'Surveyor appointed', def: ctx => ctx.settings?.pwSurveyor || '' },
      { k: 'role', label: 'As', type: 'select', options: ['the agreed surveyor', 'my/our surveyor'], def: () => 'my/our surveyor' },
      { k: 'other', label: 'Other owner (adjoining or building owner)', def: ctx => (ctx.owners || [])[0]?.name || '' },
      { k: 'date', label: 'Date', type: 'date', def: () => today() },
    ],
    summary: v => `${v.surveyor} for ${v.appointer}`,
    render(v, ctx) {
      return `<h1>Party Wall etc. Act 1996</h1><h2>Appointment of a surveyor under section 10</h2>
<p>I/We, ${esc(v.appointer)}, the ${esc(v.by.toLowerCase())}, appoint <b>${esc(v.surveyor)}</b> as ${esc(v.role)} under section 10 of the Party Wall etc. Act 1996, to settle any dispute arising under the Act in connection with the work at ${esc(ctx.project.siteAddress)}${v.other ? `, which affects ${esc(v.other)}` : ''}.</p>
<p>I/We authorise the surveyor to act for me/us in all matters arising under the Act in connection with that work, including making an award, and to receive documents on my/our behalf.</p>
<p>Date: ${d(v.date)}</p>${signature(v.by, v.appointer)}`;
    },
  },
  {
    id: 'pw_s8', group: 'Party wall', title: 'Notice of entry (section 8)',
    blurb: "14 days' notice to enter the adjoining owner's land to carry out work under the Act.",
    fields: [
      { k: 'owner', label: 'Adjoining owner / occupier', type: 'owner' }, { k: 'ownerName', label: 'or name typed in', def: () => '' },
      { k: 'buildingOwner', label: 'Building owner', def: ctx => ctx.project.client?.name || '' },
      { k: 'purpose', label: 'Purpose of entry', type: 'textarea', def: () => 'To carry out the works described in the notice served under the Party Wall etc. Act 1996.' },
      { k: 'entryDate', label: 'Date of entry', type: 'date', def: () => addDays(today(), 15) },
      { k: 'date', label: 'Date of this notice', type: 'date', def: () => today() },
    ],
    summary: (v, ctx) => owner(ctx, v.owner).name || v.ownerName,
    render(v, ctx) {
      const o = owner(ctx, v.owner);
      return `<h1>Party Wall etc. Act 1996</h1><h2>Notice of entry (section 8)</h2>
${kv([['To', o.name || v.ownerName], ['Property', o.property || o.address || ''], ['From (building owner)', v.buildingOwner], ['Building owner\'s property', ctx.project.siteAddress]])}
<p>Under section 8 of the Act, the building owner, with their workmen, surveyors and others needed, intends to enter your land and premises on ${d(v.entryDate)} for the following purpose:</p><div class="box">${br(v.purpose)}</div>
<p>This notice is given at least 14 days before the intended entry (except in an emergency, when such notice as is practicable is enough).</p><p>Date: ${d(v.date)}</p>
${signature('For the building owner', v.buildingOwner)}`;
    },
  },
  {
    id: 'pw_schedule', group: 'Party wall', title: 'Schedule of condition',
    blurb: "Record of the adjoining property's condition before work starts.",
    fields: [
      { k: 'owner', label: 'Adjoining owner', type: 'owner' }, { k: 'ownerName', label: 'or name typed in', def: () => '' },
      { k: 'date', label: 'Date of inspection', type: 'date', def: () => today() },
      { k: 'by', label: 'Inspected by', def: ctx => ctx.settings?.signatory || '' },
      { k: 'present', label: 'Also present', def: () => '' },
      { k: 'weather', label: 'Weather', def: () => '' },
      { k: 'items', label: 'Observations (one per line: location | observation | photo ref)', type: 'textarea', def: () => 'Front elevation | Brickwork and pointing in fair condition, no visible cracking | P01\nParty wall, rear bedroom | Hairline crack above door head, approx. 300 mm | P02' },
    ],
    summary: (v, ctx) => `${owner(ctx, v.owner).name || v.ownerName}, ${v.date ? niceDay(v.date) : ''}`,
    render(v, ctx) {
      const o = owner(ctx, v.owner);
      const rows = String(v.items).split('\n').map(l => l.split('|').map(x => x.trim())).filter(l => l[0]);
      return `${letterhead(ctx)}<h1>Schedule of condition</h1>
${kv([['Adjoining property', o.property || o.address || ''], ['Owner', o.name || v.ownerName], ['Related works', ctx.project.siteAddress], ['Date of inspection', d(v.date)], ['Inspected by', v.by], ['Also present', v.present], ['Weather', v.weather]])}
<table class="grid"><tr><th>#</th><th>Location</th><th>Observation</th><th>Photo</th></tr>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r[0])}</td><td>${esc(r[1] || '')}</td><td>${esc(r[2] || '')}</td></tr>`).join('')}</table>
<p>This schedule records the visible condition at the date of inspection. Furniture was not moved and concealed areas were not opened up.</p>
<div class="two">${signature('Inspected by', v.by)}${signature('Adjoining owner (agreed as accurate)', o.name || v.ownerName)}</div>`;
    },
  },

  ...['agreed', 'two'].map(kind => ({
    id: 'pw_award_' + kind, group: 'Party wall',
    title: kind === 'agreed' ? 'Party wall award (agreed surveyor)' : 'Party wall award (two surveyors)',
    blurb: kind === 'agreed' ? 'Award made by a single agreed surveyor under section 10.' : "Award made by the building owner's and adjoining owner's surveyors, with a third surveyor selected.",
    fields: [
      { section: 'Owners and notices' },
      { k: 'owner', label: 'Adjoining owner', type: 'owner' }, { k: 'ownerName', label: 'or adjoining owner name typed in', def: () => '' },
      { k: 'aoProperty', label: 'Adjoining owner\'s property', def: ctx => (ctx.owners || [])[0]?.property || '' },
      { k: 'buildingOwner', label: 'Building owner', def: ctx => ctx.project.client?.name || '' },
      { k: 'notices', label: 'Notices served (type and date)', def: ctx => (ctx.notices || []).map(n => `section ${n.type.slice(1)} notice dated ${n.sentDate ? niceDay(n.sentDate) : ''}`).join('; ') },
      { k: 'disputeBasis', label: 'Dispute arose because the adjoining owner', type: 'select', options: ['dissented from the notice', 'did not consent within 14 days, so a dispute is deemed to have arisen'], def: () => 'dissented from the notice' },
      { section: kind === 'agreed' ? 'Agreed surveyor' : 'Surveyors' },
      { k: 'surveyor1', label: kind === 'agreed' ? 'Agreed surveyor (name, qualifications, address)' : "Building owner's surveyor (name, qualifications, address)", type: 'textarea', def: ctx => ctx.settings?.pwSurveyor || '' },
      kind === 'two' ? { k: 'surveyor2', label: "Adjoining owner's surveyor (name, qualifications, address)", type: 'textarea', def: () => '' } : null,
      kind === 'two' ? { k: 'third', label: 'Third surveyor selected', def: () => '' } : null,
      { k: 'appointed', label: 'Dates of appointment', def: () => '' },
      { section: 'The works' },
      { k: 'works', label: 'Schedule 1: description of the works', type: 'textarea', def: ctx => ctx.project.description || '' },
      { k: 'drawings', label: 'Schedule 2: drawings annexed', type: 'textarea', def: ctx => (ctx.drawings || []).map(dw => `${dw.number} ${dw.title} rev ${dw.revs?.at(-1)?.rev || ''}`).join('\n') },
      { k: 'scheduleDate', label: 'Schedule 3: schedule of condition dated', type: 'date', def: ctx => ctx.lastSchedule || '' },
      { k: 'hours', label: 'Working hours for noisy work', def: () => '8am to 6pm Monday to Friday and 8am to 1pm on Saturdays; no noisy work on Sundays or bank holidays' },
      { k: 'special', label: 'Special conditions (one per line)', type: 'textarea', def: () => '' },
      { section: 'Fees and date' },
      { k: 'fee1', label: kind === 'agreed' ? "Agreed surveyor's fee for this award (£)" : "Building owner's surveyor's fee (£)", type: 'number', def: () => '' },
      kind === 'two' ? { k: 'fee2', label: "Adjoining owner's surveyor's fee (£)", type: 'number', def: () => '' } : null,
      { k: 'date', label: 'Date of award', type: 'date', def: () => today() },
    ].filter(Boolean),
    summary: (v, ctx) => owner(ctx, v.owner).name || v.ownerName,
    render(v, ctx) {
      const o = owner(ctx, v.owner);
      const ao = o.name || v.ownerName, aoProp = o.property || v.aoProperty;
      const two = kind === 'two';
      const sv = two ? 'the surveyors' : 'the agreed surveyor';
      const sp = String(v.special || '').split('\n').filter(Boolean);
      let n = 0;
      const c = t => `<li>${t}</li>`;
      return `<h1>Party Wall etc. Act 1996</h1><h2>Award</h2>
${kv([['Building owner', v.buildingOwner], ["Building owner's property", ctx.project.siteAddress], ['Adjoining owner', ao], ["Adjoining owner's property", aoProp]])}
<h3>Whereas</h3><ol>
<li>The building owner served the following notice(s) on the adjoining owner under the Act: ${esc(v.notices || '__________')}.</li>
<li>The adjoining owner ${esc(v.disputeBasis)}, and a dispute has arisen within the meaning of the Act.</li>
<li>${two ? `The building owner appointed ${br(v.surveyor1)} and the adjoining owner appointed ${br(v.surveyor2)} as their surveyors under section 10(1)(b) of the Act, and the two surveyors have selected ${esc(v.third || '__________')} as the third surveyor.` : `The building owner and the adjoining owner concurred in the appointment of ${br(v.surveyor1)} as the agreed surveyor under section 10(1)(a) of the Act.`}${v.appointed ? ` (Appointed: ${esc(v.appointed)}.)` : ''}</li></ol>
<h3>Now ${two ? 'we, the two surveyors,' : 'I, the agreed surveyor,'} make this award and determine that:</h3><ol>
${c('The building owner may carry out the works described in Schedule 1 and shown on the drawings in Schedule 2, as set out in this award and in accordance with the Act, but not otherwise without further agreement or award.')}
${c(`The schedule of condition of the adjoining owner's property${v.scheduleDate ? ` dated ${d(v.scheduleDate)}` : ''}, annexed as Schedule 3, is accepted as a record of its condition before the works start.`)}
${c("The works shall be carried out in a proper and workmanlike manner, in accordance with the Building Regulations and other statutory requirements, and so as not to cause unnecessary inconvenience to the adjoining owner (section 7(1)).")}
${c(`Work which is noisy, or which causes vibration in the adjoining property, shall be done only between ${esc(v.hours)}.`)}
${c("The building owner shall make good all damage to the adjoining owner's property caused by the works, or, if the adjoining owner requires, pay compensation in place of making good (sections 7(2) and 11(8)).")}
${c("The building owner shall give the adjoining owner reasonable notice before any access to the adjoining property is needed, under section 8 of the Act.")}
${c(`${two ? 'The surveyors' : 'The agreed surveyor'} shall be given access to inspect the works at reasonable times on reasonable notice.`)}
${c('The building owner shall bear the whole cost of the works and of making good, and shall pay the costs of making this award: ' + (two ? `${v.fee1 ? gbp(v.fee1) : '£______'} to the building owner's surveyor and ${v.fee2 ? gbp(v.fee2) : '£______'} to the adjoining owner's surveyor` : `${v.fee1 ? gbp(v.fee1) : '£______'} to the agreed surveyor`) + ', plus VAT where applicable, and any reasonable further costs of inspecting the works.')}
${sp.map(x => c(esc(x))).join('')}
${c(`If the works are not begun within 12 months of the date of the relevant notice, the authority given by this award ends.`)}
${c(`${two ? 'The surveyors reserve' : 'The agreed surveyor reserves'} the right to make further awards on any matter in dispute under the Act in connection with the works.`)}
${c("Nothing in this award relieves the building owner of liability for negligence, or gives rights over the adjoining owner's property beyond those in the Act.")}</ol>
<p>Either party may appeal against this award to the county court within 14 days of the day on which it is served on them (section 10(17)).</p>
<p>Date of award: ${d(v.date)}</p>
<div class="two">${signature(two ? "Building owner's surveyor" : 'Agreed surveyor', '')}${two ? signature("Adjoining owner's surveyor", '') : signature('Witness', '')}</div>
<div class="pagebreak"></div><h3>Schedule 1: the works</h3><div class="box">${br(v.works)}</div>
<h3>Schedule 2: drawings</h3><div class="box">${br(v.drawings || 'See attached drawings')}</div>
<h3>Schedule 3: schedule of condition</h3><p>Schedule of condition${v.scheduleDate ? ` dated ${d(v.scheduleDate)}` : ''}, attached.</p>`;
    },
  })),

  // ===== Contract administration =====
  {
    id: 'interim', group: 'Contract administration', title: 'Interim certificate', numbered: true,
    blurb: 'Certifies the amount due to the contractor at each valuation, less retention and earlier certificates.',
    fields: [
      { section: 'Contract' }, ...CONTRACT_FIELDS,
      { section: 'This certificate' },
      { k: 'valuationDate', label: 'Valuation date', type: 'date', def: () => today() },
      { k: 'dueDate', label: 'Due date for payment', type: 'date', def: () => today() },
      { k: 'finalDate', label: 'Final date for payment', type: 'date', def: () => addDays(today(), 14), hint: 'Usually 14 days after the due date; check the contract.' },
      { k: 'grossValuation', label: 'Gross valuation of work done and materials on site (£)', type: 'number', def: () => '' },
      { k: 'retentionPct', label: 'Retention (%)', type: 'number', def: ctx => ctx.pcIssued ? 2.5 : 5, hint: 'Typically 5%, reducing to 2.5% after practical completion.' },
    ],
    compute(v, ctx, doc) {
      const prev = previousCertified(ctx, doc.number);
      const s = interimSums(v, prev);
      return { ...s, amountCertified: s.due };
    },
    summary: (v, ctx, doc) => `No. ${doc.number}: ${gbp(v.amountCertified)}`,
    render(v, ctx, doc) {
      const s = interimSums(v, previousCertified(ctx, doc.number));
      return `${letterhead(ctx)}<h1>Interim certificate No. ${esc(doc.number)}</h1>
${projectBlock(ctx, contractRows(ctx, v))}
${kv([['Valuation date', d(v.valuationDate)], ['Due date', d(v.dueDate)], ['Final date for payment', d(v.finalDate)]])}
<table class="fees"><tr><td>Gross valuation</td><td class="r">${gbp(s.gross)}</td></tr><tr><td>Less retention at ${esc(v.retentionPct)}%</td><td class="r">−${gbp(s.retention)}</td></tr>
<tr><td>Net valuation</td><td class="r">${gbp(s.net)}</td></tr><tr><td>Less total of previous certificates</td><td class="r">−${gbp(s.previous)}</td></tr>
<tr class="tot"><td>Amount now due to the contractor (excl. VAT)</td><td class="r">${gbp(s.due)}</td></tr></table>
<p>I certify that, under the above contract, the amount stated is due from the employer to the contractor. This certificate states the sum considered due and the basis on which it is calculated, and is issued as the payment notice required by the contract. VAT, where applicable, is added to this amount.</p>
${signature('Architect / contract administrator', (ctx.settings || {}).signatory || '', (ctx.settings || {}).practice || '')}
<p class="small">Copies to: employer (original), contractor, file.</p>`;
    },
  },
  {
    id: 'pc', group: 'Contract administration', title: 'Practical completion certificate',
    blurb: 'Records the date the works reached practical completion and starts the rectification period.',
    fields: [
      { section: 'Contract' }, ...CONTRACT_FIELDS,
      { section: 'Practical completion' },
      { k: 'pcDate', label: 'Practical completion achieved on', type: 'date', def: () => today() },
      { k: 'rectMonths', label: 'Rectification (defects) period, months', type: 'number', def: () => 3, hint: 'Check the contract particulars; 3, 6 or 12 months are common.' },
      { k: 'outstanding', label: 'Minor items outstanding (optional)', type: 'textarea', def: () => '' },
    ],
    compute: v => ({ rectEnd: v.pcDate ? addMonths(v.pcDate, num(v.rectMonths)) : '' }),
    summary: v => `Practical completion ${v.pcDate ? niceDay(v.pcDate) : ''}`,
    render(v, ctx) {
      const end = v.pcDate ? addMonths(v.pcDate, num(v.rectMonths)) : '';
      return `${letterhead(ctx)}<h1>Certificate of practical completion</h1>${projectBlock(ctx, contractRows(ctx, v))}
<p>I certify that, under the above contract, practical completion of the works was achieved on <b>${d(v.pcDate)}</b>.</p>
<p>The rectification period of ${esc(v.rectMonths)} months runs from that date and ends on <b>${d(end)}</b>. Defects that appear during that period are to be put right by the contractor at their own cost.</p>
<p>Under most building contracts, from this date: the employer takes over responsibility for insuring the works; half of the retention becomes due for release with the next certificate; and the contractor's liability for liquidated damages ends.</p>
${v.outstanding ? `<p>Minor items still to be completed (these do not prevent practical completion):</p><div class="box">${br(v.outstanding)}</div>` : ''}
<p>The employer should now receive the health and safety file, building control completion certificate, electrical and gas certificates, and operating manuals and guarantees.</p>
${signature('Architect / contract administrator', (ctx.settings || {}).signatory || '', (ctx.settings || {}).practice || '')}`;
    },
  },
  {
    id: 'mgd', group: 'Contract administration', title: 'Certificate of making good defects',
    blurb: 'Confirms defects in the rectification period have been put right; releases the rest of the retention.',
    fields: [
      { section: 'Contract' }, ...CONTRACT_FIELDS,
      { k: 'pcDate', label: 'Date of practical completion', type: 'date', def: ctx => ctx.pc?.pcDate || '' },
      { k: 'rectEnd', label: 'End of rectification period', type: 'date', def: ctx => ctx.pc?.rectEnd || '' },
      { k: 'defectsList', label: 'Schedule of defects issued on', type: 'date', def: ctx => ctx.project.defectsListIssued || '' },
      { k: 'madeGood', label: 'Defects made good on', type: 'date', def: () => today() },
    ],
    summary: v => `Made good ${v.madeGood ? niceDay(v.madeGood) : ''}`,
    render(v, ctx) {
      return `${letterhead(ctx)}<h1>Certificate of making good</h1>${projectBlock(ctx, contractRows(ctx, v))}
${kv([['Practical completion', d(v.pcDate)], ['Rectification period ended', d(v.rectEnd)], ['Schedule of defects issued', d(v.defectsList)]])}
<p>I certify that the defects, shrinkages and other faults notified to the contractor under the above contract have been made good, and that this was completed on <b>${d(v.madeGood)}</b>.</p>
<p>The remaining retention becomes due for release with the next certificate.</p>
${signature('Architect / contract administrator', (ctx.settings || {}).signatory || '', (ctx.settings || {}).practice || '')}`;
    },
  },
  {
    id: 'final', group: 'Contract administration', title: 'Final certificate',
    blurb: 'States the final contract sum and the balance due to or from the contractor.',
    fields: [
      { section: 'Contract' }, ...CONTRACT_FIELDS,
      { section: 'Final account' },
      { k: 'finalSum', label: 'Final adjusted contract sum (£, excl. VAT)', type: 'number', def: ctx => ctx.lastContract?.contractSum || '' },
      { k: 'previous', label: 'Total of all earlier certificates (£)', type: 'number', def: ctx => (ctx.docs || []).filter(x => x.templateId === 'interim' && x.status === 'issued').reduce((s, x) => s + num(x.values?.amountCertified), 0) },
      { k: 'issued', label: 'Date issued', type: 'date', def: () => today() },
      { k: 'finalDate', label: 'Final date for payment', type: 'date', def: () => addDays(today(), 28), hint: 'Check the contract for the payment period after the final certificate.' },
      { k: 'notes', label: 'Adjustments included (variations, provisional sums)', type: 'textarea', def: () => '' },
    ],
    compute: v => ({ balance: num(v.finalSum) - num(v.previous) }),
    summary: v => `Balance ${gbp(num(v.finalSum) - num(v.previous))}`,
    render(v, ctx) {
      const bal = num(v.finalSum) - num(v.previous);
      return `${letterhead(ctx)}<h1>Final certificate</h1>${projectBlock(ctx, contractRows(ctx, v))}
<table class="fees"><tr><td>Final adjusted contract sum</td><td class="r">${gbp(v.finalSum)}</td></tr><tr><td>Less total of earlier certificates</td><td class="r">−${gbp(v.previous)}</td></tr>
<tr class="tot"><td>Balance due ${bal >= 0 ? 'from the employer to the contractor' : 'from the contractor to the employer'}</td><td class="r">${gbp(Math.abs(bal))}</td></tr></table>
${v.notes ? `<p>The final sum includes:</p><div class="box">${br(v.notes)}</div>` : ''}
<p>I certify that, under the above contract, the final contract sum and the balance stated above are as shown. The final date for payment of the balance is ${d(v.finalDate)}. This certificate is the payment notice for the final payment. VAT, where applicable, is added.</p>
<p>Date of issue: ${d(v.issued)}</p>
${signature('Architect / contract administrator', (ctx.settings || {}).signatory || '', (ctx.settings || {}).practice || '')}`;
    },
  },

  // ===== Professional consultant =====
  {
    id: 'pcc', group: 'Professional consultant', title: "Professional consultant's certificate (record and draft)",
    blurb: "Stage inspections and certificate details for a lender. Most lenders need the UK Finance form itself: use this to record the visits and prepare the details.",
    fields: [
      { section: 'Property and purchaser' },
      { k: 'applicant', label: 'Name of applicant(s) / purchaser(s)', def: () => '' },
      { k: 'property', label: 'Full address of the property (unit / plot)', type: 'textarea', def: ctx => ctx.project.siteAddress },
      { k: 'developer', label: 'Builder / developer', def: ctx => ctx.project.client?.name || '' },
      { k: 'lender', label: 'Lender / conveyancer to return to', def: () => '' },
      { k: 'role', label: 'Our involvement', type: 'select', options: ['Designed and monitored the construction', 'Monitored the construction only', 'Designed and monitored the conversion', 'Monitored the conversion only'], def: () => 'Designed and monitored the construction' },
      { section: 'Stage inspections (date, or leave blank)' },
      ...PCC_STAGES.map((st, i) => ({ k: 'insp' + i, label: st, type: 'date', def: ctx => (ctx.visits || []).filter(x => x.stage === st).map(x => x.date).sort().pop() || '', hint: i === 0 ? 'Filled in from site visit reports.' : '' })),
      { k: 'bcRef', label: 'Building control completion certificate (ref / date)', def: () => '' },
      { section: 'Consultant' },
      { k: 'consultant', label: 'Name of professional consultant', def: ctx => ctx.settings?.signatory || '' },
      { k: 'quals', label: 'Qualifications', def: ctx => ctx.settings?.qualifications || '' },
      { k: 'body', label: 'Professional body and membership number', def: ctx => ctx.settings?.body || '', hint: 'Must be one of the bodies listed in the UK Finance Mortgage Lenders\' Handbook.' },
      { k: 'piInsurer', label: 'Professional indemnity insurer', def: ctx => ctx.settings?.piInsurer || '' },
      { k: 'piMin', label: 'Minimum PI cover kept in force for this certificate (£, any one claim)', type: 'number', def: ctx => ctx.settings?.piCover || '' },
      { k: 'date', label: 'Date of certificate', type: 'date', def: () => today() },
    ],
    compute: v => ({ liabilityEnds: v.date ? addMonths(v.date, 72) : '' }),
    summary: v => `${String(v.property).split('\n')[0]}`,
    render(v, ctx) {
      const stages = PCC_STAGES;
      return `${letterhead(ctx)}<h1>Professional consultant's certificate</h1><p class="sub">Record of inspections and certificate details</p>
${kv([['Applicant(s)', v.applicant], ['Property', v.property], ['Builder / developer', v.developer], ['Return to', v.lender], ['Involvement', v.role]])}
<h3>Stage inspections</h3><table class="grid"><tr><th>Stage</th><th>Inspected</th><th>Stage</th><th>Inspected</th></tr>${[0, 2, 4, 6].map(i => `<tr><td>${esc(stages[i])}</td><td>${d(v['insp' + i])}</td><td>${esc(stages[i + 1] || '')}</td><td>${stages[i + 1] ? d(v['insp' + (i + 1)]) : ''}</td></tr>`).join('')}</table>
<p>Building control completion certificate: ${blank(v.bcRef, 24)}</p>
<h3>Statements</h3><ol>
<li>I have visited the site at appropriate stages from the start of the work to check generally its progress and quality.</li>
<li>At practical completion, the property was generally constructed to a satisfactory standard and in general accordance with the approved drawings and specification, planning permission and Building Regulations approval.</li>
<li>I am aware this certificate is relied on by the first purchaser and their lender, and by later purchasers and their lenders.</li>
<li>I remain liable for six years from the date of this certificate (until ${d(v.date ? addMonths(v.date, 72) : '')}), to the first purchaser and their lender and, after each sale, to later purchasers and their lenders for the rest of that period.</li>
<li>I have appropriate experience in the design and/or monitoring of the construction or conversion of residential buildings.</li>
<li>I will keep professional indemnity insurance of at least ${v.piMin ? gbp(v.piMin) : '£__________'} for any one claim in force to cover my liability under this certificate.</li></ol>
<p>Consultant: <b>${blank(v.consultant)}</b> · Qualifications: ${blank(v.quals, 12)} · Professional body / no.: ${blank(v.body, 16)}<br>PI insurer: ${blank(v.piInsurer)} · Date of certificate: ${d(v.date)}</p>
${signature('Professional consultant', v.consultant)}
<p class="small">Lenders generally require the certificate on the UK Finance form for England and Wales. Transfer these details to that form and keep this record on file.</p>`;
    },
  },
];

export const templateById = id => TEMPLATES.find(t => t.id === id);

/** Default values for a new document of this template. */
export function defaults(t, ctx) {
  const v = {};
  for (const f of t.fields) if (f.k) v[f.k] = f.def ? f.def(ctx) : '';
  return v;
}

export const FORM_CSS = `.lh{float:right;text-align:right;font-size:9.5pt;line-height:1.35;margin:0 0 10pt 20pt}.sub{color:#555;margin-top:-4pt}
h3{font-size:11pt;margin:12pt 0 4pt}.kv{border-collapse:collapse;width:100%;margin:8pt 0}.kv th{width:32%;text-align:left;font-weight:normal;color:#555;border:0;border-bottom:1px solid #ddd;padding:2pt 6pt 2pt 0;vertical-align:top}
.kv td{border:0;border-bottom:1px solid #ddd;padding:2pt 0}.fees{width:100%;border-collapse:collapse;margin:8pt 0}.fees td{border:0;border-bottom:1px solid #ddd;padding:4pt 0}.fees .r{text-align:right;white-space:nowrap}
.fees .tot td{font-weight:bold;border-top:2px solid #111;border-bottom:0}.grid{width:100%;border-collapse:collapse}.grid td,.grid th{border:1px solid #999;padding:3pt 5pt;font-size:10pt;text-align:left}
.sign{margin-top:14pt}.two{display:flex;gap:24pt}.two>*{flex:1}.small{font-size:9pt;color:#555}.svc li{margin:3pt 0}`;
