// Pembayaran manual: rekening tujuan + dua jalur konfirmasi (unggah bukti di portal, atau chat WhatsApp / Telegram).
import { useEffect, useState, type FormEvent } from 'react';
import { uploadProof, errText, rp } from './api';
import { BANK, PROOF_MAX_BYTES } from '../../../shared/billing';
import { CONTACT } from '../../../shared/siteFacts';

const STEPS = ['Daftar', 'Pilih paket', 'Transfer', 'Konfirmasi', 'Aktif'];
export const Steps = ({ now }: { now: number }) => (
  <ol className="pt-steps" aria-label="Alur pemesanan">{STEPS.map((s, i) => <li key={s} className={i < now ? 'done' : i === now ? 'now' : ''} aria-current={i === now ? 'step' : undefined}><i>{i + 1}</i>{s}</li>)}</ol>
);

function Copy({ text, label }: { text: string; label: string }) {
  const [st, setSt] = useState('');
  const copy = () => navigator.clipboard.writeText(text).then(() => setSt('Tersalin'), () => setSt('Gagal menyalin'));
  return <button type="button" className="btn" onClick={copy} aria-live="polite">{st || label}</button>;
}

export function PayPanel({ inv, name, rejected, onSent }: { inv: Record<string, any>; name: string; rejected?: string; onSent: () => void }) {
  const [wa, setWa] = useState(CONTACT.whatsapp);
  // Nomor WhatsApp mengikuti Admin → Pengaturan (sama dengan landing page); bawaan dari shared/siteFacts.
  useEffect(() => { fetch('/api/public/content').then(r => r.json()).then(d => { const n = String(d?.settings?.contact?.whatsapp || '').replace(/\D/g, ''); if (n) setWa(n); }).catch(() => {}); }, []);
  const [file, setFile] = useState<File | null>(null), [sender, setSender] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const rest = Number(inv.amount) - Number(inv.paid_amount);
  const msg = `Halo RUtusdev, saya ${name} sudah transfer untuk tagihan ${inv.invoice_no} sebesar ${rp(rest)} ke ${BANK.name} a.n. ${BANK.holder}. Bukti transfer saya lampirkan.`;
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (!sender.trim() || !file) return setErr('Isi nama pemilik rekening pengirim dan pilih berkas bukti.');
    if (file.size > PROOF_MAX_BYTES) return setErr('Ukuran berkas maksimal 5 MB.');
    setBusy(true);
    try { await uploadProof(inv.id, file, sender.trim()); onSent(); }
    catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  }
  return (
    <div className="pt-pay">
      <div className="pt-bank">
        <p>Transfer ke {BANK.name}</p>
        <b>{BANK.number}</b>
        <p>a.n. {BANK.holder}</p>
        <p>Nominal</p>
        <b>{rp(rest)}</b>
        <p>Tulis {inv.invoice_no} di berita transfer.</p>
        <div><Copy text={BANK.number} label="Salin rekening" /> <Copy text={String(rest)} label="Salin nominal" /></div>
      </div>
      <div>
        <h3>Unggah bukti transfer</h3>
        {rejected && <p className="pt-err">Bukti sebelumnya ditolak: {rejected}</p>}
        <form onSubmit={submit} noValidate>
          <label>Nama pemilik rekening pengirim<input value={sender} maxLength={120} onChange={e => setSender(e.target.value)} /></label>
          <label>Bukti (JPG, PNG, WebP, atau PDF, maks. 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setFile(e.target.files?.[0] || null)} /></label>
          <button className="btn btn-blue" disabled={busy}>{busy ? 'Mengunggah…' : 'Kirim bukti'}</button>
          {err && <p className="pt-err" role="alert">{err}</p>}
        </form>
        <h3>Atau konfirmasi lewat chat</h3>
        <p className="pt-sm">Lampirkan foto bukti transfer di percakapan.</p>
        <div className="pt-actions">
          <a className="btn" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`}>WhatsApp</a>
          <a className="btn" target="_blank" rel="noopener noreferrer" href={`https://t.me/${CONTACT.telegramUser}?text=${encodeURIComponent(msg)}`}>Telegram</a>
          <Copy text={msg} label="Salin pesan" />
        </div>
      </div>
    </div>
  );
}
