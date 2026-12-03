import type { Can, Me } from './types';
import { fdt } from './meta';

export default function Security({ me }: { me: Me; can?: Can; onChanged?: () => void; onLogout?: () => void }) {
  return <>
    <h1>Keamanan &amp; Akses</h1>
    <section className="box" style={{ margin: '16px 0' }}>
      <h3>Identitas administrator</h3>
      <div className="row"><div><b>{me.email}</b><small>Identitas terverifikasi oleh Cloudflare Access</small></div><span style={{ color: '#047857' }}>Terverifikasi</span></div>
      <div className="row"><div>Peran aplikasi</div><small>Administrator</small></div>
      <div className="row"><div>Login / sesi diterbitkan</div><small>{fdt(me.session?.issued_at)}</small></div>
      <div className="row"><div>Sesi berakhir</div><small>{fdt(me.session?.expires_at)}</small></div>
      <div className="row"><div>IP / perangkat</div><small title={me.session?.user_agent}>{me.session?.ip || '–'} · {me.session?.user_agent || '–'}</small></div>
      <p className="dim" style={{ marginTop: 12 }}>Login, verifikasi dua langkah (MFA), masa sesi, dan pencabutan sesi sekarang dikelola melalui Cloudflare Zero Trust. Perubahan email yang diizinkan dilakukan pada policy aplikasi Access, bukan dari panel ini.</p>
      <p className="dim">Untuk mengakhiri sesi, gunakan tombol Keluar di kanan atas.</p>
    </section>
  </>;
}
