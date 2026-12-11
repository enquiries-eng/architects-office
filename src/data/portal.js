// What the client may see through the portal. Kept to a whitelist: no fees, notes, neighbours' details or internal records.
export function portalRaw(p, entries, files, settings = {}) {
  const pick = e => {
    if (e.section === 'approvals') return { id: e.id, section: e.section, item: e.item, note: e.note, status: e.status, requestedAt: e.requestedAt, decidedAt: e.decidedAt, approverName: e.approverName, comments: e.comments };
    if (e.section === 'drawing') return { id: e.id, section: e.section, number: e.number, title: e.title, revs: (e.revs || []).map(r => ({ rev: r.rev, date: r.date, note: r.note })) };
    if (e.section === 'form') return { id: e.id, section: e.section, title: e.sharedTitle, sharedHtml: e.sharedHtml, issuedAt: e.issuedAt };
    if (e.section === 'clientRequest') return { id: e.id, section: e.section, text: e.text, name: e.name, status: e.status, createdAt: e.createdAt, fee: e.fee, vatRate: e.vatRate, feeDescription: e.feeDescription, quotedAt: e.quotedAt,
      clientDecision: e.clientDecision ? { name: e.clientDecision.name, at: e.clientDecision.at } : null, instructedAt: e.instructedAt, doneAt: e.doneAt, messages: (e.messages || []).map(m => ({ from: m.from, name: m.name, text: m.text, at: m.at })) };
    return null;
  };
  return {
    project: {
      id: p.id, number: p.number, name: p.name, siteAddress: p.siteAddress, status: p.status, clientName: p.client?.name,
      checklist: (p.checklist || []).filter(c => !c.managerOnly).map(c => ({ stage: c.stage, label: c.label, done: !!c.done })),
      timeline: (p.timeline || []).map(t => ({ name: t.name, start: t.start, end: t.end })),
    },
    settings: { practice: settings.practice, email: settings.email, phone: settings.phone, address: settings.address },
    entries: entries.filter(e => (e.section === 'approvals' && e.approverType === 'client') || e.section === 'drawing' || e.section === 'clientRequest' || (e.section === 'form' && e.shared && e.sharedHtml)).map(pick).filter(Boolean),
    files: files.map(f => ({ id: f.id, name: f.name, folder: f.folder, size: f.size, createdAt: f.createdAt })),
  };
}

export function newPortalToken() {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
}
