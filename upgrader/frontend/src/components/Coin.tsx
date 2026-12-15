interface CoinProps {
  className?: string;
}

export function Coin({ className = 'w-3.5 h-3.5' }: CoinProps) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
      <circle
        cx="8"
        cy="8"
        r="6.25"
        fill="rgba(63, 124, 234, 0.14)"
        stroke="#3f7cea"
        strokeWidth="1.4"
      />
      <circle cx="8" cy="8" r="2.2" fill="#3f7cea" />
    </svg>
  );
}
