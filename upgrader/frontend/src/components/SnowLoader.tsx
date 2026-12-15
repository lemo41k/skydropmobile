import { useEffect, useState } from 'react';

export function Snowflake({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={`snowflake animate-snow-spin ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <g key={a} transform={`rotate(${a} 24 24)`}>
          <path d="M24 24V5" />
          <path d="M24 12l-5-5M24 12l5-5" />
          <path d="M24 19l-3.5-3.5M24 19l3.5-3.5" />
        </g>
      ))}
      <circle cx="24" cy="24" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SnowLoader({ label, className = '' }: { label?: string; className?: string }) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 py-12 text-bs-accent-hi ${className}`}
      role="status"
      aria-live="polite"
    >
      <Snowflake className="w-11 h-11" />
      {label && <span className="text-xs text-bs-muted">{label}</span>}
    </div>
  );
}

export function SplashScreen({ visible }: { visible: boolean }) {
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      return;
    }
    const t = window.setTimeout(() => setMounted(false), 500);
    return () => window.clearTimeout(t);
  }, [visible]);

  if (!mounted) return null;

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-bs-bg transition-opacity duration-500 ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <Snowflake className="w-16 h-16 text-bs-accent-hi" />
      <div className="text-2xl font-black tracking-tight">
        <span className="brand-sky">Sky</span>
        <span className="brand-drop">Drop</span>
      </div>
    </div>
  );
}
