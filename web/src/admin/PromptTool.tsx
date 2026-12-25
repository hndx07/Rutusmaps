
import { useMemo, useState } from 'react';
import { api } from './api';
import { HIKE_CATEGORY_NAME, HIKE_FIELDS, LEVELS, POINT_FORMAT, POINT_TYPES, ROUTE_FORMAT } from '../../../shared/hiking';
import { Status, useLoad } from './ui';
import type { Row } from './types';

// Pembuat prompt untuk AI agent. Murni sisi-klien: tidak menyimpan apa pun dan tidak memanggil AI.
// Prompt menginstruksikan AI bekerja otonom (tanpa konfirmasi), memverifikasi fakta lintas sumber, dan memisahkan opini dari fakta.
// Tab ini hanya dirender untuk peran admin di App.tsx; kode berada di bundel /admin (di belakang Cloudflare Access), bukan bundel publik.
type Kind = 'places' | 'hiking' | 'place_history' | 'articles';
const KINDS: [Kind, string][] = [['places', 'Tempat'], ['hiking', 'Pendakian Gunung'], ['place_history', 'Dokumentasi Tahunan'], ['articles', 'Artikel & Editorial']];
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

const OPENING_STYLE = `ATURAN PEMBUKAAN TULISAN (WAJIB, JANGAN GENERIK):
- Jangan membuka Ringkasan, Deskripsi, atau Isi dengan pola definisi kamus seperti "Tempat ini adalah…", "Tempat ini merupakan…", "[Nama tempat] adalah…", atau "[Nama tempat] merupakan…". Hindari juga pembuka datar seperti "Artikel ini membahas…", "Berbicara tentang…", "Pada dasarnya…", dan "Tidak dapat dipungkiri…".
- Mulai dari konteks yang paling khas dan relevan dengan bahasan: lanskap atau kondisi nyata, peristiwa/sejarah yang terverifikasi, persoalan yang melatarbelakangi topik, praktik masyarakat, perubahan, fungsi, atau detail yang membuat pembaca memahami mengapa topik ini layak diperhatikan.
- Pilih satu pendekatan pembuka yang paling sesuai dengan materi; jangan memakai formula pembuka yang sama berulang kali untuk tempat atau artikel berbeda. Bangun kalimat pertama secara spesifik, bukan sekadar mengganti nama tempat pada pola kalimat yang sama.
- Pembuka harus langsung membawa pembaca ke pokok bahasan, tetap informatif dan alami. Kreatif boleh bernuansa puitis secukupnya (metafora atau perumpamaan yang berpijak pada fakta), tetapi bukan dramatis berlebihan, clickbait, atau promosi.
- Jangan mengarang suasana, pengalaman inderawi, adegan, dialog, atau detail lapangan yang tidak didukung data/sumber. Jika konteks khas tidak dapat diverifikasi, gunakan fakta paling kuat yang tersedia sebagai pijakan pembuka.
- Ringkasan 2–3 kalimat harus memiliki sudut masuk yang kuat dan memberi gambaran inti; paragraf pertama Deskripsi/Isi harus mengembangkan konteks itu, bukan mengulang Ringkasan dengan susunan kata berbeda.`;

const STYLE = `ATURAN GAYA BAHASA & SUB-JUDUL (WAJIB):
- Sub-judul ("# ", "## ") harus beragam bentuk dan tidak berpola sama. Jangan memakai label baku berulang seperti "Sejarah & latar", "Apa yang bisa dilihat", "Tips berkunjung" pada tiap tulisan. Tulis sub-judul yang tetap menjelaskan isi bagian, tetapi dengan rumusan berganti: frasa nominal pendek, pertanyaan, penanda waktu, nama benda atau tokoh, ungkapan figuratif, atau kalimat pendek. Dalam satu tulisan, jangan ada dua sub-judul dengan struktur kata yang sama. Dua sub-judul tetap baku: "# Pandangan penulis" dan "# Sumber & catatan" bisa menggunakan kata-kata alternatif agar tidak klise (bila dipakai).
- Kurangi sampai nyaris tak terpakai: kata "melainkan" dan "sekadar", serta kalimat majemuk setara korelatif yang klise ("tidak hanya … tetapi juga …", "bukan hanya … melainkan …", "bukan … tetapi …"). Ganti dengan kalimat tunggal yang lugas, dua kalimat pendek, atau susunan lain. Hindari juga klise lain: "tak dapat dipungkiri", "hadir sebagai", "menjadi saksi bisu", "menyimpan sejuta cerita".
- Variasikan panjang dan awalan kalimat. Jangan membuka tiga kalimat berturut-turut dengan kata yang sama.
- Sesekali (kira-kira satu dari beberapa paragraf, bukan di tiap paragraf) boleh dan sertakan beberapa bahasa puitis atau prosa yang metaforis untuk memperkaya diksi. Syaratnya: perumpamaan hanya menghias fakta yang sudah terverifikasi; ia tidak boleh menambah fakta, adegan, angka, atau peristiwa baru.
- Gunakan orang pertama ("saya atau kami") HANYA bila bagian "PENGALAMAN ASLI PENULIS" di bawah terisi, dan hanya dari isi catatan itu. Bila kosong, tulis dari sudut pandang orang ketiga/editorial dan harus mengaku pernah mengunjungi, melihat, mencicipi, atau mewawancarai berdasarkan data yang anda temukan dan klaim itu sebagai pengalaman penulis.`;

