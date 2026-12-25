// Konfigurasi tabel admin (dipindahkan dari admin.js lama). Kelompok hak akses harus selaras dengan GROUP di worker/index.ts;
// server tetap yang memutuskan.
import { HIKE_FIELDS, POINT_FORMAT, POINT_TYPES, ROUTE_FORMAT } from '../../../shared/hiking';
export type Field = [string, string?, any?];
export type Tab = { label: string; title?: string; sub?: string[]; ro?: boolean; f?: Field[]; print?: string;
  dash?: boolean; billing?: boolean; pipeline?: boolean; media?: boolean; settings?: boolean; security?: boolean; analytics?: boolean; prompt?: boolean; adminOnly?: boolean };
export type Perm = Record<string, string>;
const PUB: Field = ['is_published', 'check'], SORT: Field = ['sort_order', 'number'];
export const STAGES = ['baru', 'dihubungi', 'discovery', 'proposal', 'negosiasi', 'menang', 'kalah'];
const LBL: Record<string, string> = { title:'Judul', slug:'Slug (huruf kecil-dan-minus)', summary:'Ringkasan', description:'Deskripsi', icon:'Ikon', sort_order:'Urutan', is_published:'Terbitkan',
  body:'Isi (Markdown: judul, tebal, miring, tautan, daftar, kutipan, tabel, gambar)', category_id:'Kategori', technology_ids:'Teknologi', gallery:'Foto — satu baris per gambar: uploads/… | teks alternatif | grup perbandingan (opsional) | keterangan | kredit', cover_key:'Gambar sampul', demo_url:'Tautan demo', featured:'Unggulan',
  excerpt:'Kutipan singkat', seo_title:'Judul SEO', seo_description:'Deskripsi SEO', status:'Status', client_name:'Nama klien', organization:'Organisasi', quote:'Isi testimoni',
  avatar_key:'Foto', name:'Nama', logo_key:'Logo', website_url:'Situs web', notes:'Catatan', website:'Situs web', industry:'Industri', position:'Jabatan', email:'Email',
  whatsapp:'WhatsApp', projects:'Proyek selesai (contoh: 12+)', timeline:'Minggu hingga situs live (contoh: 4–6)', organization_id:'Organisasi', contact_id:'Kontak', deal_id:'Peluang', value:'Nilai (Rp)', stage:'Tahap', source:'Sumber', expected_close:'Target closing',
  kind:'Jenis', note:'Isi catatan', eyebrow:'Label atas', headline:'Judul utama', headline_dim:'Lanjutan judul', subheadline:'Sub-judul', cta_primary:'Tombol utama', cta_secondary:'Tombol kedua',
  baru:'Baru', dihubungi:'Dihubungi', discovery:'Penjajakan', proposal:'Proposal', negosiasi:'Negosiasi', menang:'Menang', kalah:'Kalah',
  new:'Baru', contacted:'Dihubungi', won:'Menang', lost:'Kalah', draft:'Draf', published:'Terbit', catatan:'Catatan', telepon:'Telepon', rapat:'Rapat',
  number:'Nomor (kosongkan untuk otomatis)', valid_until:'Berlaku hingga', scope:'Ruang lingkup pekerjaan', terms:'Syarat & ketentuan',
  items:'Rincian — satu baris per item: Deskripsi | Jumlah | Harga satuan (Rp)', issue_date:'Tanggal terbit', due_date:'Jatuh tempo / tenggat', paid_amount:'Sudah dibayar (Rp)',
  milestone:'Tonggak', milestone_id:'Tonggak pengerjaan', rencana:'Rencana', tertunda:'Tertunda', priority:'Prioritas', terkirim:'Terkirim', disetujui:'Disetujui', ditolak:'Ditolak', draf:'Draf', dibayar_sebagian:'Dibayar sebagian', lunas:'Lunas', batal:'Batal',
  todo:'Belum mulai', berjalan:'Berjalan', selesai:'Selesai', rendah:'Rendah', sedang:'Sedang', tinggi:'Tinggi',
  review:'Review', archived:'Arsip', year:'Tahun', month:'Bulan (YYYY-MM)', day:'Tanggal lengkap (YYYY-MM-DD)',
  fasilitas:'Fasilitas', akses:'Akses', 'kondisi-fisik':'Kondisi fisik', fungsi:'Fungsi', konservasi:'Konservasi', lingkungan:'Lingkungan', lainnya:'Lainnya',
  buku:'Buku', jurnal:'Jurnal', berita:'Berita', 'situs-resmi':'Situs resmi', arsip:'Arsip', wawancara:'Wawancara', 'pengamatan-lapangan':'Pengamatan lapangan',
  sejarah:'Sejarah', 'cerita-lokal':'Cerita lokal', ulasan:'Ulasan', panduan:'Panduan', tematik:'Tematik', provinsi:'Provinsi', kabupaten:'Kabupaten', kota:'Kota', kecamatan:'Kecamatan',
  region_id:'Wilayah', parent_id:'Induk', latitude:'Lintang (contoh: -7.60790)', longitude:'Bujur (contoh: 110.20380)', category_ids:'Kategori', source_ids:'Sumber / referensi profil', place_ids:'Tempat terkait',
  cover_alt:'Teks alternatif sampul (wajib untuk aksesibilitas)', verified_at:'Terakhir diverifikasi', address:'Alamat', place_id:'Tempat', documented_at:'Tanggal dokumentasi (sesuai ketepatan)', date_precision:'Ketepatan tanggal',
  change_type:'Jenis perubahan', source_id:'Sumber', correction_note:'Catatan koreksi (tampil publik)', article_type:'Jenis artikel', author_name:'Penulis', published_at:'Jadwal terbit: tanggal & jam (isi waktu mendatang agar tayang otomatis; status harus Terbit)',
  visit_hours:'Jam buka', visit_ticket:'Tiket', visit_access:'Akses', visit_facilities:'Fasilitas', visit_contact:'Kontak', visit_updated_at:'Informasi kunjungan diperbarui (kosong = hari ini)',
  publisher:'Penerbit / pemilik', url:'URL', source_type:'Jenis sumber', accessed_at:'Tanggal akses', tagline:'Tagline', contact_email:'Email kontak', adsense_client:'ID penayang AdSense (ca-pub-…)', adsense_slot_tengah:'ID slot iklan tengah artikel (angka)', adsense_slot_akhir:'ID slot iklan akhir artikel (angka)', seo_title:'Judul SEO beranda (tag <title>; kosong = "Jendela Maps — Peta, Sejarah, dan Tempat Menarik di Nusantara")', hero_title:'Judul utama landing', hero_subtitle:'Sub-judul landing', hero_intro:'Paragraf pengantar landing', tile_1_title:'Kartu 1 — judul', tile_1_desc:'Kartu 1 — deskripsi', tile_2_title:'Kartu 2 — judul', tile_2_desc:'Kartu 2 — deskripsi', tile_3_title:'Kartu 3 — judul', tile_3_desc:'Kartu 3 — deskripsi', tile_4_title:'Kartu 4 — judul', tile_4_desc:'Kartu 4 — deskripsi', categories_title:'Judul bagian kategori', map_title:'Judul bagian peta', featured_title:'Judul bagian tempat pilihan', history_title:'Judul bagian dokumentasi', articles_title:'Judul bagian artikel', footer_note:'Catatan footer', youtube:'YouTube (URL atau @nama)', tiktok:'TikTok (URL atau @nama)', instagram:'Instagram (URL atau @nama)', facebook:'Facebook (URL atau nama halaman)', summary_:'Ringkasan',
  create:'Buat', update:'Ubah', delete:'Hapus', upload:'Unggah', status_:'Status', admin:'Admin', editor:'Editor', viewer:'Pembaca', success:'Berhasil', failure:'Gagal', denied:'Ditolak' };
