// Pilihan "Layanan" di formulir kontak: satu sumber untuk formulir (web/src/Contact.tsx), halaman /booking, validasi Worker, notifikasi, dan dashboard admin.
// Layanan diambil dari katalog, jadi daftar ini selalu mengikuti shared/katalog.ts. Tab "Paket" (Mulai/Studio/Custom) sudah digabung ke katalog:
// nilai lamanya (paket-*, dan slug lama seperti website-statis) tetap DITERIMA dan diberi label agar prospek lama di database tetap terbaca.
import { KATALOG, SLUG_LAMA } from './katalog';

export interface FormOpt { value: string; label: string; hint: string; normal?: string; href: string }
export const KONSULTASI: FormOpt = { value: 'konsultasi', label: 'Belum tahu, ingin konsultasi', hint: '', href: '/layanan' };
export const LAYANAN_OPTS: FormOpt[] = KATALOG.filter(k => k.kind === 'price').map(k => ({
  value: k.slug, label: k.short, hint: k.headNormal ? `${k.headline} (promo)` : k.headline, normal: k.headNormal, href: `/layanan/${k.slug}`,
}));

// Nilai lama → nilai baru. Dipakai untuk menormalkan ?pilih=… dari tautan lama dan untuk label dashboard.
const PAKET_LAMA: Record<string, string> = { 'paket-mulai': 'website-profil', 'paket-studio': 'website-kelola-sendiri', 'paket-custom': 'aplikasi-bisnis' };
export const SERVICE_ALIAS: Record<string, string> = { ...SLUG_LAMA, ...PAKET_LAMA };
export const canonicalService = (v: string): string => SERVICE_ALIAS[v] ?? v;

const LEGACY: Record<string, string> = { website: 'Website / landing page', webapp: 'Aplikasi web', system: 'Sistem informasi', custom: 'Aplikasi custom' };
const labelOf = (slug: string) => KATALOG.find(k => k.slug === slug)?.short ?? slug;
const ALIAS_LABELS: Record<string, string> = Object.fromEntries(Object.entries(SERVICE_ALIAS).map(([old, now]) => [old, `${labelOf(now)} (nama lama: ${old})`]));
export const SERVICE_LABELS: Record<string, string> = {
  ...LEGACY, ...ALIAS_LABELS, [KONSULTASI.value]: KONSULTASI.label,
  ...Object.fromEntries(LAYANAN_OPTS.map(o => [o.value, o.label])),
};
export const SERVICE_VALUES = Object.keys(SERVICE_LABELS);
export const findOpt = (v: string): FormOpt | undefined => LAYANAN_OPTS.find(o => o.value === canonicalService(v));
