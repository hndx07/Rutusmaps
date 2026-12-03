import type { ReactNode } from 'react';

// Pembungkus blok yang muncul dari bawah saat masuk layar. Efeknya SATU untuk seluruh halaman:
// kelas `rvw` ditangkap useReveal (App.tsx) dan memakai animasi CSS `.rv` yang sama dengan kartu, judul, dan bagian lain.
export default function Reveal({ children, className }: { children: ReactNode; className?: string; delay?: number }) {
  return <div className={className ? `rvw ${className}` : 'rvw'}>{children}</div>;
}
