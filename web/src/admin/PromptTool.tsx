import { useMemo, useState } from 'react';
import { api } from './api';
import { Status, useLoad } from './ui';
import type { Row } from './types';

// Pembuat prompt untuk AI agent. Murni sisi-klien: tidak menyimpan apa pun dan tidak memanggil AI.
// Tab ini hanya dirender untuk peran admin di App.tsx; kode berada di bundel /admin (di belakang Cloudflare Access), bukan bundel publik.
type Kind = 'places' | 'place_history' | 'articles';
const KINDS: [Kind, string][] = [['places', 'Tempat'], ['place_history', 'Dokumentasi Tahunan'], ['articles', 'Artikel & Editorial']];
const TONES = ['Informatif & netral (ala ensiklopedia)', 'Naratif & hangat (bercerita)', 'Ringkas & praktis (panduan)', 'Akademis populer (berbasis sumber)'];
const LENGTHS = ['300–500 kata', '600–900 kata', '1.000–1.500 kata', '1.500–2.500 kata'];
const ART_TYPES = ['sejarah', 'cerita-lokal', 'ulasan', 'panduan', 'tematik'];
const CHANGES = ['fasilitas', 'akses', 'kondisi-fisik', 'fungsi', 'konservasi', 'lingkungan', 'lainnya'];
const PREC: [string, string][] = [['year', 'Tahun'], ['month', 'Bulan (YYYY-MM)'], ['day', 'Tanggal lengkap (YYYY-MM-DD)']];

// Aturan Markdown = persis dialek renderer situs (worker/jm/util.ts renderMd).
const MD_RULES = `ATURAN MARKDOWN (renderer situs hanya mendukung ini, jangan pakai yang lain):
- Judul bagian pakai "# " (tampil sebagai H2) dan "## " (H3), "### " (H4). JANGAN tulis judul utama artikel di dalam isi; judul sudah ada di kolom Judul.
- Paragraf dipisah satu baris kosong. Tebal **teks**, miring *teks*, kode \`teks\`.
- Daftar poin "- item", daftar bernomor "1. item".
- Kutipan "> kalimat"; bila ada atribusi, tambahkan paragraf kutipan terakhir diawali "— Nama, sumber".
- Tabel gaya pipa: | Kolom | Kolom | lalu baris pemisah |---|---|.
- Garis pemisah "---". Tautan hanya [teks](https://…) atau [teks](/jalur-internal).
- Gambar HANYA bila saya berikan kunci uploads/…; format satu baris sendiri: ![teks alternatif deskriptif](uploads/xxx.webp "keterangan"). Jangan mengarang kunci gambar.
- Video: HANYA bila saya berikan tautan YouTube/TikTok/Instagram, tulis satu baris sendiri: @[video](https://tautan-persis-dari-saya "keterangan singkat"). Jangan mengarang atau menebak tautan video.
- DILARANG: HTML, emoji dekoratif, heading H1 di isi, catatan seperti "berikut hasilnya", penjelasan di luar blok keluaran.`;

const HONESTY = `ATURAN KEJUJURAN DATA:
- Gunakan HANYA fakta yang saya berikan di bagian DATA. Jangan mengarang tahun, nama, angka, kutipan, jam buka, harga, atau koordinat.
- Bila informasi penting belum ada, tulis penanda [PERLU VERIFIKASI: apa yang kurang] di tempat yang relevan, jangan ditebak.
- Pisahkan fakta terverifikasi dari tradisi lisan/klaim tak pasti ("menurut tutur setempat…").
- Tulis dalam bahasa Indonesia baku yang enak dibaca, tanpa klise promosi ("surga tersembunyi", "wajib dikunjungi").`;

const FORMAT = (labels: string[]) => `FORMAT KELUARAN (WAJIB):
Balas dengan SATU blok kode Markdown saja (diawali \`\`\`markdown dan diakhiri \`\`\`), tanpa teks apa pun di luar blok. Di dalamnya, tulis setiap kolom secara berurutan dengan penanda tepat seperti di bawah, satu penanda per baris, isi di baris berikutnya, agar mudah disalin ke kolom formulir admin:

${labels.map(l => `@@ ${l}`).join('\n')}

Kolom yang tidak relevan/kosong tetap ditulis penandanya dengan isi "-".`;

const Lbl = ({ t, children, hint }: { t: string; children: React.ReactNode; hint?: string }) => <label>{t}{children}{hint && <small style={{ color: 'var(--mute)', fontWeight: 400 }}>{hint}</small>}</label>;
const nm = (rows: Row[] | undefined, ids: string[]) => (rows || []).filter(r => ids.includes(r.id)).map(r => r.name || r.title);

