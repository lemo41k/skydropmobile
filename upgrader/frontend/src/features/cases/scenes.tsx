import type { ReactElement } from 'react';
import { mixHex } from './utils';

/**
 * Themed SVG backdrops for the cases. Every scene is drawn on a 300x300 canvas and only uses cheap primitives
 * (no filters / blur) so a page with 50 cases stays smooth. Scenes are picked by case slug (SLUG_SCENE) and fall back
 * to the case `theme` emblem (THEME_SCENE), so new cases still get a sensible picture.
 */
export interface ScenePalette {
  c: string; // main colour
  c2: string; // second colour
  dk: string; // dark main
  dk2: string; // dark second
  md: string; // mid-dark (shapes that must stand out from the background)
  lt: string; // light main
  id: string; // unique id prefix (gradients)
}

type SceneFn = (p: ScenePalette) => ReactElement;

function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function Stars({ n, seed, h = 170, op = 1 }: { n: number; seed: number; h?: number; op?: number }) {
  const r = rng(seed);
  const dots: ReactElement[] = [];
  for (let i = 0; i < n; i++) {
    const x = r() * 300;
    const y = r() * h;
    const s = r() * 1.3 + 0.4;
    dots.push(<circle key={i} cx={x} cy={y} r={s} opacity={(0.25 + r() * 0.6) * op} />);
  }
  return <g fill="#fff">{dots}</g>;
}

