import { useId, useMemo } from 'react';
import type { CaseItemPreview } from '../../types';
import { getEmblem } from './emblems';
import { makePalette, renderScene, resolveScene } from './scenes';

interface CaseArtProps {
  slug?: string;
  color: string;
  color2?: string;
  theme?: string;
  preview?: CaseItemPreview[];
  className?: string;
}

/** Hand-made artwork (public/cases/<slug>.webp) for these 13 cases. Every other case keeps the themed SVG scene. */
const CUSTOM_ART: Record<string, string> = {
  'mini-drop-099': '/cases/mini-drop-099.webp',
  'boost-box-130': '/cases/boost-box-130.webp',
  'double-up-200': '/cases/double-up-200.webp',
  'aurora-box': '/cases/aurora-box.webp',
  'golden-koi': '/cases/golden-koi.webp',
  'galaxy-gem': '/cases/galaxy-gem.webp',
  'rookie-box': '/cases/rookie-box.webp',
  'daily-spark': '/cases/daily-spark.webp',
  'pixel-party': '/cases/pixel-party.webp',
  'pocket-heat': '/cases/pocket-heat.webp',
  'lucky-clover': '/cases/lucky-clover.webp',
  'frost-bite': '/cases/frost-bite.webp',
  'pump-action': '/cases/pump-action.webp',
};

/** True when this case has floating (frameless) artwork instead of the boxed SVG scene. */
export const hasFloatingArt = (slug?: string): boolean => !!slug && slug in CUSTOM_ART;

const SPARKS = [
  { left: '8%', top: '30%', size: 9, delay: '0s' },
  { left: '88%', top: '22%', size: 7, delay: '0.9s' },
  { left: '20%', top: '8%', size: 6, delay: '1.7s' },
  { left: '76%', top: '58%', size: 8, delay: '0.4s' },
  { left: '48%', top: '2%', size: 5, delay: '2.2s' },
];

