import { useState } from 'react';
import Reveal from './Reveal';
import { KATALOG, KATALOG_NOTE, ICON_SVG, KEBUTUHAN, PROMO_SHORT, needView, type KCat } from '../../shared/katalog';
import { pickService } from './formPick';
import { KATALOG_PDF } from '../../shared/siteFacts';

// Satu pintu "Layanan & harga" (menggantikan carousel Katalog + tab Paket Mulai/Studio/Custom).
// Urutan: (1) pemilih "usaha saya butuh apa?", (2) pembuatan, (3) setelah live, (4) jaminan & ketentuan (bukan harga, dipisah dari kartu harga).
// Harga promo dan harga normal selalu tampil berdampingan. Semua angka berasal dari shared/katalog.ts.

const Ico = ({ k, cls }: { k: string; cls: string }) => (
  <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={cls === 'kc-wm' ? 1.2 : 1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICON_SVG[k] }} />
);

function Tile({ k }: { k: KCat }) {
  return (
    <li className="lh-li">
      <a className="kc" href={`/layanan/${k.slug}`} aria-label={`${k.short}. ${k.headNormal ? `Promo ${k.headline}, normal ${k.headNormal}` : k.headline}. Lihat detail`}>
        <Ico k={k.icon} cls="kc-wm" />
        <span className="kc-top"><span className="kc-ico" aria-hidden="true"><Ico k={k.icon} cls="" /></span><span className="kc-no">{k.no}</span></span>
        <h4>{k.short}</h4>
        {k.headNormal
          ? <span className="kc-pn"><span className="kc-price"><small>Promo</small>{k.headline}</span><span className="kc-norm"><small>Normal</small>{k.headNormal}</span></span>
          : <span className="kc-pn"><span className="kc-price">{k.headline}</span></span>}
        <span className="kc-sum">{k.summary}</span>
        <span className="kc-go">Lihat detail &amp; perbandingan <i aria-hidden="true">→</i></span>
      </a>
    </li>
  );
}

function Picker() {
  const [sel, setSel] = useState('');
  const v = KEBUTUHAN.find(n => n.id === sel);
  const r = v ? needView(v) : null;
  return (
    <div className="lh-pick">
      <fieldset className="lh-opts">
        <legend>Usaha saya butuh apa?</legend>
        {KEBUTUHAN.map(n => (
          <label key={n.id} className={'lh-opt' + (sel === n.id ? ' on' : '')}>
            <input type="radio" name="kebutuhan" value={n.id} checked={sel === n.id} onChange={() => setSel(n.id)} />
            <span>{n.q}</span>
          </label>
        ))}
        <p className="lh-unsure">Belum yakin? <a href="#contact" onClick={() => pickService('konsultasi')}>Ceritakan kebutuhan Anda</a> dan kami bantu memilih.</p>
      </fieldset>
      <div className="lh-res" aria-live="polite">
        {r ? (
          <>
            <p className="lh-k">Yang cocok untuk Anda</p>
            <h3>{r.cat.short}</h3>
            <p className="lh-why">{r.need.why}</p>
            <p className="lh-k">Mulai dari paket <b>{r.item.n}</b></p>
            <div className={'lh-prices' + (r.normal ? '' : ' one')}>
              <div><small>{r.normal ? 'Promo' : 'Tarif'}</small><b>{r.promo}</b></div>
              {r.normal && <div><small>Normal</small><b>{r.normal}</b></div>}
            </div>
            {r.hosting && <p className="lh-host">Hosting minimum: {r.hosting}</p>}
            <div className="lh-act">
              <a className="btn btn-white" href="#contact" onClick={() => pickService(r.cat.slug)}>Pilih ini di formulir</a>
              <a className="btn btn-ghost" href={`/layanan/${r.cat.slug}`}>Bandingkan paket</a>
            </div>
          </>
        ) : (
          <>
            <p className="lh-k">Rekomendasi</p>
            <h3>Pilih situasi yang paling mirip</h3>
            <p className="lh-why">Kami tunjukkan jenis layanan, paket awal, harga promo dan harga normalnya, serta hosting yang dibutuhkan.</p>
          </>
        )}
      </div>
    </div>
  );
}

export default function Catalog() {
  const grp = (g: KCat['group']) => KATALOG.filter(k => k.group === g);
  return (
    <section className="light kat" id="layanan" data-nav="light">
      <span id="catalog" aria-hidden="true" /><span id="packages" aria-hidden="true" />
      <div className="wrap">
        <Reveal>
          <p className="pill">Layanan &amp; harga</p>
          <h2><b>Pilih sesuai kebutuhan usaha Anda.</b> <span>Harga promo dan normal terlihat sejak awal.</span></h2>
          <p className="lead dim">Biaya pembuatan, domain, hosting/cloud, dan pemeliharaan dipisahkan, jadi Anda hanya membayar yang benar-benar dibutuhkan.</p>
        </Reveal>

        <Picker />

        <aside className="kt-note lh-note"><span aria-hidden="true">i</span><p><b>Cara membaca harga.</b> {PROMO_SHORT} Harga final selalu tertulis di penawaran.</p></aside>

        <h3 className="lh-h">Pembuatan website &amp; aplikasi</h3>
        <ul className="lh-grid">{grp('buat').map(k => <Tile key={k.slug} k={k} />)}</ul>

        <h3 className="lh-h">Setelah website live</h3>
        <ul className="lh-grid lh-grid-3">{grp('setelah').map(k => <Tile key={k.slug} k={k} />)}</ul>

        <h3 className="lh-h">Jaminan &amp; ketentuan <small>bukan daftar harga</small></h3>
        <ul className="lh-trust">{grp('jaminan').map(k => (
          <li key={k.slug}><a href={`/layanan/${k.slug}`}><span className="lh-t-ico" aria-hidden="true"><Ico k={k.icon} cls="" /></span><span><b>{k.short}</b><small>{k.headline}</small></span><i aria-hidden="true">→</i></a></li>
        ))}</ul>

        <p className="small kat-note">{KATALOG_NOTE}</p>
        <p className="lh-dl"><a className="btn btn-blue" href={KATALOG_PDF.url} target="_blank" rel="noopener">{KATALOG_PDF.label} (PDF)</a><span>Katalog lengkap layanan dan harga, bisa dibaca offline atau dibagikan.</span></p>
        <p className="links"><a href="/layanan">Lihat semua layanan &amp; tabel perbandingan <i>→</i></a><a href="/cara-kerja">Cara kerja &amp; alur biaya <i>→</i></a><a href="#contact">Minta penawaran <i>→</i></a></p>
      </div>
    </section>
  );
}
