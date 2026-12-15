import type { ReactElement } from 'react';

/** Simple 24x24 emblems drawn on the front of each case. `fill` ones are solid, `stroke` ones are outlined. */
type Emblem = { kind: 'fill' | 'stroke'; el: ReactElement };

export const EMBLEMS: Record<string, Emblem> = {
  star: { kind: 'fill', el: <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3l-6.1 3.3 1.4-6.8-5.1-4.7 6.9-.8z" /> },
  bolt: { kind: 'fill', el: <path d="M13.5 2L4 14h6.5l-1 8L20 9.5h-6.5z" /> },
  flame: {
    kind: 'fill',
    el: <path d="M12 2c1 4-3 5.5-3 9.5a3 3 0 006 0c0-1.2-.5-2.2-1.1-3.2C17.5 9.4 19 12 19 14.5a7 7 0 11-14 0C5 8.5 10.2 6.8 12 2z" />,
  },
  skull: {
    kind: 'fill',
    el: (
      <path
        fillRule="evenodd"
        d="M12 2a8 8 0 00-8 8c0 2.6 1.2 4.5 3 5.8V20h3v-2h4v2h3v-4.2c1.8-1.3 3-3.2 3-5.8a8 8 0 00-8-8zM9 12.4a1.7 1.7 0 110-3.4 1.7 1.7 0 010 3.4zm6 0a1.7 1.7 0 110-3.4 1.7 1.7 0 010 3.4z"
      />
    ),
  },
  crown: { kind: 'fill', el: <path d="M2.5 18.5l-1-11 5.2 4L12 3l5.3 8.5 5.2-4-1 11zM4 20.5h16V22H4z" /> },
  dragon: {
    kind: 'fill',
    el: <path d="M2 4c4.2 0 7.3 2.2 10 6.2C14.7 6.2 17.8 4 22 4c-.9 5.2-3.2 8.6-6.4 10.8L12 22l-3.6-7.2C5.2 12.6 2.9 9.2 2 4z" />,
  },
  snow: {
    kind: 'stroke',
    el: <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9.5 3.8L12 6.3l2.5-2.5M9.5 20.2L12 17.7l2.5 2.5" />,
  },
  diamond: { kind: 'fill', el: <path d="M6 3h12l4 6-10 13L2 9z" /> },
  clover: {
    kind: 'fill',
    el: (
      <>
        <circle cx="8.5" cy="8.5" r="4" />
        <circle cx="15.5" cy="8.5" r="4" />
        <circle cx="8.5" cy="15" r="4" />
        <circle cx="15.5" cy="15" r="4" />
        <path d="M12 12c.5 4 2 7 5 9.5l1-1.2c-2.2-2-3.2-4.7-3.6-8.3z" />
      </>
    ),
  },
  moon: { kind: 'fill', el: <path d="M20.5 14.5A8.7 8.7 0 119.5 3.5a7.2 7.2 0 0011 11z" /> },
  sun: {
    kind: 'fill',
    el: (
      <>
        <circle cx="12" cy="12" r="4.6" />
        <path
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"
        />
      </>
    ),
  },
  heart: { kind: 'fill', el: <path d="M12 21.5S3.5 16 3.5 9.8A4.8 4.8 0 0112 7.3a4.8 4.8 0 018.5 2.5C20.5 16 12 21.5 12 21.5z" /> },
  shield: { kind: 'fill', el: <path d="M12 2l8.5 3v6.2c0 5.2-3.6 9.2-8.5 10.8-4.9-1.6-8.5-5.6-8.5-10.8V5z" /> },
  rocket: {
    kind: 'fill',
    el: (
      <path
        fillRule="evenodd"
        d="M12 2c3.2 2 5.2 5.6 5.2 9.7l2.3 3.6v3.2l-3.4-1.6c-.7 1.8-2.1 3.1-4.1 3.6-2-.5-3.4-1.8-4.1-3.6L4.5 18.5v-3.2l2.3-3.6C6.8 7.6 8.8 4 12 2zm0 5.5a2.2 2.2 0 100 4.4 2.2 2.2 0 000-4.4z"
      />
    ),
  },
  ghost: {
    kind: 'fill',
    el: (
      <path
        fillRule="evenodd"
        d="M12 2.5a7.5 7.5 0 00-7.5 7.5v11.5l3.2-2.6 2.2 2.6 2.1-2.6 2.1 2.6 2.2-2.6 3.2 2.6V10A7.5 7.5 0 0012 2.5zM9.2 11.8a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm5.6 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3z"
      />
    ),
  },
  crosshair: {
    kind: 'stroke',
    el: (
      <>
        <circle cx="12" cy="12" r="7" />
        <path d="M12 1.5v6M12 16.5v6M1.5 12h6M16.5 12h6" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      </>
    ),
  },
  wave: {
    kind: 'stroke',
    el: <path d="M2 9c2.5-4 5-4 7.5 0s5 4 7.5 0 3-2.6 5-2M2 16c2.5-4 5-4 7.5 0s5 4 7.5 0 3-2.6 5-2" />,
  },
  gem: { kind: 'stroke', el: <path d="M7 3h10l4.5 5.5L12 21.5 2.5 8.5zM2.5 8.5h19M9 3l3 5.5L15 3M12 8.5v13" /> },
  blade: {
    kind: 'fill',
    el: (
      <path d="M21 2.5c-7 .8-12.2 4.8-15.2 11.2L4 18.5 9 17c6.5-3 10.5-8.3 12-14.5zM3.5 20.5l3.2-3.2 1.2 1.2-3.2 3.2z" />
    ),
  },
  glove: {
    kind: 'fill',
    el: (
      <path d="M6.5 22v-6.2L3.5 12l2.2-1.7 2 2V5a1.6 1.6 0 013.2 0v4.5V3.6a1.6 1.6 0 013.2 0V9.5V5a1.6 1.6 0 013.2 0v5.5V8a1.6 1.6 0 013.2 0v7.2c0 4-2.3 6.8-6.2 6.8z" />
    ),
  },
  hex: {
    kind: 'stroke',
    el: (
      <>
        <path d="M12 2l9 5v10l-9 5-9-5V7z" />
        <path d="M12 7l4.5 2.5v5L12 17l-4.5-2.5v-5z" />
      </>
    ),
  },
};

export function getEmblem(theme: string | undefined): Emblem {
  return EMBLEMS[theme ?? ''] ?? EMBLEMS.star;
}

/** Standalone emblem (used as a big faint watermark behind a crate). */
export function EmblemIcon({ theme, className = '', color = 'currentColor' }: { theme?: string; className?: string; color?: string }) {
  const e = getEmblem(theme);
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      fill={e.kind === 'fill' ? color : 'none'}
      stroke={color}
      strokeWidth={e.kind === 'stroke' ? 1.8 : 0}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {e.el}
    </svg>
  );
}