const HEART = 'M0 5C-12-3-7-12 0-6C7-12 12-3 0 5Z';
const flamePath = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y}C${x - w} ${y - h * 0.4} ${x - w * 0.25} ${y - h * 0.6} ${x} ${y - h}C${x + w * 0.25} ${y - h * 0.6} ${x + w} ${y - h * 0.4} ${x} ${y}Z`;
const CROWN = 'M-20 10L-24-10-10 0 0-16 10 0 24-10 20 10Z';
const BOLT = 'M10 0L-8 26H2L-6 50 16 20H6Z';

function Flames({ p, seed = 3, rows = 1 }: { p: ScenePalette; seed?: number; rows?: number }) {
  const r = rng(seed);
  const out: ReactElement[] = [];
  const xs = [20, 70, 120, 170, 220, 270];
  xs.forEach((x, i) => {
    const h = 70 + r() * 90;
    out.push(<path key={`a${i}`} d={flamePath(x + r() * 20 - 10, 300, 46, h)} fill={p.c2} opacity={0.85} />);
    out.push(<path key={`b${i}`} d={flamePath(x + r() * 20, 300, 30, h * 0.7)} fill={p.c} opacity={0.95} />);
    if (rows > 1) out.push(<path key={`c${i}`} d={flamePath(x + 6, 300, 14, h * 0.4)} fill={p.lt} opacity={0.9} />);
  });
  const embers: ReactElement[] = [];
  for (let i = 0; i < 14; i++) embers.push(<circle key={i} cx={r() * 300} cy={60 + r() * 160} r={r() * 1.8 + 0.6} />);
  return (
    <>
      {out}
      <g fill={p.lt} opacity={0.8}>
        {embers}
      </g>
    </>
  );
}

function Heart({ x, y, s, rot = 0, fill, op = 1 }: { x: number; y: number; s: number; rot?: number; fill: string; op?: number }) {
  return <path d={HEART} transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} fill={fill} opacity={op} />;
}

function Clover({ x, y, s, rot = 0, fill, op = 1 }: { x: number; y: number; s: number; rot?: number; fill: string; op?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} fill={fill} opacity={op}>
      <circle cx={-5} cy={-5} r={5.2} />
      <circle cx={5} cy={-5} r={5.2} />
      <circle cx={-5} cy={5} r={5.2} />
      <circle cx={5} cy={5} r={5.2} />
      <path d="M0 4C1 12 4 18 9 22L10.5 20.5C6.5 17 4.5 11 4 4Z" />
    </g>
  );
}

function Butterfly({ x, y, s, rot = 0, a, b }: { x: number; y: number; s: number; rot?: number; a: string; b: string }) {
  const wing = 'M0 0C-14-18-30-6-12 6C-26 16-8 24 0 8Z';
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <path d={wing} fill={a} opacity={0.95} />
      <path d={wing} fill={b} opacity={0.95} transform="scale(-1 1)" />
      <rect x={-0.9} y={-4} width={1.8} height={16} rx={0.9} fill="#fff" opacity={0.85} />
    </g>
  );
}

function Crown({ x, y, s, fill, op = 1 }: { x: number; y: number; s: number; fill: string; op?: number }) {
  return <path d={CROWN} transform={`translate(${x} ${y}) scale(${s})`} fill={fill} opacity={op} />;
}

function Gear({ x, y, r, fill, op = 0.5 }: { x: number; y: number; r: number; fill: string; op?: number }) {
  return (
    <g opacity={op} fill="none" stroke={fill}>
      <circle cx={x} cy={y} r={r} strokeWidth={r * 0.28} strokeDasharray={`${r * 0.34} ${r * 0.2}`} />
      <circle cx={x} cy={y} r={r * 0.8} strokeWidth={r * 0.22} />
      <circle cx={x} cy={y} r={r * 0.22} strokeWidth={r * 0.12} />
    </g>
  );
}

function Blade({ x, y, rot, len, fill, edge }: { x: number; y: number; rot: number; len: number; fill: string; edge: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <path d={`M0 ${-len}C16 ${-len * 0.55} 14 ${-len * 0.1} 5 0L-4 0C-3 ${-len * 0.4} -2 ${-len * 0.7} 0 ${-len}Z`} fill={fill} />
      <path d={`M0 ${-len}C-3 ${-len * 0.7} -2 ${-len * 0.4} -4 0`} fill="none" stroke={edge} strokeWidth={1.4} opacity={0.9} />
      <rect x={-12} y={0} width={22} height={5} rx={2} fill={edge} opacity={0.85} />
      <rect x={-4} y={5} width={8} height={26} rx={3} fill="#0b0e15" />
    </g>
  );
}

function Skyline({ seed, base, fill, win, count = 12, minH = 40, maxH = 130, op = 1 }: { seed: number; base: number; fill: string; win?: string; count?: number; minH?: number; maxH?: number; op?: number }) {
  const r = rng(seed);
  const w = 300 / count;
  const out: ReactElement[] = [];
  for (let i = 0; i < count; i++) {
    const h = minH + r() * (maxH - minH);
    out.push(<rect key={`b${i}`} x={i * w} y={base - h} width={w - 2} height={h + 80} fill={fill} opacity={op} />);
    if (win) {
      for (let k = 0; k < 6; k++) {
        if (r() > 0.55) out.push(<rect key={`w${i}-${k}`} x={i * w + 3 + (k % 2) * (w / 2 - 2)} y={base - h + 8 + Math.floor(k / 2) * 14} width={3} height={5} fill={win} opacity={0.9} />);
      }
    }
  }
  return <>{out}</>;
}

const dawn: SceneFn = (p) => (
  <>
    <Stars n={40} seed={11} h={110} op={0.8} />
    <circle cx={150} cy={178} r={92} fill={p.c2} opacity={0.35} />
    <circle cx={150} cy={178} r={62} fill={p.c} opacity={0.75} />
    <circle cx={150} cy={178} r={38} fill={p.lt} opacity={0.8} />
    <path d="M0 210C50 170 90 190 140 205S240 180 300 200V300H0Z" fill={p.dk} opacity={0.95} />
    <path d="M0 240C60 215 120 235 190 225S270 230 300 238V300H0Z" fill={p.dk2} />
  </>
);

const lightning: SceneFn = (p) => (
  <>
    <g fill={p.dk2} opacity={0.95}>
      <ellipse cx={60} cy={34} rx={80} ry={34} />
      <ellipse cx={170} cy={20} rx={90} ry={36} />
      <ellipse cx={270} cy={40} rx={70} ry={34} />
    </g>
    <path d={BOLT} transform="translate(60 40) scale(2.2)" fill={p.lt} opacity={0.95} />
    <path d={BOLT} transform="translate(210 30) scale(1.6)" fill={p.c} opacity={0.9} />
    <path d={BOLT} transform="translate(150 55) scale(1.2)" fill={p.c2} opacity={0.8} />
    <g stroke={p.lt} strokeWidth={1} opacity={0.35}>
      {Array.from({ length: 22 }, (_, i) => (
        <line key={i} x1={i * 14} y1={70 + ((i * 37) % 60)} x2={i * 14 - 12} y2={100 + ((i * 37) % 60)} />
      ))}
    </g>
  </>
);

const pixels: SceneFn = (p) => {
  const r = rng(21);
  const cells: ReactElement[] = [];
  for (let y = 0; y < 10; y++)
    for (let x = 0; x < 10; x++) {
      const v = r();
      if (v > 0.58) cells.push(<rect key={`${x}-${y}`} x={x * 30 + 2} y={y * 30 + 2} width={26} height={26} rx={3} fill={v > 0.82 ? p.c2 : p.c} opacity={0.18 + r() * 0.4} />);
    }
  return (
    <>
      {cells}
      <rect x={20} y={28} width={16} height={16} fill={p.lt} opacity={0.9} />
      <rect x={252} y={60} width={14} height={14} fill={p.c2} opacity={0.9} />
      <rect x={230} y={14} width={10} height={10} fill={p.lt} opacity={0.8} />
      <rect x={42} y={92} width={10} height={10} fill={p.c2} opacity={0.9} />
    </>
  );
};

const flames: SceneFn = (p) => (
  <>
    <circle cx={150} cy={210} r={120} fill={p.c} opacity={0.25} />
    <Flames p={p} seed={5} rows={2} />
  </>
);

const volcano: SceneFn = (p) => (
  <>
    <Stars n={24} seed={4} h={90} op={0.6} />
    <circle cx={150} cy={60} r={70} fill={p.c} opacity={0.22} />
    <path d="M20 300L112 92H188L280 300Z" fill={p.md} />
    <path d="M112 92H150L120 300H20Z" fill="#000" opacity={0.25} />
    <path d="M120 90H180L172 104C160 98 140 98 128 104Z" fill={p.c} />
    <path d="M150 100C140 150 158 190 140 300H166C176 220 160 150 160 100Z" fill={p.c2} opacity={0.9} />
    <g fill={p.lt}>
      <circle cx={120} cy={60} r={3} />
      <circle cx={190} cy={48} r={2.4} />
      <circle cx={150} cy={34} r={3.4} />
      <circle cx={210} cy={78} r={2} />
    </g>
  </>
);

const clover: SceneFn = (p) => (
  <>
    <g fill="none" strokeWidth={7} opacity={0.5}>
      <path d="M-20 230A190 190 0 0 1 320 230" stroke="#ff5d5d" />
      <path d="M-6 230A176 176 0 0 1 306 230" stroke="#ffd24a" />
      <path d="M8 230A162 162 0 0 1 292 230" stroke={p.c} />
      <path d="M22 230A148 148 0 0 1 278 230" stroke="#4aa8ff" />
    </g>
    <Clover x={46} y={60} s={1.7} rot={-14} fill={p.c} op={0.9} />
    <Clover x={254} y={50} s={1.3} rot={18} fill={p.c2} op={0.85} />
    <Clover x={262} y={150} s={1.1} rot={-8} fill={p.lt} op={0.55} />
    <Clover x={30} y={160} s={1.0} rot={10} fill={p.lt} op={0.5} />
    <g fill="#ffd24a">
      <circle cx={92} cy={206} r={9} />
      <circle cx={214} cy={212} r={7} />
      <circle cx={246} cy={204} r={9} />
    </g>
    <path d="M0 250C70 228 150 252 300 236V300H0Z" fill={p.dk} />
  </>
);

const ice: SceneFn = (p) => (
  <>
    <Stars n={30} seed={8} h={120} op={0.9} />
    <path d="M-10 230L70 90L120 170L160 70L230 190L260 130L320 230Z" fill={p.dk2} opacity={0.95} />
    <path d="M70 90L88 120L74 114L60 122Z M160 70L180 108L162 100L146 110Z M260 130L274 152L260 146L248 154Z" fill="#fff" opacity={0.85} />
    <g stroke="#fff" strokeWidth={1.6} strokeLinecap="round" opacity={0.7} fill="none">
      <path d="M40 40v26M27 53h26M31 44l18 18M49 44L31 62" />
      <path d="M248 36v22M237 47h22M240 39l16 16M256 39L240 55" />
      <path d="M150 20v16M142 28h16" />
    </g>
    <path d="M0 250C80 228 160 252 300 232V300H0Z" fill="#e8f6ff" opacity={0.9} />
  </>
);

const industrial: SceneFn = (p) => (
  <>
    <Gear x={60} y={70} r={46} fill={p.c} op={0.55} />
    <Gear x={238} y={96} r={58} fill={p.c2} op={0.5} />
    <Gear x={150} y={34} r={26} fill={p.lt} op={0.35} />
    <g stroke={p.lt} strokeWidth={1} opacity={0.18}>
      {Array.from({ length: 8 }, (_, i) => (
        <line key={i} x1={0} y1={170 + i * 18} x2={300} y2={170 + i * 18} />
      ))}
    </g>
    <rect x={0} y={236} width={300} height={64} fill={p.dk} />
  </>
);

const candy: SceneFn = (p) => (
  <>
    <g transform="translate(70 80)">
      <circle r={44} fill={p.c} />
      <path d="M0 0m-40 0a40 40 0 0 1 80 0M0 0m-28 0a28 28 0 0 1 56 0M0 0m-16 0a16 16 0 0 1 32 0" fill="none" stroke="#fff" strokeWidth={5} opacity={0.8} />
      <rect x={-3} y={44} width={6} height={90} rx={3} fill="#fff" opacity={0.8} />
    </g>
    <g transform="translate(236 70)">
      <circle r={30} fill={p.c2} />
      <path d="M-24 0A24 24 0 0 1 24 0M-14 0A14 14 0 0 1 14 0" fill="none" stroke="#fff" strokeWidth={4} opacity={0.8} />
      <rect x={-2.5} y={30} width={5} height={70} rx={2.5} fill="#fff" opacity={0.8} />
    </g>
    <Heart x={160} y={44} s={2.4} rot={-10} fill={p.lt} op={0.8} />
    <Heart x={262} y={190} s={1.6} rot={12} fill={p.c} op={0.7} />
    <Heart x={30} y={196} s={1.8} rot={-14} fill={p.c2} op={0.7} />
    <g fill="#fff" opacity={0.6}>
      <circle cx={118} cy={140} r={3} />
      <circle cx={196} cy={132} r={4} />
      <circle cx={30} cy={142} r={3} />
      <circle cx={276} cy={130} r={3} />
    </g>
  </>
);

const speed: SceneFn = (p) => (
  <>
    <g stroke={p.c} strokeWidth={2.2} opacity={0.5}>
      {Array.from({ length: 30 }, (_, i) => {
        const a = (i / 30) * Math.PI * 2;
        return <line key={i} x1={150 + Math.cos(a) * 60} y1={150 + Math.sin(a) * 60} x2={150 + Math.cos(a) * 240} y2={150 + Math.sin(a) * 240} />;
      })}
    </g>
    <g fill="none" stroke={p.lt} strokeWidth={7} strokeLinejoin="round" opacity={0.55}>
      <path d="M40 30l26 18-26 18" />
      <path d="M64 30l26 18-26 18" opacity={0.6} />
      <path d="M220 190l26 18-26 18" />
      <path d="M244 190l26 18-26 18" opacity={0.6} />
    </g>
  </>
);

const duel: SceneFn = (p) => (
  <>
    <circle cx={150} cy={150} r={80} fill={p.c} opacity={0.35} />
    <circle cx={150} cy={150} r={52} fill={p.lt} opacity={0.5} />
    <path d="M0 208L40 176 70 200 118 168 160 204 210 170 300 210V300H0Z" fill={p.dk} />
    <g fill="none" stroke={p.lt} strokeWidth={2.4} opacity={0.85}>
      <circle cx={150} cy={118} r={46} />
      <circle cx={150} cy={118} r={4} fill={p.lt} />
      <path d="M150 54v34M150 148v34M86 118h34M180 118h34" />
    </g>
  </>
);

const gold: SceneFn = (p) => (
  <>
    <g fill={p.c} opacity={0.2}>
      {Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        const b = a + 0.12;
        return <path key={i} d={`M150 150L${150 + Math.cos(a) * 280} ${150 + Math.sin(a) * 280}L${150 + Math.cos(b) * 280} ${150 + Math.sin(b) * 280}Z`} />;
      })}
    </g>
    {[
      [54, 70, 22],
      [250, 56, 18],
      [262, 168, 22],
      [34, 176, 16],
      [200, 28, 14],
    ].map(([x, y, r], i) => (
      <g key={i}>
        <circle cx={x} cy={y} r={r} fill={p.c} opacity={0.9} />
        <circle cx={x} cy={y} r={r * 0.72} fill="none" stroke={p.lt} strokeWidth={1.6} opacity={0.9} />
        <text x={x} y={y + r * 0.34} textAnchor="middle" fontSize={r * 0.95} fontWeight={800} fill={p.dk} opacity={0.85}>
          $
        </text>
      </g>
    ))}
    <path d="M118 40l8 18 20 2-15 13 5 19-18-10-18 10 5-19-15-13 20-2z" fill={p.lt} opacity={0.85} transform="translate(8 -10)" />
  </>
);

const alarm: SceneFn = (p) => (
  <>
    <g fill="none" stroke={p.c} strokeWidth={2}>
      <circle cx={150} cy={150} r={40} opacity={0.6} />
      <circle cx={150} cy={150} r={80} opacity={0.45} />
      <circle cx={150} cy={150} r={120} opacity={0.3} />
      <circle cx={150} cy={150} r={170} opacity={0.2} />
    </g>
    <path d="M150 150L150 -10A160 160 0 0 1 262 36Z" fill={p.c} opacity={0.28} />
    <g fill={p.lt}>
      <circle cx={98} cy={96} r={4} />
      <circle cx={214} cy={124} r={3} />
      <circle cx={196} cy={60} r={3.4} />
    </g>
    <g transform="translate(150 40)">
      <rect x={-22} y={12} width={44} height={10} rx={3} fill={p.dk} />
      <path d="M-18 12A18 18 0 0 1 18 12Z" fill={p.c} />
      <path d="M-26 -8l-10-8M26 -8l10-8M0 -14v-12" stroke={p.lt} strokeWidth={3} strokeLinecap="round" />
    </g>
  </>
);

const warp: SceneFn = (p) => (
  <>
    <Stars n={50} seed={31} h={300} op={0.6} />
    <g stroke={p.lt} strokeLinecap="round">
      {Array.from({ length: 40 }, (_, i) => {
        const a = (i / 40) * Math.PI * 2 + (i % 3) * 0.03;
        const r1 = 30 + ((i * 53) % 50);
        const r2 = r1 + 30 + ((i * 29) % 90);
        return <line key={i} x1={150 + Math.cos(a) * r1} y1={140 + Math.sin(a) * r1} x2={150 + Math.cos(a) * r2} y2={140 + Math.sin(a) * r2} strokeWidth={0.8 + (i % 3) * 0.7} opacity={0.35 + (i % 4) * 0.12} />;
      })}
    </g>
    <circle cx={150} cy={140} r={26} fill={p.c} opacity={0.5} />
    <circle cx={150} cy={140} r={12} fill={p.lt} opacity={0.9} />
  </>
);

const synth: SceneFn = (p) => (
  <>
    <Stars n={34} seed={17} h={110} op={0.8} />
    <circle cx={150} cy={118} r={64} fill={p.c} />
    <g fill={p.dk2}>
      {[104, 118, 130, 142, 152].map((y, i) => (
        <rect key={y} x={80} y={y} width={140} height={2 + i * 1.4} />
      ))}
    </g>
    <Skyline seed={7} base={176} fill={p.dk} win={p.lt} count={14} minH={26} maxH={80} />
    <rect x={0} y={176} width={300} height={124} fill={p.dk2} />
    <g stroke={p.c2} strokeWidth={1.2} opacity={0.75}>
      {Array.from({ length: 9 }, (_, i) => (
        <line key={i} x1={150} y1={176} x2={-300 + i * 112} y2={300} />
      ))}
      {[190, 204, 224, 250, 284].map((y) => (
        <line key={y} x1={0} y1={y} x2={300} y2={y} />
      ))}
    </g>
  </>
);

const gems: SceneFn = (p) => (
  <>
    <circle cx={150} cy={150} r={110} fill={p.c} opacity={0.2} />
    {[
      [56, 70, 1.5, -12],
      [244, 60, 1.2, 14],
      [34, 176, 0.9, 8],
      [270, 170, 1.0, -10],
      [150, 30, 0.8, 0],
    ].map(([x, y, s, r], i) => (
      <g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
        <path d="M-20-14L-10-26H10L20-14L0 26Z" fill={i % 2 ? p.c2 : p.c} opacity={0.9} />
        <path d="M-20-14H20M-10-26L-5-14 0 26 5-14 10-26" fill="none" stroke="#fff" strokeWidth={1.2} opacity={0.6} />
      </g>
    ))}
    <g fill="#fff" opacity={0.8}>
      <path d="M96 40l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
      <path d="M210 110l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
    </g>
  </>
);

const split: SceneFn = (p) => (
  <>
    <clipPath id={`${p.id}-l`}>
      <path d="M0 0H165L135 300H0Z" />
    </clipPath>
    <clipPath id={`${p.id}-r`}>
      <path d="M165 0H300V300H135Z" />
    </clipPath>
    <g clipPath={`url(#${p.id}-l)`}>
      <rect width={300} height={300} fill="#3a0d06" />
      <Flames p={{ ...p, c: '#ff7a1a', c2: '#ff3b1a', lt: '#ffd36a' }} seed={9} rows={2} />
    </g>
    <g clipPath={`url(#${p.id}-r)`}>
      <rect width={300} height={300} fill="#08203a" />
      <path d="M135 300L190 140 220 210 255 120 300 220V300Z" fill="#9fdcff" opacity={0.85} />
      <g stroke="#fff" strokeWidth={1.6} strokeLinecap="round" opacity={0.8} fill="none">
        <path d="M250 40v26M237 53h26M241 44l18 18M259 44L241 62" />
        <path d="M200 86v14M193 93h14" />
      </g>
    </g>
    <path d="M165 0L135 300" stroke="#fff" strokeWidth={2} opacity={0.65} />
  </>
);

