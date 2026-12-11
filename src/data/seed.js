// Demo data for trying the app. Names and addresses are invented.
import { buildChecklist, buildTimeline, FOLDERS, MANAGER_FOLDERS, STAGES } from '../rules/checklist.js';
import { DEFAULT_WORKER_PERMS } from './permissions.js';
import { addDays, today } from '../rules/dates.js';

export async function seed(db, { hash, uid }) {
  const mk = async (username, name, role, password, rate) => {
    const salt = uid();
    const u = { id: uid(), username, name, role, rate, perms: role === 'manager' ? [] : DEFAULT_WORKER_PERMS, active: true, salt, pass: await hash(password, salt) };
    db.users.push(u);
    return u;
  };
  const mgr = await mk('manager', 'Alex Morgan', 'manager', 'manager', 45);
  const sam = await mk('sam', 'Sam Taylor', 'worker', 'worker', 22);
  const priya = await mk('priya', 'Priya Shah', 'worker', 'worker', 25);

  const t = today();
  const yr = t.slice(2, 4);
  const projects = [
    { name: 'Two storey side extension', type: 'householder', size: 'small', council: 'sandwell', status: 'Planning',
      client: { name: 'Mr and Mrs J Carter', address: '14 Elm Road\nOldbury\nB69 1AA', phone: '0121 000 0000', email: 'carter@example.com' },
      siteAddress: '14 Elm Road, Oldbury, B69 1AA', description: 'Two storey side extension and single storey rear extension to a semi-detached house. Steel beam to rear wall.',
      specifics: 'Neighbour at no. 12 shares the party wall.', members: [mgr.id, sam.id], start: addDays(t, -70), done: 14 },
    { name: 'Conversion to six flats', type: 'flats', size: 'medium', council: 'dudley', status: 'Scheme',
      client: { name: 'Brierley Homes Ltd', address: 'Unit 3, Canal Side\nDudley\nDY1 2AA', phone: '01384 000000', email: 'office@example.com' },
      siteAddress: 'Former Bank Chambers, 2 Market Place, Dudley, DY1 1AA', description: 'Change of use of upper floors and rear wing to six self-contained flats. Conservation area.',
      specifics: 'Viability assessment likely. Client wants NDSS-compliant units.', members: [mgr.id, priya.id], start: addDays(t, -30), done: 9 },
    { name: 'Loft conversion with rear dormer', type: 'loft', size: 'small', council: 'birmingham', status: 'Survey',
      client: { name: 'Ms R Ahmed', address: '7 Laurel Grove\nBirmingham\nB17 0AA', phone: '0121 111 1111', email: 'ahmed@example.com' },
      siteAddress: '7 Laurel Grove, Birmingham, B17 0AA', description: 'Loft conversion with rear dormer, Velux to front, new stair. Mid terrace.',
      specifics: '', members: [mgr.id, sam.id, priya.id], start: addDays(t, -6), done: 3 },
  ];
  let n = 1;
  for (const p of projects) {
    const id = uid();
    const checklist = buildChecklist(p).map((c, i) => i < p.done ? { ...c, done: true, doneBy: p.members[1], doneAt: addDays(p.start, i * 3) } : c);
    db.projects.push({
      id, number: `${yr}-${String(n++).padStart(3, '0')}`, name: p.name, type: p.type, size: p.size, council: p.council, status: p.status,
      client: p.client, siteAddress: p.siteAddress, description: p.description, specifics: p.specifics, members: p.members,
      startDate: p.start, checklist, timeline: buildTimeline(p, p.start), folders: FOLDERS, managerFolders: MANAGER_FOLDERS,
      brief: { requirements: p.description, budget: '', timescale: '', accommodation: '', style: '', constraints: p.specifics, mustHave: '', niceToHave: '' },
      createdAt: p.start + 'T09:00:00Z', createdBy: mgr.id,
    });
    db.activity.push({ id: uid(), projectId: id, userId: mgr.id, createdAt: p.start + 'T09:00:00Z', action: 'Created project', detail: p.name });
    // Some logged time for the reports.
    for (let d = 0; d < 6; d++) {
      for (const who of p.members) {
        const day = addDays(p.start, d * 4 + (who === mgr.id ? 1 : 0));
        if (day > t) continue;
        const hours = who === mgr.id ? 1.5 : 3 + (d % 3);
        db.timelogs.push({ id: uid(), projectId: id, userId: who, start: `${day}T09:00:00Z`, end: new Date(Date.parse(`${day}T09:00:00Z`) + hours * 3600e3).toISOString(), createdAt: `${day}T09:00:00Z`, stage: who === mgr.id ? (d < 2 ? 'Appointment' : 'Scheme') : STAGES[Math.min(1 + d, STAGES.indexOf(p.status) >= 0 ? STAGES.indexOf(p.status) : 5)] });
      }
    }
    db.entries.push({ id: uid(), projectId: id, section: 'accounts', restricted: true, userId: mgr.id, createdAt: p.start + 'T09:00:00Z',
      feeAgreed: p.size === 'medium' ? 6800 : p.type === 'loft' ? 1450 : 1950, basis: 'Fixed fee', invoices: [], expenses: [] });
  }
  const first = db.projects[0];
  const ent = (section, doc, days = -20) => db.entries.push({ id: uid(), projectId: first.id, section, userId: sam.id, createdAt: addDays(t, days) + 'T10:00:00Z', ...doc });
  ent('provider', { type: 'Contractor', company: 'Example Builders Ltd', contact: 'Site manager', phone: '0121 000 1111', status: 'Quote received', quote: 48500, quoteDate: addDays(t, -10), scope: 'Main contractor for the extension works.', files: [] });
  ent('provider', { type: 'Structural engineer', company: 'Example Structures', status: 'Appointed', quote: 650, quoteDate: addDays(t, -40), appointedDate: addDays(t, -35), scope: 'Beam and foundation calculations.', insurance: 'PI £1m', insuranceExpiry: addDays(t, 20), files: [] });
  ent('provider', { type: 'Building control (local authority)', company: 'Sandwell Building Consultancy', status: 'Enquiry sent', scope: 'Full plans application.', files: [] });
  ent('utility', { service: 'Build over / near a public sewer', provider: 'Severn Trent Water', kind: 'Agreement / licence', status: 'Enquiry sent', applied: addDays(t, -26), files: [] });
  ent('invoice', { status: 'issued', number: 'INV-0001', date: addDays(t, -30), dueDate: addDays(t, -16), vatRate: 0, clientName: 'Mr and Mrs J Carter', clientAddress: '14 Elm Road\nOldbury\nB69 1AA', clientEmail: 'carter@example.com', restricted: true, issuedAt: addDays(t, -30),
    lines: [{ serviceKey: 'feeSurvey', description: 'Measured survey and existing drawings', amount: 450 }, { serviceKey: 'feePlanning', description: 'Planning drawings and application', amount: 950 }], reminders: [{ stage: 1, at: addDays(t, -15), how: 'handed-off' }] }, -30);
  ent('form', { templateId: 'appointment', number: '', status: 'issued', issuedAt: addDays(t, -60), updatedBy: mgr.id,
    values: { clientName: 'Mr and Mrs J Carter', clientAddress: '14 Elm Road\nOldbury\nB69 1AA', consumer: true, offPremises: true, feeSurvey: 450, feePlanning: 950, feeBR: 550, feePartyWall: '', feeConstruction: '', feeCA: '', feePCC: '', hourly: 50, payDays: 14, interest: 8, liabilityCap: 250000, start: addDays(t, -60) } }, -60);
  ent('visit', { date: addDays(t, -8), stage: 'General progress', weather: 'Dry, overcast', present: 'Site manager', by: 'Sam Taylor', notes: 'Foundations for the side extension poured. Party wall at no. 12 unaffected; no new cracking seen.', photos: [],
    snags: [{ location: 'Rear garden', text: 'Spoil heap against neighbour\'s fence: move back 1 m', done: false }] }, -8);
  ent('utility', { service: 'Electricity', provider: 'National Grid Electricity Distribution', kind: 'Alteration / diversion', status: 'Quote received', applied: addDays(t, -40), quote: 1240, quoteExpiry: addDays(t, 50), files: [] });
  ent('clientRequest', { byClient: true, userId: mgr.id, name: 'J Carter', text: 'Could we move the kitchen window 600 mm to the left and add a roof lantern over the dining area?', status: 'new', unread: true, messages: [] }, -1);
  db.messages = [{ id: uid(), from: sam.id, to: mgr.id, projectId: first.id, kind: 'message', body: 'The neighbour at no. 12 has asked for a copy of the party wall notice drawings. OK to send?', createdAt: addDays(t, 0) + 'T08:30:00Z', readAt: null }];
  db.demoV5 = true;
  first.portal = { enabled: true, token: 'dec0de00000000000000000000000000000000000000000d' };
  db.entries.push({ id: uid(), projectId: first.id, section: 'submissions', userId: mgr.id, createdAt: addDays(t, -20) + 'T10:00:00Z',
    kind: 'planning', authority: 'Sandwell', reference: `DC/${yr}/00000`, submittedDate: addDays(t, -20), validatedDate: addDays(t, -13), decision: '', replies: [{ date: addDays(t, -13), summary: 'Validated. Case officer allocated.' }] });
  db.entries.push({ id: uid(), projectId: first.id, section: 'correspondence', userId: sam.id, createdAt: addDays(t, -25) + 'T10:00:00Z',
    date: addDays(t, -25), direction: 'out', with: 'Mr and Mrs J Carter', subject: 'Planning drawings for approval', summary: 'Sent P02 drawings for sign-off.' });
  db.entries.push({ id: uid(), projectId: first.id, section: 'approvals', userId: sam.id, createdAt: addDays(t, -24) + 'T10:00:00Z',
    item: 'Planning drawings 101–104 rev P02', approverType: 'client', approverName: 'J Carter', status: 'approved', method: 'Email', decidedAt: addDays(t, -22), comments: 'Happy to proceed.' });
}
