import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link2 } from 'lucide-react';
import { CardFace, CardSide, SanitizedPlayer } from '../engine/types';
import { MiniFlipCardFace } from './UnoCard';

export type CharacterExpression = 'normal' | 'confident' | 'thinking' | 'panicked' | 'angry' | 'dizzy';

interface CharacterLook {
  skin: string;
  shirt: string;
  shirtAccent: string;
  hair: string;
  hairStyle: 'spiky' | 'bob' | 'cap' | 'ponytail' | 'headphones' | 'beanie' | 'curly' | 'crown' | 'cat_ears' | 'glasses_slick';
  accent: string;
}

export const CHARACTER_LOOKS: CharacterLook[] = [
  { skin: '#FFD7B5', shirt: '#E53935', shirtAccent: '#FFCDD2', hair: '#2B1B17', hairStyle: 'spiky', accent: '#FFD54F' },
  { skin: '#F1C27D', shirt: '#1E88E5', shirtAccent: '#BBDEFB', hair: '#1A1A2E', hairStyle: 'headphones', accent: '#00E5FF' },
  { skin: '#FFE0BD', shirt: '#2E9E45', shirtAccent: '#C8E6C9', hair: '#4A2C2A', hairStyle: 'ponytail', accent: '#FFE082' },
  { skin: '#E0AC69', shirt: '#FF6D00', shirtAccent: '#FFE0B2', hair: '#1F1B24', hairStyle: 'cap', accent: '#FFF176' },
  { skin: '#FAD6BF', shirt: '#9C27B0', shirtAccent: '#E1BEE7', hair: '#3B1E54', hairStyle: 'cat_ears', accent: '#FF80AB' },
  { skin: '#F3CFA4', shirt: '#00897B', shirtAccent: '#B2DFDB', hair: '#263238', hairStyle: 'beanie', accent: '#84FFFF' },
  { skin: '#FFD6C4', shirt: '#D81B60', shirtAccent: '#F8BBD0', hair: '#5D4037', hairStyle: 'bob', accent: '#FFD180' },
  { skin: '#C68642', shirt: '#5E35B1', shirtAccent: '#D1C4E9', hair: '#18141C', hairStyle: 'curly', accent: '#80D8FF' },
  { skin: '#FFE3C8', shirt: '#039BE5', shirtAccent: '#B3E5FC', hair: '#37474F', hairStyle: 'glasses_slick', accent: '#FFEB3B' },
  { skin: '#F8D2B0', shirt: '#FFB300', shirtAccent: '#FFF8E1', hair: '#2C1E1A', hairStyle: 'crown', accent: '#FF5252' },
];