const ocean: SceneFn = (p) => (
  <>
    <g fill={p.lt} opacity={0.14}>
      <path d="M90 0H130L190 300H110Z" />
      <path d="M170 0H190L250 300H215Z" />
    </g>
    <g fill={p.lt} opacity={0.55}>
      {[
        [40, 220, 5],
        [60, 180, 3],
        [250, 200, 6],
        [270, 150, 3],
        [230, 110, 4],
        [30, 110, 4],
      ].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="none" stroke={p.lt} strokeWidth={1.4} />
      ))}
    </g>
    <g fill={p.c2} opacity={0.9}>
      <path d="M40 90q18-14 36 0q-18 14-36 0zM76 90l12-8v16z" />
      <path d="M220 60q14-10 28 0q-14 10-28 0zM248 60l10-6v12z" />
    </g>
    <path d="M0 230C40 210 70 250 110 230S180 210 220 232 280 240 300 226V300H0Z" fill={p.c} opacity={0.45} />
    <path d="M0 256C50 238 90 270 140 254S230 244 300 260V300H0Z" fill={p.dk} opacity={0.95} />
  </>
);

const storm: SceneFn = (p) => (
  <>
    <g fill={p.dk2}>
      <ellipse cx={80} cy={30} rx={100} ry={36} />
      <ellipse cx={220} cy={26} rx={110} ry={38} />
    </g>
    <g stroke={p.lt} strokeWidth={1.2} opacity={0.4}>
      {Array.from({ length: 36 }, (_, i) => (
        <line key={i} x1={(i * 9) % 310} y1={50 + ((i * 41) % 140)} x2={((i * 9) % 310) - 14} y2={80 + ((i * 41) % 140)} />
      ))}
    </g>
    <path d={BOLT} transform="translate(210 40) scale(2)" fill={p.c} opacity={0.95} />
    <path d={BOLT} transform="translate(52 56) scale(1.4)" fill={p.lt} opacity={0.85} />
  </>
);

const toxic: SceneFn = (p) => (
  <>
    <circle cx={150} cy={170} r={110} fill={p.c} opacity={0.18} />
    {[
      [20, 150, 64],
      [214, 140, 70],
    ].map(([x, y, h], i) => (
      <g key={i}>
        <rect x={x} y={y} width={60} height={h + 50} rx={6} fill={p.dk} />
        <rect x={x} y={y + 14} width={60} height={10} fill={p.c} opacity={0.9} />
        <circle cx={x + 30} cy={y + 44} r={11} fill="none" stroke={p.c} strokeWidth={3} />
        <circle cx={x + 30} cy={y + 44} r={3} fill={p.c} />
      </g>
    ))}
    <g fill={p.c} opacity={0.85}>
      <circle cx={104} cy={90} r={7} />
      <circle cx={122} cy={60} r={4} />
      <circle cx={190} cy={80} r={6} />
      <circle cx={170} cy={40} r={3} />
      <circle cx={80} cy={48} r={3.4} />
    </g>
    <path d="M0 252C60 236 110 262 170 248S260 240 300 252V300H0Z" fill={p.c2} opacity={0.8} />
  </>
);

