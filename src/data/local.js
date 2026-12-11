// Demo store: everything kept in this browser (localStorage + IndexedDB for files).
// Same interface as the Supabase store, so the screens don't care which one is in use.
import { nextProjectNumber } from '../rules/checklist.js';
import { DEFAULT_WORKER_PERMS, canSeeProject } from './permissions.js';
import { seed } from './seed.js';
import { portalRaw } from './portal.js';

const KEY = 'ao.db.v1';
const COLS = ['entries', 'files', 'timelogs', 'activity'];

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Math.random().toString(36).slice(2) + Date.now().toString(36));

async function hash(password, salt) {
  const data = new TextEncoder().encode(salt + ':' + password);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function safeGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }

export function createLocalStore() {
  let db = null;
  let me = null;
  const listeners = new Set();

  const save = () => { safeSet(KEY, JSON.stringify(db)); };
  const emit = (what) => listeners.forEach(fn => fn(what));

  async function load() {
    const raw = safeGet(KEY);
    if (raw) { try { db = JSON.parse(raw); } catch { db = null; } }
    if (!db) {
      db = { users: [], projects: [], entries: [], files: [], timelogs: [], activity: [], settings: { practice: 'Architects Office' } };
      await seed(db, { hash, uid });
      save();
    }
    // v2 added providers, utilities and forms: give existing staff those areas once.
    if (!db.permsV2) {
      db.users.forEach(u => { if (u.role !== 'manager') u.perms = [...new Set([...(u.perms || []), 'providers', 'utilities', 'forms'])]; });
      db.permsV2 = true; save();
    }
    if (!db.permsV3) {
      db.users.forEach(u => { if (u.role !== 'manager') u.perms = [...new Set([...(u.perms || []), 'visits', 'portal'])]; });
      db.permsV3 = true; save();
    }
    db.messages ||= [];
    if (!db.permsV4) {
      db.users.forEach(u => { if (u.role !== 'manager') u.perms = [...new Set([...(u.perms || []), 'requests'])]; });
      db.permsV4 = true; save();
    }
    // Demo data made by an earlier version: add the sample message and client request once.
    if (!db.demoV5) {
      const mgr = db.users.find(u => u.username === 'manager'), sam = db.users.find(u => u.username === 'sam');
      const first = db.projects.find(p => p.name === 'Two storey side extension');
      if (mgr && sam && first) {
        const now = new Date().toISOString();
        if (!db.messages.some(m => m.from === sam.id)) {
          db.messages.push({ id: uid(), from: sam.id, to: mgr.id, projectId: first.id, kind: 'message', body: 'The neighbour at no. 12 has asked for a copy of the party wall notice drawings. OK to send?', createdAt: now, readAt: null });
        }
        if (!db.entries.some(e => e.section === 'clientRequest' && e.projectId === first.id)) {
          db.entries.push({ id: uid(), projectId: first.id, section: 'clientRequest', userId: mgr.id, byClient: true, createdAt: now, updatedAt: now, name: 'J Carter', text: 'Could we move the kitchen window 600 mm to the left and add a roof lantern over the dining area?', status: 'new', unread: true, messages: [] });
        }
        if (!first.portal?.enabled) first.portal = { enabled: true, token: first.portal?.token || 'dec0de00000000000000000000000000000000000000000d' };
      }
      db.demoV5 = true; save();
    }
    const sessionId = safeGet('ao.session');
    me = db.users.find(u => u.id === sessionId && u.active !== false) || null;
  }

  // Other tabs on the same device see changes straight away.
  try {
    window.addEventListener('storage', e => {
      if (e.key === KEY && e.newValue) { db = JSON.parse(e.newValue); emit({ remote: true }); }
    });
  } catch { /* not in a browser */ }

  const stripUser = u => u && ({ id: u.id, username: u.username, name: u.name, role: u.role, perms: u.perms, rate: u.rate, active: u.active });

  const api = {
    mode: 'local',
    async init() { await load(); return stripUser(me); },
    me: () => stripUser(me),
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    settings: () => db.settings,
    async saveSettings(s) { db.settings = { ...db.settings, ...s }; save(); emit({}); },

    async login(username, password) {
      const u = db.users.find(x => x.username.toLowerCase() === String(username).trim().toLowerCase() && x.active !== false);
      if (!u) throw new Error('No user with that name on this device. In demo mode, users only exist in the browser they were added in. To log in anywhere, connect the shared database (Connection settings below).');
      if (u.pass !== await hash(password, u.salt)) throw new Error('Password not recognised.');
      me = u; safeSet('ao.session', u.id);
      return stripUser(u);
    },
    async logout() { me = null; safeSet('ao.session', ''); },

    async listUsers() { return db.users.map(stripUser); },
    async saveUser(user, password) {
      let u = db.users.find(x => x.id === user.id);
      if (!u) {
        if (db.users.some(x => x.username.toLowerCase() === user.username.toLowerCase())) throw new Error('That username is taken.');
        u = { id: uid(), perms: DEFAULT_WORKER_PERMS, active: true, salt: uid() };
        db.users.push(u);
      }
      Object.assign(u, { username: user.username, name: user.name, role: user.role, perms: user.perms, rate: Number(user.rate) || 0, active: user.active !== false });
      if (password) u.pass = await hash(password, u.salt);
      save(); emit({});
      return stripUser(u);
    },

    async listProjects() { return db.projects.filter(p => canSeeProject(me, p)).map(p => structuredClone(p)); },
    async getProject(id) {
      const p = db.projects.find(x => x.id === id);
      return canSeeProject(me, p) ? structuredClone(p) : null;
    },
    async previewNumber() { return nextProjectNumber(db.projects.map(p => p.number)); },
    async createProject(doc) {
      const p = { ...doc, id: uid(), number: nextProjectNumber(db.projects.map(x => x.number)), createdAt: new Date().toISOString(), createdBy: me.id };
      db.projects.push(p); save(); emit({ projectId: p.id });
      return structuredClone(p);
    },
    // Merges top-level keys, so two people editing different parts don't overwrite each other.
    async patchProject(id, patch) {
      const p = db.projects.find(x => x.id === id);
      if (!p) throw new Error('Project not found');
      Object.assign(p, structuredClone(patch), { updatedAt: new Date().toISOString() });
      save(); emit({ projectId: id });
      return structuredClone(p);
    },

    async list(col, projectId) {
      if (!COLS.includes(col)) throw new Error(col);
      let rows = db[col].filter(r => !projectId || r.projectId === projectId);
      if (me.role !== 'manager') {
        const visible = new Set(db.projects.filter(p => canSeeProject(me, p)).map(p => p.id));
        rows = rows.filter(r => visible.has(r.projectId) && !r.restricted);
      }
      return structuredClone(rows);
    },
    async put(col, doc) {
      const rows = db[col];
      const now = new Date().toISOString();
      let row = doc.id && rows.find(r => r.id === doc.id);
      if (row) Object.assign(row, structuredClone(doc), { updatedAt: now });
      else { row = { ...structuredClone(doc), id: doc.id || uid(), createdAt: now, userId: doc.userId || me.id }; rows.push(row); }
      save(); emit({ projectId: row.projectId, col });
      return structuredClone(row);
    },
    async remove(col, id) {
      db[col] = db[col].filter(r => r.id !== id); save(); emit({ col });
      if (col === 'files') await idb('delete', id);
    },

    async uploadFile(projectId, folder, file, restricted = false) {
      const id = uid();
      await idb('put', id, file);
      return api.put('files', { id, projectId, folder, name: file.name, size: file.size, mime: file.type, restricted });
    },
    async fileBlob(doc) { return idb('get', doc.id); },

    // Direct messages between team members.
    async listMessages() { return structuredClone(db.messages.filter(m => m.to === me.id || m.from === me.id)); },
    async sendMessage({ to, body, projectId = null, kind = 'message', ref = null }) {
      const m = { id: uid(), from: me.id, to, body, projectId, kind, ref, createdAt: new Date().toISOString(), readAt: null };
      db.messages.push(m); save(); emit({ remote: true, messages: true });
      return structuredClone(m);
    },
    async markRead(id) {
      const m = db.messages.find(x => x.id === id && x.to === me.id);
      if (m && !m.readAt) { m.readAt = new Date().toISOString(); save(); emit({ messages: true }); }
    },

    // Client portal. In demo mode it only works in this browser.
    async portalGet(token) {
      const p = db.projects.find(x => x.portal?.enabled && x.portal.token === token);
      if (!p) return null;
      return portalRaw(p, db.entries.filter(e => e.projectId === p.id && !e.restricted), db.files.filter(f => f.projectId === p.id && f.shared && !f.restricted), db.settings);
    },
    async portalApprove(token, id, { status, name, comments, signature }) {
      const p = db.projects.find(x => x.portal?.enabled && x.portal.token === token);
      const a = p && db.entries.find(e => e.id === id && e.projectId === p.id && e.section === 'approvals' && e.approverType === 'client' && e.status === 'pending');
      if (!a) throw new Error('Nothing to approve.');
      if (!['approved', 'changes', 'rejected'].includes(status)) throw new Error('Bad decision');
      Object.assign(a, { status, approverName: name, comments, signature, decidedAt: new Date().toISOString().slice(0, 10), method: 'Client portal', updatedAt: new Date().toISOString() });
      db.activity.push({ id: uid(), projectId: p.id, userId: p.createdBy, byClient: true, createdAt: new Date().toISOString(), action: 'Client decision via portal', detail: `${a.item}: ${status} (${name})` });
      save(); emit({ remote: true, projectId: p.id });
      return true;
    },
    async portalComment(token, { id, text, name }) {
      const p = db.projects.find(x => x.portal?.enabled && x.portal.token === token);
      if (!p) throw new Error('This link is not valid.');
      text = String(text || '').trim().slice(0, 4000); name = String(name || '').trim().slice(0, 120);
      if (!text || name.length < 2) throw new Error('Please add your name and a message.');
      const now = new Date().toISOString();
      if (id) {
        const r = db.entries.find(e => e.id === id && e.projectId === p.id && e.section === 'clientRequest');
        if (!r) throw new Error('Not found');
        r.messages = [...(r.messages || []), { from: 'client', name, text, at: now }];
        r.unread = true; r.updatedAt = now;
      } else {
        db.entries.push({ id: uid(), projectId: p.id, section: 'clientRequest', userId: p.createdBy, byClient: true, createdAt: now, updatedAt: now, text, name, status: 'new', unread: true, messages: [] });
      }
      db.activity.push({ id: uid(), projectId: p.id, userId: p.createdBy, byClient: true, createdAt: now, action: id ? 'Client replied via portal' : 'Client request via portal', detail: text.slice(0, 120) });
      save(); emit({ remote: true, projectId: p.id });
      return true;
    },
    async portalVariation(token, id, { decision, name, signature, comments }) {
      const p = db.projects.find(x => x.portal?.enabled && x.portal.token === token);
      const r = p && db.entries.find(e => e.id === id && e.projectId === p.id && e.section === 'clientRequest' && e.status === 'quoted');
      if (!r) throw new Error('Nothing to approve.');
      if (!['approved', 'declined'].includes(decision)) throw new Error('Bad decision');
      const now = new Date().toISOString();
      Object.assign(r, { status: decision, unread: true, clientDecision: { name, signature, comments, at: now.slice(0, 10) }, updatedAt: now });
      db.activity.push({ id: uid(), projectId: p.id, userId: p.createdBy, byClient: true, createdAt: now, action: `Client ${decision} additional fee via portal`, detail: `£${r.fee}: ${r.feeDescription || r.text}`.slice(0, 160) });
      save(); emit({ remote: true, projectId: p.id });
      return true;
    },
    async portalFile(token, fileId) {
      const p = db.projects.find(x => x.portal?.enabled && x.portal.token === token);
      const f = p && db.files.find(x => x.id === fileId && x.projectId === p.id && x.shared && !x.restricted);
      if (!f) throw new Error('File not available');
      return idb('get', f.id);
    },

    // Backup and restore (restore replaces everything on this device).
    async rawDump() { return structuredClone(db); },
    async restore(dump, blobs) {
      db = dump; save();
      for (const [id, blob] of Object.entries(blobs)) await idb('put', id, blob);
      safeSet('ao.session', '');
    },
  };
  return api;
}

// Minimal IndexedDB wrapper for file contents.
function idb(op, key, value) {
  return new Promise((resolve, reject) => {
    let req;
    try { req = indexedDB.open('ao-files', 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => req.result.createObjectStore('f');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction('f', op === 'get' ? 'readonly' : 'readwrite');
      const st = tx.objectStore('f');
      const r = op === 'put' ? st.put(value, key) : op === 'get' ? st.get(key) : st.delete(key);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    };
  });
}
