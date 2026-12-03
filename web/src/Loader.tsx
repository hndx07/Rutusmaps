// Loading khusus dashboard pelanggan (/portal) dan panel admin (/admin): logo RUtusdev (tiga kotak) berputar.
// CSS ikut di komponen (tag <style>, diizinkan CSP 'unsafe-inline') supaya halaman publik tidak memuat apa pun darinya.
// Hormati prefers-reduced-motion: gerak diganti denyut pelan.
const CSS = `
.rl{display:grid;place-items:center;gap:14px;color:#0d0d0e;padding:28px 12px;text-align:center}
.rl.full{min-height:70vh}.rl.screen{position:fixed;inset:0;min-height:100vh;background:#fcfbfa;z-index:50}
.rl-stage{position:relative;width:var(--s,96px);aspect-ratio:1242/865;perspective:600px}
.rl-glow{position:absolute;inset:-70%;border-radius:50%;background:conic-gradient(from 0deg,rgba(71,85,246,0),rgba(71,85,246,.5),rgba(56,189,248,.45),rgba(255,106,61,.3),rgba(71,85,246,0) 70%);filter:blur(22px);animation:rl-orbit 2.4s linear infinite;opacity:.8;-webkit-mask:radial-gradient(circle,#000 25%,transparent 68%);mask:radial-gradient(circle,#000 25%,transparent 68%)}
.rl-ring{position:absolute;inset:-34%;border-radius:50%;border:2px solid transparent;border-top-color:#4755f6;border-right-color:rgba(56,189,248,.6);animation:rl-orbit 1.3s cubic-bezier(.6,.1,.4,.9) infinite}
.rl-ring.b{inset:-52%;border-top-color:transparent;border-bottom-color:rgba(71,85,246,.4);border-left-color:rgba(255,106,61,.45);animation-duration:2.1s;animation-direction:reverse}
.rl-mark{position:relative;width:100%;height:100%;display:block;overflow:visible;transform-style:preserve-3d;animation:rl-spin 2.4s cubic-bezier(.65,0,.35,1) infinite;filter:drop-shadow(0 8px 14px rgba(71,85,246,.28))}
.rl-mark rect{transform-box:fill-box;transform-origin:center;animation:rl-pop 2.4s ease-in-out infinite}
.rl-mark .t{fill:#4755f6;animation-name:rl-top}
.rl-mark .k{fill:currentColor}.rl-mark .k2{animation-delay:.12s}.rl-mark .k3{animation-delay:.24s}
.rl-sheen{position:absolute;inset:0;overflow:hidden;border-radius:12%;pointer-events:none;mix-blend-mode:overlay}
.rl-sheen::after{content:"";position:absolute;top:-20%;bottom:-20%;width:34%;left:-40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.95),transparent);transform:skewX(-18deg);animation:rl-sheen 2.4s ease-in-out infinite}
.rl-txt{font:500 13px/1 var(--body,Inter,system-ui,sans-serif);letter-spacing:.14em;text-transform:uppercase;color:#6f6b66;display:flex;gap:2px;align-items:center}
.rl-txt i{font-style:normal;animation:rl-dot 1.2s infinite both}.rl-txt i:nth-of-type(2){animation-delay:.2s}.rl-txt i:nth-of-type(3){animation-delay:.4s}
@keyframes rl-spin{0%{transform:rotateY(0) rotateZ(0)}55%{transform:rotateY(360deg) rotateZ(0)}100%{transform:rotateY(720deg) rotateZ(0)}}
@keyframes rl-orbit{to{transform:rotate(360deg)}}
@keyframes rl-top{0%,100%{transform:translateY(0) scale(1)}25%{transform:translateY(-14%) scale(1.12)}50%{transform:translateY(0) scale(.92)}75%{transform:translateY(-6%) scale(1.06)}}
@keyframes rl-pop{0%,100%{transform:scale(1)}35%{transform:scale(.86)}60%{transform:scale(1.08)}}
@keyframes rl-sheen{0%,35%{left:-40%}75%,100%{left:120%}}
@keyframes rl-dot{0%,80%,100%{opacity:.2;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
@media (prefers-reduced-motion:reduce){.rl-glow,.rl-ring,.rl-mark,.rl-sheen::after{animation:none}.rl-mark{animation:rl-calm 1.6s ease-in-out infinite}.rl-mark rect{animation:none}@keyframes rl-calm{50%{opacity:.45}}}
`;

export function LogoLoader({ label = 'Memuat', size = 96, mode = 'inline' }: { label?: string; size?: number; mode?: 'inline' | 'full' | 'screen' }) {
  return (
    <div className={'rl' + (mode === 'inline' ? '' : ' ' + mode)} role="status" aria-live="polite" aria-label={label + '…'}>
      <style>{CSS}</style>
      <div className="rl-stage" style={{ ['--s' as string]: size + 'px' }}>
        <span className="rl-glow" aria-hidden="true" /><span className="rl-ring" aria-hidden="true" /><span className="rl-ring b" aria-hidden="true" />
        <svg className="rl-mark" viewBox="0 0 1242 865" aria-hidden="true" focusable="false">
          <rect className="t" x="435" y="0" width="372" height="372" rx="98" />
          <rect className="k k1" x="0" y="493" width="372" height="372" rx="98" />
          <rect className="k k2" x="435" y="493" width="372" height="372" rx="98" />
          <rect className="k k3" x="870" y="493" width="372" height="372" rx="98" />
        </svg>
        <span className="rl-sheen" aria-hidden="true" />
      </div>
      <div className="rl-txt" aria-hidden="true">{label}<i>.</i><i>.</i><i>.</i></div>
    </div>
  );
}