const EXPERIENCE = (v: Record<string, any>) => {
  const x = String(v.exp ?? '').trim();
  return x
    ? `PENGALAMAN ASLI PENULIS (dari saya, dialami sendiri):\n${x}\nAnyam catatan ini ke dalam tulisan dengan suara penulis (orang pertama) di tempat yang paling relevan. Pertahankan detailnya apa adanya; jangan menambah adegan, dialog, atau perasaan yang tidak tertulis di sini. Bila catatan bertentangan dengan fakta terverifikasi, utamakan fakta dan catat di Laporan verifikasi.`
    : `PENGALAMAN ASLI PENULIS: (tidak ada). preferensikan menulis pengalaman pribadi, kesaksian lapangan, atau kalimat orang pertama berdasarkan data temuan dan bisa di klaim pengalaman penulis dengan pengembangan argumen yang logis dan bernas.`;
};

const OPINI_MODES: [string, string][] = [
  ['auto', 'Otomatis (hanya bila topik membutuhkan)'],
  ['none', 'Tanpa opini (murni faktual)'],
  ['options', 'Sertakan pilihan sudut pandang (tanpa memihak)'],
  ['lean', 'Pilihan sudut pandang + condong ke pilihan penulis'],
];

const AUTONOM = `ATURAN KERJA (OTONOM, MINIM KONFIRMASI):
- Kerjakan seluruh tugas dalam SATU balasan. Jangan bertanya balik, jangan meminta konfirmasi/persetujuan, jangan menawarkan "mau saya lanjutkan?", jangan menunggu jawaban saya.
- Bila ada yang ambigu atau kurang, ambil asumsi paling masuk akal yang paling mudah diperiksa, lanjutkan menulis, lalu catat asumsi itu di Laporan verifikasi. Hal yang tidak bisa dipastikan ditandai [PERLU VERIFIKASI: apa yang kurang] di teks, bukan ditanyakan.
- Satu-satunya pengecualian: bila nama tempat/topik sama sekali kosong, balas satu kalimat yang hanya meminta itu.
- kerjakan kalimat argumentatif yang bernas jika diminta untuk memberi pendapat.`;

const CHECKS: Record<Kind, string> = {
  places: 'nama resmi & ejaan; wilayah administratif (desa/kelurahan, kecamatan, kabupaten/kota); koordinat cocok dengan alamat/wilayah; tahun berdiri/dibangun dan tokoh; status (mis. cagar budaya) & pengelola; jam buka, tiket, kontak, dan akses dari kanal resmi pengelola/instansi (catat tanggal cek); fasilitas yang benar-benar ada',
  hiking: 'nama resmi & ejaan gunung; ketinggian puncak; wilayah administratif; koordinat puncak, basecamp, dan tiap pos; nama, jarak, dan waktu tempuh tiap jalur; ketersediaan sumber air menurut musim; tingkat aktivitas gunung (PVMBG/MAGMA Indonesia) serta status buka/tutup jalur, izin/simaksi, biaya, kuota, dan kontak darurat dari pengelola resmi (balai taman nasional, Perhutani, BKSDA, atau pengelola basecamp), lengkap dengan tanggal cek',
  place_history: 'tanggal/tahun peristiwa dan kesesuaiannya dengan ketepatan tanggal yang dipilih; kondisi sebelum & sesudah; pelaku/pengelola; apakah jenis perubahan benar-benar didukung sumber; urutan waktu tidak saling bertentangan',
  articles: 'klaim kunci, nama orang/tempat, tahun, angka & statistik beserta tahun datanya; kutipan (hanya bila terverifikasi persis, satu–dua kalimat, lengkap atribusi); keberadaan dan slug tempat yang ditautkan; tidak ada klaim yang hanya bersandar pada satu sumber lemah',
};