const bloodmoon: SceneFn = (p) => (
  <>
    <Stars n={26} seed={13} h={120} op={0.6} />
    <circle cx={150} cy={96} r={80} fill={p.c} opacity={0.28} />
    <circle cx={150} cy={96} r={58} fill={p.c} />
    <g fill={p.dk} opacity={0.35}>
      <circle cx={132} cy={80} r={10} />
      <circle cx={168} cy={108} r={14} />
      <circle cx={140} cy={118} r={6} />
    </g>
    <g fill="#05060a">
      <path d="M30 40q14-12 28 0q-8-3-14 4q-6-7-14-4z" />
      <path d="M232 70q12-10 24 0q-7-3-12 4q-5-7-12-4z" />
      <path d="M200 30q10-8 20 0q-6-2-10 3q-4-5-10-3z" />
    </g>
    <path d="M0 260L0 190 12 190 14 160 18 190 40 186 44 150 50 188 70 200 90 230 130 236 300 232V300H0Z" fill="#05060a" opacity={0.92} />
    <path d="M236 300L238 190 232 170M238 200L256 176M238 220L220 196M238 190L248 150" stroke="#05060a" strokeWidth={5} strokeLinecap="round" fill="none" />
  </>
);

const samurai: SceneFn = (p) => (
  <>
    <Stars n={20} seed={19} h={90} op={0.6} />
    <circle cx={150} cy={120} r={74} fill={p.c} opacity={0.95} />
    <path d="M0 210L50 150 90 190 130 140 180 200 230 160 300 220V300H0Z" fill={p.dk2} opacity={0.95} />
    <g fill="#0b0b10">
      <path d="M62 78H238L228 98H72Z" />
      <rect x={82} y={108} width={136} height={10} />
      <rect x={96} y={98} width={14} height={160} />
      <rect x={190} y={98} width={14} height={160} />
      <rect x={140} y={98} width={20} height={10} />
    </g>
    <g fill={p.lt} opacity={0.85}>
      <ellipse cx={40} cy={60} rx={5} ry={3} transform="rotate(30 40 60)" />
      <ellipse cx={262} cy={150} rx={5} ry={3} transform="rotate(-20 262 150)" />
      <ellipse cx={60} cy={190} rx={4} ry={2.4} transform="rotate(40 60 190)" />
      <ellipse cx={248} cy={42} rx={4} ry={2.4} />
    </g>
  </>
);

const desert: SceneFn = (p) => (
  <>
    <circle cx={210} cy={96} r={56} fill={p.lt} opacity={0.5} />
    <circle cx={210} cy={96} r={36} fill={p.c} />
    <g fill={p.md}>
      <path d="M-10 230V170H30L36 150H74L80 176H100V230Z" />
      <path d="M170 230V190H200L206 172H250L256 192H290V230Z" />
    </g>
    <path d="M0 232C80 220 200 244 300 228V300H0Z" fill={p.c2} opacity={0.85} />
    <g fill={p.dk2}>
      <rect x={252} y={196} width={8} height={44} rx={4} />
      <rect x={240} y={208} width={6} height={18} rx={3} />
      <rect x={266} y={204} width={6} height={20} rx={3} />
    </g>
  </>
);

const military: SceneFn = (p) => (
  <>
    <g fill={p.c} opacity={0.18}>
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x={-40 + i * 46} y={-20} width={20} height={340} transform={`rotate(24 150 150) translate(${0} 0)`} />
      ))}
    </g>
    <path d="M150 28l78 28v60c0 46-32 80-78 96-46-16-78-50-78-96V56z" fill={p.dk2} stroke={p.c} strokeWidth={4} opacity={0.95} />
    <path d="M150 48l60 22v48c0 36-24 62-60 76-36-14-60-40-60-76V70z" fill="none" stroke={p.lt} strokeWidth={1.6} opacity={0.5} />
    <g fill={p.lt} opacity={0.85}>
      <path d="M40 40l3 8 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" />
      <path d="M254 40l3 8 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" />
    </g>
  </>
);

const scope: SceneFn = (p) => (
  <>
    <circle cx={150} cy={140} r={124} fill={p.dk} opacity={0.65} />
    <g fill="none" stroke={p.c} strokeWidth={2} opacity={0.85}>
      <circle cx={150} cy={140} r={112} strokeWidth={5} />
      <circle cx={150} cy={140} r={60} opacity={0.6} />
    </g>
    <g stroke={p.lt} strokeWidth={1.4} opacity={0.8}>
      <line x1={150} y1={20} x2={150} y2={260} />
      <line x1={30} y1={140} x2={270} y2={140} />
    </g>
    <circle cx={150} cy={140} r={4} fill="#ff4040" />
    <g fill={p.dk2}>
      {Array.from({ length: 14 }, (_, i) => (
        <path key={i} d={`M${i * 22 - 6} 300L${i * 22 + 6} ${220 - ((i * 37) % 40)}L${i * 22 + 18} 300Z`} />
      ))}
    </g>
  </>
);

const ghost: SceneFn = (p) => (
  <>
    <Stars n={22} seed={23} h={120} op={0.6} />
    <circle cx={226} cy={56} r={26} fill={p.lt} opacity={0.6} />
    {[
      [60, 80, 1.3],
      [236, 150, 1.0],
      [110, 30, 0.7],
    ].map(([x, y, s], i) => (
      <g key={i} transform={`translate(${x} ${y}) scale(${s})`} opacity={0.88 - i * 0.1}>
        <path d="M-22 40V-4a22 22 0 0 1 44 0V40l-7-8-7 8-8-8-8 8-7-8z" fill={p.lt} />
        <circle cx={-8} cy={-2} r={3.6} fill={p.dk} />
        <circle cx={8} cy={-2} r={3.6} fill={p.dk} />
        <ellipse cx={0} cy={12} rx={4} ry={5} fill={p.dk} />
      </g>
    ))}
    <g fill={p.c} opacity={0.35}>
      <ellipse cx={80} cy={250} rx={110} ry={22} />
      <ellipse cx={230} cy={262} rx={110} ry={22} />
    </g>
  </>
);

const hearts: SceneFn = (p) => (
  <>
    <Heart x={150} y={110} s={11} fill={p.c} op={0.35} />
    <Heart x={60} y={56} s={3.2} rot={-14} fill={p.lt} op={0.8} />
    <Heart x={246} y={64} s={2.6} rot={14} fill={p.c2} op={0.9} />
    <Heart x={36} y={170} s={2.2} rot={-8} fill={p.c2} op={0.8} />
    <Heart x={268} y={176} s={3.0} rot={10} fill={p.lt} op={0.7} />
    <Heart x={150} y={30} s={1.6} fill="#fff" op={0.6} />
    <path d="M0 140h70l12-22 14 46 12-30 10 14h182" fill="none" stroke={p.lt} strokeWidth={2.4} opacity={0.55} transform="translate(0 40)" />
  </>
);

const blades: SceneFn = (p) => (
  <>
    <g fill={p.c} opacity={0.14}>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const b = a + 0.14;
        return <path key={i} d={`M150 130L${150 + Math.cos(a) * 280} ${130 + Math.sin(a) * 280}L${150 + Math.cos(b) * 280} ${130 + Math.sin(b) * 280}Z`} />;
      })}
    </g>
    <Blade x={96} y={170} rot={28} len={140} fill={p.lt} edge={p.c} />
    <Blade x={204} y={170} rot={-28} len={140} fill={p.c2} edge={p.lt} />
    <g fill={p.lt} opacity={0.8}>
      <circle cx={60} cy={50} r={2.4} />
      <circle cx={244} cy={40} r={2} />
      <circle cx={150} cy={22} r={2.8} />
    </g>
  </>
);

const dragon: SceneFn = (p) => (
  <>
    <path d="M0 0H300V300H0Z" fill={p.dk2} opacity={0.6} />
    <path d="M20 300V120A130 130 0 0 1 280 120V300Z" fill="#05050a" opacity={0.7} />
    <g>
      <ellipse cx={110} cy={86} rx={16} ry={7} fill={p.c} />
      <ellipse cx={190} cy={86} rx={16} ry={7} fill={p.c} />
      <ellipse cx={110} cy={86} rx={3} ry={7} fill="#000" />
      <ellipse cx={190} cy={86} rx={3} ry={7} fill="#000" />
    </g>
    <path d="M30 70L72 20 96 60M270 70L228 20 204 60" fill="none" stroke={p.dk} strokeWidth={9} strokeLinecap="round" />
    <g fill={p.c}>
      <path d="M0 270C50 220 90 250 150 226S250 214 300 262V300H0Z" />
    </g>
    <g fill={p.lt} opacity={0.9}>
      {[
        [40, 258],
        [84, 244],
        [130, 248],
        [188, 238],
        [236, 246],
        [270, 262],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={8} />
      ))}
    </g>
  </>
);

