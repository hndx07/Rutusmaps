import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTurnstileKey } from '../turnstile';
import { post, setToken, errText, ApiError } from './api';
import { useCaptcha } from '../useCaptcha';
import { PASSWORD_MIN, PASSWORD_MAX } from '../../../shared/billing';
import { AuthCard, type AuthMode } from './AuthCard';

// Widget Turnstile per formulir. Server memeriksa "action" (register/recover/resend); login meneruskan token ke Supabase (tanpa action).
// `active` = panel formulir sedang tampil (kartu Masuk/Daftar memuat dua formulir sekaligus): widget dirender saat pertama aktif,
// dan token disegarkan tiap panel aktif lagi karena token hanya berlaku sekali / singkat.
function usePortalCaptcha(action?: string, active = true) {
  const { key, state } = useTurnstileKey();
  return { ...useCaptcha(state === 'ready' ? key : '', active, action), missing: state === 'missing' };
}
const WAIT = 'Selesaikan verifikasi keamanan untuk melanjutkan.';
const capNote = (c: { missing: boolean; blocked: boolean }) => c.missing ? 'Verifikasi keamanan belum aktif di situs ini. Silakan hubungi kami lewat email.'
  : c.blocked ? 'Verifikasi keamanan tidak dapat dimuat. Nonaktifkan pemblokir iklan untuk situs ini atau hubungi kami.' : '';

const Card = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => (
  <div className="pt-auth"><h1>{title}</h1>{sub && <p className="pt-sub">{sub}</p>}{children}</div>
);
type Nav = { go: (p: string) => void };
const A = ({ to, go, children }: { to: string; go: (p: string) => void; children: ReactNode }) => <a href={to} onClick={e => { e.preventDefault(); go(to); }}>{children}</a>;

const Eye = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {off ? <><path d="M3 3l18 18" /><path d="M10.6 5.1A9.8 9.8 0 0112 5c5 0 8.5 4 9.5 7a11.7 11.7 0 01-2.6 3.9M6.7 6.7A11.8 11.8 0 002.5 12c1 3 4.5 7 9.5 7 1.6 0 3-.4 4.2-1" /><path d="M9.9 9.9a3 3 0 004.2 4.2" /></>
      : <><path d="M2.5 12C3.5 9 7 5 12 5s8.5 4 9.5 7c-1 3-4.5 7-9.5 7s-8.5-4-9.5-7z" /><circle cx="12" cy="12" r="3" /></>}
  </svg>
);
// Isian kata sandi dengan tombol tampil/sembunyikan.
function PasswordInput({ value, onChange, autoComplete, max, label }: { value: string; onChange: (v: string) => void; autoComplete: string; max?: number; label: string }) {
  const [show, setShow] = useState(false);
  return (
    <span className="pa-inp">
      <input type={show ? 'text' : 'password'} value={value} maxLength={max} onChange={e => onChange(e.target.value)} autoComplete={autoComplete} aria-label={label} required />
      <button type="button" className="pa-eye" onClick={() => setShow(v => !v)} aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} aria-pressed={show}><Eye off={show} /></button>
    </span>
  );
}
const Head = ({ title, sub }: { title: string; sub: string }) => (
  <div className="pa-head"><img src="/logo-mark.svg" alt="" width="52" height="36" /><h3 className="pa-title">{title}</h3><p className="pa-sub">{sub}</p></div>
);

function LoginPane({ go, onAuthed, active }: Nav & { onAuthed: () => void; active: boolean }) {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(false);
  const cap = usePortalCaptcha(undefined, active);
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setCode('');
    const captcha = cap.token;
    if (!captcha) return setErr(WAIT);
    setBusy(true);
    try { const d = await post<{ access_token: string }>('login', { email, password: pw, captcha }, false); setToken(d.access_token); onAuthed(); }
    catch (e2) { setCode(e2 instanceof ApiError ? e2.code : ''); setErr(errText(e2)); setPw(''); cap.reset(); }
    finally { setBusy(false); }
  }
  return (
    <div className="pa-wrap">
      <Head title="Masuk ke portal" sub="Kelola paket, pesanan, tagihan, dan pemakaian layanan Anda." />
      <form className="pa-form" onSubmit={submit} noValidate>
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" placeholder="nama@perusahaan.com" required /></label>
        <label>Kata sandi<PasswordInput value={pw} onChange={setPw} autoComplete="current-password" label="Kata sandi" /></label>
        <div className="pa-cap" ref={cap.box} />
        {(err || capNote(cap)) && <p className="pa-err" role="alert">{err || capNote(cap)}</p>}
        <button className="pa-submit" disabled={busy || !cap.token}>{busy ? 'Memproses…' : 'Masuk'}</button>
        {!cap.token && !capNote(cap) && <p className="pa-links" role="status">{WAIT}</p>}
        {code === 'not_verified' && <p className="pa-links"><A to="/portal/kirim-ulang" go={go}>Kirim ulang email verifikasi</A></p>}
      </form>
      <p className="pa-links"><A to="/portal/lupa" go={go}>Lupa kata sandi?</A></p>
    </div>
  );
}

