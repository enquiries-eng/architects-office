// "Today": things that need doing across every project you can see, most urgent first.
import { S } from '../app.js';
import { today, addDays, daysBetween, niceDay } from '../rules/dates.js';
import { noticeDates } from '../rules/partywall.js';
import { invoiceState, invoiceTotals, gbp } from '../rules/money.js';
import { submissionTarget } from './project.js';
import { utilityFlags } from './extra.js';
import { lastBackup } from '../data/backup.js';
import { esc } from './dom.js';

export async function todayItems() {
  const t = today();
  const [projects, entries] = await Promise.all([S.store.listProjects(), S.store.list('entries')]);
  const live = projects.filter(p => !['Complete'].includes(p.status));
  const byId = Object.fromEntries(projects.map(p => [p.id, p]));
  const out = [];
  const add = (p, tab, text, date, level = 'info') => out.push({ p, href: `#/p/${p.id}/${tab}`, text, date, level });

  for (const e of entries) {
    const p = byId[e.projectId];
    if (!p) continue;
    if (e.section === 'invoice') {
      const st = invoiceState(e, t);
      if (st.key === 'overdue') add(p, 'invoices', `Invoice ${e.number} for ${gbp(invoiceTotals(e).gross)} is ${st.label.toLowerCase()}: send a reminder`, e.dueDate, 'bad');
      else if (e.status === 'draft' && daysBetween(e.createdAt.slice(0, 10), t) >= 3) add(p, 'invoices', 'Draft invoice not yet issued', e.createdAt.slice(0, 10), 'warn');
    }
    if (e.section === 'submissions' && !e.decision) {
      const tg = submissionTarget(e);
      if (tg && tg < t) add(p, 'submissions', `Decision overdue on ${e.reference || 'application'}: chase the case officer`, tg, 'bad');
      else if (tg && daysBetween(t, tg) <= 7) add(p, 'submissions', `Decision due on ${e.reference || 'application'}`, tg, 'warn');
    }
    if (e.section === 'approvals' && e.status === 'pending' && daysBetween(e.requestedAt || e.createdAt.slice(0, 10), t) >= 7) add(p, 'approvals', `Still waiting for sign-off: ${e.item}`, e.requestedAt, 'warn');
    if (e.section === 'utility') utilityFlags(e, t).forEach(f => add(p, 'utilities', `${e.service} (${e.provider}): ${f}`, e.applied, 'warn'));
    if (e.section === 'provider' && e.insuranceExpiry && ['Appointed', 'On site'].includes(e.status) && daysBetween(t, e.insuranceExpiry) <= 30) add(p, 'providers', `${e.company}'s insurance ${e.insuranceExpiry < t ? 'has expired' : 'expires soon'}`, e.insuranceExpiry, e.insuranceExpiry < t ? 'bad' : 'warn');
    if (e.section === 'proposal' && e.status === 'sent' && daysBetween(e.sentAt, t) > 14) add(p, 'proposals', 'Fee proposal sent over two weeks ago with no answer: follow up', e.sentAt, 'warn');
    if (e.section === 'visit') { const n = (e.snags || []).filter(x => !x.done).length; if (n) add(p, 'visits', `${n} open snagging item(s) from ${niceDay(e.date)}`, e.date, 'info'); }
    if (e.section === 'form' && e.templateId === 'pc' && e.status === 'issued' && e.values?.rectEnd && !entries.some(x => x.projectId === p.id && x.section === 'form' && x.templateId === 'mgd' && x.status === 'issued') && daysBetween(t, e.values.rectEnd) <= 30)
      add(p, 'visits', 'Rectification period ends: inspect and issue the defects list', e.values.rectEnd, e.values.rectEnd < t ? 'bad' : 'warn');
  }
  for (const p of live) {
    for (const n of p.partyWall?.notices || []) {
      const d = noticeDates(n, t);
      const o = (p.partyWall.owners || []).find(x => x.id === n.ownerId) || {};
      if (!d) continue;
      if ((n.response || 'awaiting') === 'awaiting') {
        if (d.replyBy < t) add(p, 'partywall', `No party wall reply from ${o.name || 'adjoining owner'}: dispute deemed, appoint surveyors`, d.replyBy, 'bad');
        else if (daysBetween(t, d.replyBy) <= 3) add(p, 'partywall', `Party wall reply due from ${o.name || 'adjoining owner'}`, d.replyBy, 'warn');
      }
      if (d.s10Deadline && d.s10Deadline < t && ['none', 'own'].includes(n.response)) add(p, 'partywall', `10-day surveyor deadline passed for ${o.name || ''}: you may appoint for them`, d.s10Deadline, 'bad');
    }
    (p.partyWall?.owners || []).filter(o => !o.titleChecked && (p.partyWall.notices || []).some(n => n.ownerId === o.id)).forEach(o => add(p, 'partywall', `Check the Land Registry title for ${o.property || o.name}`, '', 'warn'));
    (p.timeline || []).filter(ph => ph.start <= t && ph.end >= t && daysBetween(t, ph.end) <= 7).forEach(ph => add(p, 'timeline', `${ph.name} due to finish`, ph.end, 'info'));
  }
  if (S.me.role === 'manager') {
    const lb = lastBackup();
    if (!lb || daysBetween(lb, t) > 7) out.push({ href: '#/settings', text: lb ? `Last backup on this device was ${niceDay(lb)}: download a new one` : 'No backup downloaded yet on this device: download one', date: '', level: 'warn' });
  }
  const rank = { bad: 0, warn: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level] || String(a.date).localeCompare(String(b.date)));
}

export async function todayPanel() {
  const items = await todayItems();
  const shown = items.slice(0, 12);
  return `<section class="today-panel panel"><div class="panel-head"><h2>Today</h2><span class="muted small">${esc(niceDay(today()))}</span></div>
    ${shown.length ? `<ul class="todo">${shown.map(i => `<li class="${i.level}"><a href="${esc(i.href)}"><span class="dot"></span><span>${i.p ? `<b>${esc(i.p.number)}</b> ` : ''}${esc(i.text)}</span>${i.date ? `<small>${esc(niceDay(i.date))}</small>` : ''}</a></li>`).join('')}</ul>
      ${items.length > shown.length ? `<p class="small muted">and ${items.length - shown.length} more.</p>` : ''}` : '<p class="muted">Nothing urgent.</p>'}</section>`;
}
