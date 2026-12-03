-- Samakan kontak di Pengaturan situs dengan kontak resmi: email halo@rutusdev.com, WhatsApp 083180270019 (wa.me: 6283180270019).
-- Telegram memakai nomor yang sama (https://t.me/+6283180270019) dan akun @rutusdev; Instagram @rutusdev ada di kode (shared/siteFacts.ts).
-- Aman dijalankan ulang. Jalankan di Supabase → SQL Editor. Tanpa ini, nilai lama di tab Pengaturan (mis. hello@rutusdev.com) tetap menimpa nilai bawaan.
insert into public.site_settings (key, value, updated_at)
values ('contact', jsonb_build_object('whatsapp', '6283180270019', 'email', 'halo@rutusdev.com'), now())
on conflict (key) do update
  set value = public.site_settings.value || jsonb_build_object('whatsapp', '6283180270019', 'email', 'halo@rutusdev.com'),
      updated_at = now();
-- Catatan: kontak (public.contacts) dan prospek (public.leads) milik orang lain TIDAK diubah.