function RegisterPane({ go, active }: Nav & { active: boolean }) {
  const [f, setF] = useState({ name: '', email: '', whatsapp: '', pw: '', pw2: '', terms: false, website: '' });
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  const cap = usePortalCaptcha('register', active && !done);
  const set = (k: string, v: unknown) => setF(p => ({ ...p, [k]: v }));
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (!f.name.trim() || !/^\S+@\S+\.\S+$/.test(f.email)) return setErr('Isi nama dan email yang valid.');
    if (f.pw.length < PASSWORD_MIN || f.pw.length > PASSWORD_MAX) return setErr(`Kata sandi ${PASSWORD_MIN}–${PASSWORD_MAX} karakter.`);
    if (f.pw !== f.pw2) return setErr('Konfirmasi kata sandi tidak sama.');
    if (!f.terms) return setErr('Setujui ketentuan layanan untuk melanjutkan.');
    const captcha = cap.token; if (!captcha) return setErr(WAIT);
    setBusy(true);
    try { await post('register', { name: f.name, email: f.email, whatsapp: f.whatsapp, password: f.pw, terms: true, website: f.website, 'cf-turnstile-response': captcha }, false); setDone(true); }
    catch (e2) { setErr(errText(e2)); cap.reset(); }
    finally { setBusy(false); }
  }
  if (done) return (
    <div className="pa-wrap pa-done">
      <Head title="Cek email Anda" sub={`Jika pendaftaran dapat diproses, kami mengirim tautan verifikasi ke ${f.email}. Buka tautan itu untuk mengaktifkan akun, lalu masuk.`} />
      <p className="pa-links"><A to="/portal/login" go={go}>Ke halaman masuk</A> · <A to="/portal/kirim-ulang" go={go}>Belum menerima email?</A></p>
    </div>
  );
  return (
    <div className="pa-wrap pa-wrap--wide">
      <Head title="Daftar akun pelanggan" sub="Silakan daftar jika ingin berlangganan cloud bulanan." />
      <form className="pa-form" onSubmit={submit} noValidate>
        <div className="pa-two">
          <label>Nama<input value={f.name} maxLength={120} onChange={e => set('name', e.target.value)} autoComplete="name" required /></label>
          <label>Email<input type="email" value={f.email} maxLength={150} onChange={e => set('email', e.target.value)} autoComplete="email" required /></label>
        </div>
        <label>WhatsApp (opsional)<input value={f.whatsapp} maxLength={20} inputMode="tel" onChange={e => set('whatsapp', e.target.value)} autoComplete="tel" /></label>
        <div className="pa-two">
          <label>Kata sandi<PasswordInput value={f.pw} onChange={v => set('pw', v)} autoComplete="new-password" max={PASSWORD_MAX} label="Kata sandi" /><small>Minimal {PASSWORD_MIN} karakter.</small></label>
          <label>Ulangi kata sandi<PasswordInput value={f.pw2} onChange={v => set('pw2', v)} autoComplete="new-password" max={PASSWORD_MAX} label="Ulangi kata sandi" /></label>
        </div>
        <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={e => set('website', e.target.value)} />
        <label className="pa-chk"><input type="checkbox" checked={f.terms} onChange={e => set('terms', e.target.checked)} /><span>Saya menyetujui <a href="/layanan/ketentuan" target="_blank" rel="noopener">ketentuan kerja sama</a>.</span></label>
        <div className="pa-cap" ref={cap.box} />
        {(err || capNote(cap)) && <p className="pa-err" role="alert">{err || capNote(cap)}</p>}
        <button className="pa-submit" disabled={busy || !cap.token}>{busy ? 'Memproses…' : 'Daftar'}</button>
        {!cap.token && !capNote(cap) && <p className="pa-links" role="status">{WAIT}</p>}
      </form>
    </div>
  );
}

// Halaman /portal/login dan /portal/register: satu kartu, mode mengikuti alamat (tombol di panel mengganti alamat + animasi geser).
export function AuthScreen({ mode, go, onAuthed }: Nav & { mode: AuthMode; onAuthed: () => void }) {
  return (
    <>
      <AuthCard mode={mode} onModeChange={m => go(m === 'login' ? '/portal/login' : '/portal/register')}
        loginPane={<LoginPane go={go} onAuthed={onAuthed} active={mode === 'login'} />}
        registerPane={<RegisterPane go={go} active={mode === 'register'} />} />
      <a className="pa-back" href="/">← Kembali ke situs</a>
    </>
  );
}