export const CharacterFigureSVG: React.FC<{
  avatarId: number;
  expression: CharacterExpression;
  isBot?: boolean;
  size?: number;
}> = ({ avatarId, expression, isBot = false, size = 76 }) => {
  const look = CHARACTER_LOOKS[Math.abs(avatarId) % CHARACTER_LOOKS.length];

  const renderHairBack = () => {
    if (isBot) return null;
    if (look.hairStyle === 'ponytail') {
      return <ellipse cx="58" cy="34" rx="8" ry="13" fill={look.hair} transform="rotate(18 58 34)" />;
    }
    if (look.hairStyle === 'bob') {
      return <path d="M22 30 C22 14 58 14 58 30 L59 46 C59 50 54 52 50 48 L30 48 C26 52 21 50 21 46 Z" fill={look.hair} />;
    }
    return null;
  };

  const renderHairTop = () => {
    if (isBot) {
      return (
        <>
          <line x1="40" y1="6" x2="40" y2="14" stroke={look.shirtAccent} strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="40" cy="5.5" r="4" fill={look.accent} />
        </>
      );
    }
    switch (look.hairStyle) {
      case 'spiky':
        return (
          <path
            d="M23 30 L26 16 L34 22 L40 11 L47 22 L54 15 L57 30 Q40 23 23 30 Z"
            fill={look.hair}
          />
        );
      case 'cap':
        return (
          <>
            <path d="M22 27 C22 14 58 14 58 27 Z" fill={look.accent} stroke="#111" strokeWidth="1.2" />
            <path d="M22 26 Q40 29 63 26 Q62 30 56 30 L24 29 Z" fill={look.shirt} stroke="#111" strokeWidth="1" />
          </>
        );
      case 'headphones':
        return (
          <>
            <path d="M23 28 C23 13 57 13 57 28" fill="none" stroke="#1E293B" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M25 27 C25 18 55 18 55 27 Q40 22 25 27 Z" fill={look.hair} />
            <rect x="18" y="25" width="7" height="14" rx="3.5" fill={look.accent} stroke="#111" strokeWidth="1.2" />
            <rect x="55" y="25" width="7" height="14" rx="3.5" fill={look.accent} stroke="#111" strokeWidth="1.2" />
          </>
        );
      case 'beanie':
        return (
          <>
            <path d="M22 27 C22 10 58 10 58 27 Z" fill={look.shirt} stroke={look.accent} strokeWidth="1.5" />
            <rect x="21" y="23" width="38" height="6" rx="3" fill={look.accent} />
            <circle cx="40" cy="10" r="4.5" fill={look.accent} />
          </>
        );
      case 'cat_ears':
        return (
          <>
            <polygon points="24,22 28,9 36,18" fill={look.hair} />
            <polygon points="27,20 29,12 34,18" fill="#FF80AB" />
            <polygon points="56,22 52,9 44,18" fill={look.hair} />
            <polygon points="53,20 51,12 46,18" fill="#FF80AB" />
            <path d="M23 28 C24 15 56 15 57 28 Q40 22 23 28 Z" fill={look.hair} />
          </>
        );
      case 'crown':
        return (
          <>
            <path d="M23 28 C24 16 56 16 57 28 Q40 22 23 28 Z" fill={look.hair} />
            <polygon points="26,18 28,8 34,14 40,6 46,14 52,8 54,18" fill="#FFD000" stroke="#9A6700" strokeWidth="1.2" />
          </>
        );
      case 'curly':
        return (
          <>
            <circle cx="27" cy="20" r="7" fill={look.hair} />
            <circle cx="35" cy="16" r="7.5" fill={look.hair} />
            <circle cx="45" cy="16" r="7.5" fill={look.hair} />
            <circle cx="53" cy="20" r="7" fill={look.hair} />
          </>
        );
      case 'glasses_slick':
        return (
          <>
            <path d="M23 27 C23 13 57 13 57 27 Q40 21 23 27 Z" fill={look.hair} />
            <rect x="27" y="29" width="11" height="8" rx="2.5" fill="none" stroke="#111827" strokeWidth="2" />
            <rect x="42" y="29" width="11" height="8" rx="2.5" fill="none" stroke="#111827" strokeWidth="2" />
            <line x1="38" y1="32.5" x2="42" y2="32.5" stroke="#111827" strokeWidth="2" />
          </>
        );
      default:
        return <path d="M23 29 C23 13 57 13 57 29 Q40 22 23 29 Z" fill={look.hair} />;
    }
  };

  const renderEyes = () => {
    const eyeFill = isBot ? look.accent : '#1E293B';
    if (expression === 'dizzy') {
      return (
        <g stroke={isBot ? '#FF5252' : '#1E293B'} strokeWidth="2" strokeLinecap="round" fill="none">
          <path d="M30 31 L36 37 M36 31 L30 37" />
          <path d="M44 31 L50 37 M50 31 L44 37" />
        </g>
      );
    }
    if (expression === 'panicked') {
      return (
        <>
          <circle cx="33" cy="33.5" r="4.3" fill="#FFFFFF" stroke="#111" strokeWidth="1.2" />
          <circle cx="47" cy="33.5" r="4.3" fill="#FFFFFF" stroke="#111" strokeWidth="1.2" />
          <circle cx="33" cy="33.5" r="1.5" fill="#111" />
          <circle cx="47" cy="33.5" r="1.5" fill="#111" />
          {/* Sweat drop */}
          <path d="M55 24 Q58 30 55 32 Q52 30 55 24 Z" fill="#38BDF8" stroke="#E0F2FE" strokeWidth="0.6" />
        </>
      );
    }
    if (expression === 'confident') {
      return (
        <>
          <circle cx="33" cy="33.5" r="2.7" fill={eyeFill} />
          <circle cx="33.8" cy="32.5" r="0.9" fill="#FFF" />
          <path d="M43.5 34 Q47 30.5 50.5 34" fill="none" stroke={eyeFill} strokeWidth="2.4" strokeLinecap="round" />
        </>
      );
    }
    if (expression === 'angry') {
      return (
        <>
          <line x1="28.5" y1="28.5" x2="36.5" y2="31.5" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="51.5" y1="28.5" x2="43.5" y2="31.5" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="33" cy="34" r="2.4" fill={isBot ? '#FF5252' : '#111'} />
          <circle cx="47" cy="34" r="2.4" fill={isBot ? '#FF5252' : '#111'} />
        </>
      );
    }
    if (expression === 'thinking') {
      return (
        <>
          <circle cx="34.5" cy="32.2" r="2.6" fill={eyeFill} />
          <circle cx="48.5" cy="32.2" r="2.6" fill={eyeFill} />
          <circle cx="35.3" cy="31.4" r="0.8" fill="#FFF" />
          <circle cx="49.3" cy="31.4" r="0.8" fill="#FFF" />
        </>
      );
    }
    return (
      <>
        <circle cx="33" cy="33.5" r="2.7" fill={eyeFill} />
        <circle cx="47" cy="33.5" r="2.7" fill={eyeFill} />
        <circle cx="33.8" cy="32.5" r="0.9" fill="#FFF" />
        <circle cx="47.8" cy="32.5" r="0.9" fill="#FFF" />
      </>
    );
  };

  const renderMouth = () => {
    const stroke = isBot ? look.accent : '#6B2A1F';
    if (expression === 'panicked') {
      return <ellipse cx="40" cy="43" rx="4.2" ry="5" fill="#7F1D1D" stroke={stroke} strokeWidth="1.2" />;
    }
    if (expression === 'angry') {
      return <path d="M33 44 Q40 39 47 44" fill="none" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />;
    }
    if (expression === 'thinking') {
      return <path d="M35 43 Q40 42.5 45 41.5" fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />;
    }
    if (expression === 'dizzy') {
      return <path d="M34 43 Q37 40.5 40 43 T46 43" fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />;
    }
    if (expression === 'confident') {
      return <path d="M33 41 Q41 47 48 40" fill="none" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />;
    }
    return <path d="M34 41.5 Q40 46 46 41.5" fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />;
  };

  return (
    <svg
      viewBox="0 0 80 78"
      width={size}
      height={size * 0.96}
      className="block drop-shadow-[0_6px_12px_rgba(0,0,0,0.5)]"
      aria-hidden="true"
    >
      {/* Shoulders & Shirt */}
      <path
        d="M12 78 C12 57 25 50 40 50 C55 50 68 57 68 78 Z"
        fill={look.shirt}
        stroke="#0B1311"
        strokeWidth="2.2"
      />
      {/* Collar / Shirt accent */}
      <path d="M30 51 Q40 60 50 51 L46 61 L40 57 L34 61 Z" fill={look.shirtAccent} />

      {/* Neck */}
      <rect x="34" y="45" width="12" height="9" rx="4" fill={isBot ? '#CBD5E1' : look.skin} />

      {/* Hair behind head */}
      {renderHairBack()}

      {/* Head */}
      {isBot ? (
        <rect
          x="21"
          y="14"
          width="38"
          height="36"
          rx="12"
          fill="#E2E8F0"
          stroke="#1E293B"
          strokeWidth="2.2"
        />
      ) : (
        <circle cx="40" cy="32" r="18" fill={look.skin} stroke="#1E1B18" strokeWidth="2" />
      )}

      {/* Bot screen visor */}
      {isBot && <rect x="25" y="23" width="30" height="22" rx="7" fill="#0F172A" />}

      {/* Cheeks */}
      {!isBot && expression !== 'dizzy' && (
        <>
          <ellipse cx="27.5" cy="38.5" rx="3.2" ry="1.9" fill="#FF8A80" fillOpacity="0.45" />
          <ellipse cx="52.5" cy="38.5" rx="3.2" ry="1.9" fill="#FF8A80" fillOpacity="0.45" />
        </>
      )}

      {/* Eyes & Mouth */}
      {renderEyes()}
      {renderMouth()}

      {/* Hair / Hat / Accessories on top */}
      {renderHairTop()}

      {/* Dizzy stars */}
      {expression === 'dizzy' && (
        <g fill="#FFD000" stroke="#78350F" strokeWidth="0.6">
          <circle cx="23" cy="14" r="3" />
          <circle cx="57" cy="12" r="2.6" />
          <circle cx="40" cy="7" r="2.2" />
        </g>
      )}
    </svg>
  );
};

