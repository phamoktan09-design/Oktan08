import React from 'react';
import { getActiveFace } from '../engine/decks';
import { Card, CardColor, CardFace, CardSide, COLOR_LABELS_VI } from '../engine/types';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAP: Record<CardSize, { w: number; h: number; corner: number; main: number; radius: string; border: number }> = {
  xs: { w: 46, h: 65, corner: 9, main: 18, radius: 'rounded-md', border: 2 },
  sm: { w: 66, h: 92, corner: 11, main: 25, radius: 'rounded-lg', border: 2.5 },
  md: { w: 84, h: 118, corner: 13, main: 32, radius: 'rounded-xl', border: 3 },
  lg: { w: 108, h: 152, corner: 16, main: 42, radius: 'rounded-xl', border: 3.5 },
  xl: { w: 128, h: 180, corner: 19, main: 50, radius: 'rounded-2xl', border: 4 },
};

export const COLOR_GRADIENT: Record<Exclude<CardColor, 'wild'>, string> = {
  red: 'linear-gradient(155deg, #F44336 0%, #E53935 55%, #B71C1C 100%)',
  yellow: 'linear-gradient(155deg, #FFD54F 0%, #FBC02D 58%, #E69A00 100%)',
  green: 'linear-gradient(155deg, #43B85A 0%, #2E9E45 58%, #1B6E2D 100%)',
  blue: 'linear-gradient(155deg, #42A5F5 0%, #1E88E5 58%, #0D47A1 100%)',
  pink: 'linear-gradient(155deg, #FF5CA8 0%, #FF2E93 55%, #AD1457 100%)',
  teal: 'linear-gradient(155deg, #4EF2FF 0%, #00E5FF 55%, #00838F 100%)',
  orange: 'linear-gradient(155deg, #FF9100 0%, #FF6D00 55%, #BF360C 100%)',
  purple: 'linear-gradient(155deg, #BA68C8 0%, #9C27B0 55%, #4A148C 100%)',
};

export const COLOR_TEXT: Record<Exclude<CardColor, 'wild'>, string> = {
  red: '#D32F2F',
  yellow: '#C97E00',
  green: '#217A34',
  blue: '#1565C0',
  pink: '#FF2E93',
  teal: '#00E5FF',
  orange: '#FF6D00',
  purple: '#CE93D8',
};

const COLOR_SHAPE: Record<Exclude<CardColor, 'wild'>, React.ReactNode> = {
  red: <circle cx="6" cy="6" r="4.5" fill="currentColor" />,
  yellow: <polygon points="6,1 11,10.5 1,10.5" fill="currentColor" />,
  green: <polygon points="6,0.8 11.2,6 6,11.2 0.8,6" fill="currentColor" />,
  blue: <rect x="1.8" y="1.8" width="8.4" height="8.4" rx="1.4" fill="currentColor" />,
  pink: <circle cx="6" cy="6" r="4.5" fill="currentColor" />,
  teal: <rect x="1.8" y="1.8" width="8.4" height="8.4" rx="1.4" fill="currentColor" />,
  orange: <polygon points="6,1 11,10.5 1,10.5" fill="currentColor" />,
  purple: <polygon points="6,0.8 11.2,6 6,11.2 0.8,6" fill="currentColor" />,
};

export function getCardCornerText(face: CardFace): string {
  switch (face.kind) {
    case 'number':
      return String(face.value ?? 0);
    case 'skip':
    case 'wild_skip':
      return '⊘';
    case 'skip_everyone':
      return '⊘×';
    case 'wild_skip_two':
      return '⊘2';
    case 'reverse':
    case 'wild_reverse':
      return '⇄';
    case 'reverse_draw2':
      return '⇄+2';
    case 'reverse_skip':
      return '⇄⊘';
    case 'draw1':
      return '+1';
    case 'draw2':
    case 'wild_draw2':
      return '+2';
    case 'wild_targeted_draw2':
      return '⌖+2';
    case 'draw4':
    case 'wild_draw4':
      return '+4';
    case 'wild_reverse_draw4':
      return '⇄+4';
    case 'draw5':
      return '+5';
    case 'wild_draw6':
      return '+6';
    case 'wild_draw10':
      return '+10';
    case 'discard_all':
      return 'ALL';
    case 'flip':
      return 'FLIP';
    case 'wild':
      return 'W';
    case 'wild_color_roulette':
      return '◎';
    case 'wild_draw_color':
      return '+◎';
    case 'wild_forced_swap':
      return '⇄H';
    case 'wild_shuffle':
      return '↻H';
    case 'wild_custom':
      return '★';
    case 'wild_99':
      return '+99';
    case 'wild_no_u':
      return 'NO U';
    case 'wild_drawn_together':
      return '∞';
    case 'wild_point_taken':
      return '☞';
    default:
      return '?';
  }
}