const spotlight: SceneFn = (p) => (
  <>
    <g fill={p.lt} opacity={0.16}>
      <path d="M40 0H80L170 300H20Z" />
      <path d="M220 0H260L290 300H130Z" />
    </g>
    <circle cx={150} cy={170} r={100} fill={p.c} opacity={0.22} />
    <g stroke={p.c2} strokeWidth={5} opacity={0.85} fill="none">
      <path d="M-10 214L310 214" />
      <path d="M-10 234L310 234" />
      <path d="M-10 254L310 254" />
    </g>
    <g fill={p.dk}>
      <rect x={10} y={196} width={12} height={104} />
      <rect x={278} y={196} width={12} height={104} />
    </g>
    {[
      [62, 96, -18, p.c],
      [238, 96, 18, p.c2],
    ].map(([x, y, r, col], i) => (
      <g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(1.35)`}>
        <path d="M-24-6a24 24 0 0 1 48 0v16a24 24 0 0 1-24 24a24 24 0 0 1-24-24z" fill={col as string} />
        <path d="M-24 6a10 10 0 0 1 10-10h4" fill="none" stroke="#fff" strokeWidth={2} opacity={0.45} />
        <rect x={-16} y={34} width={32} height={16} rx={3} fill={p.lt} opacity={0.9} />
        <path d="M-6-14C0-20 10-18 12-10" fill="none" stroke="#fff" strokeWidth={2} opacity={0.35} />
      </g>
    ))}
  </>
);

const nightclub: SceneFn = (p) => (
  <>
    <Stars n={40} seed={29} h={150} op={0.8} />
    <circle cx={240} cy={50} r={26} fill={p.lt} opacity={0.85} />
    <circle cx={250} cy={44} r={24} fill={p.dk2} />
    <g transform="translate(66 62)">
      <line x1={0} y1={-62} x2={0} y2={-30} stroke={p.lt} strokeWidth={1.4} />
      <circle r={30} fill={p.lt} opacity={0.85} />
      <g stroke={p.dk} strokeWidth={1.2} opacity={0.6} fill="none">
        <ellipse rx={30} ry={11} />
        <ellipse rx={30} ry={22} />
        <path d="M0-30V30M-20-22V22M20-22V22" />
      </g>
    </g>
    <Skyline seed={33} base={200} fill={p.dk} win={p.c} count={10} minH={50} maxH={120} />
  </>
);

const vault: SceneFn = (p) => (
  <>
    <circle cx={150} cy={140} r={124} fill={p.dk2} />
    <circle cx={150} cy={140} r={112} fill="none" stroke={p.c} strokeWidth={8} opacity={0.9} />
    <circle cx={150} cy={140} r={92} fill="none" stroke={p.lt} strokeWidth={2} opacity={0.55} strokeDasharray="4 8" />
    <circle cx={150} cy={140} r={74} fill={p.dk} stroke={p.c2} strokeWidth={3} />
    <g stroke={p.lt} strokeWidth={6} strokeLinecap="round" opacity={0.9}>
      <line x1={150} y1={86} x2={150} y2={194} />
      <line x1={96} y1={140} x2={204} y2={140} />
      <line x1={112} y1={102} x2={188} y2={178} />
      <line x1={188} y1={102} x2={112} y2={178} />
    </g>
    <circle cx={150} cy={140} r={16} fill={p.c} />
  </>
);

const butterflies: SceneFn = (p) => (
  <>
    <circle cx={150} cy={150} r={110} fill={p.c} opacity={0.18} />
    <Butterfly x={60} y={70} s={1.8} rot={-18} a={p.c} b={p.c2} />
    <Butterfly x={238} y={54} s={1.3} rot={16} a={p.lt} b={p.c} />
    <Butterfly x={40} y={188} s={1.1} rot={-8} a={p.c2} b={p.lt} />
    <Butterfly x={262} y={176} s={1.5} rot={12} a={p.c} b={p.lt} />
    <Butterfly x={150} y={24} s={0.9} rot={0} a={p.lt} b={p.c2} />
    <path d="M60 80C100 130 80 170 130 200M238 64C200 120 220 160 180 210" fill="none" stroke={p.lt} strokeWidth={1.2} strokeDasharray="2 5" opacity={0.5} />
  </>
);

const sun: SceneFn = (p) => (
  <>
    <circle cx={150} cy={120} r={110} fill={p.c} opacity={0.22} />
    <g stroke={p.lt} strokeLinecap="round" opacity={0.6}>
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        const r1 = 70;
        const r2 = i % 2 ? 96 : 118;
        return <line key={i} x1={150 + Math.cos(a) * r1} y1={120 + Math.sin(a) * r1} x2={150 + Math.cos(a) * r2} y2={120 + Math.sin(a) * r2} strokeWidth={i % 2 ? 3 : 5} />;
      })}
    </g>
    <circle cx={150} cy={120} r={60} fill={p.c} />
    <circle cx={150} cy={120} r={42} fill={p.lt} opacity={0.85} />
    <path d="M60 60q40 30 0 80" fill="none" stroke={p.c2} strokeWidth={6} opacity={0.5} />
  </>
);

const kingdom: SceneFn = (p) => (
  <>
    <Stars n={26} seed={37} h={100} op={0.7} />
    <circle cx={150} cy={90} r={70} fill={p.c} opacity={0.28} />
    <g fill={p.md}>
      <rect x={96} y={110} width={108} height={130} />
      <rect x={70} y={86} width={34} height={154} />
      <rect x={196} y={86} width={34} height={154} />
      <path d="M66 86L87 52 108 86ZM192 86L213 52 234 86Z" />
      <path d="M96 110h14v-12h14v12h14v-12h14v12h14v-12h14v12h14v-12h14v12" fill="none" />
    </g>
    <path d="M132 240V196a18 18 0 0 1 36 0V240Z" fill={p.c} opacity={0.9} />
    <g fill={p.lt} opacity={0.85}>
      <rect x={82} y={110} width={8} height={14} rx={4} />
      <rect x={210} y={110} width={8} height={14} rx={4} />
    </g>
    <Crown x={150} y={50} s={1.2} fill={p.lt} />
    <path d="M0 240h300v60H0z" fill={p.dk2} />
  </>
);

const arctic: SceneFn = (p) => (
  <>
    <Stars n={40} seed={41} h={140} op={0.9} />
    <path d="M-20 90C60 30 120 150 200 70S300 40 330 80V130C250 90 200 190 120 120S20 130-20 150Z" fill={p.c} opacity={0.38} />
    <path d="M-20 60C60 10 110 110 190 40S290 10 330 40V80C250 50 200 140 120 80S20 90-20 110Z" fill={p.c2} opacity={0.4} />
    <path d="M-10 250L60 150 110 210 160 130 220 220 270 160 320 250V300H-10Z" fill={p.dk2} />
    <path d="M60 150L74 172 60 166 48 174ZM160 130L176 158 160 152 146 160Z" fill="#fff" opacity={0.9} />
    <path d="M0 262C80 244 160 270 300 250V300H0Z" fill="#eaf7ff" opacity={0.92} />
  </>
);

const empire: SceneFn = (p) => (
  <>
    <circle cx={150} cy={120} r={100} fill={p.c} opacity={0.2} />
    {[34, 238].map((x) => (
      <g key={x}>
        <path d={`M${x} 0H${x + 28}V120L${x + 14} 100L${x} 120Z`} fill={p.c} opacity={0.95} />
        <path d={`M${x + 14} 30l4 8 8 1-6 5 2 8-8-4-8 4 2-8-6-5 8-1z`} fill={p.lt} />
      </g>
    ))}
    <Crown x={150} y={64} s={2.4} fill={p.lt} op={0.9} />
    <rect x={0} y={246} width={300} height={54} fill={p.dk} />
    <path d="M60 246h180l-14-18H74z" fill={p.dk2} />
  </>
);

const talon: SceneFn = (p) => (
  <>
    <g fill={p.c} opacity={0.25}>
      <path d="M-10 120C60 90 110 100 150 130C110 120 60 120-10 160Z" />
      <path d="M310 120C240 90 190 100 150 130C190 120 240 120 310 160Z" />
    </g>
    <g fill="none" stroke={p.lt} strokeLinecap="round">
      <path d="M70 20C100 90 120 150 112 230" strokeWidth={9} />
      <path d="M130 10C160 80 176 150 170 240" strokeWidth={9} stroke={p.c} />
      <path d="M190 24C216 90 230 150 224 226" strokeWidth={9} stroke={p.c2} />
    </g>
    <g stroke="#fff" strokeWidth={1.4} opacity={0.5} fill="none">
      <path d="M62 40C92 100 112 160 104 240M122 30C152 90 168 160 162 250" />
    </g>
  </>
);

const cards: SceneFn = (p) => (
  <>
    <circle cx={150} cy={150} r={110} fill={p.c} opacity={0.2} />
    {[
      [70, 90, -22, '♠', '#0b0e15'],
      [150, 70, 0, '♥', '#ff4b4b'],
      [232, 90, 22, '♦', '#ff4b4b'],
    ].map(([x, y, r, s, col], i) => (
      <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
        <rect x={-30} y={-42} width={60} height={84} rx={7} fill="#f7f4ec" stroke={p.c} strokeWidth={2.4} />
        <text x={0} y={14} textAnchor="middle" fontSize={44} fill={col as string}>
          {s}
        </text>
        <text x={-23} y={-26} fontSize={13} fontWeight={800} fill={col as string}>
          A
        </text>
      </g>
    ))}
    <g fill={p.lt} opacity={0.8}>
      <circle cx={34} cy={30} r={2.4} />
      <circle cx={268} cy={34} r={2} />
      <circle cx={150} cy={14} r={2.8} />
    </g>
  </>
);

const noir: SceneFn = (p) => (
  <>
    <circle cx={150} cy={86} r={52} fill={p.lt} opacity={0.18} />
    <g fill={p.lt} opacity={0.5}>
      <path d="M150 50a30 30 0 0 0-30 30c0 12 6 20 14 26v14h32v-14c8-6 14-14 14-26a30 30 0 0 0-30-30zM140 84a6 6 0 1 1 0-12 6 6 0 0 1 0 12zm20 0a6 6 0 1 1 0-12 6 6 0 0 1 0 12z" fillRule="evenodd" />
    </g>
    <Skyline seed={43} base={190} fill={p.dk} win={p.c} count={9} minH={70} maxH={160} />
    <Skyline seed={47} base={240} fill="#000" count={7} minH={30} maxH={80} op={0.9} />
  </>
);

const throne: SceneFn = (p) => (
  <>
    <circle cx={150} cy={140} r={118} fill={p.c} opacity={0.22} />
    <g fill={p.dk2}>
      <path d="M40 300L70 120 100 300Z" />
      <path d="M200 300L230 100 260 300Z" />
      <path d="M96 300L130 160 170 300Z" />
    </g>
    <g fill="none" stroke={p.c} strokeWidth={2.2} opacity={0.9}>
      <path d="M70 120L56 300M70 120L100 300M230 100L214 300M230 100L260 300M130 160L110 300M130 160L170 300" opacity={0.6} />
    </g>
    <Crown x={150} y={92} s={1.6} fill={p.lt} op={0.9} />
    <g fill={p.lt} opacity={0.8}>
      <path d="M60 60l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" />
      <path d="M240 40l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
    </g>
  </>
);

const market: SceneFn = (p) => (
  <>
    <rect x={0} y={0} width={300} height={300} fill={p.dk2} opacity={0.5} />
    <g stroke={p.lt} strokeWidth={1.4} opacity={0.7}>
      <path d="M0 40C80 80 220 80 300 40" fill="none" />
      <line x1={70} y1={58} x2={70} y2={82} />
      <line x1={150} y1={66} x2={150} y2={90} />
      <line x1={230} y1={58} x2={230} y2={82} />
    </g>
    <g fill={p.c}>
      <circle cx={70} cy={88} r={8} />
      <circle cx={150} cy={96} r={8} />
      <circle cx={230} cy={88} r={8} />
    </g>
    <g fill={p.c} opacity={0.2}>
      <circle cx={70} cy={88} r={26} />
      <circle cx={150} cy={96} r={26} />
      <circle cx={230} cy={88} r={26} />
    </g>
    <g fill={p.dk}>
      <rect x={14} y={190} width={64} height={60} />
      <rect x={222} y={176} width={64} height={74} />
    </g>
    <path d="M150 112l22 20-22 38-22-38z" fill={p.c2} opacity={0.9} />
    <path d="M128 132h44M140 112l-4 20 14 38 14-38-4-20" fill="none" stroke="#fff" strokeWidth={1.2} opacity={0.6} />
  </>
);


const aurora: SceneFn = (p) => (
  <>
    <Stars n={55} seed={31} h={150} op={0.9} />
    <path d="M-10 120C40 40 90 110 140 60S230 30 310 90V150C240 100 190 130 140 110S50 150-10 150Z" fill={p.c} opacity={0.32} />
    <path d="M-10 150C50 80 100 140 160 90S250 70 310 120V170C250 130 200 160 150 140S60 180-10 170Z" fill={p.c2} opacity={0.38} />
    <path d="M-10 100C60 30 110 80 170 40S260 20 310 60V90C250 60 200 90 160 80S60 120-10 130Z" fill={p.lt} opacity={0.22} />
    <path d="M0 215L55 150 95 195 140 130 190 200 235 160 300 220V300H0Z" fill={p.dk2} />
    <path d="M0 240L40 200 80 232 130 190 185 236 240 205 300 240V300H0Z" fill={p.dk} />
    <path d="M0 262C70 250 120 268 190 258S270 262 300 266V300H0Z" fill={p.md} opacity={0.55} />
    <g fill={p.lt} opacity={0.5}>
      <rect x={96} y={266} width={50} height={1.6} rx={0.8} />
      <rect x={168} y={274} width={70} height={1.6} rx={0.8} />
      <rect x={60} y={282} width={40} height={1.6} rx={0.8} />
    </g>
  </>
);

function Koi({ x, y, s, rot, a, b }: { x: number; y: number; s: number; rot: number; a: string; b: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <path d="M56 0L78-14 70 0 78 14Z" fill={b} opacity={0.9} />
      <path d="M0 0C14-15 42-13 58 0C42 13 14 15 0 0Z" fill={a} />
      <path d="M18-8C26-14 38-12 44-6C36-8 28-6 18-8Z" fill="#fff" opacity={0.5} />
      <path d="M22 4C30 10 40 9 46 4C38 6 30 5 22 4Z" fill={b} opacity={0.75} />
      <path d="M26-9L34-20 38-8Z" fill={b} opacity={0.85} />
      <circle cx={8} cy={-4} r={1.8} fill="#0b0b0b" />
    </g>
  );
}

const koi: SceneFn = (p) => (
  <>
    <g fill="none" stroke={p.lt} strokeWidth={1.2} opacity={0.3}>
      <ellipse cx={80} cy={90} rx={30} ry={11} />
      <ellipse cx={80} cy={90} rx={52} ry={19} />
      <ellipse cx={230} cy={200} rx={26} ry={9} />
      <ellipse cx={230} cy={200} rx={46} ry={16} />
      <ellipse cx={150} cy={150} rx={70} ry={24} opacity={0.5} />
    </g>
    <Koi x={38} y={118} s={1.5} rot={-18} a={p.c} b={p.c2} />
    <Koi x={170} y={186} s={1.15} rot={168} a={p.lt} b={p.c} />
    <Koi x={196} y={70} s={0.8} rot={24} a={p.c2} b={p.lt} />
    {[
      [60, 40, 20],
      [252, 128, 24],
      [40, 222, 24],
      [236, 262, 18],
      [128, 262, 16],
    ].map(([x, y, r], i) => (
      <g key={i}>
        <ellipse cx={x} cy={y} rx={r} ry={r * 0.62} fill={p.md} opacity={0.95} />
        <ellipse cx={x - r * 0.15} cy={y - r * 0.12} rx={r * 0.55} ry={r * 0.3} fill={p.c2} opacity={0.5} />
        <circle cx={x + r * 0.2} cy={y - r * 0.1} r={r * 0.2} fill={p.lt} opacity={0.9} />
      </g>
    ))}
    <g fill={p.lt} opacity={0.65}>
      <path d="M24 150l5-4 1 6zM272 70l5-4 1 6zM110 120l5-4 1 6zM268 220l5-4 1 6z" />
    </g>
  </>
);

const galaxy: SceneFn = (p) => (
  <>
    <Stars n={70} seed={47} h={300} op={0.85} />
    <circle cx={92} cy={96} r={96} fill={p.c2} opacity={0.22} />
    <circle cx={92} cy={96} r={62} fill={p.c} opacity={0.2} />
    <circle cx={240} cy={200} r={70} fill={p.c} opacity={0.2} />
    <g transform="translate(222 64)">
      <ellipse cx={0} cy={0} rx={50} ry={14} transform="rotate(-18)" fill="none" stroke={p.lt} strokeWidth={4} opacity={0.5} />
      <circle cx={0} cy={0} r={26} fill={p.c2} />
      <circle cx={-8} cy={-8} r={14} fill={p.c} opacity={0.6} />
      <path d="M-48 8C-24 22 24 -4 50 -14" fill="none" stroke={p.lt} strokeWidth={4} opacity={0.55} transform="translate(0 4)" />
    </g>
    {[
      [48, 214, 26, -12],
      [260, 262, 20, 14],
      [140, 262, 16, 4],
      [30, 150, 14, 20],
    ].map(([x, y, s, r], i) => (
      <g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${s / 20})`}>
        <path d="M-12 -4L0 -22 12 -4 0 24Z" fill={p.c} opacity={0.9} />
        <path d="M-12 -4L0 -22 0 24Z" fill={p.lt} opacity={0.55} />
        <path d="M-12 -4H12" stroke="#fff" strokeWidth={1} opacity={0.7} />
      </g>
    ))}
    <g fill="#fff">
      <path d="M150 40l2.4 7.6 7.6 2.4-7.6 2.4-2.4 7.6-2.4-7.6-7.6-2.4 7.6-2.4z" opacity={0.9} />
      <path d="M40 60l1.6 5 5 1.6-5 1.6-1.6 5-1.6-5-5-1.6 5-1.6z" opacity={0.8} />
      <path d="M270 150l1.6 5 5 1.6-5 1.6-1.6 5-1.6-5-5-1.6 5-1.6z" opacity={0.8} />
    </g>
  </>
);


