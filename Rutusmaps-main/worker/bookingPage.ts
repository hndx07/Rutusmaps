// Halaman formulir booking/konsultasi di alamat tetap: /booking.
// Dirender Worker sebagai HTML penuh (tanpa JavaScript) supaya crawler bisa membaca seluruh isian formulir, pilihan layanan,
// dan estimasi harga. Pengiriman memakai /booking.js (berkas statis, patuh CSP 'self') yang memanggil POST /api/leads yang sama
// dengan formulir di beranda, jadi Turnstile, honeypot, rate limit, dan validasi tetap seragam.
import { KONSULTASI, LAYANAN_OPTS, canonicalService } from '../shared/formOptions';
import { REPLY_TIME, CONTACT } from '../shared/siteFacts';

export const BOOKING_PATH = '/booking';
export type BookingPage = { title: string; desc: string; path: string; body: string; ld: unknown[]; kw?: string[] };
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const valid = (k: unknown): k is string => typeof k === 'string' && !/^GANTI/i.test(k) && /^[0-9A-Za-z_-]{10,64}$/.test(k);

export function bookingPage(origin: string, turnstileKey = '', preselect = ''): BookingPage {
  const title = 'Booking Konsultasi Website & Aplikasi | RUtusdev';
  const desc = `Formulir booking konsultasi RUtusdev: pilih layanan, ceritakan kebutuhan Anda, dan kami balas dalam ${REPLY_TIME}.`;
  const pre = canonicalService(preselect), all = [KONSULTASI, ...LAYANAN_OPTS], sel = all.some(o => o.value === pre) ? pre : KONSULTASI.value;  // tautan lama (?pilih=website-statis) tetap memilih opsi yang benar
  const opt = (o: { value: string; label: string; hint: string }) => `<option value="${esc(o.value)}"${o.value === sel ? ' selected' : ''}>${esc(o.label)}${o.hint ? ' · ' + esc(o.hint) : ''}</option>`;
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Beranda</a><i>›</i><span>Booking</span></nav>` +
    `<h1>Booking Konsultasi</h1><p class="lead">Ceritakan apa yang ingin Anda bangun. Kami balas dalam ${esc(REPLY_TIME)}.</p>` +
    `<form id="booking-form" class="bk-form" action="${BOOKING_PATH}" method="post" data-endpoint="/api/leads" data-sitekey="${valid(turnstileKey) ? esc(turnstileKey) : ''}" novalidate>` +
    `<label for="bk-name">Nama<input id="bk-name" name="name" required maxlength="100" autocomplete="name"></label>` +
    `<label for="bk-email">Email<input id="bk-email" name="email" type="email" required maxlength="150" autocomplete="email"></label>` +
    `<label for="bk-wa">WhatsApp (opsional)<input id="bk-wa" name="whatsapp" maxlength="20" inputmode="tel" autocomplete="tel"></label>` +
    `<label for="bk-service">Layanan yang dibutuhkan<select id="bk-service" name="service"><option value="${esc(KONSULTASI.value)}"${sel === KONSULTASI.value ? ' selected' : ''}>${esc(KONSULTASI.label)}</option>` +
    `<optgroup label="Layanan &amp; harga">${LAYANAN_OPTS.map(opt).join('')}</optgroup></select></label>` +
    `<label for="bk-brief">Ringkasan kebutuhan<textarea id="bk-brief" name="brief" rows="5" maxlength="1500"></textarea></label>` +
    `<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">` +
    `<div id="bk-ts"></div><button class="btn btn-blue" type="submit">Kirim permintaan booking</button><p class="bk-status" id="bk-status" role="status"></p></form>` +
    `<noscript><p class="bk-note">Formulir ini memerlukan JavaScript untuk verifikasi keamanan. Tanpa JavaScript, hubungi kami lewat email di <a href="mailto:${CONTACT.email}">${CONTACT.email}</a>.</p></noscript>` +
    `<h2>Pilihan layanan</h2><ul class="rel-list">${LAYANAN_OPTS.map(o => `<li><a href="${esc(o.href)}">${esc(o.label)}</a> — ${esc(o.hint)}${o.normal ? `; harga normal ${esc(o.normal)}` : ''}</li>`).join('')}</ul>` +
    `<p class="rel"><a href="/layanan">Layanan &amp; harga</a><a href="/jasa">Layanan per wilayah</a><a href="/">Beranda</a></p>` +
    `<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script><script src="/booking.js" defer></script>`;
  return { title, desc, path: BOOKING_PATH, kw: ['booking konsultasi website', 'formulir konsultasi software house', 'minta penawaran website jawa tengah'], body,
    ld: [
      { '@context': 'https://schema.org', '@type': 'ContactPage', '@id': origin + BOOKING_PATH + '#page', url: origin + BOOKING_PATH, name: title, description: desc, inLanguage: 'id-ID',
        isPartOf: { '@id': origin + '/#website' }, about: { '@id': origin + '/#organization' },
        potentialAction: { '@type': 'ReserveAction', name: 'Booking konsultasi', target: { '@type': 'EntryPoint', urlTemplate: origin + BOOKING_PATH, actionPlatform: ['http://schema.org/DesktopWebPlatform', 'http://schema.org/MobileWebPlatform'] }, result: { '@type': 'Reservation', name: 'Booking konsultasi RUtusdev' } } },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Beranda', item: origin + '/' }, { '@type': 'ListItem', position: 2, name: 'Booking', item: origin + BOOKING_PATH }] },
    ] };
}