export function getCardLabelVi(face: CardFace): string {
  const col = face.color === 'wild' ? 'Wild' : COLOR_LABELS_VI[face.color];
  switch (face.kind) {
    case 'number':
      return `${col} ${face.value}`;
    case 'skip':
      return `${col} Cấm lượt`;
    case 'skip_everyone':
      return `${col} Cấm tất cả`;
    case 'reverse':
      return `${col} Đảo chiều`;
    case 'reverse_draw2':
      return `${col} Đảo chiều +2`;
    case 'reverse_skip':
      return `${col} Đảo chiều + Cấm`;
    case 'draw1':
      return `${col} +1`;
    case 'draw2':
      return `${col} +2`;
    case 'draw4':
      return `${col} +4`;
    case 'draw5':
      return `${col} +5`;
    case 'discard_all':
      return `${col} Xả hết màu`;
    case 'flip':
      return `${col} Lật bài Flip`;
    case 'wild':
      return 'Wild Đổi màu';
    case 'wild_draw2':
      return 'Wild +2';
    case 'wild_draw4':
      return 'Wild +4';
    case 'wild_draw6':
      return 'Wild +6';
    case 'wild_draw10':
      return 'Wild +10';
    case 'wild_reverse_draw4':
      return 'Wild Đảo chiều +4';
    case 'wild_color_roulette':
      return 'Wild Color Roulette';
    case 'wild_draw_color':
      return 'Wild Rút tới màu';
    case 'wild_skip':
      return 'Wild Cấm lượt';
    case 'wild_reverse':
      return 'Wild Đảo chiều';
    case 'wild_skip_two':
      return 'Wild Cấm 2 người';
    case 'wild_targeted_draw2':
      return 'Wild Chỉ định +2';
    case 'wild_forced_swap':
      return 'Wild Đổi bài bắt buộc';
    case 'wild_shuffle':
      return 'Wild Chia đều lại';
    case 'wild_custom':
      return 'Wild Tùy chỉnh';
    case 'wild_99':
      return 'WILD +99 MYTHIC!';
    case 'wild_no_u':
      return 'WILD NO U Phản đòn';
    case 'wild_drawn_together':
      return 'Wild Drawn Together';
    case 'wild_point_taken':
      return 'Wild Point Taken';
    default:
      return col;
  }
}