/* ---------------------------------------------------------------- scenes for the themed groups */

const SKULL = 'M-20 6C-26-24 26-24 20 6V15H11V23H-11V15H-20Z';

function Skull({ x, y, s, p, op = 1 }: { x: number; y: number; s: number; p: ScenePalette; op?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={op}>
      <path d={SKULL} fill={p.lt} />
      <circle cx={-8} cy={2} r={5.5} fill={p.dk} />
      <circle cx={8} cy={2} r={5.5} fill={p.dk} />
      <path d="M0 8l-3 7h6z" fill={p.dk} />
      <path d="M-5 17v6M0 17v6M5 17v6" stroke={p.dk} strokeWidth={1.6} />
    </g>
  );
}

function Paw({ x, y, s, rot, fill, op = 1 }: { x: number; y: number; s: number; rot: number; fill: string; op?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} fill={fill} opacity={op}>
      <ellipse cx={0} cy={6} rx={11} ry={9} />
      <ellipse cx={-14} cy={-6} rx={4.4} ry={6} transform="rotate(-18 -14 -6)" />
      <ellipse cx={-5} cy={-14} rx={4.6} ry={6.4} />
      <ellipse cx={5} cy={-14} rx={4.6} ry={6.4} />
      <ellipse cx={14} cy={-6} rx={4.4} ry={6} transform="rotate(18 14 -6)" />
    </g>
  );
}

