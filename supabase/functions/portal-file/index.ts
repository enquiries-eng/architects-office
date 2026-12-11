// Architects Office client portal: gives a short-lived download link for a file the practice has shared.
// Uses the project's portal token; never exposes files that are not marked shared.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let body: { token?: string; fileId?: string };
  try { body = await req.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const token = String(body.token ?? ''), fileId = String(body.fileId ?? '');
  if (token.length < 32 || !/^[0-9a-f-]{36}$/i.test(fileId)) return json({ error: 'Not found' }, 404);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: project } = await admin.from('projects').select('id, doc').eq('doc->portal->>token', token).maybeSingle();
  if (!project || project.doc?.portal?.enabled !== true) return json({ error: 'Not found' }, 404);
  const { data: file } = await admin.from('records').select('doc, restricted').eq('id', fileId).eq('project_id', project.id).eq('col', 'files').maybeSingle();
  if (!file || file.restricted || file.doc?.shared !== true || !file.doc?.path) return json({ error: 'Not found' }, 404);

  const { data, error } = await admin.storage.from('project-files').createSignedUrl(file.doc.path, 300, { download: file.doc.name });
  if (error) return json({ error: 'Could not prepare the file' }, 500);
  return json({ url: data.signedUrl });
});
