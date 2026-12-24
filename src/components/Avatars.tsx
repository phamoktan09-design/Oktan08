import React from 'react';

const AVATAR_PALETTES = [
  { bg: '#E53935', ring: '#FFCDD2', accent: '#FFD54F' },
  { bg: '#1E88E5', ring: '#BBDEFB', accent: '#80DEEA' },
  { bg: '#2E9E45', ring: '#C8E6C9', accent: '#FFE082' },
  { bg: '#FF6D00', ring: '#FFE0B2', accent: '#FFF59D' },
  { bg: '#9C27B0', ring: '#E1BEE7', accent: '#FF80AB' },
  { bg: '#00897B', ring: '#B2DFDB', accent: '#84FFFF' },
  { bg: '#D81B60', ring: '#F8BBD0', accent: '#FFD180' },
  { bg: '#5E35B1', ring: '#D1C4E9', accent: '#80D8FF' },
];

export const PlayerAvatar: React.FC<{
  avatarId: number;
  name: string;
  size?: number;
  isBot?: boolean;
  className?: string;
}> = ({ avatarId, name, size = 40, isBot = false, className = '' }) => {
  const pal = AVATAR_PALETTES[Math.abs(avatarId) % AVATAR_PALETTES.length];
  const initial = (name.trim()[0] || 'U').toUpperCase();

  return (
    <div
      className={`relative shrink-0 rounded-full flex items-center justify-center shadow-md ${className}`}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 25%, ${pal.accent}55, ${pal.bg} 70%)`,
        boxShadow: `0 0 0 2px ${pal.ring}, 0 4px 10px rgba(0,0,0,0.4)`,
      }}
      aria-hidden="true"
    >
      {isBot ? (
        <svg viewBox="0 0 32 32" width={size * 0.68} height={size * 0.68} fill="none">
          <rect x="6" y="10" width="20" height="15" rx="6" fill="white" fillOpacity="0.95" />
          <circle cx="12.5" cy="17.5" r="2.3" fill={pal.bg} />
          <circle cx="19.5" cy="17.5" r="2.3" fill={pal.bg} />
          <rect x="13" y="21.5" width="6" height="1.8" rx="0.9" fill={pal.bg} fillOpacity="0.7" />
          <line x1="16" y1="6" x2="16" y2="10" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="16" cy="5.2" r="2.2" fill={pal.accent} />
        </svg>
      ) : (
        <span
          className="font-display font-bold text-white drop-shadow"
          style={{ fontSize: Math.round(size * 0.44) }}
        >
          {initial}
        </span>
      )}
    </div>
  );
};
