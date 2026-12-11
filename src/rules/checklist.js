// Builds a project checklist and timeline from the project type, size and description.
import { addWeeks } from './dates.js';

export const PROJECT_TYPES = {
  householder: 'Householder extension / alteration',
  loft: 'Loft conversion',
  newdwelling: 'New dwelling(s)',
  flats: 'Conversion to flats / HMO',
  cou: 'Change of use',
  commercial: 'Commercial / non-domestic',
  survey: 'Measured survey only',
  feasibility: 'Feasibility study',
};

export const SIZES = {
  small: 'Small (single dwelling, minor works)',
  medium: 'Medium (2–9 units or under 1,000 m²)',
  major: 'Major (10+ units or 1,000 m²+)',
};

export const STAGES = [
  'Appointment', 'Survey', 'Research', 'Concept', 'Scheme', 'Planning', 'Party wall', 'Building regulations', 'Delivery',
];

const has = (text, ...words) => words.some(w => new RegExp(`\\b${w}`, 'i').test(text));

export function needsPartyWall(p) {
  const t = `${p.description || ''} ${p.specifics || ''}`;
  return ['householder', 'loft', 'flats', 'newdwelling'].includes(p.type) &&
    (has(t, 'extension', 'loft', 'basement', 'party', 'semi', 'terrace', 'steel', 'underpin', 'excavat', 'boundary') || p.type === 'loft');
}

export function buildChecklist(p) {
  const t = `${p.description || ''} ${p.specifics || ''}`;
  const surveyOnly = p.type === 'survey';
  const feas = p.type === 'feasibility';
  const major = p.size === 'major';
  const items = [];
  const add = (stage, label, extra = {}) => items.push({ id: `${stage}-${items.length}`, stage, label, done: false, ...extra });

  add('Appointment', 'Fee proposal issued', { managerOnly: true });
  add('Appointment', 'Appointment / terms signed by client', { managerOnly: true });
  add('Appointment', 'Client design brief recorded');

  add('Survey', 'Survey booked');
  add('Survey', 'Survey complete');
  add('Survey', 'Existing drawings prepared');
  if (surveyOnly) {
    add('Delivery', 'Survey drawings checked by senior');
    add('Delivery', 'Survey drawings issued to client');
    add('Delivery', 'Invoice raised', { managerOnly: true });
    return items;
  }

  add('Research', 'Planning history checked');
  add('Research', 'Constraints checked (conservation area, listed, TPO, flood zone, coal risk area)');
  add('Research', 'Existing drawings / deeds / title plan gathered');
  if (has(t, 'listed')) add('Research', 'Listed building description obtained');

  add('Concept', 'Concept options prepared');
  add('Concept', 'Concept reviewed with client');

  add('Scheme', 'Scheme prepared');
  add('Scheme', 'Senior review of scheme');
  add('Scheme', 'Customer sign-off of scheme');
  if (['flats', 'newdwelling'].includes(p.type) || has(t, 'flat', 'apartment', 'dwelling', 'hmo')) add('Scheme', 'NDSS space standards check passed');
  if (feas) {
    add('Delivery', 'Feasibility report issued');
    if (major) add('Delivery', 'Viability assessment commissioned');
    return items;
  }

  add('Planning', 'Permitted development / prior approval route checked');
  add('Planning', 'Planning drawings prepared');
  add('Planning', 'Validation list check passed');
  if (has(t, 'listed')) add('Planning', 'Heritage statement / listed building consent prepared');
  if (has(t, 'conservation')) add('Planning', 'Heritage statement prepared');
  if (major) {
    add('Planning', 'Affordable housing / S106 heads of terms');
    add('Planning', 'Biodiversity net gain assessment');
    add('Planning', 'Drainage (SuDS) strategy');
  }
  add('Planning', 'Customer sign-off of planning drawings');
  add('Planning', 'Planning application submitted');
  add('Planning', 'Planning application validated');
  add('Planning', 'Planning decision received');
  add('Planning', 'Pre-commencement conditions discharged');

  if (needsPartyWall(p)) {
    add('Party wall', 'Adjoining owners identified (Land Registry)');
    add('Party wall', 'Party wall notices served');
    add('Party wall', 'Responses received / awards agreed');
  }

  add('Building regulations', 'Building regs drawings prepared');
  if (has(t, 'steel', 'beam', 'structural', 'underpin', 'remove', 'loft', 'extension') || ['loft', 'newdwelling', 'flats'].includes(p.type)) {
    add('Building regulations', 'Structural calculations obtained');
  }
  add('Building regulations', 'Customer sign-off of building regs drawings');
  add('Building regulations', 'Building regs application submitted');
  add('Building regulations', 'Building regs sign-off (approval) received');

  add('Delivery', 'Construction / tender package issued');
  add('Delivery', 'Completion certificate received');
  add('Delivery', 'Final invoice raised', { managerOnly: true });
  return items;
}

// Typical durations in weeks by size. Planning and Building Regs use the statutory periods.
const DUR = {
  small: { brief: 1, survey: 1, existing: 1, concept: 2, scheme: 2, planningPrep: 2, br: 3 },
  medium: { brief: 1, survey: 2, existing: 2, concept: 3, scheme: 4, planningPrep: 3, br: 5 },
  major: { brief: 2, survey: 3, existing: 3, concept: 6, scheme: 8, planningPrep: 6, br: 8 },
};

export function buildTimeline(p, start) {
  const d = DUR[p.size] || DUR.small;
  const major = p.size === 'major';
  const phases = [];
  let cur = start;
  const add = (name, weeks, note = '') => {
    const end = addWeeks(cur, weeks);
    phases.push({ name, start: cur, end, weeks, note });
    cur = end;
  };
  add('Brief and appointment', d.brief);
  add('Survey', d.survey);
  add('Existing drawings', d.existing);
  if (p.type === 'survey') return phases;
  add('Concept development', d.concept);
  add('Scheme design and client review', d.scheme);
  if (p.type === 'feasibility') return phases;
  add('Planning drawings and documents', d.planningPrep);
  add('Council validation', 1, 'Councils usually check validity within about 5–10 working days');
  add('Planning determination', major ? 13 : 8, major ? 'Statutory period for major applications: 13 weeks' : 'Statutory period: 8 weeks');
  const brStart = cur;
  add('Building regs drawings', d.br);
  add('Building regs (full plans) decision', 5, 'Statutory: 5 weeks, or 2 months if agreed');
  if (needsPartyWall(p)) {
    const pw = { name: 'Party wall notices', start: brStart, end: addWeeks(brStart, 9), weeks: 9, note: 'Section 3 needs 2 months\' notice; serve while Building Regs are in progress' };
    phases.push(pw);
  }
  return phases;
}

export function nextProjectNumber(existingNumbers, year = new Date().getFullYear()) {
  const yy = String(year).slice(-2);
  const nums = existingNumbers
    .filter(n => String(n).startsWith(yy + '-'))
    .map(n => Number(String(n).split('-')[1]) || 0);
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${yy}-${String(next).padStart(3, '0')}`;
}

export const FOLDERS = [
  'Survey', 'Existing drawings', 'Research', 'Concept', 'Proposed drawings', 'Planning', 'Building regulations',
  'Party wall', 'Correspondence', 'Photos', 'Reports and statements', 'Approvals and sign-offs',
  'Consultants and contractors', 'Utilities and statutory', 'Contracts and certificates',
];
export const MANAGER_FOLDERS = ['Accounts', 'Fee proposals and invoices', 'Contracts and appointment', 'Timesheets'];