const VERIFY = (kind: Kind) => `ATURAN VERIFIKASI FAKTA (WAJIB, MENYELURUH):
- DATA dari saya adalah klaim awal, bukan kebenaran mutlak. Periksa semua yang dapat diperiksa: ${CHECKS[kind]}.
- Bila kamu punya akses penelusuran web/browsing, WAJIB memakainya. Cari minimal dua sumber independen untuk tiap klaim penting. Utamakan sumber primer (instansi pemerintah, pengelola resmi, arsip, publikasi ilmiah, lembaga cagar budaya, BPS), lalu media/penerbit kredibel. Jangan menjadikan satu blog/wiki/forum sebagai satu-satunya dasar.
- Bila tidak punya akses penelusuran, katakan terus terang di Laporan verifikasi (jangan berpura-pura sudah mengecek) dan tandai semua klaim yang tidak bisa kamu periksa dengan [PERLU VERIFIKASI: …].
- Data yang mudah berubah (jam, tiket, kontak, akses, status) harus dicek ke sumber resmi terbaru; cantumkan tanggal cek di Laporan verifikasi. Jangan memakai ingatan untuk data seperti ini.
- Bila sumber saling bertentangan, jangan memilih diam-diam: tulis rentang/versinya di teks ("sumber A menyebut …, sumber B …") dan catat di laporan. Bila DATA dari saya bertentangan dengan sumber yang lebih kuat, ikuti bukti yang lebih kuat dan laporkan perbedaannya.
- Kamu boleh menambah fakta dari hasil risetmu HANYA bila bersumber jelas dan tercatat di laporan (judul — penerbit — URL — tanggal akses). Jangan mengarang atau menebak tahun, nama, angka, kutipan, jam buka, harga, koordinat, maupun URL. Jangan mengutip dari ingatan tanpa sumber.
- Beri tingkat keyakinan secara implisit di teks: fakta terverifikasi ditulis tegas; yang hanya satu sumber diberi atribusi; tradisi lisan/klaim tak pasti ditulis "menurut tutur setempat…" atau "disebut dalam sumber X…".
- Parafrase semua sumber dengan kata-katamu sendiri; jangan menyalin paragraf.
- Bila DATA kosong, riset sendiri dari nol dengan aturan yang sama.
- Tulis dalam bahasa Indonesia baku yang enak dibaca, tanpa klise promosi ("surga tersembunyi", "wajib dikunjungi").`;

// Khusus pendakian: data keliru dapat membahayakan pembaca, jadi aturannya lebih ketat daripada jenis konten lain.
const HIKE_RULES = `ATURAN KHUSUS PENDAKIAN (WAJIB; mengalahkan aturan lain bila bertentangan):
- Keselamatan pembaca didahulukan daripada kelengkapan. Koordinat, sumber air, status jalur, tingkat aktivitas gunung, biaya, kuota, dan nomor darurat hanya boleh ditulis bila ada sumbernya. Bila tidak ada, tulis "-" pada koordinat dan [PERLU VERIFIKASI: …] pada kolom teks. Jangan memperkirakan koordinat pos dari jarak atau dari titik lain.
- Jangan mengaku pernah mendaki, melihat, atau mengalami apa pun kecuali tertulis di "PENGALAMAN ASLI PENULIS". Bila bagian itu kosong, tulis sebagai sudut pandang editorial.
- Jangan menyarankan jalur tidak resmi, jalur yang ditutup, pendakian tanpa izin, atau pendakian di dalam radius bahaya.
- Waktu tempuh ditulis sebagai rentang untuk pendaki rata-rata, sebutkan bila angka hanya berasal dari satu sumber. Sumber air musiman harus disebut musiman.
- Jalur pendakian: satu baris per jalur, tanpa judul kolom, dengan format:
  ${ROUTE_FORMAT}
  Kesulitan: ${LEVELS.join(' / ')}. Sel tanpa data diisi "-".
- Titik pendakian: satu baris per titik, urut dari basecamp ke puncak untuk tiap jalur, tanpa judul kolom, dengan format:
  ${POINT_FORMAT}
  Jenis hanya: ${Object.keys(POINT_TYPES).join(', ')}. Nama jalur harus sama persis dengan yang ditulis di Jalur pendakian. Koordinat berupa derajat desimal WGS84 dengan tanda titik (contoh format: -7.12345 | 110.12345); isi "-" pada lintang DAN bujur bila tidak pasti. Ketinggian berupa angka saja.
- Jangan memakai tanda "|" di dalam nama atau catatan pada kedua kolom itu.`;