/** Previous design: stylised isometric crate with a themed emblem. Kept for reference / easy rollback, not used by default. */
export function CrateArt({ color, color2, theme, preview = [], className = '' }: CaseArtProps) {
  const uid = useId().replace(/:/g, '');
  const [main, left, right] = preview;
  const c2 = color2 || color;
  const emblem = getEmblem(theme);

  return (
    <div className={`relative w-full aspect-[5/4] select-none ${className}`}>
      {/* ambient glow, two-tone */}
      <div
        className="absolute inset-x-[8%] bottom-[2%] h-[56%] rounded-full blur-2xl opacity-45 group-hover:opacity-85 transition-opacity duration-300"
        style={{ background: `linear-gradient(90deg, ${color}, ${c2})` }}
      />

      {/* twinkling sparks */}
      {SPARKS.map((s, i) => (
        <svg
          key={i}
          viewBox="0 0 10 10"
          className="absolute z-30 pointer-events-none animate-case-twinkle"
          style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay }}
          aria-hidden="true"
        >
          <path d="M5 0l1.2 3.8L10 5 6.2 6.2 5 10 3.8 6.2 0 5l3.8-1.2z" fill="#fff" />
        </svg>
      ))}

      {left && (
        <div className="absolute left-[1%] top-[16%] w-[40%] -rotate-[13deg] opacity-85 z-0 transition-transform duration-300 group-hover:-translate-x-1">
          <img
            src={left.image_url}
            alt={left.name}
            loading="lazy"
            decoding="async"
            className="w-full aspect-[3/2] object-contain drop-shadow-[0_8px_12px_rgba(0,0,0,0.6)]"
          />
        </div>
      )}
      {right && (
        <div className="absolute right-[1%] top-[16%] w-[40%] rotate-[13deg] opacity-85 z-0 transition-transform duration-300 group-hover:translate-x-1">
          <img
            src={right.image_url}
            alt={right.name}
            loading="lazy"
            decoding="async"
            className="w-full aspect-[3/2] object-contain drop-shadow-[0_8px_12px_rgba(0,0,0,0.6)]"
          />
        </div>
      )}

      <svg
        viewBox="0 0 200 140"
        className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[78%] z-10 drop-shadow-[0_12px_18px_rgba(0,0,0,0.55)]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`${uid}-glow`} cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="35%" stopColor={color} stopOpacity="0.95" />
            <stop offset="100%" stopColor={c2} stopOpacity="0.35" />
          </radialGradient>
          <linearGradient id={`${uid}-lid`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#34415e" />
            <stop offset="100%" stopColor="#141a26" />
          </linearGradient>
          <linearGradient id={`${uid}-left`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.32" />
            <stop offset="100%" stopColor={c2} stopOpacity="0.14" />
          </linearGradient>
          <linearGradient id={`${uid}-right`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.55" />
            <stop offset="100%" stopColor={c2} stopOpacity="0.5" />
          </linearGradient>
          <linearGradient id={`${uid}-beam`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={color} stopOpacity="0.55" />
            <stop offset="100%" stopColor={c2} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* light beams rising out of the crate */}
        <polygon className="animate-case-beam" points="62,38 100,-30 138,38 100,60" fill={`url(#${uid}-beam)`} />

        <ellipse cx="100" cy="129" rx="76" ry="9" fill="rgba(0,0,0,0.5)" />

        {/* left face */}
        <polygon points="28,44 100,76 100,128 28,96" fill="#0d121b" />
        <polygon points="28,44 100,76 100,128 28,96" fill={`url(#${uid}-left)`} />
        <g transform="matrix(1 0.444 0 1 28 44)">
          <rect x="0" y="20" width="72" height="6" fill={color} fillOpacity="0.7" />
          <rect x="0" y="30" width="72" height="2" fill="#ffffff" fillOpacity="0.1" />
          <rect x="0" y="38" width="72" height="1.5" fill={c2} fillOpacity="0.6" />
        </g>

        {/* right face with the themed emblem */}
        <polygon points="100,76 172,44 172,96 100,128" fill="#131a27" />
        <polygon points="100,76 172,44 172,96 100,128" fill={`url(#${uid}-right)`} />
        <g transform="matrix(1 -0.444 0 1 100 76)">
          <rect x="6" y="6" width="60" height="40" rx="3" fill="#000" fillOpacity="0.18" />
          <g
            transform="translate(21 11) scale(1.25)"
            fill={emblem.kind === 'fill' ? '#ffffff' : 'none'}
            fillOpacity="0.95"
            stroke={emblem.kind === 'stroke' ? '#ffffff' : 'none'}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            color="#ffffff"
            style={{ filter: `drop-shadow(0 0 3px ${color})` }}
          >
            {emblem.el}
          </g>
        </g>

        {/* lid + glowing opening */}
        <polygon points="28,44 100,12 172,44 100,76" fill={`url(#${uid}-lid)`} />
        <polygon points="28,44 100,12 172,44 100,76" fill={color} fillOpacity="0.22" />
        <polygon points="48,44 100,21 152,44 100,67" fill="#05070b" />
        <polygon points="48,44 100,21 152,44 100,67" fill={`url(#${uid}-glow)`} />

        {/* edge highlights */}
        <polygon points="28,44 100,12 172,44 100,76" fill="none" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" />
        <line x1="100" y1="76" x2="100" y2="128" stroke={color} strokeOpacity="0.85" strokeWidth="1.5" />
        <polyline points="28,44 28,96 100,128 172,96 172,44" fill="none" stroke="#ffffff" strokeOpacity="0.1" />
      </svg>

      {main && (
        <div className="absolute left-1/2 -translate-x-1/2 top-[-2%] w-[66%] z-20 transition-transform duration-300 group-hover:-translate-y-2 group-hover:scale-105">
          <img
            src={main.image_url}
            alt={main.name}
            loading="lazy"
            decoding="async"
            className="w-full aspect-[3/2] object-contain animate-case-float drop-shadow-[0_14px_16px_rgba(0,0,0,0.65)]"
          />
        </div>
      )}
    </div>
  );
}

/**
 * Case picture: a themed SVG scene that matches the case name (ocean for "Deep Sea", torii + red sun for
 * "Cyber Samurai", vault door for "Crimson Vault" ...) with the best skins of the case floating in front.
 * Static SVG, no filters/blur, so lists of 50 cases do not lag. Squares to the size of its container.
 */
export function CaseArt({ slug, color, color2, theme, preview = [], className = '' }: CaseArtProps) {
  const uid = useId().replace(/:/g, '');
  const c2 = color2 || color;
  const pal = useMemo(() => makePalette(color, c2, uid), [color, c2, uid]);
  const key = resolveScene(slug, theme);
  const [main, left, right] = preview;
  const custom = slug ? CUSTOM_ART[slug] : undefined;

  if (custom) {
    // no frame, no background: the crate just hovers in the air over a glow and a soft shadow
    const delay = `${-((slug ?? '').length % 5) * 0.7}s`;
    return (
      <div className="relative w-full aspect-square select-none pointer-events-none">
        <div
          className="absolute inset-x-[4%] bottom-[8%] h-[46%] opacity-60 group-hover:opacity-100 transition-opacity duration-300"
          style={{ background: `radial-gradient(50% 50% at 50% 55%, ${color}80, ${c2}33 55%, transparent 75%)` }}
        />
        <div
          className="absolute left-[20%] right-[20%] bottom-[2%] h-[7%] animate-case-shadow"
          style={{ background: 'radial-gradient(50% 50% at 50% 50%, rgba(0,0,0,0.6), transparent 72%)', animationDelay: delay }}
        />
        <div className="absolute inset-x-0 top-0 h-[93%] transition-transform duration-300 ease-out group-hover:-translate-y-2 group-hover:scale-[1.05]">
          <img
            src={custom}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="w-full h-full object-contain object-bottom animate-case-hover"
            style={{ animationDelay: delay }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full aspect-square overflow-hidden select-none ${className}`}>
      <svg
        viewBox="0 0 300 300"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full transition-transform duration-500 ease-out group-hover:scale-110"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={pal.dk2} />
            <stop offset="0.62" stopColor={pal.dk} />
            <stop offset="1" stopColor={pal.dk2} />
          </linearGradient>
          <radialGradient id={`${uid}-glow`} cx="50%" cy="56%" r="52%">
            <stop offset="0" stopColor={color} stopOpacity="0.5" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${uid}-fade`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.55" stopColor="#05070b" stopOpacity="0" />
            <stop offset="1" stopColor="#05070b" stopOpacity="0.92" />
          </linearGradient>
        </defs>
        <rect width="300" height="300" fill={`url(#${uid}-bg)`} />
        {renderScene(key, pal)}
        <rect width="300" height="300" fill={`url(#${uid}-glow)`} />
        <rect width="300" height="300" fill={`url(#${uid}-fade)`} />
      </svg>

      {left && (
        <img
          src={left.image_url}
          alt={left.name}
          loading="lazy"
          decoding="async"
          className="absolute left-[-3%] top-[8%] w-[40%] aspect-[3/2] object-contain -rotate-[14deg] opacity-90"
        />
      )}
      {right && (
        <img
          src={right.image_url}
          alt={right.name}
          loading="lazy"
          decoding="async"
          className="absolute right-[-3%] top-[8%] w-[40%] aspect-[3/2] object-contain rotate-[14deg] opacity-90"
        />
      )}
      {main && (
        <img
          src={main.image_url}
          alt={main.name}
          loading="lazy"
          decoding="async"
          className="case-hero absolute left-1/2 top-[20%] w-[82%] -translate-x-1/2 aspect-[3/2] object-contain drop-shadow-[0_10px_12px_rgba(0,0,0,0.7)]"
        />
      )}
    </div>
  );
}