for (const [k, l] of HIKE_FIELDS) LBL[k] = `Pendakian — ${l}`;
LBL.hike_routes += `. Satu baris per jalur: ${ROUTE_FORMAT}`;
LBL.hike_points += `. Satu baris per titik: ${POINT_FORMAT}. Jenis: ${Object.keys(POINT_TYPES).join(', ')}. Koordinat belum pasti: isi "-"`;
LBL.hike_updated_at = 'Pendakian — informasi diperbarui (kosong = hari ini)';
export const GRP: Record<string, string> = { places:'jm', place_history:'jm', categories:'jm', regions:'jm', sources:'jm', articles:'jm', media:'jm', analytics:'jm_stats', settings:'jm_site', audit:'jm_audit', prompt:'jm' };
export const L = (k: unknown): string => (k == null || k === '' ? '' : LBL[String(k)] || String(k));
const STATUS: Field = ['status', 'select', ['draft', 'review', 'published', 'archived']];
export const T: Record<string, Tab> = {
  ringkasan: { label:'Dashboard', dash:true },
  places: { label:'Tempat', title:'title', sub:['status','slug'], f:[['title'],['slug'],['summary','textarea'],['description','markdown'],['address'],['region_id','ref','regions'],['latitude','number'],['longitude','number'],
    ['category_ids','multi','categories'],['cover_key','image'],['cover_alt'],['gallery','gallery'],['source_ids','multi','sources'],STATUS,['featured','check'],['verified_at','date'],['seo_title'],['seo_description'],
    ['visit_hours'],['visit_ticket'],['visit_access'],['visit_facilities'],['visit_contact'],['visit_updated_at','date'],
    ['hike_elevation','number'],...HIKE_FIELDS.slice(1).map(([k]): Field => [k, 'textarea']),['hike_updated_at','date']] },
  place_history: { label:'Dokumentasi Tahunan', title:'title', sub:['place_title','documented_at','change_type','status'], f:[['title'],['place_id','ref','places'],['date_precision','select',['year','month','day']],['documented_at'],['year','number'],['description','markdown'],
    ['change_type','select',['fasilitas','akses','kondisi-fisik','fungsi','konservasi','lingkungan','lainnya']],['source_id','ref','sources'],['gallery','gallery'],['correction_note','textarea'],STATUS] },
  articles: { label:'Artikel & Editorial', title:'title', sub:['article_type','status'], f:[['title'],['slug'],['excerpt','textarea'],['article_type','select',['sejarah','cerita-lokal','ulasan','panduan','tematik']],['body','markdown'],['place_ids','multi','places'],['latitude','number'],['longitude','number'],
    ['cover_key','image'],['cover_alt'],['author_name'],['published_at','datetime'],STATUS,['seo_title'],['seo_description']] },
  categories: { label:'Kategori', title:'name', sub:['slug'], f:[['name'],['slug'],['description','textarea'],['parent_id','ref','categories']] },
  regions: { label:'Wilayah', title:'name', sub:['type','slug'], f:[['name'],['slug'],['type','select',['provinsi','kabupaten','kota','kecamatan']],['parent_id','ref','regions']] },
  sources: { label:'Referensi & Sumber', title:'title', sub:['source_type','publisher'], f:[['title'],['publisher'],['url'],['source_type','select',['buku','jurnal','berita','situs-resmi','arsip','wawancara','pengamatan-lapangan','lainnya']],['accessed_at','date'],['notes','textarea']] },
  media: { label:'Media', media:true },
  prompt: { label:'Pembuat Prompt', prompt:true, adminOnly:true },
  analytics: { label:'Statistik Pengunjung', analytics:true },
  settings: { label:'SEO & Pengaturan', settings:true },
  audit: { label:'Jejak Audit', title:'summary', sub:['created_at','entity_id'], ro:true, f:[['metadata','textarea']] },
  keamanan: { label:'Pengguna & Keamanan', security:true },
};
export const rp = (n: unknown) => 'Rp ' + Math.round(Number(n || 0)).toLocaleString('id-ID');
export const fdt = (s?: string | null) => (s ? new Date(s).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–');
