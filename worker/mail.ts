// Pengiriman email transaksional lewat Brevo (REST API v3): verifikasi akun pelanggan & notifikasi lead.
// Secret: BREVO_API_KEY. Alamat pengirim (NOTIFY_FROM, mis. "RUtusdev <leads@rutusdev.com>") harus sudah
// terdaftar sebagai Sender / domain terverifikasi di Brevo (Senders, domains & dedicated IPs), kalau tidak Brevo menolak (400).
// Docs: https://developers.brevo.com/reference/sendtransacemail
export interface MailEnv { BREVO_API_KEY?: string; NOTIFY_FROM?: string }

const FALLBACK_FROM = 'RUtusdev <halo@rutusdev.com>';
const ADDR = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

// "Nama <alamat@domain>" atau "alamat@domain" → bentuk sender Brevo { name?, email }.
export function parseSender(raw: string | undefined): { name?: string; email: string } {
  for (const v of [raw, FALLBACK_FROM]) {
    const s = (v || '').trim();
    const m = s.match(/^(.*?)\s*<([^<>]+)>$/);
    const email = (m ? m[2] : s).trim(), name = m ? m[1].replace(/^"|"$/g, '').trim() : '';
    if (ADDR.test(email)) return name ? { name, email } : { email };
  }
  return { name: 'RUtusdev', email: 'halo@rutusdev.com' };
}

// true = Brevo menerima pesan (201). Kegagalan hanya dicatat di log (tanpa isi kunci / isi email).
export async function sendMail(env: MailEnv, m: { to: string[]; subject: string; html: string; replyTo?: string }): Promise<boolean> {
  if (!env.BREVO_API_KEY) return false;
  const to = m.to.filter(a => ADDR.test(a)).map(email => ({ email }));
  if (!to.length) return false;
  const body: Record<string, unknown> = { sender: parseSender(env.NOTIFY_FROM), to, subject: m.subject, htmlContent: m.html };
  if (m.replyTo && ADDR.test(m.replyTo)) body.replyTo = { email: m.replyTo };
  const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(8000) }).catch(e => { console.error('brevo: tidak terjangkau', e); return null; });
  if (!r) return false;
  if (!r.ok) {
    const x = (await r.json().catch(() => ({}))) as { code?: string; message?: string };
    console.error('brevo: gagal', r.status, x.code || '', (x.message || '').slice(0, 200));
  }
  return r.ok;
}
