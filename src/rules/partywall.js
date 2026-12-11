// Party Wall etc. Act 1996: notice periods, response deadlines and lapse dates.
import { addDays, addMonths, addWorkingDays, today, daysBetween, niceDay } from './dates.js';

export const NOTICE_TYPES = {
  s1: {
    label: 'Line of junction notice (section 1)',
    short: 'Section 1',
    noticeMonths: 1,
    lapses: false,
    describe: 'build a new wall on or astride the line of junction',
    silence: 'No consent within 14 days: the wall must be built wholly on the building owner\'s land (s1(4)).',
  },
  s3: {
    label: 'Party structure notice (section 3)',
    short: 'Section 3',
    noticeMonths: 2,
    lapses: true,
    describe: 'carry out work to a party wall or party structure under section 2',
    silence: 'No reply within 14 days: a dispute is deemed to have arisen (s5) and surveyors must be appointed (s10).',
  },
  s6: {
    label: 'Notice of adjacent excavation (section 6)',
    short: 'Section 6',
    noticeMonths: 1,
    lapses: true,
    describe: 'excavate, or excavate for and build, within 3 m or 6 m of the adjoining owner\'s building or structure',
    silence: 'No reply within 14 days: a dispute is deemed to have arisen (s6(7)) and surveyors must be appointed (s10).',
  },
};

export const SERVICE_METHODS = {
  hand: { label: 'By hand', workingDays: 0 },
  post: { label: 'First class post', workingDays: 2 },
  email: { label: 'Email (recipient agreed to e-service)', workingDays: 0 },
};

export const RESPONSES = {
  awaiting: 'Awaiting reply',
  consent: 'Consents',
  agreed: 'Dissents – agreed surveyor',
  own: 'Dissents – own surveyor',
  none: 'No reply (dispute deemed)',
};

/**
 * notice = { type, sentDate, method, intendedStart, response, responseDate, s10RequestDate, consentToEarlyStart }
 */
export function noticeDates(notice, now = today()) {
  const t = NOTICE_TYPES[notice.type];
  if (!t || !notice.sentDate) return null;
  const m = SERVICE_METHODS[notice.method] || SERVICE_METHODS.hand;
  const served = m.workingDays ? addWorkingDays(notice.sentDate, m.workingDays) : notice.sentDate;
  const replyBy = addDays(served, 14);
  const earliestStart = notice.consentToEarlyStart ? served : addMonths(served, t.noticeMonths);
  const lapses = t.lapses ? addMonths(served, 12) : null;
  const s10Deadline = notice.s10RequestDate ? addDays(notice.s10RequestDate, 10) : null;

  const flags = [];
  if (notice.intendedStart && notice.intendedStart < earliestStart && !notice.consentToEarlyStart) {
    flags.push({ level: 'bad', text: `The intended start (${niceDay(notice.intendedStart)}) is earlier than the notice period allows (${niceDay(earliestStart)}), unless the adjoining owner agrees in writing.` });
  }
  const resp = notice.response || 'awaiting';
  if (resp === 'awaiting' && now > replyBy) {
    flags.push({ level: 'warn', text: `No reply by ${niceDay(replyBy)}. ${t.silence}` });
  } else if (resp === 'awaiting') {
    flags.push({ level: 'info', text: `${daysBetween(now, replyBy)} days left for the adjoining owner to reply.` });
  }
  if (s10Deadline && now > s10Deadline && (resp === 'none' || resp === 'own')) {
    flags.push({ level: 'warn', text: `Section 10(4): the adjoining owner did not appoint a surveyor within 10 days of the request (by ${niceDay(s10Deadline)}). The building owner may now appoint one on their behalf.` });
  }
  if (lapses && now > addMonths(lapses, -1) && now <= lapses) {
    flags.push({ level: 'warn', text: `Notice lapses on ${niceDay(lapses)} if the work has not started (and is not being pursued with due diligence).` });
  }
  return { served, replyBy, earliestStart, lapses, s10Deadline, flags, silence: t.silence };
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Printable notice plus acknowledgement form, as an HTML fragment. */
export function noticeHtml({ notice, owner, project, practice }) {
  const t = NOTICE_TYPES[notice.type];
  const d = noticeDates(notice) || {};
  const bo = project.client || {};
  const lines = [];
  lines.push(`<h1>Party Wall etc. Act 1996</h1><h2>${esc(t.label)}</h2>`);
  lines.push(`<p><b>To (adjoining owner):</b> ${esc(owner.name)}<br>${esc(owner.address).replace(/\n/g, '<br>')}</p>`);
  lines.push(`<p><b>Adjoining property:</b> ${esc(owner.property || owner.address)}</p>`);
  lines.push(`<p><b>From (building owner):</b> ${esc(bo.name)}<br>${esc(bo.address).replace(/\n/g, '<br>')}</p>`);
  lines.push(`<p><b>Building owner's property:</b> ${esc(project.siteAddress)}</p>`);
  lines.push(`<p>I/We, the building owner named above, give you notice under section ${notice.type.slice(1)} of the Party Wall etc. Act 1996 that I/we intend to ${esc(t.describe)}, as follows:</p>`);
  lines.push(`<p class="box">${esc(notice.works || '').replace(/\n/g, '<br>')}</p>`);
  if (notice.type === 's6') {
    lines.push(`<p>Plans and sections showing the site and depth of the proposed excavation, and the site of any proposed building, are attached: ${esc(notice.drawings || '(list drawings)')}. ` +
      `I/We ${notice.underpin ? 'propose' : 'do not propose'} to underpin or otherwise strengthen or safeguard the foundations of your building or structure.</p>`);
  }
  if (notice.type === 's3' && notice.specialFoundations) {
    lines.push(`<p>The work includes special foundations. Plans, sections and details are attached: ${esc(notice.drawings || '(list drawings)')}.</p>`);
  }
  lines.push(`<p><b>Intended start date:</b> ${esc(notice.intendedStart || d.earliestStart)} (not before ${esc(d.earliestStart)} unless you agree in writing).</p>`);
  if (notice.surveyor) lines.push(`<p><b>Building owner's surveyor (if a dispute arises):</b> ${esc(notice.surveyor)}</p>`);
  lines.push(`<p>Please reply within 14 days of service using the attached form. ${esc(d.silence || '')}</p>`);
  if (t.lapses) lines.push(`<p>This notice lapses if the work has not begun within 12 months of service.</p>`);
  lines.push(`<p><b>Date of notice:</b> ${esc(notice.sentDate)}<br><b>Signed:</b> ______________________ ${practice ? `for ${esc(practice)}, agent for the building owner` : ''}</p>`);
  lines.push(`<div class="pagebreak"></div><h2>Acknowledgement of ${esc(t.short)} notice</h2>`);
  lines.push(`<p>To: ${esc(bo.name)}, ${esc(project.siteAddress)}</p>`);
  lines.push(`<p>I/We ${esc(owner.name)}, of ${esc(owner.property || owner.address)}, acknowledge receipt of your notice dated ${esc(notice.sentDate)} and:</p>`);
  if (notice.type === 's1') {
    lines.push(`<p>☐ consent to the wall being built on the line of junction<br>☐ do not consent</p>`);
  } else {
    lines.push(`<p>☐ consent to the works<br>☐ dissent, and concur in the appointment of ${esc(notice.surveyor || '__________')} as agreed surveyor<br>☐ dissent, and appoint the following surveyor: ______________________</p>`);
  }
  lines.push(`<p>Signed: ______________________ Date: ____________</p>`);
  return lines.join('\n');
}
