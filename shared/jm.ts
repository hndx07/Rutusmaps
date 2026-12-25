// Konstanta & aturan bersama Jendela Maps (dipakai Worker; nilai yang sama dipakai panel admin lewat meta.ts).
export const BRAND = {
  name: 'Jendela Maps',
  tagline: 'Membuka jendela untuk mengenal Nusantara.',
  principle: 'Jelajahi tempatnya, pahami ceritanya, dokumentasikan perubahannya.',
  description: 'Platform eksplorasi geografis, ensiklopedia tempat, dan dokumentasi perubahan Nusantara dari tahun ke tahun.',
  color: '#0078D7',
  email: 'info@jendela-maps.com', // satu-satunya email kontak publik Jendela Maps (footer & Kebijakan Privasi)
} as const;

export const STATUSES = ['draft', 'review', 'published', 'archived'] as const;
export type Status = (typeof STATUSES)[number];
// Alur Draft → Review → Published. Editor boleh draft/review; hanya admin yang menerbitkan atau mengarsipkan.
export const ADMIN_ONLY_STATUSES: readonly string[] = ['published', 'archived'];

export const DATE_PRECISIONS = ['year', 'month', 'day'] as const;
export const CHANGE_TYPES = ['fasilitas', 'akses', 'kondisi-fisik', 'fungsi', 'konservasi', 'lingkungan', 'lainnya'] as const;
export const CHANGE_LABEL: Record<string, string> = {
  fasilitas: 'Fasilitas', akses: 'Akses', 'kondisi-fisik': 'Kondisi fisik', fungsi: 'Fungsi', konservasi: 'Konservasi', lingkungan: 'Lingkungan', lainnya: 'Lainnya',
};
export const SOURCE_TYPES = ['buku', 'jurnal', 'berita', 'situs-resmi', 'arsip', 'wawancara', 'pengamatan-lapangan', 'lainnya'] as const;
export const SOURCE_LABEL: Record<string, string> = {
  buku: 'Buku', jurnal: 'Jurnal', berita: 'Berita', 'situs-resmi': 'Situs resmi', arsip: 'Arsip', wawancara: 'Wawancara', 'pengamatan-lapangan': 'Pengamatan lapangan', lainnya: 'Lainnya',
};
export const ARTICLE_TYPES = ['sejarah', 'cerita-lokal', 'ulasan', 'panduan', 'tematik'] as const;
export const ARTICLE_LABEL: Record<string, string> = { sejarah: 'Sejarah', 'cerita-lokal': 'Cerita lokal', ulasan: 'Ulasan', panduan: 'Panduan', tematik: 'Tematik' };
export const REGION_TYPES = ['provinsi', 'kabupaten', 'kota', 'kecamatan'] as const;
export const REGION_LABEL: Record<string, string> = { provinsi: 'Provinsi', kabupaten: 'Kabupaten', kota: 'Kota', kecamatan: 'Kecamatan' };

// Halaman kurasi publik → kumpulan slug kategori. Ubah di sini bila taksonomi berkembang.
export const CATEGORY_GROUPS: Record<'destinasi' | 'pendakian' | 'sejarah' | 'tempat-unik', { title: string; intro: string; slugs: string[] }> = {
  destinasi: { title: 'Destinasi', intro: 'Tempat yang layak dikunjungi: alam, kawasan rekreasi, desa adat, ruang publik, dan kuliner.',
    slugs: ['wisata-alam', 'wisata-buatan', 'desa-adat', 'kawasan-kuliner', 'kawasan-konservasi', 'ruang-publik', 'arsitektur-dan-landmark'] },
  pendakian: { title: 'Pendakian Gunung', intro: 'Peta gunung dan jalurnya: basecamp, pos, sumber air, area kemah, izin, musim, dan catatan keselamatan.', slugs: ['pendakian-gunung'] },
  sejarah: { title: 'Sejarah', intro: 'Situs, bangunan, dan warisan budaya yang menyimpan jejak masa lalu Nusantara.',
    slugs: ['situs-sejarah', 'bangunan-bersejarah', 'warisan-budaya', 'museum', 'situs-arkeologi'] },
  'tempat-unik': { title: 'Tempat Unik', intro: 'Tempat dengan keunikan tersendiri yang sulit dikelompokkan.', slugs: ['tempat-unik'] },
};
// Kategori yang ditandai schema.org TouristAttraction (selain itu: Place).
export const TOURIST_SLUGS = ['wisata-alam', 'wisata-buatan', 'desa-adat', 'museum', 'kawasan-konservasi', 'situs-sejarah', 'situs-arkeologi', 'kawasan-kuliner', 'pendakian-gunung'];

export const PER_PAGE_PUBLIC = 12;
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slugify = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

// Tanggal dokumentasi menurut ketepatan: year=YYYY, month=YYYY-MM, day=YYYY-MM-DD.
export function validDocDate(v: string, precision: string): boolean {
  if (precision === 'year') return /^\d{4}$/.test(v);
  if (precision === 'month') return /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
  if (precision === 'day') { const d = new Date(v + 'T00:00:00Z'); return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v; }
  return false;
}
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
// Label tanggal yang tidak lebih presisi daripada sumbernya.
export function docDateLabel(documentedAt: string | null, precision: string, year: number): string {
  const v = documentedAt || String(year);
  if (precision === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return `${Number(v.slice(8))} ${MONTHS[Number(v.slice(5, 7)) - 1]} ${v.slice(0, 4)}`;
  if (precision === 'month' && /^\d{4}-\d{2}$/.test(v)) return `${MONTHS[Number(v.slice(5)) - 1]} ${v.slice(0, 4)}`;
  return String(year);
}
