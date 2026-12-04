import { useEffect, useState } from 'react';
import { SERVICE_VALUES, canonicalService } from '../../shared/formOptions';

// Pilihan layanan yang dibawa ke formulir kontak dari bagian lain (tombol "Pilih ini" di pemilih kebutuhan, tautan ?pilih=... dari halaman katalog).
// Nilai lama (website-statis, paket-mulai, dst.) dinormalkan ke nama baru agar tautan lama tetap memilih opsi yang benar.
// Disimpan di modul karena formulir dimuat belakangan (lazy) dan bisa belum ada saat pilihan dibuat.
let cur = '';
const subs = new Set<(v: string) => void>();
const ok = (v: string | null): v is string => !!v && SERVICE_VALUES.includes(v);
try { const v = new URLSearchParams(location.search).get('pilih'); if (ok(v)) cur = canonicalService(v); } catch { /* abaikan */ }

export function pickService(v: string) { if (!ok(v)) return; const n = canonicalService(v); cur = n; subs.forEach(f => f(n)); }
export function usePicked(): string {
  const [v, setV] = useState(cur);
  useEffect(() => { subs.add(setV); setV(cur); return () => { subs.delete(setV); }; }, []);
  return v;
}
