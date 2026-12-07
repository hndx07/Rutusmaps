import { useMemo, useState } from 'react';
import { api } from './api';
import { Status, useLoad } from './ui';
import type { Row } from './types';

// Pembuat prompt untuk AI agent. Murni sisi-klien: tidak menyimpan apa pun dan tidak memanggil AI.
// Prompt menginstruksikan AI bekerja otonom (tanpa konfirmasi), memverifikasi fakta lintas sumber, dan memisahkan opini dari fakta.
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

const OPINI_MODES: [string, string][] = [
  ['auto', 'Otomatis (hanya bila topik membutuhkan)'],
  ['none', 'Tanpa opini (murni faktual)'],
  ['options', 'Sertakan pilihan sudut pandang (tanpa memihak)'],
  ['lean', 'Pilihan sudut pandang + pendapat penulis (pilihan admin; bila kosong, penilaian objektif AI)'],
];

const AUTONOM = `ATURAN KERJA (OTONOM, MINIM KONFIRMASI):
- Kerjakan seluruh tugas dalam SATU balasan. Jangan bertanya balik, jangan meminta konfirmasi/persetujuan, jangan menawarkan "mau saya lanjutkan?", jangan menunggu jawaban saya.
- Bila ada yang ambigu atau kurang, ambil asumsi paling masuk akal yang paling mudah diperiksa, lanjutkan menulis, lalu catat asumsi itu di Laporan verifikasi. Hal yang tidak bisa dipastikan ditandai [PERLU VERIFIKASI: apa yang kurang] di teks, bukan ditanyakan.
- Satu-satunya pengecualian: bila nama tempat/topik sama sekali kosong, balas satu kalimat yang hanya meminta itu.`;

const GAYA = `GAYA PENULISAN (ANTI AI-SLOP, WAJIB):
- Tulis seperti penulis lapangan yang menguasai topiknya, bukan seperti ringkasan otomatis. Buka dengan fakta, adegan, atau angka yang konkret. Jangan membuka dengan kalimat umum ("Indonesia kaya akan…", "Di era modern ini…") dan jangan menutup dengan rangkuman atau ajakan klise ("Semoga bermanfaat", "Mari kita jaga bersama", "Pada akhirnya…").
- Beri sudut pandang dan isi. Tiap bagian harus menyampaikan sesuatu yang spesifik: contoh nyata, angka lengkap dengan tahun dan sumbernya, perbandingan dengan situs sejenis, sebab dan akibat, atau hal yang jarang disebut. Buang kalimat yang tetap benar bila nama tempatnya diganti.
- Bahas secara rinci. Jelaskan konteks dan mekanismenya (siapa, kapan, mengapa, apa dampaknya), jangan berhenti pada daftar fakta pendek. Bila klaim perlu ditelusuri pembaca, sebut rujukannya langsung di kalimat ("menurut …, tahun …") dan lengkapi di bagian sumber.
- Pangkas kata pengisi dan transisi kosong: "perlu diketahui bahwa", "dapat dikatakan", "tidak dapat dipungkiri", "hal ini menunjukkan bahwa", serta "selain itu" dan "di sisi lain" yang diulang-ulang. Pakai kalimat aktif, langsung, dan to the point.
- Hindari kosakata dan pola khas AI. Jangan memakai "sekadar" dan "melainkan" (tulis ulang kalimatnya), pola "bukan hanya … tetapi juga" atau "bukan X, melainkan Y", maupun frasa seperti "saksi bisu", "menyimpan segudang", "kaya akan", "tidak diragukan lagi", "sebuah perjalanan", "menyelami", "merajut", "harmoni". Jangan menyusun tiga kata sifat atau tiga poin berderet hanya demi irama.
- Variasikan ritme: campur kalimat pendek dan panjang, buat panjang paragraf berbeda, dan jangan membuat semua bagian berpola sama (judul, tiga poin, rangkuman). Daftar dan tabel hanya bila isinya memang daftar atau perbandingan. Kalimat tegas dan penilaian berani boleh ada selama berdasar fakta terverifikasi.
- Jangan mengarang pengalaman pribadi, wawancara, kesaksian, atau kutipan. Pengalaman lapangan hanya boleh dipakai bila ada di DATA dari saya.
- Setiap angka, tahun, nama, dan klaim yang terdengar meyakinkan harus punya dasar sumber. Yang tidak bisa diverifikasi ditandai [PERLU VERIFIKASI: …] atau dibuang, bukan dihaluskan dengan kata "konon" atau "diperkirakan" tanpa dasar.`;