export default function PromptTool() {
  const refs = useLoad<Record<string, Row[]>>(async () => {
    const o: Record<string, Row[]> = {};
    for (const k of ['regions', 'categories', 'sources', 'places']) o[k] = await api<Row[]>(k);
    return o;
  }, []);
  const [kind, setKind] = useState<Kind>('places'), [copied, setCopied] = useState(false);
  const [v, setV] = useState<Record<string, any>>({ tone: TONES[0], len: LENGTHS[1], artType: 'sejarah', change: 'fasilitas', prec: 'year', cats: [], srcs: [], plc: [] });
  const set = (k: string, x: unknown) => { setV(p => ({ ...p, [k]: x })); setCopied(false); };
  const text = (k: string, ph = '') => <input value={v[k] ?? ''} placeholder={ph} onChange={e => set(k, e.target.value)} />;
  const area = (k: string, ph = '', rows = 5) => <textarea rows={rows} value={v[k] ?? ''} placeholder={ph} onChange={e => set(k, e.target.value)} />;
  const sel = (k: string, opts: (string | [string, string])[]) => <select value={v[k]} onChange={e => set(k, e.target.value)}>{opts.map(o => { const [a, b] = Array.isArray(o) ? o : [o, o]; return <option key={a} value={a}>{b}</option>; })}</select>;
  const multi = (k: string, src: string) => <fieldset><legend>{k === 'cats' ? 'Kategori' : k === 'srcs' ? 'Sumber / referensi' : 'Tempat terkait'}</legend>
    {(refs.data?.[src] || []).map(x => <label className="c" key={x.id}><input type="checkbox" checked={(v[k] as string[]).includes(x.id)} onChange={e => set(k, e.target.checked ? [...v[k], x.id] : (v[k] as string[]).filter(i => i !== x.id))} />{x.name || x.title}</label>)}
    {!(refs.data?.[src] || []).length && <small>Belum ada data.</small>}</fieldset>;

  const prompt = useMemo(() => {
    const R = refs.data || {}, line = (l: string, x: unknown) => (String(x ?? '').trim() ? `- ${l}: ${String(x).trim()}` : `- ${l}: (belum ada)`);
    const today = new Date().toISOString().slice(0, 10);
    const srcRows = (R.sources || []).filter(s => (v.srcs as string[]).includes(s.id)).map(s => `  • ${s.title}${s.publisher ? ' — ' + s.publisher : ''}${s.source_type ? ' [' + s.source_type + ']' : ''}${s.url ? ' ' + s.url : ''}`).join('\n');
    const srcBlock = `- Sumber/referensi yang boleh dirujuk:\n${srcRows || '  (belum ada; jangan menyebut sumber yang tidak tercantum)'}`;
    const facts = `DATA / FAKTA MENTAH DARI SAYA (satu-satunya bahan fakta):\n${String(v.facts ?? '').trim() || '(belum diisi)'}`;
    const extra = String(v.extra ?? '').trim() ? `\nARAHAN TAMBAHAN: ${String(v.extra).trim()}` : '';
    const head = 'Kamu adalah penulis editorial & peneliti untuk Jendela Maps, situs peta dan dokumentasi tempat di Indonesia. Hasil tulisanmu akan langsung disalin ke CMS tanpa disunting, jadi patuhi format dengan teliti.';

    if (kind === 'places') {
      const labels = ['Judul', 'Slug', 'Ringkasan', 'Deskripsi', 'Judul SEO', 'Deskripsi SEO', 'Jam buka', 'Tiket', 'Akses', 'Fasilitas', 'Kontak', 'Teks alternatif sampul'];
      return `${head}

TUGAS: Tulis profil lengkap sebuah TEMPAT untuk halaman tempat. Nada: ${v.tone}. Panjang kolom Deskripsi: ${v.len}. Tanggal hari ini: ${today}.

BATAS KARAKTER PER KOLOM:
- Judul ≤ 160 · Slug ≤ 80 (huruf kecil-dan-minus, tanpa spasi/aksen) · Ringkasan ≤ 400 (2–3 kalimat pembuka, tanpa Markdown)
- Deskripsi = Markdown (aturan di bawah), jangan ulang Ringkasan mentah-mentah
- Judul SEO ≤ 60 ideal (maks 120) · Deskripsi SEO 140–160 (maks 300)
- Jam buka ≤ 300 · Tiket ≤ 300 · Akses ≤ 500 · Fasilitas ≤ 500 · Kontak ≤ 300 (teks biasa satu baris, tanpa Markdown)
- Teks alternatif sampul: satu kalimat deskriptif gambar sampul (≤ 140 karakter)

STRUKTUR ANJURAN Deskripsi: pembuka singkat → # Sejarah & latar → # Apa yang bisa dilihat/dilakukan → # Tips berkunjung → # Catatan & sumber. Pakai tabel/daftar hanya bila memang membantu.

IDENTITAS TEMPAT:
${line('Nama tempat', v.title)}
${line('Alamat', v.address)}
${line('Wilayah', nm(R.regions, v.region ? [v.region] : []).join(', '))}
${line('Koordinat (lintang, bujur)', [v.lat, v.lng].filter(Boolean).join(', '))}
${line('Kategori', nm(R.categories, v.cats).join(', '))}
${line('Jam buka (dari saya)', v.hours)}
${line('Tiket (dari saya)', v.ticket)}
${line('Akses (dari saya)', v.access)}
${line('Fasilitas (dari saya)', v.facilities)}
${line('Kontak (dari saya)', v.contact)}
${srcBlock}

${facts}${extra}

${HONESTY}

${MD_RULES}

${FORMAT(labels)}`;
    }

    if (kind === 'place_history') {
      const labels = ['Judul', 'Deskripsi', 'Catatan koreksi'];
      const place = (R.places || []).find(p => p.id === v.place);
      const dateLbl = PREC.find(p => p[0] === v.prec)?.[1] || '';
      return `${head}

TUGAS: Tulis satu entri DOKUMENTASI TAHUNAN (catatan perubahan sebuah tempat pada titik waktu tertentu). Nada: ${v.tone}. Tanggal hari ini: ${today}.

BATAS KARAKTER PER KOLOM (teks biasa, tanpa Markdown):
- Judul ≤ 200: spesifik pada perubahan, mis. "Pembangunan jalur pejalan kaki di sisi timur"
- Deskripsi ≤ 20.000 (target ${v.len}): apa yang berubah, kondisi sebelum/sesudah, dampak bagi pengunjung & lingkungan. Boleh Markdown sederhana (paragraf, daftar).
- Catatan koreksi ≤ 500: tampil publik. Isi hanya bila ada ketidakpastian/koreksi yang perlu diakui; selain itu "-".

IDENTITAS ENTRI:
${line('Tempat', place?.title)}
${line('Ketepatan tanggal', dateLbl)}
${line('Tanggal dokumentasi', v.date)}
${line('Jenis perubahan', v.change)}
${srcBlock.replace('boleh dirujuk', 'untuk entri ini')}

${facts}${extra}

${HONESTY}

${MD_RULES.split('\n').slice(0, 1).concat(MD_RULES.split('\n').slice(2, 3)).join('\n')}

${FORMAT(labels)}`;
    }

    const labels = ['Judul', 'Slug', 'Kutipan singkat', 'Isi', 'Judul SEO', 'Deskripsi SEO', 'Teks alternatif sampul'];
    const related = nm(R.places, v.plc);
    return `${head}

TUGAS: Tulis ARTIKEL editorial jenis "${v.artType}". Nada: ${v.tone}. Panjang Isi: ${v.len}. Tanggal hari ini: ${today}.

BATAS KARAKTER PER KOLOM:
- Judul ≤ 200 (menarik tapi akurat, tanpa clickbait) · Slug ≤ 80 (huruf kecil-dan-minus)
- Kutipan singkat ≤ 300 (teks biasa, 1–2 kalimat pembuka)
- Isi = Markdown (aturan di bawah), ≥ 300 kata agar layak tayang; tanpa judul utama di dalam isi
- Judul SEO ≤ 60 ideal (maks 120) · Deskripsi SEO 140–160 (maks 300)
- Teks alternatif sampul: satu kalimat deskriptif (≤ 140 karakter)

STRUKTUR ANJURAN Isi: paragraf pembuka yang menjawab "apa & mengapa penting" → 3–6 bagian ber-judul "# " → penutup/refleksi singkat → "# Sumber & catatan" (hanya sumber yang saya cantumkan).

KONTEKS ARTIKEL:
${line('Topik / sudut pandang', v.title)}
${line('Penulis (bylines)', v.author)}
${line('Tempat terkait (tautkan secara wajar di teks bila ada slug-nya)', related.join(', '))}
${srcBlock}

${facts}${extra}

${HONESTY}

${MD_RULES}

${FORMAT(labels)}`;
  }, [kind, v, refs.data]);

  const copy = async () => { try { await navigator.clipboard.writeText(prompt); } catch { const t = document.getElementById('pt-out') as HTMLTextAreaElement | null; t?.select(); document.execCommand('copy'); } setCopied(true); };
  const words = (prompt.match(/[\p{L}\p{N}]+/gu) || []).length;
  const common = <>
    <Lbl t="Nada tulisan">{sel('tone', TONES)}</Lbl>
    <Lbl t="Panjang">{sel('len', LENGTHS)}</Lbl>
  </>;

  return (
    <>
      <h1>Pembuat Prompt</h1>
      <p style={{ color: 'var(--dim)' }}>Khusus admin, tidak tampil ke publik. Pilih jenis konten, isi data, salin prompt ke AI agent. Hasilnya berupa blok Markdown berpenanda <code>@@ Nama Kolom</code> yang tinggal disalin ke kolom formulir yang sama.</p>
      <Status err={refs.err} loading={!refs.data} />
      {refs.data && <>
        <form>
          <b>1. Jenis konten</b>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{KINDS.map(([k, l]) => <button key={k} type="button" className={k === kind ? '' : 'g'} onClick={() => { setKind(k); setCopied(false); }}>{l}</button>)}</div>
        </form>
        <form>
          <b>2. Data sesuai kolom isian</b>
          {kind === 'places' && <>
            <Lbl t="Judul (nama tempat)">{text('title')}</Lbl>
            <Lbl t="Alamat">{text('address')}</Lbl>
            <Lbl t="Wilayah"><select value={v.region ?? ''} onChange={e => set('region', e.target.value)}><option value="">— tidak ada —</option>{(refs.data.regions || []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Lbl>
            <Lbl t="Lintang (contoh: -7.60790)">{text('lat')}</Lbl>
            <Lbl t="Bujur (contoh: 110.20380)">{text('lng')}</Lbl>
            {multi('cats', 'categories')}
            <Lbl t="Jam buka">{text('hours')}</Lbl>
            <Lbl t="Tiket">{text('ticket')}</Lbl>
            <Lbl t="Akses">{text('access')}</Lbl>
            <Lbl t="Fasilitas">{text('facilities')}</Lbl>
            <Lbl t="Kontak">{text('contact')}</Lbl>
          </>}
          {kind === 'place_history' && <>
            <Lbl t="Tempat"><select value={v.place ?? ''} onChange={e => set('place', e.target.value)}><option value="">— tidak ada —</option>{(refs.data.places || []).map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</select></Lbl>
            <Lbl t="Ketepatan tanggal">{sel('prec', PREC)}</Lbl>
            <Lbl t="Tanggal dokumentasi (sesuai ketepatan)">{text('date', v.prec === 'year' ? '2019' : v.prec === 'month' ? '2019-08' : '2019-08-17')}</Lbl>
            <Lbl t="Jenis perubahan">{sel('change', CHANGES)}</Lbl>
          </>}
          {kind === 'articles' && <>
            <Lbl t="Topik / sudut pandang (calon judul)">{text('title')}</Lbl>
            <Lbl t="Jenis artikel">{sel('artType', ART_TYPES)}</Lbl>
            <Lbl t="Penulis">{text('author')}</Lbl>
            {multi('plc', 'places')}
          </>}
          {multi('srcs', 'sources')}
          <Lbl t="Fakta mentah / catatan lapangan" hint="Tempel semua yang kamu tahu: tahun, nama, cerita, hasil survei. AI dilarang menambah fakta di luar ini.">{area('facts', 'Contoh: Dibangun 1913 oleh … Direnovasi 2018 … Pengelola: …', 9)}</Lbl>
          {common}
          <Lbl t="Arahan tambahan (opsional)">{area('extra', 'Contoh: tekankan aspek konservasi; sebut perbandingan dengan situs sejenis.', 3)}</Lbl>
        </form>
        <form>
          <b>3. Prompt siap salin <span className="dim" style={{ fontWeight: 400, fontSize: 12 }}>· {words.toLocaleString('id-ID')} kata</span></b>
          <textarea id="pt-out" readOnly rows={18} value={prompt} onFocus={e => e.currentTarget.select()} style={{ fontFamily: 'ui-monospace,Menlo,Consolas,monospace', fontSize: 12.5, lineHeight: 1.5 }} />
          <div><button type="button" onClick={copy}>{copied ? 'Tersalin ✓' : 'Salin prompt'}</button></div>
          <p className="dim">Tempel ke AI agent, lalu salin isi tiap penanda <code>@@</code> ke kolom yang sesuai. Periksa semua penanda [PERLU VERIFIKASI] sebelum status diubah ke Terbit.</p>
        </form>
      </>}
    </>
  );
}