const charms: SceneFn = (p) => (
  <>
    <Stars n={20} seed={31} h={150} op={0.5} />
    {[
      [60, 96, 0],
      [150, 140, 1],
      [240, 104, 2],
    ].map(([x, y, k], i) => (
      <g key={i}>
        <path d={`M${x} 0V${y - 22}`} stroke={p.lt} strokeWidth={2} opacity={0.7} />
        <circle cx={x} cy={y - 22} r={6} fill="none" stroke={p.lt} strokeWidth={2.4} />
        <g transform={`translate(${x} ${y + 6})`}>
          {k === 0 && (
            <>
              <circle r={26} fill={p.c} />
              <circle cx={-6} cy={-8} r={11} fill={p.lt} opacity={0.35} />
              <circle cx={-8} cy={-2} r={3.4} fill={p.dk} />
              <circle cx={8} cy={-2} r={3.4} fill={p.dk} />
              <path d="M-8 9q8 7 16 0" fill="none" stroke={p.dk} strokeWidth={2.6} strokeLinecap="round" />
            </>
          )}
          {k === 1 && (
            <>
              <path d="M0-30l8.4 17.6 19.2 2.4-14 13.4 3.6 19.2L0 13.4-17.2 22.6l3.6-19.2-14-13.4 19.2-2.4z" fill={p.c2} />
              <path d="M0-30l8.4 17.6 19.2 2.4-14 13.4 3.6 19.2L0 13.4z" fill={p.c} opacity={0.8} />
              <circle r={6} fill={p.lt} />
            </>
          )}
          {k === 2 && (
            <>
              <path d="M0-30L24-4 0 30-24-4z" fill={p.c} />
              <path d="M0-30L24-4H-24z" fill={p.lt} opacity={0.55} />
              <path d="M-24-4H24M-8-4L0 30 8-4" stroke="#fff" strokeWidth={1.2} opacity={0.6} fill="none" />
            </>
          )}
        </g>
      </g>
    ))}
    <g fill="#fff">
      <path d="M150 30l2 6.4 6.4 2-6.4 2-2 6.4-2-6.4-6.4-2 6.4-2z" opacity={0.9} />
      <path d="M40 210l1.6 5 5 1.6-5 1.6-1.6 5-1.6-5-5-1.6 5-1.6z" opacity={0.8} />
      <path d="M262 214l1.6 5 5 1.6-5 1.6-1.6 5-1.6-5-5-1.6 5-1.6z" opacity={0.8} />
    </g>
  </>
);

const agents: SceneFn = (p) => (
  <>
    <g fill={p.c} opacity={0.13}>
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={-20 + i * 44} y={-10} width={16} height={340} transform={`rotate(18 ${i * 44} 150)`} />
      ))}
    </g>
    <path d="M150 40l78 28v62c0 52-34 88-78 104-44-16-78-52-78-104V68z" fill={p.md} stroke={p.lt} strokeWidth={3} opacity={0.95} />
    <path d="M150 40l78 28v62c0 52-34 88-78 104z" fill={p.c} opacity={0.22} />
    <circle cx={150} cy={118} r={22} fill={p.lt} opacity={0.9} />
    <path d="M104 214c4-38 22-52 46-52s42 14 46 52c-14 12-30 18-46 22-16-4-32-10-46-22z" fill={p.lt} opacity={0.9} />
    <path d="M150 162l-9 22 9 20 9-20z" fill={p.c2} />
    {[
      [60, 52],
      [240, 52],
    ].map(([x, y], i) => (
      <path key={i} transform={`translate(${x} ${y})`} d="M0-10l3 7 7.6.8-5.7 5 1.8 7.5L0 6 -6.7 10.3l1.8-7.5-5.7-5L-3-3z" fill={p.lt} opacity={0.85} />
    ))}
    <Stars n={16} seed={41} h={110} op={0.5} />
  </>
);

const paint: SceneFn = (p) => (
  <>
    <g opacity={0.95}>
      <circle cx={96} cy={104} r={58} fill={p.c} />
      <circle cx={196} cy={84} r={46} fill={p.c2} />
      <circle cx={176} cy={156} r={52} fill={p.lt} opacity={0.65} />
      <circle cx={70} cy={176} r={34} fill={p.c2} opacity={0.9} />
      <circle cx={252} cy={170} r={26} fill={p.c} opacity={0.9} />
    </g>
    <g fill={p.c} opacity={0.9}>
      <path d="M84 150v52a5 5 0 0 0 10 0v-52z" />
      <path d="M198 128v40a4 4 0 0 0 8 0v-40z" fill={p.c2} />
      <path d="M130 156v30a4 4 0 0 0 8 0v-30z" fill={p.lt} />
    </g>
    <g fill="#fff" opacity={0.7}>
      <circle cx={70} cy={80} r={9} />
      <circle cx={174} cy={66} r={6} />
      <circle cx={46} cy={48} r={3} />
      <circle cx={270} cy={110} r={4} />
      <circle cx={30} cy={130} r={2.6} />
    </g>
  </>
);

const bullets: SceneFn = (p) => (
  <>
    <g fill={p.c} opacity={0.12}>
      <circle cx={150} cy={96} r={92} />
    </g>
    <path d="M150 96l12 -62 12 62 62 12-62 12-12 62-12-62-62-12z" fill={p.lt} opacity={0.85} />
    <path d="M150 96l6-34 6 34 34 6-34 6-6 34-6-34-34-6z" fill="#fff" opacity={0.9} />
    {[20, 62, 104, 196, 238, 280].map((x, i) => (
      <g key={x} transform={`translate(${x} ${186 + (i % 2) * 14}) rotate(${(i - 2.5) * 9})`}>
        <rect x={-8} y={0} width={16} height={46} rx={3} fill={p.c} />
        <path d="M-8 0q8-26 16 0z" fill={p.lt} />
        <rect x={-8} y={36} width={16} height={4} fill={p.dk} opacity={0.5} />
      </g>
    ))}
    <g stroke={p.lt} strokeWidth={2} opacity={0.5}>
      <path d="M0 150H70M0 168H44M230 150H300M256 168H300" />
    </g>
  </>
);