const KOORD: Record<Kind, string> = {
  places: `ATURAN KOORDINAT & PETA (WAJIB):
- Kolom Lintang dan Bujur wajib terisi angka desimal: titik sebagai pemisah, 5 desimal, lintang −90 s.d. 90 dan bujur −180 s.d. 180 (wilayah Indonesia: lintang negatif di selatan khatulistiwa, bujur positif). Jangan memakai derajat-menit-detik, jangan diisi "-", dan jangan menambahkan teks apa pun di kedua kolom itu.
- Situs membuat tautan ke peta Jendela Maps dan OpenStreetMap langsung dari dua kolom ini, jadi titik yang meleset berarti peta yang salah. Verifikasi dari minimal dua sumber (mis. OpenStreetMap, Google Maps, data instansi/pengelola), pastikan titik jatuh di desa/kecamatan/kabupaten yang kamu tulis, dan pilih titik bangunan utama atau gerbang masuk, bukan pusat kota. Bila DATA dari saya sudah memuat koordinat, cocokkan dan koreksi bila meleset.
- Catat sumber koordinat dan perkiraan selisihnya di Laporan verifikasi. Bila titik tidak bisa dipastikan, isi titik terbaikmu dan tulis [PERLU VERIFIKASI: koordinat] di Laporan verifikasi (bukan di kolomnya).`,
  place_history: `ATURAN KOORDINAT & PETA (WAJIB):
- Akhiri Deskripsi dengan satu baris tersendiri berformat: Lokasi: LINTANG, BUJUR · [Lihat di peta](/peta?tempat=SLUG) · [OpenStreetMap](https://www.openstreetmap.org/?mlat=LINTANG&mlon=BUJUR#map=16/LINTANG/BUJUR). Ganti LINTANG, BUJUR, dan SLUG dengan nilai sebenarnya.
- Koordinat berupa angka desimal 5 desimal dengan titik sebagai pemisah. Pakai koordinat dan slug tempat yang saya cantumkan di IDENTITAS ENTRI. Bila koordinat belum ada, cari dari minimal dua sumber, pastikan titik cocok dengan wilayahnya, dan catat di Catatan koreksi hanya bila ada ketidakpastian. Bila slug tidak ada, buang tautan /peta dan pertahankan tautan OpenStreetMap.`,
  articles: `ATURAN KOORDINAT & PETA (WAJIB):
- Tambahkan bagian "# Lokasi di peta" tepat sebelum "# Sumber & catatan". Isinya satu butir per tempat utama yang dibahas (maksimal 6), berformat: - Nama tempat — LINTANG, BUJUR · [Lihat di peta](/peta?tempat=SLUG) · [OpenStreetMap](https://www.openstreetmap.org/?mlat=LINTANG&mlon=BUJUR#map=16/LINTANG/BUJUR). Ganti LINTANG, BUJUR, dan SLUG dengan nilai sebenarnya.
- Koordinat berupa angka desimal 5 desimal dengan titik sebagai pemisah. Untuk tempat yang saya cantumkan di "Tempat terkait", pakai slug dan koordinat dari saya. Untuk tempat lain, cari dari minimal dua sumber dan pastikan titiknya cocok dengan wilayah yang disebut; tautan /peta hanya untuk tempat yang slug-nya saya berikan, selebihnya cukup tautan OpenStreetMap. Artikel tematik wajib tetap memuat titik tiap lokasi contoh utama.
- Koordinat yang tidak bisa diverifikasi tetap ditulis sebagai titik terbaik dan dicatat [PERLU VERIFIKASI: koordinat …] di Laporan verifikasi.`,
};