function renderCenterGlyph(face: CardFace, mainSize: number, inkColor: string, isDarkSide: boolean): React.ReactNode {
  const s = mainSize;
  switch (face.kind) {
    case 'number':
      return (
        <span
          className="font-display font-bold leading-none select-none"
          style={{
            fontSize: s * 1.15,
            color: inkColor,
            textShadow: isDarkSide ? `0 0 12px ${inkColor}99` : '1.5px 2px 0 rgba(0,0,0,0.18)',
          }}
        >
          {face.value}
        </span>
      );

    case 'wild_99':
      return (
        <div className="flex flex-col items-center justify-center leading-none">
          <svg viewBox="0 0 28 18" width={s * 0.7} height={s * 0.45} className="mb-0.5 drop-shadow-[0_0_8px_rgba(255,208,0,0.9)]">
            <path d="M15 0 L4 11 H13 L11 18 L24 7 H15 Z" fill="#FFD000" stroke="#FFF3B0" strokeWidth="1" />
          </svg>
          <span
            className="font-display font-bold tracking-tighter text-[#FFD000]"
            style={{
              fontSize: s * 0.88,
              textShadow: '0 0 12px rgba(255,30,56,0.95), 0 2px 0 #000',
            }}
          >
            +99
          </span>
        </div>
      );

    case 'wild_no_u':
      return (
        <div className="flex flex-col items-center justify-center leading-none">
          <svg viewBox="0 0 40 20" width={s * 0.92} height={s * 0.46} fill="none">
            <path
              d="M6 12 H29 M23 6 L31 12 L23 18"
              stroke="#FFD000"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M34 6 H11 M17 2 L9 6 L17 10"
              stroke="#00E5FF"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span
            className="font-display font-bold tracking-tight text-white mt-0.5"
            style={{ fontSize: s * 0.44, textShadow: '0 1.5px 0 #000' }}
          >
            NO U
          </span>
        </div>
      );

    case 'skip':
    case 'wild_skip':
    case 'skip_everyone':
    case 'wild_skip_two':
      return (
        <div className="flex flex-col items-center justify-center">
          <svg viewBox="0 0 48 48" width={s * 1.05} height={s * 1.05} fill="none">
            <circle cx="24" cy="24" r="16" stroke={inkColor} strokeWidth="6" />
            <line x1="12.5" y1="35.5" x2="35.5" y2="12.5" stroke={inkColor} strokeWidth="6" strokeLinecap="round" />
            {face.kind === 'skip_everyone' && (
              <circle cx="24" cy="24" r="21" stroke={inkColor} strokeWidth="2.5" strokeDasharray="5 4" />
            )}
          </svg>
          {(face.kind === 'skip_everyone' || face.kind === 'wild_skip_two') && (
            <span className="font-display font-bold -mt-1" style={{ fontSize: s * 0.28, color: inkColor }}>
              {face.kind === 'skip_everyone' ? 'ALL' : '×2'}
            </span>
          )}
        </div>
      );

    case 'reverse':
    case 'wild_reverse':
    case 'reverse_skip':
      return (
        <div className="flex flex-col items-center justify-center">
          <svg viewBox="0 0 48 48" width={s * 1.05} height={s * 1.05} fill="none">
            <path d="M12 18 H34 L27 10" stroke={inkColor} strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M36 30 H14 L21 38" stroke={inkColor} strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {face.kind === 'reverse_skip' && (
            <span className="font-display font-bold -mt-1" style={{ fontSize: s * 0.26, color: inkColor }}>
              +SKIP
            </span>
          )}
        </div>
      );

    case 'flip':
      return (
        <div className="flex flex-col items-center justify-center">
          <svg viewBox="0 0 48 48" width={s * 1.05} height={s * 1.05} fill="none">
            <path d="M11 22 C11 13 18 8 27 9 C33 9.5 37 13 39 17" stroke={inkColor} strokeWidth="4.8" strokeLinecap="round" />
            <path d="M39 10 L39 18 L31 18" stroke={inkColor} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M37 26 C37 35 30 40 21 39 C15 38.5 11 35 9 31" stroke={inkColor} strokeWidth="4.8" strokeLinecap="round" />
            <path d="M9 38 L9 30 L17 30" stroke={inkColor} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="font-display font-bold -mt-1 tracking-wide" style={{ fontSize: s * 0.24, color: inkColor }}>
            FLIP
          </span>
        </div>
      );

    case 'draw1':
    case 'draw2':
    case 'draw4':
    case 'draw5':
    case 'wild_draw2':
    case 'wild_draw4':
    case 'wild_draw6':
    case 'wild_draw10':
    case 'wild_reverse_draw4':
    case 'reverse_draw2':
    case 'wild_targeted_draw2': {
      const label =
        face.kind === 'draw1'
          ? '+1'
          : face.kind === 'draw2' || face.kind === 'wild_draw2' || face.kind === 'reverse_draw2' || face.kind === 'wild_targeted_draw2'
          ? '+2'
          : face.kind === 'draw5'
          ? '+5'
          : face.kind === 'wild_draw6'
          ? '+6'
          : face.kind === 'wild_draw10'
          ? '+10'
          : '+4';
      const isRev = face.kind === 'wild_reverse_draw4' || face.kind === 'reverse_draw2';
      const isTarget = face.kind === 'wild_targeted_draw2';
      return (
        <div className="flex flex-col items-center justify-center leading-none">
          <span
            className="font-display font-bold tracking-tight"
            style={{
              fontSize: label.length >= 3 ? s * 0.78 : s * 0.92,
              color: face.color === 'wild' ? '#FFFFFF' : inkColor,
              textShadow: face.color === 'wild' ? '0 2px 0 rgba(0,0,0,0.65)' : '1px 1.5px 0 rgba(0,0,0,0.16)',
            }}
          >
            {label}
          </span>
          {(isRev || isTarget) && (
            <span
              className="font-display font-bold mt-0.5 uppercase tracking-wide"
              style={{
                fontSize: s * 0.24,
                color: face.color === 'wild' ? '#FFE082' : inkColor,
              }}
            >
              {isRev ? '⇄ REV' : '⌖ PICK'}
            </span>
          )}
        </div>
      );
    }

    case 'discard_all':
      return (
        <div className="flex flex-col items-center justify-center">
          <svg viewBox="0 0 48 42" width={s * 0.95} height={s * 0.8} fill="none">
            <rect x="6" y="10" width="18" height="26" rx="3" transform="rotate(-14 6 10)" fill={inkColor} fillOpacity="0.45" />
            <rect x="15" y="6" width="18" height="26" rx="3" fill={inkColor} fillOpacity="0.72" />
            <rect x="24" y="9" width="18" height="26" rx="3" transform="rotate(12 24 9)" fill={inkColor} />
          </svg>
          <span className="font-display font-bold leading-none mt-0.5" style={{ fontSize: s * 0.26, color: inkColor }}>
            XẢ HẾT
          </span>
        </div>
      );

    case 'wild_color_roulette':
    case 'wild_draw_color':
      return (
        <div className="flex flex-col items-center justify-center">
          <svg viewBox="0 0 48 48" width={s * 1.0} height={s * 1.0}>
            <circle cx="24" cy="24" r="19" fill="#111" stroke="#fff" strokeWidth="2" />
            <path d="M24 24 L24 5 A19 19 0 0 1 43 24 Z" fill={isDarkSide ? '#FF2E93' : '#E53935'} />
            <path d="M24 24 L43 24 A19 19 0 0 1 24 43 Z" fill={isDarkSide ? '#00E5FF' : '#1E88E5'} />
            <path d="M24 24 L24 43 A19 19 0 0 1 5 24 Z" fill={isDarkSide ? '#9C27B0' : '#2E9E45'} />
            <path d="M24 24 L5 24 A19 19 0 0 1 24 5 Z" fill={isDarkSide ? '#FF6D00' : '#FBC02D'} />
            <circle cx="24" cy="24" r="6" fill="#fff" />
          </svg>
          <span className="font-display font-bold text-white leading-none mt-0.5" style={{ fontSize: s * 0.2, textShadow: '0 1px 2px #000' }}>
            {face.kind === 'wild_draw_color' ? 'MÀU ĐÍCH' : 'ROULETTE'}
          </span>
        </div>
      );

    case 'wild_forced_swap':
    case 'wild_shuffle':
      return (
        <div className="flex flex-col items-center justify-center">
          <svg viewBox="0 0 48 48" width={s * 0.95} height={s * 0.95} fill="none">
            <rect x="6" y="13" width="16" height="22" rx="3" stroke="#fff" strokeWidth="3.5" fill="rgba(255,255,255,0.2)" />
            <rect x="26" y="13" width="16" height="22" rx="3" stroke="#FFD000" strokeWidth="3.5" fill="rgba(255,208,0,0.22)" />
            <path d="M18 8 H31 L27 4 M30 40 H17 L21 44" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="font-display font-bold text-white leading-none mt-0.5" style={{ fontSize: s * 0.21, textShadow: '0 1px 2px #000' }}>
            {face.kind === 'wild_forced_swap' ? 'ĐỔI BÀI' : 'CHIA ĐỀU'}
          </span>
        </div>
      );

    case 'wild_drawn_together':
      return (
        <div className="flex flex-col items-center justify-center">
          <svg viewBox="0 0 48 32" width={s * 1.05} height={s * 0.7} fill="none">
            <path
              d="M17 16 C17 10 9 10 9 16 C9 22 17 22 17 16 Z M39 16 C39 10 31 10 31 16 C31 22 39 22 39 16 Z M17 16 L31 16"
              stroke="#00E5FF"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-display font-bold text-cyan-200 leading-none" style={{ fontSize: s * 0.2, textShadow: '0 1px 2px #000' }}>
            LIÊN KẾT
          </span>
        </div>
      );

    case 'wild_point_taken':
      return (
        <div className="flex flex-col items-center justify-center">
          <span style={{ fontSize: s * 0.78 }} className="leading-none drop-shadow">
            ☞
          </span>
          <span className="font-display font-bold text-amber-200 leading-none mt-0.5" style={{ fontSize: s * 0.2, textShadow: '0 1px 2px #000' }}>
            CHỈ TAY
          </span>
        </div>
      );

    case 'wild_custom':
      return (
        <div className="flex flex-col items-center justify-center">
          <span className="font-display font-bold text-amber-300 leading-none" style={{ fontSize: s * 0.85, textShadow: '0 2px 6px rgba(0,0,0,0.6)' }}>
            ★
          </span>
          <span className="font-display font-bold text-white leading-none" style={{ fontSize: s * 0.2, textShadow: '0 1px 2px #000' }}>
            CUSTOM
          </span>
        </div>
      );

    default:
      // Plain wild
      return (
        <svg viewBox="0 0 48 48" width={s * 1.0} height={s * 1.0}>
          <ellipse cx="24" cy="24" rx="18" ry="18" fill="#111" stroke="#fff" strokeWidth="2.5" />
          <path d="M24 24 L24 6 A18 18 0 0 1 42 24 Z" fill={isDarkSide ? '#FF2E93' : '#E53935'} />
          <path d="M24 24 L42 24 A18 18 0 0 1 24 42 Z" fill={isDarkSide ? '#00E5FF' : '#1E88E5'} />
          <path d="M24 24 L24 42 A18 18 0 0 1 6 24 Z" fill={isDarkSide ? '#9C27B0' : '#2E9E45'} />
          <path d="M24 24 L6 24 A18 18 0 0 1 24 6 Z" fill={isDarkSide ? '#FF6D00' : '#FBC02D'} />
        </svg>
      );
  }
}

