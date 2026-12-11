// Picks the store: Supabase when connection details are set, otherwise the on-device demo.
import { createLocalStore } from './local.js';
import { createSupabaseStore } from './supabase.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, LOGIN_DOMAIN } from '../config.js';

export function connectionSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('ao.connection') || '{}'); } catch { /* ignore */ }
  return {
    url: saved.url ?? SUPABASE_URL,
    key: saved.key ?? SUPABASE_ANON_KEY,
    domain: saved.domain ?? LOGIN_DOMAIN,
  };
}

export function saveConnectionSettings(s) {
  try { localStorage.setItem('ao.connection', JSON.stringify(s)); } catch { /* ignore */ }
}

export async function openStore() {
  const c = connectionSettings();
  if (c.url && c.key) {
    return createSupabaseStore(c);
  }
  return createLocalStore();
}