const CHECKS: Record<Kind, string> = {
  places: 'nama resmi & ejaan; wilayah administratif (desa/kelurahan, kecamatan, kabupaten/kota); koordinat cocok dengan alamat/wilayah; tahun berdiri/dibangun dan tokoh; status (mis. cagar budaya) & pengelola; jam buka, tiket, kontak, dan akses dari kanal resmi pengelola/instansi (catat tanggal cek); fasilitas yang benar-benar ada',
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
- Tulis dalam bahasa Indonesia baku yang luwes dan enak dibaca (ikuti GAYA PENULISAN di bawah), tanpa klise promosi ("surga tersembunyi", "wajib dikunjungi").`;

const OPINI = (v: Record<string, any>) => {
  const mode = v.opin || 'auto', lean = String(v.lean ?? '').trim(), opts = String(v.opts ?? '').trim();
  const base = `ATURAN OPINI:\n- Fakta dan opini harus terpisah jelas. Opini hanya boleh berada di bagian "# Pandangan penulis"; bagian lain murni fakta. Kalimat opini diberi penanda sudut pandang ("Menurut penulis…", "Satu pandangan menyebut…"), tidak pernah disajikan sebagai fakta, dan tidak boleh menyelipkan fakta baru yang belum terverifikasi.`;
  const options = `Tulis "# Pandangan penulis" berisi 2–4 sudut pandang yang masuk akal (pakai opsi dari saya bila ada, tambah bila perlu). Untuk tiap sudut pandang: posisinya, argumen terkuat beserta fakta terverifikasi yang mendukung, dan kelemahan/trade-off-nya. Paparkan setiap sudut pandang secara adil.`;
  const leanTxt = `Setelah semua sudut pandang, tutup dengan sub-bagian "## Pilihan penulis" yang condong ke kecenderungan saya di bawah, beralasan dengan fakta terverifikasi, dan tetap mengakui kelemahan pilihan itu dalam 1–2 kalimat. Jangan menambah kecenderungan yang tidak saya tulis. Bila kecenderungan saya bertentangan dengan fakta terverifikasi, jangan memutar fakta: tulis sebagai opini penulis dengan alasan yang jujur dan catat pertentangannya di Laporan verifikasi.`;
  const ownTxt = `Kecenderungan penulis kosong, jadi kamu WAJIB memberi pendapatmu sendiri secara objektif. Setelah semua sudut pandang, tutup dengan sub-bagian "## Pendapat penulis" yang mengambil posisi jelas (bukan "tergantung" atau "semua pihak ada benarnya"). Dasarkan pada fakta terverifikasi dan kriteria penilaian yang kamu sebut terang-terangan (mis. keaslian dan keberlanjutan situs, keselamatan pengunjung, manfaat bagi warga setempat). Bandingkan dengan kasus atau situs sejenis bila ada, sertakan rujukan untuk dasar penilaianmu, lalu jelaskan keadaan yang bisa mengubah penilaian itu dan kelemahan posisimu. Pendapat harus lugas dan ditulis dengan nalar sendiri, tanpa basa-basi, tanpa klise, dan tanpa mengikuti sudut pandang mana pun hanya karena populer. Jangan memakai pendapat ini untuk menyelipkan fakta baru yang belum terverifikasi.`;
  const stance = lean ? leanTxt : ownTxt;
  const inputs = `${opts ? `\n- Opsi sudut pandang yang ingin dibahas: ${opts}` : ''}${lean ? `\n- Kecenderungan/pilihan pribadi penulis: ${lean}` : '\n- Kecenderungan/pilihan pribadi penulis: (kosong; berikan pendapat objektifmu sendiri)'}`;
  if (mode === 'none') return `${base}\n- MODE: tanpa opini. Jangan menulis bagian "# Pandangan penulis"; jangan menilai, menimbang, atau merekomendasikan. Tetap netral.`;
  if (mode === 'options') return `${base}\n- MODE: pilihan sudut pandang. ${options} Jangan memihak dan jangan menyimpulkan mana yang benar.${opts ? `\n- Opsi sudut pandang yang ingin dibahas: ${opts}` : ''}`;
  if (mode === 'lean') return `${base}\n- MODE: pilihan sudut pandang + pendapat penulis. ${options} ${stance}${inputs}`;
  return `${base}\n- MODE: otomatis. Tulis "# Pandangan penulis" HANYA bila topik memuat pertanyaan nilai/pilihan yang diperdebatkan (mis. konservasi vs komersialisasi, perubahan fungsi, kebijakan akses) atau jenis artikel ulasan/tematik. Untuk sejarah murni, data praktis, atau fakta yang tidak diperdebatkan, jangan menambah opini. Bila ditulis: ${options.replace(/^Tulis "# Pandangan penulis" berisi/, 'isinya')} ${stance}${inputs}`;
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

    if (kind === 'places') {
      const labels = ['Judul', 'Slug', 'Ringkasan', 'Deskripsi', 'Judul SEO', 'Deskripsi SEO', 'Jam buka', 'Tiket', 'Akses', 'Fasilitas', 'Kontak', 'Lintang', 'Bujur', 'Teks alternatif sampul'];
      return `${head}

TUGAS: Tulis profil lengkap sebuah TEMPAT untuk halaman tempat. Nada: ${v.tone}. Panjang kolom Deskripsi: ${v.len}. Tanggal hari ini: ${today}.

BATAS KARAKTER PER KOLOM:
- Judul ≤ 160 · Slug ≤ 80 (huruf kecil-dan-minus, tanpa spasi/aksen) · Ringkasan ≤ 400 (2–3 kalimat pembuka, tanpa Markdown)
- Deskripsi = Markdown (aturan di bawah), jangan ulang Ringkasan mentah-mentah
- Judul SEO ≤ 60 ideal (maks 120) · Deskripsi SEO 140–160 (maks 300)
- Jam buka ≤ 300 · Tiket ≤ 300 · Akses ≤ 500 · Fasilitas ≤ 500 · Kontak ≤ 300 (teks biasa satu baris, tanpa Markdown)
- Lintang & Bujur: hanya angka desimal (lihat ATURAN KOORDINAT & PETA)
- Teks alternatif sampul: satu kalimat deskriptif gambar sampul (≤ 140 karakter)

STRUKTUR ANJURAN Deskripsi (boleh disesuaikan; jangan dipaksakan bila membuat tulisan seragam): pembuka berupa fakta paling spesifik tentang tempat ini → # Sejarah & latar → # Apa yang bisa dilihat/dilakukan → # Tips berkunjung → # Pandangan penulis (hanya bila mode opini aktif) → # Catatan & sumber. Pakai tabel/daftar hanya bila memang membantu.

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

${AUTONOM}

${VERIFY(kind)}

${KOORD.places}

${GAYA}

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
- Deskripsi ≤ 20.000 (target ${v.len}): apa yang berubah, kondisi sebelum/sesudah, dampak bagi pengunjung & lingkungan, diakhiri baris Lokasi berkoordinat (lihat ATURAN KOORDINAT & PETA). Boleh Markdown sederhana (paragraf, daftar, tautan).
- Catatan koreksi ≤ 500: tampil publik. Isi hanya bila ada ketidakpastian/koreksi yang perlu diakui; selain itu "-".

IDENTITAS ENTRI:
${line('Tempat', place?.title)}
${line('Ketepatan tanggal', dateLbl)}
${line('Tanggal dokumentasi', v.date)}
${line('Jenis perubahan', v.change)}
${line('Slug tempat di situs', place?.slug)}
${line('Koordinat tempat di situs (lintang, bujur)', [place?.latitude, place?.longitude].filter(x => x != null && x !== '').join(', '))}
${srcBlock}

${facts}${extra}

${AUTONOM}

${VERIFY(kind)}

${KOORD.place_history}

${GAYA}

${[0, 2, 3, 7].map(i => MD_RULES.split('\n')[i]).join('\n')}

${FORMAT(labels)}`;
    }

    const labels = ['Judul', 'Slug', 'Kutipan singkat', 'Isi', 'Judul SEO', 'Deskripsi SEO', 'Teks alternatif sampul'];
    const related = (R.places || []).filter(r => (v.plc as string[]).includes(r.id)).map(r => { const d = [r.slug ? `slug: ${r.slug}` : '', r.latitude != null && r.longitude != null ? `koordinat di situs: ${r.latitude}, ${r.longitude}` : ''].filter(Boolean).join('; '); return d ? `${r.title} (${d})` : String(r.title); });
    return `${head}

TUGAS: Tulis ARTIKEL editorial jenis "${v.artType}". Nada: ${v.tone}. Panjang Isi: ${v.len}. Tanggal hari ini: ${today}.

BATAS KARAKTER PER KOLOM:
- Judul ≤ 200 (menarik tapi akurat, tanpa clickbait) · Slug ≤ 80 (huruf kecil-dan-minus)
- Kutipan singkat ≤ 300 (teks biasa, 1–2 kalimat pembuka)
- Isi = Markdown (aturan di bawah), ≥ 300 kata agar layak tayang; tanpa judul utama di dalam isi
- Judul SEO ≤ 60 ideal (maks 120) · Deskripsi SEO 140–160 (maks 300)
- Teks alternatif sampul: satu kalimat deskriptif (≤ 140 karakter)

STRUKTUR ANJURAN Isi (boleh disesuaikan; jangan dipaksakan bila membuat tulisan seragam): paragraf pembuka berisi temuan atau fakta paling tajam sekaligus alasan topik ini layak dibaca → 3–6 bagian ber-judul "# " → "# Pandangan penulis" (hanya bila mode opini aktif) → tanpa paragraf penutup klise; akhiri pada poin terkuat → "# Lokasi di peta" → "# Sumber & catatan" (sumber dari saya + sumber tambahan yang kamu verifikasi).

KONTEKS ARTIKEL:
${line('Topik / sudut pandang', v.title)}
${line('Penulis (bylines)', v.author)}
${line('Tempat terkait (tautkan secara wajar di teks bila ada slug-nya)', related.join('; '))}
${srcBlock}

${facts}${extra}

${AUTONOM}

${VERIFY(kind)}

${KOORD.articles}

${GAYA}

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
    {(v.opin === 'lean' || v.opin === 'auto') && <Lbl t="Kecenderungan / pilihan pribadi penulis (opsional)" hint={(v.opin === 'auto' ? 'Dipakai hanya bila AI memutuskan topik ini perlu opini. ' : 'AI akan condong ke pilihan ini, tetap jujur pada fakta. ') + 'Bila dikosongkan, AI wajib memberi pendapat objektifnya sendiri.'}>{area('lean', 'Contoh: condong ke pelestarian; menurut saya akses harus dibatasi demi konservasi.', 3)}</Lbl>}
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
          <Lbl t="Fakta mentah / catatan lapangan" hint="Tempel semua yang kamu tahu: tahun, nama, cerita, hasil survei. AI akan memverifikasinya dan hanya menambah fakta bila ada sumber yang tercatat.">{area('facts', 'Contoh: Dibangun 1913 oleh … Direnovasi 2018 … Pengelola: …', 9)}</Lbl>
          {common}
          {opini}
          <Lbl t="Arahan tambahan (opsional)">{area('extra', 'Contoh: tekankan aspek konservasi; sebut perbandingan dengan situs sejenis.', 3)}</Lbl>
        </form>
        <form>
          <b>3. Prompt siap salin <span className="dim" style={{ fontWeight: 400, fontSize: 12 }}>· {words.toLocaleString('id-ID')} kata</span></b>
          <textarea id="pt-out" readOnly rows={18} value={prompt} onFocus={e => e.currentTarget.select()} style={{ fontFamily: 'ui-monospace,Menlo,Consolas,monospace', fontSize: 12.5, lineHeight: 1.5 }} />
          <div><button type="button" onClick={copy}>{copied ? 'Tersalin ✓' : 'Salin prompt'}</button></div>
          <p className="dim">Tempel ke AI agent (lebih baik yang punya akses web), lalu tempel seluruh balasannya ke kotak “Isi otomatis dari Markdown” di formulir. Baca Laporan verifikasi dan tuntaskan semua penanda [PERLU VERIFIKASI] sebelum status diubah ke Terbit.</p>
        </form>
      </>}
    </>
  );
}