const CardFanBack: React.FC<{
  count: number;
  side: CardSide;
  oppositeFaces?: CardFace[];
  isFlip?: boolean;
  skin: string;
  isBot: boolean;
  isActive: boolean;
  compact: boolean;
}> = ({ count, side, oppositeFaces, isFlip = false, skin, isBot, isActive, compact }) => {
  const isDark = side === 'dark';
  const showDoubleSided = Boolean(isFlip && oppositeFaces && oppositeFaces.length > 0);
  const oppositeSide: CardSide = isDark ? 'light' : 'dark';
  const maxVisible = showDoubleSided ? (compact ? 9 : 11) : 12;
  const visibleCards = Math.min(maxVisible, Math.max(0, count));
  const isThickStack = count > maxVisible || (!showDoubleSided && count >= 13);

  const fanWidth = showDoubleSided ? (compact ? 102 : 158) : compact ? 68 : 98;
  const cardW = showDoubleSided ? (compact ? 29 : 41) : compact ? 19 : 25;
  const cardH = showDoubleSided ? (compact ? 41 : 57) : compact ? 27 : 35;
  const maxSpread = visibleCards <= 1 ? 0 : Math.min(showDoubleSided ? 42 : 48, visibleCards * (compact ? 6.5 : 8));
  const handFill = isBot ? '#CBD5E1' : skin;

  if (count === 0) {
    return (
      <div
        className="flex items-center justify-center text-[10px] font-display font-bold text-amber-300"
        style={{ height: cardH + 4, width: fanWidth }}
      >
        HẾT BÀI!
      </div>
    );
  }

  // In UNO Flip, fan the latest/end cards so newly drawn/played cards visibly update while keeping order stable
  const displayedFaces = showDoubleSided
    ? oppositeFaces!.slice(Math.max(0, oppositeFaces!.length - visibleCards))
    : [];

  return (
    <motion.div
      className="relative flex items-end justify-center"
      style={{ width: fanWidth, height: cardH + (compact ? 8 : 12) }}
      animate={isActive ? { y: [0, -3, 0] } : { y: [0, -1, 0] }}
      transition={{ repeat: Infinity, duration: isActive ? 1.5 : 3.2, ease: 'easeInOut' }}
    >
      {/* Curved fanned cards: real opposite faces in UNO Flip, classic backs otherwise */}
      <motion.div
        key={showDoubleSided ? `flip-${oppositeSide}` : `std-${side}`}
        initial={showDoubleSided ? { rotateY: 90, opacity: 0.7 } : false}
        animate={{ rotateY: 0, opacity: 1 }}
        transition={{ duration: 0.36, ease: 'easeOut' }}
        className="relative flex h-full w-full items-end justify-center"
      >
        {Array.from({ length: visibleCards }).map((_, idx) => {
          const t = visibleCards <= 1 ? 0 : idx / (visibleCards - 1) - 0.5;
          const rot = t * maxSpread;
          const shiftSpan = showDoubleSided
            ? visibleCards <= 3
              ? cardW * 1.15 * (visibleCards - 1)
              : compact
              ? 68
              : 108
            : visibleCards <= 3
            ? cardW * 0.85
            : compact
            ? 36
            : 50;
          const shiftX = t * shiftSpan;
          const shiftY = Math.abs(t) * (compact ? 6 : 9);

          if (showDoubleSided) {
            const backFace = displayedFaces[idx];
            return (
              <div
                key={`f-${idx}`}
                className="absolute bottom-0 transition-transform duration-200 hover:-translate-y-2 hover:z-40"
                style={{
                  transform: `translateX(${shiftX}px) translateY(${shiftY}px) rotate(${rot}deg)`,
                  transformOrigin: '50% 100%',
                  zIndex: idx,
                }}
              >
                <MiniFlipCardFace
                  face={backFace}
                  side={oppositeSide}
                  width={cardW}
                  height={cardH}
                  compact={compact}
                />
              </div>
            );
          }

          return (
            <div
              key={idx}
              className="absolute bottom-0 rounded-[4px] border shadow-md"
              style={{
                width: cardW,
                height: cardH,
                borderColor: isDark ? '#00E5FF' : '#FFFFFF',
                borderWidth: compact ? 1.4 : 1.7,
                background: isDark
                  ? 'linear-gradient(145deg, #2B1055 0%, #0D0521 100%)'
                  : 'linear-gradient(145deg, #212128 0%, #0D0D11 100%)',
                transform: `translateX(${shiftX}px) translateY(${shiftY}px) rotate(${rot}deg)`,
                transformOrigin: '50% 100%',
                zIndex: idx,
                boxShadow: isThickStack && idx === 0 ? '3px 3px 0 #111, 5px 5px 0 #444' : undefined,
              }}
            >
              <div
                className="absolute inset-[2px] rounded-[3px] flex items-center justify-center"
                style={{
                  background: isDark
                    ? 'radial-gradient(ellipse at center, #FF2E93 0%, #6A1B9A 70%)'
                    : 'radial-gradient(ellipse at center, #FF5252 0%, #D32F2F 75%)',
                }}
              >
                <span
                  className="font-display font-bold leading-none -rotate-24"
                  style={{
                    fontSize: compact ? 6 : 7.5,
                    color: isDark ? '#00E5FF' : '#FFD54F',
                  }}
                >
                  {isDark ? 'F' : 'U'}
                </span>
              </div>
            </div>
          );
        })}
      </motion.div>

      {/* Thick stack badge when holding more cards than shown */}
      {isThickStack && (
        <div
          className="absolute -right-2 -top-1 z-30 rounded-full border border-white/80 bg-red-600 px-1.5 py-0.5 font-display text-[10px] font-bold text-white shadow-lg tabular-nums"
          title={`${count} lá bài`}
        >
          {count}
        </div>
      )}

      {/* Left & Right SVG Hands gripping the edges of the card fan */}
      <svg
        viewBox="0 0 100 32"
        className="pointer-events-none absolute -bottom-1 left-0 right-0 z-30 w-full"
        height={compact ? 16 : 22}
        aria-hidden="true"
      >
        <ellipse
          cx={showDoubleSided ? 12 : 18}
          cy="20"
          rx={showDoubleSided ? 8.5 : 10}
          ry="7.2"
          fill={handFill}
          stroke="#111"
          strokeWidth="2"
          transform={`rotate(-14 ${showDoubleSided ? 12 : 18} 20)`}
        />
        <ellipse
          cx={showDoubleSided ? 88 : 82}
          cy="20"
          rx={showDoubleSided ? 8.5 : 10}
          ry="7.2"
          fill={handFill}
          stroke="#111"
          strokeWidth="2"
          transform={`rotate(14 ${showDoubleSided ? 88 : 82} 20)`}
        />
      </svg>
    </motion.div>
  );
};