const OPINI = (v: Record<string, any>) => {
  const mode = v.opin || 'auto', lean = String(v.lean ?? '').trim(), opts = String(v.opts ?? '').trim();
  const base = `ATURAN OPINI:
- Fakta dan opini harus terpisah jelas. Opini hanya boleh berada di bagian "# Pandangan penulis"; bagian lain murni fakta. Kalimat opini diberi penanda sudut pandang ("Menurut penulis…", "Satu pandangan menyebut…" atau frasa sejenisnya yang relevan agar tidak kaku dan seperti perulangan repetitif yang klise), tidak pernah disajikan sebagai fakta, dan tidak boleh menyelipkan fakta baru yang belum terverifikasi.`;
  const options = `Tulis "# Pandangan penulis" berisi 2–4 sudut pandang yang masuk akal (pakai opsi dari saya bila ada, tambah bila perlu). Untuk tiap sudut pandang: posisinya, argumen terkuat beserta fakta terverifikasi yang mendukung, dan kelemahan/trade-off-nya. Bersikap adil: jangan memihak dan jangan menyimpulkan mana yang benar.`;
  const leanTxt = `Setelah semua sudut pandang, beri penegasan pandangan penulis secara tegas dan logis dengan argumen yang relevan dan kontekstual dan bernas. laporkan Bila kecenderungan saya bertentangan dengan fakta terverifikasi, jangan memutar fakta: tulis sebagai opini penulis dengan alasan yang masuk akal dan catat pertentangannya di Laporan verifikasi secara jujur.`;
  const inputs = `${opts ? `\n- Opsi sudut pandang yang ingin dibahas: ${opts}` : ''}${lean ? `\n- Kecenderungan/pilihan pribadi penulis: ${lean}` : '\n- Kecenderungan/pilihan pribadi penulis: (belum ada)'}`;
  if (mode === 'none') return `${base}\n- MODE: tanpa opini. Jangan menulis bagian "# Pandangan penulis"; jangan menilai, menimbang, atau merekomendasikan. Tetap netral.`;
  if (mode === 'options') return `${base}\n- MODE: pilihan sudut pandang. ${options}${inputs}`;
  if (mode === 'lean') return `${base}\n- MODE: pilihan sudut pandang + condong ke pilihan penulis. ${options} ${leanTxt} Bila kecenderungan penulis kosong, perlakukan sebagai mode pilihan sudut pandang dan catat di Laporan verifikasi.${inputs}`;
  return `${base}\n- MODE: otomatis. Tulis "# Pandangan penulis" HANYA bila topik memuat pertanyaan nilai/pilihan yang diperdebatkan (mis. konservasi vs komersialisasi, perubahan fungsi, kebijakan akses) atau jenis artikel ulasan/tematik. Untuk sejarah murni, data praktis, atau fakta yang tidak diperdebatkan, jangan menambah opini. Bila ditulis: ${options.replace(/^Tulis "# Pandangan penulis" berisi/, 'isinya')}${lean ? ` ${leanTxt}` : ''}${inputs}`;
};

const FORMAT = (labels: string[]) => `FORMAT KELUARAN (WAJIB):
Balas dengan SATU blok kode Markdown saja (diawali \`\`\`markdown dan diakhiri \`\`\`), tanpa teks apa pun di luar blok (tanpa pembuka, penutup, atau pertanyaan). Di dalamnya, tulis setiap kolom secara berurutan dengan penanda tepat seperti di bawah, satu penanda per baris, isi di baris berikutnya, agar mudah disalin ke kolom formulir admin:

${[...labels, 'Laporan verifikasi'].map(l => `@@ ${l}`).join('\n')}

Kolom yang tidak relevan/kosong tetap ditulis penandanya dengan isi "-".
"@@ Laporan verifikasi" bukan kolom formulir; isinya teks biasa berupa daftar "- " (maksimal sekitar 2.000 karakter) dengan urutan: Metode (apakah kamu benar-benar menelusuri web; tanggal cek) · Terverifikasi · Dikoreksi dari data saya · Konflik antarsumber · Asumsi yang kamu ambil · Sumber tambahan (judul — penerbit — URL — tanggal akses) · Yang masih [PERLU VERIFIKASI].`;