export interface UnoCardProps {
  card?: Card;
  face?: CardFace;
  side?: CardSide;
  size?: CardSize;
  faceDown?: boolean;
  playable?: boolean;
  dimmed?: boolean;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
  rotationDeg?: number;
  disabled?: boolean;
  ariaLabel?: string;
}

export const UnoCard: React.FC<UnoCardProps> = ({
  card,
  face: directFace,
  side = 'light',
  size = 'md',
  faceDown = false,
  playable = false,
  dimmed = false,
  selected = false,
  onClick,
  className = '',
  rotationDeg = 0,
  disabled = false,
  ariaLabel,
}) => {
  const dim = SIZE_MAP[size];
  const isDarkSide = side === 'dark';

  if (faceDown) {
    const backContent = (
      <div
        className={`relative overflow-hidden ${dim.radius} select-none shadow-lg transition-transform duration-200 ${className}`}
        style={{
          width: dim.w,
          height: dim.h,
          border: `${dim.border}px solid ${isDarkSide ? '#00E5FF' : '#FFFFFF'}`,
          background: isDarkSide
            ? 'linear-gradient(145deg, #2A0B4F 0%, #120426 65%, #070112 100%)'
            : 'linear-gradient(145deg, #1E1E24 0%, #0E0E12 100%)',
          transform: rotationDeg ? `rotate(${rotationDeg}deg)` : undefined,
          boxShadow: isDarkSide
            ? '0 0 12px rgba(0,229,255,0.35), 0 8px 18px rgba(0,0,0,0.6)'
            : '0 8px 18px rgba(0,0,0,0.52)',
        }}
      >
        <div
          className="absolute left-1/2 top-1/2 flex items-center justify-center rounded-[50%]"
          style={{
            width: dim.w * 0.84,
            height: dim.h * 0.76,
            background: isDarkSide
              ? 'radial-gradient(ellipse at center, #FF2E93 0%, #6A1B9A 62%, #1A0633 100%)'
              : 'radial-gradient(ellipse at center, #FF5252 0%, #E53935 58%, #8E0000 100%)',
            transform: 'translate(-50%, -50%) rotate(-22deg)',
          }}
        >
          <span
            className="font-display font-bold tracking-wider"
            style={{
              fontSize: dim.main * 0.56,
              color: isDarkSide ? '#00E5FF' : '#FFD54F',
              textShadow: isDarkSide ? '0 0 8px rgba(0,229,255,0.85), 0 2px 0 #000' : '1.5px 2px 0 #111',
            }}
          >
            {isDarkSide ? 'FLIP' : 'UNO'}
          </span>
        </div>
      </div>
    );
    return backContent;
  }

  const face = directFace ?? (card ? getActiveFace(card, side) : { color: 'wild' as CardColor, kind: 'wild' as const });
  const isMythic = face.kind === 'wild_99';
  const isWild = face.color === 'wild';
  const cornerText = getCardCornerText(face);
  const inkColor = isWild ? '#FFFFFF' : COLOR_TEXT[face.color as Exclude<CardColor, 'wild'>];

  const cardBgStyle: React.CSSProperties = isMythic
    ? {}
    : isWild
    ? {}
    : { background: COLOR_GRADIENT[face.color as Exclude<CardColor, 'wild'>] };

  const borderColor = isMythic
    ? '#FFD000'
    : isDarkSide
    ? isWild
      ? '#00E5FF'
      : '#160826'
    : '#FFFFFF';

  const ovalStyle: React.CSSProperties = isMythic
    ? { background: 'radial-gradient(circle, #2a0206 0%, #0d0002 100%)', boxShadow: 'inset 0 0 12px rgba(255,208,0,0.45)' }
    : isWild
    ? { background: isDarkSide ? 'rgba(13, 5, 33, 0.86)' : 'rgba(17, 17, 22, 0.82)' }
    : { background: isDarkSide ? '#120521' : '#FFFFFF' };

  const wrapperClass = [
    'group relative overflow-hidden select-none shrink-0 transition-[transform,box-shadow,opacity] duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300',
    dim.radius,
    isMythic ? 'uno-mythic-bg' : isWild ? (isDarkSide ? 'uno-wild-dark-bg' : 'uno-wild-bg') : '',
    playable
      ? 'ring-2 ring-amber-300 shadow-[0_0_20px_rgba(255,213,79,0.72),0_12px_22px_rgba(0,0,0,0.5)]'
      : 'shadow-[0_6px_14px_rgba(0,0,0,0.48)]',
    selected ? '-translate-y-4 ring-4 ring-white' : '',
    dimmed ? 'opacity-50 brightness-75 saturate-75' : '',
    onClick && !disabled ? 'hover:-translate-y-2.5 active:scale-95' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const inner = (
    <>
      {/* Glossy diagonal sheen */}
      <div className="card-sheen pointer-events-none absolute inset-0 z-20" />

      {/* Subtle inner rim */}
      <div
        className="pointer-events-none absolute inset-[2px] rounded-[inherit] z-10"
        style={{
          border: isMythic ? '1px solid rgba(255,220,100,0.55)' : '1px solid rgba(255,255,255,0.22)',
        }}
      />

      {/* Tilted oval — centered strictly via inline transform (avoid Tailwind v4 translate + transform double offset) */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 z-0 rounded-[50%]"
        style={{
          width: dim.w * 0.86,
          height: dim.h * 0.72,
          transform: 'translate(-50%, -50%) rotate(-24deg)',
          ...ovalStyle,
        }}
      />

      {/* Center glyph (upright!) */}
      <div className="relative z-10 flex items-center justify-center w-full h-full">
        {renderCenterGlyph(face, dim.main, inkColor, isDarkSide)}
      </div>

      {/* Top-left corner rank + colorblind shape */}
      <div
        className="pointer-events-none absolute top-[5%] left-[8%] z-10 flex flex-col items-center leading-none"
        style={{
          color: isMythic ? '#FFD000' : '#FFFFFF',
          textShadow: '0 1.5px 2px rgba(0,0,0,0.6)',
        }}
      >
        <span className="font-display font-bold tracking-tight" style={{ fontSize: cornerText.length >= 3 ? dim.corner * 0.82 : dim.corner }}>
          {cornerText}
        </span>
        {!isWild && (
          <svg viewBox="0 0 12 12" width={Math.max(7, dim.corner * 0.62)} height={Math.max(7, dim.corner * 0.62)} className="mt-[1px] opacity-90 drop-shadow">
            {COLOR_SHAPE[face.color as Exclude<CardColor, 'wild'>]}
          </svg>
        )}
      </div>

      {/* Bottom-right corner rank rotated 180° */}
      <div
        className="pointer-events-none absolute bottom-[5%] right-[8%] z-10 flex flex-col items-center leading-none rotate-180"
        style={{
          color: isMythic ? '#FFD000' : '#FFFFFF',
          textShadow: '0 1.5px 2px rgba(0,0,0,0.6)',
        }}
      >
        <span className="font-display font-bold tracking-tight" style={{ fontSize: cornerText.length >= 3 ? dim.corner * 0.82 : dim.corner }}>
          {cornerText}
        </span>
        {!isWild && (
          <svg viewBox="0 0 12 12" width={Math.max(7, dim.corner * 0.62)} height={Math.max(7, dim.corner * 0.62)} className="mt-[1px] opacity-90 drop-shadow">
            {COLOR_SHAPE[face.color as Exclude<CardColor, 'wild'>]}
          </svg>
        )}
      </div>
    </>
  );

  const style: React.CSSProperties = {
    width: dim.w,
    height: dim.h,
    border: `${dim.border}px solid ${borderColor}`,
    transform: rotationDeg ? `rotate(${rotationDeg}deg)` : undefined,
    ...cardBgStyle,
  };

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel ?? getCardLabelVi(face)}
        className={wrapperClass}
        style={style}
      >
        {inner}
      </button>
    );
  }

  return (
    <div className={wrapperClass} style={style} aria-label={ariaLabel ?? getCardLabelVi(face)}>
      {inner}
    </div>
  );
};