export interface SeatedCharacterProps {
  player: SanitizedPlayer;
  side: CardSide;
  isFlip?: boolean;
  isActive: boolean;
  expression: CharacterExpression;
  speechBubble?: string | null;
  compact?: boolean;
  isWinner?: boolean;
  isShaking?: boolean;
  isTargetable?: boolean;
  onClick?: () => void;
}

export const SeatedCharacter: React.FC<SeatedCharacterProps> = ({
  player,
  side,
  isFlip = false,
  isActive,
  expression,
  speechBubble,
  compact = false,
  isWinner = false,
  isShaking = false,
  isTargetable = false,
  onClick,
}) => {
  const look = CHARACTER_LOOKS[Math.abs(player.avatarId) % CHARACTER_LOOKS.length];
  const showEmote = player.lastEmote && Date.now() - player.lastEmote.ts < 3000;
  const charSize = compact ? 52 : 76;

  return (
    <div
      data-player-id={player.id}
      onClick={onClick}
      className={`relative flex flex-col items-center select-none transition-transform duration-300 ${
        player.isEliminated ? 'opacity-55 grayscale rotate-3' : player.leftRoom ? 'opacity-75 saturate-50' : ''
      } ${isActive ? 'scale-105 z-20' : 'z-10'} ${isTargetable ? 'cursor-pointer hover:scale-110' : ''} ${
        isShaking ? 'shake-heavy' : ''
      }`}
    >
      {/* Active turn spotlight halo */}
      {isActive && !player.isEliminated && (
        <div
          className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 rounded-full blur-xl"
          style={{
            width: compact ? 84 : 120,
            height: compact ? 90 : 120,
            background: 'radial-gradient(circle, rgba(255,213,79,0.5) 0%, transparent 72%)',
          }}
        />
      )}

      {/* Floating emoji */}
      <AnimatePresence>
        {showEmote && player.lastEmote && (
          <motion.div
            key={player.lastEmote.ts}
            initial={{ y: 8, opacity: 0, scale: 0.5 }}
            animate={{ y: -22, opacity: 1, scale: 1.3 }}
            exit={{ y: -38, opacity: 0 }}
            className="pointer-events-none absolute -top-4 z-40 text-2xl drop-shadow"
          >
            {player.lastEmote.emoji}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action speech bubble */}
      <AnimatePresence>
        {speechBubble && (
          <motion.div
            key={speechBubble}
            initial={{ opacity: 0, scale: 0.6, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="pointer-events-none absolute -top-6 z-40 rounded-lg border border-amber-300 bg-black/90 px-2 py-0.5 font-display text-[10px] sm:text-xs font-bold text-amber-300 shadow-lg whitespace-nowrap"
          >
            {speechBubble}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Character Body + Card Fan stacked closely for seated look */}
      <motion.div
        className="relative flex flex-col items-center"
        animate={isWinner ? { y: [0, -14, 0, -8, 0] } : isActive ? { y: -4 } : { y: 0 }}
        transition={isWinner ? { repeat: Infinity, duration: 1.1 } : { duration: 0.25 }}
      >
        <div className="relative">
          <CharacterFigureSVG avatarId={player.avatarId} expression={expression} isBot={player.isBot} size={charSize} />

          {/* Drawn Together link pin */}
          {player.isLinked && (
            <span
              className="absolute -left-1 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-cyan-400 text-slate-950 shadow-[0_0_12px_#00E5FF]"
              title="Đang liên kết Drawn Together"
            >
              <Link2 className="h-3 w-3" />
            </span>
          )}

          {/* UNO! glowing card held up badge */}
          {player.calledUno && !player.isEliminated && player.cardCount === 1 && (
            <motion.span
              initial={{ scale: 0.5, rotate: -12 }}
              animate={{ scale: [1, 1.12, 1], rotate: [-12, -8, -12] }}
              transition={{ repeat: Infinity, duration: 1.1 }}
              className="absolute -right-3 top-1 rounded-md border border-amber-200 bg-gradient-to-br from-red-600 to-amber-500 px-1.5 py-0.5 font-display text-[10px] font-bold text-white shadow-[0_0_14px_rgba(255,213,79,0.9)]"
            >
              UNO!
            </motion.span>
          )}

          {/* Mercy KO stamp */}
          {player.isEliminated && (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="-rotate-12 rounded-md border-2 border-red-400 bg-black/85 px-2 py-0.5 font-display text-sm font-bold text-red-400 shadow-lg">
                KO!
              </span>
            </span>
          )}
        </div>

        {/* Real Curved Card Fan in hands */}
        <div className={compact ? '-mt-4' : isFlip ? '-mt-4' : '-mt-5'}>
          <CardFanBack
            count={player.cardCount}
            side={side}
            isFlip={isFlip}
            oppositeFaces={player.visibleBackFaces}
            skin={look.skin}
            isBot={player.isBot}
            isActive={isActive}
            compact={compact}
          />
        </div>
      </motion.div>

      {/* Glassmorphism Nameplate */}
      <div
        className={`mt-1 flex flex-col items-center rounded-xl border px-2 py-0.5 backdrop-blur-md shadow-lg transition-all ${
          compact ? 'min-w-[66px] max-w-[82px]' : 'min-w-[86px] max-w-[116px]'
        } ${
          isActive
            ? 'border-amber-300 bg-black/75 shadow-[0_0_14px_rgba(255,213,79,0.5)]'
            : 'border-white/15 bg-black/55'
        }`}
      >
        <div className="flex w-full items-center justify-center gap-1 min-w-0">
          <span className={`truncate font-bold text-white ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
            {player.name}
          </span>
          {(player.isHost || player.isBot || player.leftRoom) && (
            <span
              className={`shrink-0 rounded px-1 text-[8px] font-display font-bold leading-tight ${
                player.leftRoom
                  ? 'bg-rose-500/85 text-white'
                  : player.isHost
                  ? 'bg-amber-400/90 text-slate-950'
                  : 'bg-cyan-400/25 text-cyan-200'
              }`}
            >
              {player.leftRoom ? 'Đã thoát' : player.isHost ? 'HOST' : 'BOT'}
            </span>
          )}
        </div>
        <div className={`flex items-center gap-1 text-white/75 tabular-nums ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
          <span className="font-bold text-amber-300">{player.cardCount} lá</span>
          <span aria-hidden="true">·</span>
          <span>{player.score}đ</span>
        </div>
        {player.leftRoom && (
          <div className={`font-semibold text-rose-200/90 leading-tight ${compact ? 'text-[8px]' : 'text-[9px]'}`}>
            Bot đánh thay
          </div>
        )}
      </div>
    </div>
  );
};