// Formulir satu isian (email + Turnstile) untuk "lupa kata sandi" dan "kirim ulang verifikasi".
function EmailForm({ go, action, title, sub, ok }: Nav & { action: 'recover' | 'resend'; title: string; sub: string; ok: string }) {
  const [email, setEmail] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  const cap = usePortalCaptcha(action, !done);
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Isi email yang valid.');
    const captcha = cap.token; if (!captcha) return setErr(WAIT);
    setBusy(true);
    try { await post(action, { email, 'cf-turnstile-response': captcha }, false); setDone(true); }
    catch (e2) { setErr(errText(e2)); cap.reset(); }
    finally { setBusy(false); }
  }
  return (
    <Card title={title} sub={done ? ok : sub}>
      {!done && <form onSubmit={submit} noValidate>
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required /></label>
        <div ref={cap.box} />
        <button className="btn btn-blue" disabled={busy || !cap.token}>{busy ? 'Memproses…' : 'Kirim'}</button>
        {!cap.token && !capNote(cap) && <p className="pt-sm" role="status">{WAIT}</p>}
        {(err || capNote(cap)) && <p className="pt-err" role="alert">{err || capNote(cap)}</p>}
      </form>}
      <p className="pt-sm"><A to="/portal/login" go={go}>Kembali ke halaman masuk</A></p>
    </Card>
  );
}
export const Forgot = (p: Nav) => <EmailForm {...p} action="recover" title="Lupa kata sandi" sub="Masukkan email akun Anda. Kami kirim tautan untuk mengatur ulang kata sandi." ok="Jika email terdaftar, tautan atur ulang sudah dikirim. Periksa kotak masuk dan folder spam." />;
export const Resend = (p: Nav) => <EmailForm {...p} action="resend" title="Kirim ulang verifikasi" sub="Masukkan email yang Anda daftarkan. Kami kirim tautan verifikasi baru bila akun belum aktif." ok="Jika akun belum terverifikasi, tautan baru sudah dikirim. Periksa kotak masuk dan folder spam." />;

// Tautan verifikasi dari email: /portal/verify?t=signup|magiclink&h=<token_hash>. Token sekali pakai, jadi dikunci agar tidak dikirim dua kali.
export function Verify({ go }: Nav) {
  const [st, setSt] = useState<'busy' | 'ok' | 'err'>('busy'), ran = useRef(false);
  useEffect(() => {
    if (ran.current) return; ran.current = true;
    const q = new URLSearchParams(location.search), type = q.get('t') || 'signup', h = q.get('h') || '';
    history.replaceState(null, '', '/portal/verify'); // hapus token dari address bar
    if (!h) { setSt('err'); return; }
    post('verify', { type, token_hash: h }, false).then(() => setSt('ok')).catch(() => setSt('err'));
  }, []);
  return (
    <Card title={st === 'busy' ? 'Memverifikasi…' : st === 'ok' ? 'Email terverifikasi' : 'Verifikasi gagal'}
      sub={st === 'ok' ? 'Akun Anda aktif. Silakan masuk.' : st === 'err' ? 'Tautan tidak valid atau sudah kedaluwarsa.' : 'Mohon tunggu sebentar.'}>
      {st === 'ok' && <p><A to="/portal/login" go={go}>Masuk ke portal →</A></p>}
      {st === 'err' && <p className="pt-sm"><A to="/portal/kirim-ulang" go={go}>Kirim ulang email verifikasi</A></p>}
    </Card>
  );
}

export function Reset({ go }: Nav) {
  const [hash] = useState(() => new URLSearchParams(location.search).get('h') || '');
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  useEffect(() => { history.replaceState(null, '', '/portal/reset'); }, []);
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (pw.length < PASSWORD_MIN || pw.length > PASSWORD_MAX) return setErr(`Kata sandi ${PASSWORD_MIN}–${PASSWORD_MAX} karakter.`);
    if (pw !== pw2) return setErr('Konfirmasi kata sandi tidak sama.');
    setBusy(true);
    try { await post('reset', { token_hash: hash, password: pw }, false); setDone(true); }
    catch (e2) { setErr(errText(e2)); } finally { setBusy(false); }
  }
  if (!hash) return <Card title="Tautan tidak valid" sub="Minta tautan atur ulang baru."><p><A to="/portal/lupa" go={go}>Lupa kata sandi</A></p></Card>;
  if (done) return <Card title="Kata sandi diperbarui" sub="Semua sesi lama dikeluarkan. Silakan masuk dengan kata sandi baru."><p><A to="/portal/login" go={go}>Masuk →</A></p></Card>;
  return (
    <Card title="Atur kata sandi baru">
      <form onSubmit={submit} noValidate>
        <label>Kata sandi baru<input type="password" value={pw} maxLength={PASSWORD_MAX} onChange={e => setPw(e.target.value)} autoComplete="new-password" required /><small>Minimal {PASSWORD_MIN} karakter.</small></label>
        <label>Ulangi kata sandi<input type="password" value={pw2} maxLength={PASSWORD_MAX} onChange={e => setPw2(e.target.value)} autoComplete="new-password" required /></label>
        <button className="btn btn-blue" disabled={busy}>{busy ? 'Memproses…' : 'Simpan'}</button>
        {err && <p className="pt-err" role="alert">{err}</p>}
      </form>
    </Card>
  );
}
