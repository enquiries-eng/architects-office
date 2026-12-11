// Architects Office: sends email for signed-in, active staff through Resend (https://resend.com).
// Secrets (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY  an API key with sending access
//   EMAIL_FROM      e.g. "Your Practice <office@yourpractice.co.uk>" (a domain verified in Resend)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const isEmail = (s: unknown) => typeof s === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
const list = (v: unknown) => (Array.isArray(v) ? v : []).filter(isEmail).slice(0, 20) as string[];

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  // Only signed-in staff whose account is active may send.
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return json({ error: 'Not signed in' }, 401);
  const { data: profile } = await sb.from('profiles').select('active, name').eq('id', user.id).single();
  if (!profile?.active) return json({ error: 'Account not active' }, 403);

  const key = Deno.env.get('RESEND_API_KEY'), from = Deno.env.get('EMAIL_FROM');
  if (!key || !from) return json({ error: 'Email sending is not set up (RESEND_API_KEY / EMAIL_FROM)' }, 500);

  let p: Record<string, unknown>;
  try { p = await req.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const to = list(p.to), cc = list(p.cc), bcc = list(p.bcc);
  const subject = String(p.subject ?? '').slice(0, 300);
  const text = String(p.text ?? '').slice(0, 50000);
  if (!to.length || !subject) return json({ error: 'A recipient and a subject are needed' }, 400);
  const attachments = (Array.isArray(p.attachments) ? p.attachments : []).slice(0, 10)
    .map((a: any) => ({ filename: String(a.filename ?? 'attachment.pdf').slice(0, 150), content: String(a.content ?? '') }));
  if (attachments.reduce((t, a) => t + a.content.length, 0) > 12_000_000) return json({ error: 'Attachments too large' }, 413);

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from, to, cc: cc.length ? cc : undefined, bcc: bcc.length ? bcc : undefined,
      reply_to: isEmail(p.replyTo) ? p.replyTo : undefined, subject, text, attachments: attachments.length ? attachments : undefined,
      headers: { 'X-Sent-By': `Architects Office (${profile.name || user.email})` },
    }),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: out?.message || `Email provider error ${r.status}` }, 502);
  return json({ id: out.id });
});
