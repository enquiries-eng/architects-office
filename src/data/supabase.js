// Shared store on Supabase: real logins, one database for the whole office, file storage,
// and live updates so everyone on a project sees changes as they happen.
// Security is enforced in the database (supabase/schema.sql), not just in the screens.
import { createClient } from '@supabase/supabase-js';

const BUCKET = 'project-files';

export function createSupabaseStore({ url, key, domain }) {
  const sb = createClient(url, key, { auth: { persistSession: true, storageKey: 'ao-auth' } });
  let me = null;
  let settings = { practice: 'Architects Office' };
  const listeners = new Set();
  let channel = null;

  const emailFor = u => (String(u).includes('@') ? String(u).trim() : `${String(u).trim().toLowerCase()}@${domain || 'office.local'}`);
  const fail = (error) => { if (error) throw new Error(error.message); };

  const toProject = r => r && ({ ...r.doc, id: r.id, number: r.number, members: r.members || [], createdAt: r.created_at, updatedAt: r.updated_at });
  const toRecord = r => r && ({ ...r.doc, id: r.id, projectId: r.project_id, userId: r.user_id, restricted: r.restricted, createdAt: r.created_at, updatedAt: r.updated_at });

  async function loadMe() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { me = null; return null; }
    const { data, error } = await sb.from('profiles').select('*').eq('id', user.id).single();
    fail(error);
    if (!data.active) { await sb.auth.signOut(); throw new Error('This account has been switched off by a manager.'); }
    me = { id: data.id, username: data.username, name: data.name, role: data.role, perms: data.perms || [], active: data.active };
    const s = await sb.from('app_settings').select('doc').eq('id', 1).maybeSingle();
    if (s.data) settings = { ...settings, ...s.data.doc };
    listen();
    return me;
  }

  function listen() {
    if (channel) return;
    channel = sb.channel('ao-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, p => emit({ remote: true, projectId: p.new?.id || p.old?.id }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'records' }, p => emit({ remote: true, projectId: p.new?.project_id || p.old?.project_id }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => emit({ remote: true, messages: true }))
      .subscribe();
  }
  const emit = what => listeners.forEach(fn => fn(what));

  const api = {
    mode: 'supabase',
    async init() { try { return await loadMe(); } catch { return null; } },
    me: () => me,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    settings: () => settings,
    async saveSettings(s) {
      settings = { ...settings, ...s };
      fail((await sb.from('app_settings').upsert({ id: 1, doc: settings })).error);
      emit({});
    },

    async login(username, password) {
      const { error } = await sb.auth.signInWithPassword({ email: emailFor(username), password });
      if (error) throw new Error('Username or password not recognised.');
      return loadMe();
    },
    async logout() {
      if (channel) { await sb.removeChannel(channel); channel = null; }
      await sb.auth.signOut(); me = null;
    },
    async changeOwnPassword(password) { fail((await sb.auth.updateUser({ password })).error); },

    async listUsers() {
      const { data, error } = await sb.from('profiles').select('*').order('name');
      fail(error);
      let rates = {};
      if (me?.role === 'manager') {
        const r = await sb.from('staff_rates').select('*');
        (r.data || []).forEach(x => { rates[x.user_id] = Number(x.rate); });
      }
      return data.map(u => ({ id: u.id, username: u.username, name: u.name, role: u.role, perms: u.perms || [], active: u.active, rate: rates[u.id] ?? 0 }));
    },
    async saveUser(user, password) {
      let id = user.id;
      if (!id) {
        // A second client, so creating someone else's login doesn't sign the manager out.
        const tmp = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'ao-tmp' } });
        const { data, error } = await tmp.auth.signUp({ email: emailFor(user.username), password, options: { data: { username: user.username, name: user.name } } });
        fail(error);
        id = data.user.id;
      } else if (password && id === me.id) {
        await api.changeOwnPassword(password);
      } else if (password) {
        throw new Error('For security, staff change their own password from Settings (or reset it in the Supabase dashboard).');
      }
      fail((await sb.from('profiles').update({ username: user.username, name: user.name, role: user.role, perms: user.perms, active: user.active !== false }).eq('id', id)).error);
      fail((await sb.from('staff_rates').upsert({ user_id: id, rate: Number(user.rate) || 0 })).error);
      return { ...user, id };
    },

    async listProjects() {
      const { data, error } = await sb.from('projects').select('*').order('number', { ascending: false });
      fail(error);
      return data.map(toProject);
    },
    async getProject(id) {
      const { data, error } = await sb.from('projects').select('*').eq('id', id).maybeSingle();
      fail(error);
      return toProject(data);
    },
    async previewNumber() {
      const { data, error } = await sb.rpc('preview_project_number');
      fail(error);
      return data;
    },
    async createProject(doc) {
      const { members = [], ...rest } = doc;
      const { data, error } = await sb.rpc('create_project', { p_doc: rest, p_members: members });
      fail(error);
      return toProject(data);
    },
    async patchProject(id, patch) {
      const { data, error } = await sb.rpc('patch_project', { p_id: id, p_patch: patch });
      fail(error);
      return toProject(data);
    },

    async list(col, projectId) {
      let q = sb.from('records').select('*').eq('col', col);
      if (projectId) q = q.eq('project_id', projectId);
      const { data, error } = await q.order('created_at');
      fail(error);
      return data.map(toRecord);
    },
    async put(col, doc) {
      const { id, projectId, userId, restricted, createdAt, updatedAt, ...rest } = doc;
      const row = { col, project_id: projectId, user_id: userId || me.id, restricted: !!restricted, doc: rest, updated_at: new Date().toISOString() };
      if (id) row.id = id;
      const { data, error } = await sb.from('records').upsert(row).select().single();
      fail(error);
      return toRecord(data);
    },
    async remove(col, id) {
      if (col === 'files') {
        const { data } = await sb.from('records').select('doc').eq('id', id).maybeSingle();
        if (data?.doc?.path) await sb.storage.from(BUCKET).remove([data.doc.path]);
      }
      fail((await sb.from('records').delete().eq('id', id)).error);
    },

    async uploadFile(projectId, folder, file, restricted = false) {
      const id = crypto.randomUUID();
      const safe = file.name.replace(/[^\w.\- ]+/g, '_');
      const path = `${projectId}/${restricted ? 'restricted/' : ''}${id}/${safe}`;
      fail((await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type || 'application/octet-stream' })).error);
      return api.put('files', { id, projectId, folder, name: file.name, size: file.size, mime: file.type, path, restricted });
    },
    // Sends through the send-email Edge Function (supabase/functions/send-email).
    async sendEmail(payload) {
      const { data, error } = await sb.functions.invoke('send-email', { body: payload });
      if (error) {
        let msg = error.message;
        try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* keep message */ }
        throw new Error('Email not sent: ' + msg);
      }
      return data;
    },
    // Direct messages between team members (table "messages", visible only to sender and recipient).
    async listMessages() {
      const { data, error } = await sb.from('messages').select('*').or(`to_user.eq.${me.id},from_user.eq.${me.id}`).order('created_at', { ascending: false }).limit(300);
      fail(error);
      return data.map(m => ({ id: m.id, from: m.from_user, to: m.to_user, body: m.body, projectId: m.project_id, kind: m.kind, ref: m.ref, createdAt: m.created_at, readAt: m.read_at }));
    },
    async sendMessage({ to, body, projectId = null, kind = 'message', ref = null }) {
      fail((await sb.from('messages').insert({ from_user: me.id, to_user: to, body, project_id: projectId, kind, ref })).error);
    },
    async markRead(id) { fail((await sb.from('messages').update({ read_at: new Date().toISOString() }).eq('id', id).eq('to_user', me.id)).error); },
    async portalComment(token, { id, text, name }) {
      fail((await sb.rpc('portal_comment', { p_token: token, p_id: id || null, p_text: text, p_name: name })).error);
      return true;
    },
    async portalVariation(token, id, { decision, name, signature, comments }) {
      fail((await sb.rpc('portal_variation', { p_token: token, p_id: id, p_decision: decision, p_name: name, p_signature: signature || '', p_comments: comments || '' })).error);
      return true;
    },
    // Client portal: anonymous access through security-definer functions (see schema.sql).
    async portalGet(token) {
      const { data, error } = await sb.rpc('portal_get', { p_token: token });
      fail(error);
      return data;
    },
    async portalApprove(token, id, { status, name, comments, signature }) {
      fail((await sb.rpc('portal_approve', { p_token: token, p_id: id, p_status: status, p_name: name, p_comments: comments || '', p_signature: signature || '' })).error);
      return true;
    },
    async portalFile(token, fileId) {
      const { data, error } = await sb.functions.invoke('portal-file', { body: { token, fileId } });
      if (error || !data?.url) throw new Error('File not available');
      return (await fetch(data.url)).blob();
    },
    async fileBlob(doc) {
      const { data, error } = await sb.storage.from(BUCKET).download(doc.path);
      fail(error);
      return data;
    },
  };
  return api;
}