export interface MiniFlipCardFaceProps {
  face: CardFace;
  side: CardSide;
  width: number;
  height: number;
  compact?: boolean;
  style?: React.CSSProperties;
}

/** Crisp, high-contrast miniature UNO Flip card face used in opponent fans. */
export const MiniFlipCardFace: React.FC<MiniFlipCardFaceProps> = ({
  face,
  side,
  width,
  height,
  compact = false,
  style,
}) => {
  const isDarkSide = side === 'dark';
  const isWild = face.color === 'wild';
  const isMythic = face.kind === 'wild_99';
  const cornerText = getCardCornerText(face);
  const inkColor = isWild ? '#FFFFFF' : COLOR_TEXT[face.color as Exclude<CardColor, 'wild'>];
  const borderColor = isMythic
    ? '#FFD000'
    : isDarkSide
    ? isWild
      ? '#00E5FF'
      : '#29E9FF'
    : '#FFFFFF';

  const centerText =
    face.kind === 'number'
      ? String(face.value ?? 0)
      : face.kind === 'wild'
      ? 'W'
      : face.kind === 'wild_draw_color'
      ? '+◎'
      : face.kind === 'skip_everyone'
      ? '⊘×'
      : face.kind === 'flip'
      ? 'FLIP'
      : cornerText;

  const isLongCenter = centerText.length >= 3;
  const cornerFont = compact ? (cornerText.length >= 3 ? 6 : 7.5) : cornerText.length >= 3 ? 7 : 8.5;
  const centerFont = compact
    ? isLongCenter
      ? 8.5
      : centerText.length === 2
      ? 11
      : 14
    : isLongCenter
    ? 10.5
    : centerText.length === 2
    ? 14
    : 18;

  return (
    <div
      title={getCardLabelVi(face)}
      aria-label={getCardLabelVi(face)}
      className={`relative overflow-hidden rounded-[6px] select-none ${
        isMythic ? 'uno-mythic-bg' : isWild ? (isDarkSide ? 'uno-wild-dark-bg' : 'uno-wild-bg') : ''
      }`}
      style={{
        width,
        height,
        border: `${compact ? 1.5 : 2}px solid ${borderColor}`,
        background: isMythic || isWild ? undefined : COLOR_GRADIENT[face.color as Exclude<CardColor, 'wild'>],
        boxShadow: isDarkSide
          ? '0 0 8px rgba(0,229,255,0.28), 0 4px 10px rgba(0,0,0,0.58)'
          : '0 4px 9px rgba(0,0,0,0.46)',
        ...style,
      }}
    >
      {/* Tilted center oval */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 rounded-[50%]"
        style={{
          width: width * 0.86,
          height: height * 0.72,
          transform: 'translate(-50%, -50%) rotate(-22deg)',
          background: isWild
            ? isDarkSide
              ? 'rgba(13, 5, 33, 0.88)'
              : 'rgba(17, 17, 22, 0.84)'
            : isDarkSide
            ? '#120521'
            : '#FFFFFF',
        }}
      />

      {/* Top-left corner rank (kept clear when cards overlap in fan) */}
      <span
        className="pointer-events-none absolute left-[3px] top-[2px] z-10 font-display font-bold leading-none"
        style={{
          fontSize: cornerFont,
          color: '#FFFFFF',
          textShadow: '0 1px 2px rgba(0,0,0,0.85)',
        }}
      >
        {cornerText}
      </span>

      {/* Center glyph */}
      <div className="relative z-10 flex h-full w-full items-center justify-center pt-[2px]">
        {face.kind === 'flip' ? (
          <div className="flex flex-col items-center justify-center leading-none">
            <svg viewBox="0 0 28 28" width={compact ? 14 : 18} height={compact ? 14 : 18} fill="none">
              <path d="M6 12 C6 7 10 4 16 5 C20 5.5 22 8 23 11" stroke={inkColor} strokeWidth="3.2" strokeLinecap="round" />
              <path d="M23 6 L23 11 L18 11" stroke={inkColor} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M22 16 C22 21 18 24 12 23 C8 22.5 6 20 5 17" stroke={inkColor} strokeWidth="3.2" strokeLinecap="round" />
              <path d="M5 22 L5 17 L10 17" stroke={inkColor} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        ) : face.kind === 'wild' ? (
          <svg viewBox="0 0 28 28" width={compact ? 16 : 21} height={compact ? 16 : 21}>
            <circle cx="14" cy="14" r="11" fill="#111" stroke="#fff" strokeWidth="1.6" />
            <path d="M14 14 L14 3 A11 11 0 0 1 25 14 Z" fill={isDarkSide ? '#FF2E93' : '#E53935'} />
            <path d="M14 14 L25 14 A11 11 0 0 1 14 25 Z" fill={isDarkSide ? '#00E5FF' : '#1E88E5'} />
            <path d="M14 14 L14 25 A11 11 0 0 1 3 14 Z" fill={isDarkSide ? '#9C27B0' : '#2E9E45'} />
            <path d="M14 14 L3 14 A11 11 0 0 1 14 3 Z" fill={isDarkSide ? '#FF6D00' : '#FBC02D'} />
          </svg>
        ) : face.kind === 'wild_draw_color' ? (
          <div className="flex flex-col items-center justify-center leading-none">
            <svg viewBox="0 0 28 28" width={compact ? 13 : 17} height={compact ? 13 : 17}>
              <circle cx="14" cy="14" r="11" fill="#111" stroke="#fff" strokeWidth="1.5" />
              <path d="M14 14 L14 3 A11 11 0 0 1 25 14 Z" fill="#FF2E93" />
              <path d="M14 14 L25 14 A11 11 0 0 1 14 25 Z" fill="#00E5FF" />
              <path d="M14 14 L14 25 A11 11 0 0 1 3 14 Z" fill="#9C27B0" />
              <path d="M14 14 L3 14 A11 11 0 0 1 14 3 Z" fill="#FF6D00" />
              <circle cx="14" cy="14" r="3.6" fill="#fff" />
            </svg>
          </div>
        ) : (
          <span
            className="font-display font-bold leading-none tracking-tight"
            style={{
              fontSize: centerFont,
              color: inkColor,
              textShadow: isDarkSide
                ? `0 0 6px ${inkColor}99, 0 1px 0 rgba(0,0,0,0.85)`
                : isWild
                ? '0 1px 2px rgba(0,0,0,0.85)'
                : '0.8px 1.2px 0 rgba(0,0,0,0.16)',
            }}
          >
            {centerText}
          </span>
        )}
      </div>

      {/* Subtle corner colorblind shape on bottom-right for Flip readability */}
      {!isWild && (
        <svg
          viewBox="0 0 12 12"
          width={compact ? 6 : 7.5}
          height={compact ? 6 : 7.5}
          className="pointer-events-none absolute bottom-[2px] right-[3px] z-10 text-white opacity-85 drop-shadow"
        >
          {COLOR_SHAPE[face.color as Exclude<CardColor, 'wild'>]}
        </svg>
      )}
    </div>
  );
};

