import { useEffect, useRef, useState } from 'react';
import { translate } from '../../lib/i18n';
import { useAppStore } from '../../stores/useAppStore';

interface UpgradeWheelProps {
  winChance: number; // 0..80
  rotationDeg: number;
  isSpinning: boolean;
  turboMode: boolean;
  lastResult: 'win' | 'lose' | null;
  side?: 'top' | 'bottom';
  size?: 'lg' | 'md' | 'sm';
  durationSec?: number;
}

const C = 140;
const R = 112;
const CIRC = 2 * Math.PI * R;

function useTweened(value: number, duration = 400) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    const from = fromRef.current;
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = from + (value - from) * eased;
      setDisplay(v);
      fromRef.current = v;
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return display;
}

const SIZE_MAP: Record<NonNullable<UpgradeWheelProps['size']>, { box: string; pct: string; sub: string }> = {
  lg: { box: 'w-[196px] h-[196px] sm:w-[276px] sm:h-[276px]', pct: 'text-[34px] sm:text-[40px]', sub: 'text-[12px]' },
  md: { box: 'w-[210px] h-[210px]', pct: 'text-[32px]', sub: 'text-[11px]' },
  sm: { box: 'w-[176px] h-[176px]', pct: 'text-[26px]', sub: 'text-[10px]' },
};

export function UpgradeWheel({
  winChance,
  rotationDeg,
  isSpinning,
  turboMode,
  lastResult,
  side = 'top',
  size = 'lg',
  durationSec,
}: UpgradeWheelProps) {
  const language = useAppStore((s) => s.language);
  const chance = Math.max(0, Math.min(80, winChance));
  const shown = useTweened(chance);
  const arcLen = (chance / 100) * CIRC;
  const centerSvgDeg = side === 'bottom' ? 90 : -90;
  const startDeg = centerSvgDeg - (chance / 100) * 180;
  const sz = SIZE_MAP[size];

  return (
    <div
      className={`relative ${sz.box} select-none flex items-center justify-center ${
        lastResult === 'lose' ? 'animate-gentle-shake' : ''
      }`}
    >
      {/* Subtle active glow when chance > 0, stronger when spinning or won */}
      <div
        className={`absolute inset-10 rounded-full blur-2xl transition-opacity duration-500 pointer-events-none ${
          isSpinning || lastResult === 'win'
            ? 'opacity-40 animate-soft-pulse'
            : chance > 0
            ? 'opacity-15'
            : 'opacity-0'
        }`}
        style={{ background: lastResult === 'lose' ? '#ff5c5c' : '#3f7cea' }}
      />

      <svg viewBox="0 0 280 280" className="relative w-full h-full overflow-visible">
        {/* Clean inner surface */}
        <circle cx={C} cy={C} r={R - 14} fill="#090c12" stroke="#1b2332" strokeWidth="1" />

        {/* Base track */}
        <circle cx={C} cy={C} r={R} fill="none" stroke="#141a26" strokeWidth="10" />

        {/* Probability arc */}
        {chance > 0 && (
          <circle
            cx={C}
            cy={C}
            r={R}
            fill="none"
            stroke={lastResult === 'lose' ? '#4a5670' : '#3f7cea'}
            strokeWidth="10"
            strokeLinecap="round"
            style={{
              strokeDasharray: `${arcLen} ${CIRC}`,
              transform: `rotate(${startDeg}deg)`,
              transformOrigin: `${C}px ${C}px`,
              transition:
                'stroke-dasharray 0.55s cubic-bezier(0.16, 1, 0.3, 1), transform 0.55s cubic-bezier(0.16, 1, 0.3, 1), stroke 0.3s ease',
            }}
          />
        )}

        {/* Minimal indicator */}
        <g
          style={{
            transform: `rotate(${rotationDeg}deg)`,
            transformOrigin: `${C}px ${C}px`,
            transition: isSpinning
              ? `transform ${durationSec !== undefined ? `${durationSec}s` : turboMode ? '0.8s' : '4.2s'} cubic-bezier(0.12, 0.85, 0.18, 1)`
              : 'none',
          }}
        >
          <polygon
            points={`${C},${C - R + 16} ${C - 5},${C - R + 24} ${C + 5},${C - R + 24}`}
            fill="#eef2f9"
          />
          <circle
            cx={C}
            cy={C - R}
            r="5"
            fill="#FFFFFF"
            stroke={lastResult === 'lose' ? '#4a5670' : '#3f7cea'}
            strokeWidth="2.5"
          />
        </g>
      </svg>

      {/* Center readout */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <div className={`${sz.pct} font-semibold tracking-tight leading-none tabular-nums text-bs-text`}>
          {shown.toFixed(2)}
          <span className="text-[0.48em] text-bs-muted ml-0.5">%</span>
        </div>
        <span
          className={`${sz.sub} font-medium mt-2 transition-colors ${
            isSpinning
              ? 'text-bs-accent'
              : lastResult === 'win'
              ? 'text-bs-accent'
              : lastResult === 'lose'
              ? 'text-bs-fail'
              : 'text-bs-muted'
          }`}
        >
          {isSpinning
            ? translate(language, 'upgrading')
            : lastResult === 'win'
            ? translate(language, 'upgraded')
            : lastResult === 'lose'
            ? translate(language, 'failed')
            : translate(language, 'winChance')}
        </span>
      </div>
    </div>
  );
}