const paws: SceneFn = (p) => (
  <>
    <circle cx={226} cy={64} r={34} fill={p.lt} opacity={0.55} />
    <Stars n={22} seed={51} h={140} op={0.5} />
    <g fill={p.dk} opacity={0.65}>
      <path d="M0 262l36-34 22 16 36-44 30 30 40-52 36 40 42-44 58 56v70H0z" />
    </g>
    <Paw x={44} y={196} s={1.0} rot={-24} fill={p.lt} op={0.85} />
    <Paw x={96} y={150} s={0.95} rot={-12} fill={p.lt} op={0.8} />
    <Paw x={150} y={118} s={0.9} rot={0} fill={p.lt} op={0.72} />
    <Paw x={204} y={134} s={0.85} rot={14} fill={p.lt} op={0.6} />
    <g>
      <ellipse cx={108} cy={52} rx={9} ry={5} fill={p.c} />
      <ellipse cx={142} cy={52} rx={9} ry={5} fill={p.c} />
      <circle cx={108} cy={52} r={2.2} fill={p.dk} />
      <circle cx={142} cy={52} r={2.2} fill={p.dk} />
    </g>
  </>
);

const skulls: SceneFn = (p) => (
  <>
    <Stars n={20} seed={61} h={120} op={0.45} />
    <g stroke={p.lt} strokeWidth={9} strokeLinecap="round" opacity={0.75}>
      <path d="M92 168l116 62M208 168L92 230" />
    </g>
    <circle cx={150} cy={118} r={78} fill={p.c} opacity={0.18} />
    <Skull x={150} y={112} s={3} p={p} op={0.95} />
    <Skull x={46} y={76} s={0.9} p={p} op={0.7} />
    <Skull x={256} y={70} s={0.75} p={p} op={0.6} />
    <Skull x={40} y={190} s={0.7} p={p} op={0.45} />
    <Skull x={264} y={196} s={0.8} p={p} op={0.5} />
  </>
);

const bands: SceneFn = (p) => (
  <>
    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
      <path
        key={i}
        d={`M${-60 + i * 62} 300L${60 + i * 62} 0H${100 + i * 62}L${-20 + i * 62} 300Z`}
        fill={i % 3 === 0 ? p.c : i % 3 === 1 ? p.c2 : p.lt}
        opacity={0.55 - (i % 3) * 0.08}
      />
    ))}
    <circle cx={150} cy={104} r={56} fill={p.lt} opacity={0.35} />
    <circle cx={150} cy={104} r={38} fill={p.c} opacity={0.6} />
    <g fill="#fff">
      <path d="M150 52l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" opacity={0.9} />
      <path d="M232 60l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" opacity={0.8} />
      <path d="M64 150l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" opacity={0.8} />
    </g>
  </>
);

const SCENES: Record<string, SceneFn> = {
  dawn,
  aurora,
  koi,
  galaxy,
  lightning,
  pixels,
  flames,
  volcano,
  clover,
  ice,
  industrial,
  candy,
  speed,
  duel,
  gold,
  alarm,
  warp,
  synth,
  gems,
  split,
  ocean,
  storm,
  toxic,
  bloodmoon,
  samurai,
  desert,
  military,
  scope,
  ghost,
  hearts,
  blades,
  dragon,
  spotlight,
  nightclub,
  vault,
  butterflies,
  sun,
  kingdom,
  arctic,
  empire,
  talon,
  cards,
  noir,
  throne,
  market,
  charms,
  agents,
  paint,
  bullets,
  paws,
  skulls,
  bands,
};

/** Which scene goes with which case (by slug), so each case matches its name. */
export const SLUG_SCENE: Record<string, string> = {
  'rookie-box': 'dawn',
  'aurora-box': 'aurora',
  'golden-koi': 'koi',
  'galaxy-gem': 'galaxy',
  'daily-spark': 'lightning',
  'pixel-party': 'pixels',
  'pocket-heat': 'flames',
  'lucky-clover': 'clover',
  'frost-bite': 'ice',
  'pump-action': 'industrial',
  'candy-pop': 'candy',
  'scarlet-sprint': 'speed',
  'pistol-whip': 'duel',
  'golden-ticket': 'gold',
  'red-alert': 'alarm',
  'hyper-drive': 'warp',
  'crimson-rush': 'volcano',
  'neon-nights': 'synth',
  'sidearm-fury': 'duel',
  'ruby-rifles': 'gems',
  'fire-and-ice': 'split',
  'deep-sea': 'ocean',
  'smg-storm': 'storm',
  'toxic-waste': 'toxic',
  'blood-moon': 'bloodmoon',
  'cyber-samurai': 'samurai',
  'ak-inferno': 'flames',
  'wild-west': 'desert',
  'm4-legion': 'military',
  'snipers-den': 'scope',
  'ghost-protocol': 'ghost',
  'scarlet-fever': 'hearts',
  'steel-rain': 'storm',
  'rogue-blades': 'blades',
  'heavy-metal': 'industrial',
  'dragons-hoard': 'dragon',
  'glove-affair': 'spotlight',
  'midnight-club': 'nightclub',
  'knife-club': 'blades',
  'crimson-vault': 'vault',
  'blade-dancer': 'blades',
  'butterfly-effect': 'butterflies',
  'solar-flare': 'sun',
  'karambit-kingdom': 'kingdom',
  'arctic-empire': 'arctic',
  'red-empire': 'empire',
  'talon-strike': 'talon',
  'glove-royale': 'cards',
  'shadow-syndicate': 'noir',
  'obsidian-throne': 'throne',
  'black-market': 'market',
  'golden-age': 'gold',
  'royal-flush': 'cards',
  'glock-rush': 'duel',
  'glock-frenzy': 'bullets',
  'glockwork': 'industrial',
  'glock-god': 'empire',
  'silent-step': 'ghost',
  'whisper-kill': 'noir',
  'silencer-club': 'military',
  'eagle-eye': 'desert',
  'hand-cannon': 'flames',
  'revolver-roulette': 'cards',
  'seven-heaven': 'clover',
  'ak-academy': 'speed',
  'ak-warlord': 'skulls',
  'ak-legend': 'dragon',
  'carbine-club': 'military',
  'm4-showdown': 'alarm',
  'assault-rush': 'bullets',
  'scouts-honor': 'dawn',
  'scope-creep': 'arctic',
  'longshot': 'storm',
  'one-tap': 'vault',
  'spray-and-pray': 'lightning',
  'rush-b': 'warp',
  'scattergun': 'volcano',
  'belt-fed': 'bullets',
  'bayonet-brigade': 'blades',
  'switch-blades': 'speed',
  'street-shivs': 'alarm',
  'doppler-dreams': 'galaxy',
  'new-blood': 'bloodmoon',
  'sport-star': 'spotlight',
  'drivers-seat': 'warp',
  'field-specialist': 'military',
  'wrap-session': 'nightclub',
  'seeing-red': 'paint',
  'red-baron': 'vault',
  'cobalt-club': 'paint',
  'sapphire-sky': 'gems',
  'emerald-city': 'gems',
  'violet-vibes': 'galaxy',
  'pink-panic': 'candy',
  'dark-mode': 'noir',
  'pitch-black': 'throne',
  'white-out': 'arctic',
  'orange-crush': 'sun',
  'charm-pop': 'charms',
  'key-party': 'charms',
  'charm-school': 'charms',
  'charm-offensive': 'charms',
  'counter-squad': 'agents',
  'outlaw-crew': 'agents',
  'wild-kingdom': 'paws',
  'skull-squad': 'skulls',
  'blue-gem-club': 'gems',
  'fade-factory': 'bands',
};

/** Fallback by the old crate emblem name (`theme`), used for any case that has no slug entry. */
export const THEME_SCENE: Record<string, string> = {
  star: 'dawn',
  bolt: 'lightning',
  flame: 'flames',
  skull: 'toxic',
  crown: 'empire',
  dragon: 'dragon',
  snow: 'ice',
  diamond: 'gems',
  clover: 'clover',
  moon: 'bloodmoon',
  sun: 'sun',
  heart: 'hearts',
  shield: 'military',
  rocket: 'warp',
  ghost: 'ghost',
  crosshair: 'duel',
  wave: 'ocean',
  gem: 'gems',
  blade: 'blades',
  glove: 'spotlight',
  hex: 'industrial',
};

export function resolveScene(slug: string | undefined, theme: string | undefined): string {
  if (slug && SLUG_SCENE[slug]) return SLUG_SCENE[slug];
  return THEME_SCENE[theme ?? ''] ?? 'dawn';
}

export function makePalette(c: string, c2: string, id: string): ScenePalette {
  return {
    c,
    c2,
    dk: mixHex(c, '#000000', 0.6),
    dk2: mixHex(c2, '#000000', 0.72),
    md: mixHex(c2, '#000000', 0.3),
    lt: mixHex(c, '#ffffff', 0.55),
    id,
  };
}

export function renderScene(key: string, p: ScenePalette): ReactElement {
  return (SCENES[key] ?? dawn)(p);
}
