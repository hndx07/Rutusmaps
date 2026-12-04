// Masa sesi login admin (hari, dihitung sejak login; tidak diperpanjang oleh refresh). Dipakai Worker (cookie refresh) dan panel admin.
// Ubah angka ini (1–2 hari disarankan), lalu deploy. Samakan juga Supabase → Authentication → Sessions → Time-box (docs/OPERASIONAL.md).
export const ADMIN_SESSION_DAYS = 2;
