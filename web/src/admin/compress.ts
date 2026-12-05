// Kecilkan foto di peramban sebelum diunggah: WebP, sisi terpanjang ≤ 1.920 px. Foto ponsel 3–5 MB biasanya menjadi ratusan KB,
// jadi unggahan lebih cepat dan R2 tidak penuh. Canvas juga membuang metadata EXIF (termasuk lokasi GPS) dan menerapkan rotasi foto.
// GIF dibiarkan (bisa beranimasi). Bila hasilnya tidak lebih kecil atau peramban tidak bisa menulis WebP, berkas asli dipakai apa adanya;
// server tetap memeriksa dan, bila perlu, mengecilkannya sendiri (worker/jm/mediaTools.ts).
const MAX_SIDE = 1920;

export async function optimizeImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (file.type === 'image/webp' && scale === 1) { bmp.close(); return file; } // sudah WebP dan tidak besar: jangan kompres ulang
    const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); if (!ctx) { bmp.close(); return file; }
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bmp, 0, 0, w, h); bmp.close();
    const blob = await new Promise<Blob | null>(res => cv.toBlob(res, 'image/webp', file.type === 'image/png' ? 0.9 : 0.82));
    if (!blob || blob.type !== 'image/webp') return file;
    if (blob.size >= file.size && scale === 1) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
  } catch { return file; }
}