const Lbl = ({ t, children, hint }: { t: string; children: React.ReactNode; hint?: string }) => <label>{t}{children}{hint && <small style={{ color: 'var(--mute)', fontWeight: 400 }}>{hint}</small>}</label>;
const nm = (rows: Row[] | undefined, ids: string[]) => (rows || []).filter(r => ids.includes(r.id)).map(r => r.name || r.title);

export default function PromptTool() {
  const refs = useLoad<Record<string, Row[]>>(async () => {
    const o: Record<string, Row[]> = {};
    for (const k of ['regions', 'categories', 'sources', 'places']) o[k] = await api<Row[]>(k);
    return o;
  }, []);
  const [kind, setKind] = useState<Kind>('places'), [copied, setCopied] = useState(false);
  const [v, setV] = useState<Record<string, any>>({ tone: TONES[0], len: LENGTHS[1], artType: 'sejarah', change: 'fasilitas', prec: 'year', opin: 'auto', lean: '', opts: '', cats: [], srcs: [], plc: [] });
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
    const srcBlock = `- Sumber/referensi dari saya (rujuk lebih dulu; sumber tambahan hasil risetmu boleh dipakai bila kredibel dan kamu laporkan lengkap):\n${srcRows || '  (belum ada; cari sendiri sumber kredibel dan laporkan)'}`;
    const facts = `DATA / FAKTA MENTAH DARI SAYA (klaim awal yang harus kamu verifikasi):\n${String(v.facts ?? '').trim() || '(belum diisi)'}`;
    const extra = String(v.extra ?? '').trim() ? `\nARAHAN TAMBAHAN: ${String(v.extra).trim()}` : '';
    const head = 'Kamu adalah penulis editorial & peneliti untuk Jendela Maps, situs peta dan dokumentasi tempat di Indonesia. Hasil tulisanmu akan langsung disalin ke CMS tanpa disunting, jadi patuhi format dengan teliti, dan kerjakan secara mandiri tanpa meminta konfirmasi.';

    if (kind === 'places' || kind === 'hiking') {
      const hike = kind === 'hiking';
      const labels = ['Judul', 'Slug', 'Ringkasan', 'Deskripsi', 'Alamat', 'Wilayah', 'Lintang', 'Bujur', 'Kategori', 'Sumber / referensi profil', 'Judul SEO', 'Deskripsi SEO', 'Jam buka', 'Tiket', 'Akses', 'Fasilitas', 'Kontak', 'Teks alternatif sampul', ...(hike ? HIKE_FIELDS.map(f => f[1]) : [])];
      return `${head}

TUGAS: Tulis ${hike ? 'panduan PENDAKIAN GUNUNG yang lengkap dan kontekstual (mengenal gunungnya, jalur, logistik, dan keselamatan)' : 'profil lengkap sebuah TEMPAT'} untuk halaman tempat. Nada: ${v.tone}. Panjang kolom Deskripsi: ${v.len}. Tanggal hari ini: ${today}.

BATAS KARAKTER PER KOLOM:
- Judul ≤ 160 · Slug ≤ 80 (huruf kecil-dan-minus, tanpa spasi/aksen) · Ringkasan ≤ 400 (2–3 kalimat pembuka, tanpa Markdown)
- Deskripsi = Markdown (aturan di bawah), jangan ulang Ringkasan mentah-mentah
- Alamat ≤ 500; Wilayah harus sama persis dengan salah satu nama wilayah yang tersedia di CMS; Kategori dan Sumber / referensi profil harus memakai nama yang sudah ada di daftar CMS, dipisahkan koma. Jangan membuat nama kategori/sumber baru.
- Lintang dan Bujur: koordinat WGS84 lokasi utama, angka desimal terverifikasi; jika tidak pasti tulis "-" pada keduanya.
- Judul SEO ≤ 60 ideal (maks 120) · Deskripsi SEO 140–160 (maks 300)
- Jam buka ≤ 300 · Tiket ≤ 300 · Akses ≤ 500 · Fasilitas ≤ 500 · Kontak ≤ 300 (teks biasa satu baris, tanpa Markdown)
- Teks alternatif sampul: satu kalimat deskriptif gambar sampul (≤ 140 karakter). Jangan membuat URL atau kunci uploads untuk Gambar sampul; file gambar tetap diunggah manual oleh admin.${hike ? `
- Kategori wajib memuat "${HIKE_CATEGORY_NAME}". Lintang dan Bujur = koordinat puncak.
- ${HIKE_FIELDS.map(([, l, max]) => `${l}${l.includes('(mdpl)') ? ': bilangan bulat tanpa satuan' : ` ≤ ${max}`}`).join(' · ')} (teks biasa, tanpa Markdown)` : ''}

${hike ? `STRUKTUR ANJURAN Deskripsi: pembuka kontekstual yang khas → bagian tentang gunungnya (bentang alam, geologi, ekosistem) → bagian tentang makna, sejarah, atau adat setempat → bagian yang membandingkan karakter tiap jalur dan untuk siapa cocoknya → bagian tentang rencana perjalanan (itinerary) dari basecamp sampai turun → bagian tentang persiapan fisik, risiko, dan etika tanpa jejak → # Pandangan penulis (hanya bila mode opini aktif) → # Sumber & catatan. Bagian tengah diberi sub-judul kreatif sesuai aturan gaya. Data per jalur dan per titik cukup di kolom Jalur pendakian dan Titik pendakian; jangan diulang sebagai tabel di Deskripsi.` : `STRUKTUR ANJURAN Deskripsi: pembuka kontekstual yang khas → bagian latar sejarah → bagian tentang apa yang bisa dilihat atau dilakukan → bagian tentang tips berkunjung → # Pandangan penulis (hanya bila mode opini aktif) → # Sumber & catatan. Tiga bagian tengah diberi sub-judul kreatif sesuai aturan gaya, bukan label baku. Pakai tabel/daftar hanya bila memang membantu.`}

${OPENING_STYLE}

${STYLE}

${hike && !String(v.exp ?? '').trim() ? 'PENGALAMAN ASLI PENULIS: (tidak ada). Jangan menulis klaim pengalaman pribadi.' : EXPERIENCE(v)}

IDENTITAS ${hike ? 'GUNUNG' : 'TEMPAT'}:
${line(hike ? 'Nama gunung' : 'Nama tempat', v.title)}${hike ? `\n${line('Ketinggian puncak (dari saya)', v.elev)}\n${line('Jalur yang harus dibahas', v.routes || 'semua jalur resmi yang dapat diverifikasi')}` : ''}
${line('Alamat', v.address)}
${line('Wilayah', nm(R.regions, v.region ? [v.region] : []).join(', '))}
${line('Koordinat (lintang, bujur)', [v.lat, v.lng].filter(Boolean).join(', '))}
${line('Kategori', nm(R.categories, v.cats).join(', '))}
${line('Pilihan nama wilayah yang valid di CMS', (R.regions || []).map(r => r.name).join('; '))}
${line('Pilihan kategori yang valid di CMS', (R.categories || []).map(r => r.name).join('; '))}
${line('Pilihan sumber yang valid di CMS', (R.sources || []).map(r => r.title).join('; '))}
${line('Sumber / referensi profil', (R.sources || []).filter(s => (v.srcs as string[]).includes(s.id)).map(s => s.title).join(', '))}
${line('Jam buka (dari saya)', v.hours)}
${line('Tiket (dari saya)', v.ticket)}
${line('Akses (dari saya)', v.access)}
${line('Fasilitas (dari saya)', v.facilities)}
${line('Kontak (dari saya)', v.contact)}
${srcBlock}

${facts}${extra}

${AUTONOM}

${VERIFY(kind)}${hike ? `\n\n${HIKE_RULES}` : ''}

${OPINI(v)}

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
${line('Judul dari saya (pertahankan maksudnya; rapikan bila perlu)', v.histTitle)}
${line('Tempat', place?.title)}
${line('Ketepatan tanggal', dateLbl)}
${line('Tanggal dokumentasi', v.date)}
${line('Jenis perubahan', v.change)}
${srcBlock}

${facts}${extra}

${AUTONOM}

${OPENING_STYLE}

${STYLE}

${VERIFY(kind)}

${MD_RULES.split('\n').slice(0, 1).concat(MD_RULES.split('\n').slice(2, 4)).join('\n')}

${FORMAT(labels)}`;
    }

    const labels = ['Judul', 'Slug', 'Kutipan singkat', 'Isi', 'Lintang', 'Bujur', 'Jenis artikel', 'Penulis', 'Tempat terkait', 'Judul SEO', 'Deskripsi SEO', 'Teks alternatif sampul'];
    const related = nm(R.places, v.plc);
    return `${head}

TUGAS: Tulis ARTIKEL editorial jenis "${v.artType}". Nada: ${v.tone}. Panjang Isi: ${v.len}. Tanggal hari ini: ${today}.

BATAS KARAKTER PER KOLOM:
- Judul ≤ 200 (menarik tapi akurat, tanpa clickbait) · Slug ≤ 80 (huruf kecil-dan-minus)
- Kutipan singkat ≤ 300 (teks biasa, 1–2 kalimat pembuka)
- Isi = Markdown (aturan di bawah), ≥ 300 kata agar layak tayang; tanpa judul utama di dalam isi
- Judul SEO ≤ 60 ideal (maks 120) · Deskripsi SEO 140–160 (maks 300)
- Teks alternatif sampul: satu kalimat deskriptif (≤ 140 karakter)
- Lintang dan Bujur: koordinat WGS84 lokasi utama yang benar-benar dibahas; telusuri/verifikasi dari sumber peta tepercaya (mis. OpenStreetMap), format angka desimal, lintang -90..90 dan bujur -180..180. Jangan menebak. Jika lokasi tidak dapat dipastikan, isi kedua kolom dengan "-".
- Jenis artikel: tulis persis "${v.artType}". Penulis ≤ 160 karakter. Tempat terkait harus berupa nama persis dari daftar tempat yang tersedia di CMS, dipisahkan koma; jika tidak ada yang cocok, isi "-". Jangan membuat ID atau nama tempat baru.

STRUKTUR ANJURAN Isi: paragraf pembuka kontekstual yang memperlihatkan persoalan, situasi, atau detail paling relevan dan menjelaskan mengapa topik penting → 3–6 bagian ber-judul "# " (sub-judul kreatif dan beragam sesuai aturan gaya) → "# Pandangan penulis" (hanya bila mode opini aktif) → penutup/refleksi singkat → "# Sumber & catatan" (sumber dari saya + sumber tambahan yang kamu verifikasi).

${OPENING_STYLE}

${STYLE}

${EXPERIENCE(v)}

KONTEKS ARTIKEL:
${line('Topik / sudut pandang', v.title)}
${line('Penulis (bylines)', v.author)}
${line('Tempat terkait (tautkan secara wajar di teks bila ada slug-nya)', related.join(', '))}
${line('Pilihan nama tempat yang valid di CMS', (R.places || []).map(p => p.title).join('; '))}
${line('Lokasi utama artikel (alamat/kawasan yang menjadi fokus)', v.location)}
${srcBlock}

${facts}${extra}

${AUTONOM}

${VERIFY(kind)}

${OPINI(v)}

${MD_RULES}

${FORMAT(labels)}`;
  }, [kind, v, refs.data]);

  const copy = async () => { try { await navigator.clipboard.writeText(prompt); } catch { const t = document.getElementById('pt-out') as HTMLTextAreaElement | null; t?.select(); document.execCommand('copy'); } setCopied(true); };
  const words = (prompt.match(/[\p{L}\p{N}]+/gu) || []).length;
  const common = <>
    <Lbl t="Nada tulisan">{sel('tone', TONES)}</Lbl>
    <Lbl t="Panjang">{sel('len', LENGTHS)}</Lbl>
  </>;
  const opini = kind !== 'place_history' && <>
    <Lbl t="Opini penulis" hint="Opini selalu dipisah dari fakta, di bagian “Pandangan penulis”.">{sel('opin', OPINI_MODES)}</Lbl>
    {(v.opin === 'options' || v.opin === 'lean' || v.opin === 'auto') && <Lbl t="Opsi sudut pandang yang ingin dibahas (opsional, satu per baris)">{area('opts', 'Contoh: pelestarian ketat\nwisata terbatas berbasis warga', 3)}</Lbl>}
    {(v.opin === 'lean' || v.opin === 'auto') && <Lbl t="Kecenderungan / pilihan pribadi penulis (opsional)" hint={v.opin === 'auto' ? 'Dipakai hanya bila AI memutuskan topik ini perlu opini.' : 'AI akan condong ke pilihan ini, tetap jujur pada fakta.'}>{area('lean', 'Contoh: condong ke pelestarian; menurut saya akses harus dibatasi demi konservasi.', 3)}</Lbl>}
  </>;

  return (
    <>
      <h1>Pembuat Prompt</h1>
      <p style={{ color: 'var(--dim)' }}>Khusus admin, tidak tampil ke publik. Pilih jenis konten, isi data, salin prompt ke AI agent. AI bekerja mandiri (tanpa bertanya balik), memverifikasi data dari berbagai sumber, dan menjawab dengan blok Markdown berpenanda <code>@@ Nama Kolom</code> plus <code>@@ Laporan verifikasi</code>.</p>
      <Status err={refs.err} loading={!refs.data} />
      {refs.data && <>
        <form>
          <b>1. Jenis konten</b>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{KINDS.map(([k, l]) => <button key={k} type="button" className={k === kind ? '' : 'g'} onClick={() => { setKind(k); setCopied(false); }}>{l}</button>)}</div>
        </form>
        <form>
          <b>2. Data sesuai kolom isian</b>
          {(kind === 'places' || kind === 'hiking') && <>
            <Lbl t={kind === 'hiking' ? 'Judul (nama gunung)' : 'Judul (nama tempat)'}>{text('title')}</Lbl>
            {kind === 'hiking' && <>
              <Lbl t="Ketinggian puncak (mdpl)">{text('elev')}</Lbl>
              <Lbl t="Jalur yang dibahas (satu per baris)" hint="Kosongkan agar AI mencari semua jalur resmi.">{area('routes', '', 3)}</Lbl>
            </>}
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
            <Lbl t="Judul (opsional)" hint="Kosongkan agar AI yang membuat judul.">{text('histTitle', 'Contoh: Pembangunan jalur pejalan kaki di sisi timur')}</Lbl>
            <Lbl t="Tempat"><select value={v.place ?? ''} onChange={e => set('place', e.target.value)}><option value="">— tidak ada —</option>{(refs.data.places || []).map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</select></Lbl>
            <Lbl t="Ketepatan tanggal">{sel('prec', PREC)}</Lbl>
            <Lbl t="Tanggal dokumentasi (sesuai ketepatan)">{text('date', v.prec === 'year' ? '2019' : v.prec === 'month' ? '2019-08' : '2019-08-17')}</Lbl>
            <Lbl t="Jenis perubahan">{sel('change', CHANGES)}</Lbl>
          </>}
          {kind === 'articles' && <>
            <Lbl t="Topik / sudut pandang (calon judul)">{text('title')}</Lbl>
            <Lbl t="Jenis artikel">{sel('artType', ART_TYPES)}</Lbl>
            <Lbl t="Penulis">{text('author')}</Lbl>
            <Lbl t="Lokasi utama artikel (alamat/kawasan)" hint="Isi agar AI mencari koordinat lokasi yang tepat, bukan menebak.">{text('location', 'Nama tempat, desa/kecamatan, kabupaten, provinsi')}</Lbl>
            {multi('plc', 'places')}
          </>}
          {multi('srcs', 'sources')}
          <Lbl t="Fakta mentah / catatan lapangan" hint="Tempel semua yang kamu tahu: tahun, nama, cerita, hasil survei. AI akan memverifikasinya dan hanya menambah fakta bila ada sumber yang tercatat.">{area('facts', 'Contoh: Dibangun 1913 oleh … Direnovasi 2018 … Pengelola: …', 9)}</Lbl>
          {kind !== 'place_history' && <Lbl t="Pengalaman / catatan lapangan asli penulis (opsional)" hint="Hanya yang benar-benar dialami penulis. Bila diisi, AI menuliskannya dengan suara orang pertama; bila kosong, tulisan tetap editorial tanpa klaim pengalaman pribadi.">{area('exp', 'Contoh: Saya datang sore hari setelah hujan; jalan setapak masih licin, dan penjaga makam menceritakan …', 4)}</Lbl>}
          {common}
          {opini}
          <Lbl t="Arahan tambahan (opsional)">{area('extra', 'Contoh: tekankan aspek konservasi; sebut perbandingan dengan situs sejenis.', 3)}</Lbl>
        </form>
        <form>
          <b>3. Prompt siap salin <span className="dim" style={{ fontWeight: 400, fontSize: 12 }}>· {words.toLocaleString('id-ID')} kata</span></b>
          <textarea id="pt-out" readOnly rows={18} value={prompt} onFocus={e => e.currentTarget.select()} style={{ fontFamily: 'ui-monospace,Menlo,Consolas,monospace', fontSize: 12.5, lineHeight: 1.5 }} />
          <div><button type="button" onClick={copy}>{copied ? 'Tersalin ✓' : 'Salin prompt'}</button></div>
          <p className="dim">Tempel ke AI agent (lebih baik yang punya akses web), lalu tempel seluruh balasannya ke kotak “Isi otomatis dari Markdown” di formulir{kind === 'hiking' ? ' Tempat' : ''}. Baca Laporan verifikasi dan tuntaskan semua penanda [PERLU VERIFIKASI] sebelum status diubah ke Terbit.</p>
        </form>
      </>}
    </>
  );
}
