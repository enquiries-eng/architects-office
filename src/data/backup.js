// Backup: everything you can see (projects, records, users, settings) plus every file, in one zip.
import JSZip from 'jszip';

const COLS = ['entries', 'files', 'timelogs', 'activity'];
const safeName = s => String(s).replace(/[^\w.\- ]+/g, '_').slice(0, 80);

export async function makeBackup(store, onProgress = () => {}) {
  const zip = new JSZip();
  const data = { app: 'Architects Office', version: 1, createdAt: new Date().toISOString(), mode: store.mode, settings: store.settings() };
  data.projects = await store.listProjects();
  data.users = await store.listUsers();
  for (const c of COLS) data[c] = await store.list(c);
  if (store.rawDump) data.raw = await store.rawDump();
  zip.file('data.json', JSON.stringify(data, null, 1));
  const missing = [];
  let i = 0;
  for (const f of data.files) {
    onProgress(++i, data.files.length);
    try {
      const blob = await store.fileBlob(f);
      if (blob) zip.file(`files/${f.id}__${safeName(f.name)}`, blob); else missing.push(f.name);
    } catch { missing.push(f.name); }
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return { blob, counts: { projects: data.projects.length, files: data.files.length - missing.length }, missing };
}

/** Restore a backup into the on-device (demo) store. Replaces everything on this device. */
export async function restoreBackup(store, file) {
  if (!store.restore) throw new Error('Restoring is only possible in the on-device mode. For the shared database, use Supabase backups.');
  const zip = await JSZip.loadAsync(file);
  const data = JSON.parse(await zip.file('data.json').async('string'));
  if (data.app !== 'Architects Office' || !data.raw) throw new Error('This backup was not made in on-device mode, so it cannot be restored here.');
  const blobs = {};
  for (const name of Object.keys(zip.files).filter(n => n.startsWith('files/') && !zip.files[n].dir)) {
    const id = name.slice(6).split('__')[0];
    blobs[id] = await zip.file(name).async('blob');
  }
  await store.restore(data.raw, blobs);
  return { projects: data.raw.projects.length, files: Object.keys(blobs).length };
}

export function lastBackup() { try { return localStorage.getItem('ao.lastBackup') || ''; } catch { return ''; } }
export function setLastBackup(d) { try { localStorage.setItem('ao.lastBackup', d); } catch { /* ignore */ } }
