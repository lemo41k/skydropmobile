import { useState } from 'react';

interface SkinImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function SkinImage({ src, alt, className = '' }: SkinImageProps) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      {!loaded && (
        <div className="absolute inset-2 rounded-lg bg-white/[0.03] animate-pulse pointer-events-none" />
      )}
      <img
        src={src}
        alt={alt}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={`w-full h-full object-contain transition-opacity duration-200 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
