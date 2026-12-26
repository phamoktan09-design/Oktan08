import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Card, CardSide } from '../engine/types';
import { UnoCard } from './UnoCard';

export interface FlyingCardAnim {
  id: number;
  card?: Card;
  side: CardSide;
  faceDownStart: boolean;
  faceDownEnd: boolean;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  durationMs: number;
  delayMs?: number;
  rotateEnd?: number;
  scale?: number;
  glowColor?: string;
  arcHeight?: number;
}

export interface NeonBeamAnim {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  label?: string;
}

export interface FloatingBadgeAnim {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  borderColor?: string;
}

export function getPlayerSeatCenter(playerId: string, fallbackX?: number, fallbackY?: number): { x: number; y: number } {
  if (typeof document !== 'undefined') {
    const el = document.querySelector(`[data-player-id="${playerId}"]`);
    if (el) {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
  }
  return {
    x: fallbackX ?? (typeof window !== 'undefined' ? window.innerWidth / 2 : 640),
    y: fallbackY ?? (typeof window !== 'undefined' ? window.innerHeight * 0.85 : 640),
  };
}

export function getCenterPilePos(pile: 'draw' | 'discard'): { x: number; y: number } {
  if (typeof document !== 'undefined') {
    const el = document.querySelector(`[data-pile="${pile}"]`);
    if (el) {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
  }
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const h = typeof window !== 'undefined' ? window.innerHeight : 720;
  return { x: pile === 'draw' ? w / 2 - 76 : w / 2 + 76, y: h / 2 };
}

export const TableAnimations: React.FC<{
  flyingCards: FlyingCardAnim[];
  beams: NeonBeamAnim[];
  floatingBadges?: FloatingBadgeAnim[];
}> = ({ flyingCards, beams, floatingBadges = [] }) => {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-[45] overflow-hidden"
      style={{ perspective: '1000px' }}
      aria-hidden="true"
    >
      {/* Neon SVG laser beams & arrows (NO U reflect, Point Taken pointing, Challenge bolt) */}
      <svg className="absolute inset-0 h-full w-full">
        <defs>
          <filter id="unoNeonGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <AnimatePresence>
          {beams.map((b) => {
            const dx = b.toX - b.fromX;
            const dy = b.toY - b.fromY;
            const angle = Math.atan2(dy, dx);
            const arrowSize = 14;
            const ax1 = b.toX - Math.cos(angle - 0.5) * arrowSize;
            const ay1 = b.toY - Math.sin(angle - 0.5) * arrowSize;
            const ax2 = b.toX - Math.cos(angle + 0.5) * arrowSize;
            const ay2 = b.toY - Math.sin(angle + 0.5) * arrowSize;
            return (
              <motion.g
                key={b.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 1, 1, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.95 }}
                filter="url(#unoNeonGlow)"
              >
                <line
                  x1={b.fromX}
                  y1={b.fromY}
                  x2={b.toX}
                  y2={b.toY}
                  stroke={b.color}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray="10 6"
                />
                <polygon points={`${b.toX},${b.toY} ${ax1},${ay1} ${ax2},${ay2}`} fill={b.color} />
              </motion.g>
            );
          })}
        </AnimatePresence>
      </svg>

      {/* Flying cards traveling between actual DOM coordinates with true 3D flip */}
      <AnimatePresence>
        {flyingCards.map((fc) => {
          const arcLift = fc.arcHeight ?? 58;
          const midX = (fc.fromX + fc.toX) / 2;
          const midY = (fc.fromY + fc.toY) / 2 - arcLift;
          const flipMid = fc.faceDownStart !== fc.faceDownEnd && Boolean(fc.card);
          const scaleBase = fc.scale ?? 1;
          const startRot = fc.faceDownStart ? -18 : -10;
          const endRot = fc.rotateEnd ?? 6;
          const haloStyle = fc.glowColor
            ? { filter: `drop-shadow(0 0 14px ${fc.glowColor})` }
            : { filter: 'drop-shadow(0 10px 18px rgba(0,0,0,0.55))' };

          return (
            <motion.div
              key={fc.id}
              data-testid="flying-card"
              className="fixed left-0 top-0"
              style={{
                width: 66,
                height: 92,
                marginLeft: -33,
                marginTop: -46,
                transformStyle: 'preserve-3d',
                ...haloStyle,
              }}
              initial={{
                x: fc.fromX,
                y: fc.fromY,
                scale: scaleBase * 0.82,
                rotate: startRot,
                rotateY: flipMid ? 180 : 0,
                opacity: 0,
              }}
              animate={{
                x: [fc.fromX, midX, fc.toX],
                y: [fc.fromY, midY, fc.toY],
                scale: [scaleBase * 0.85, scaleBase * 1.18, scaleBase * 0.94],
                rotate: [startRot, (startRot + endRot) / 2 + 8, endRot],
                rotateY: flipMid ? [180, 90, 0] : 0,
                opacity: [0.95, 1, 1, 0],
              }}
              exit={{ opacity: 0 }}
              transition={{
                duration: fc.durationMs / 1000,
                delay: (fc.delayMs ?? 0) / 1000,
                ease: [0.22, 1, 0.36, 1],
                opacity: {
                  duration: fc.durationMs / 1000,
                  delay: (fc.delayMs ?? 0) / 1000,
                  times: [0, 0.14, 0.86, 1],
                },
              }}
            >
              {flipMid ? (
                <div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d' }}>
                  {/* Front face (visible when rotateY reaches 0deg) */}
                  <div
                    className="absolute inset-0"
                    style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
                  >
                    <UnoCard card={fc.card} side={fc.side} faceDown={fc.faceDownEnd} size="sm" />
                  </div>
                  {/* Back face (visible when rotateY starts at 180deg) */}
                  <div
                    className="absolute inset-0"
                    style={{
                      transform: 'rotateY(180deg)',
                      backfaceVisibility: 'hidden',
                      WebkitBackfaceVisibility: 'hidden',
                    }}
                  >
                    <UnoCard card={fc.card} side={fc.side} faceDown={fc.faceDownStart} size="sm" />
                  </div>
                </div>
              ) : (
                <UnoCard
                  card={fc.card}
                  side={fc.side}
                  faceDown={fc.faceDownEnd}
                  size="sm"
                />
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>

      {/* Crisp floating +N penalty pop badges landing at victim's seat */}
      <AnimatePresence>
        {floatingBadges.map((b) => (
          <motion.div
            key={b.id}
            data-testid="floating-draw-badge"
            className="fixed left-0 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-xl border-2 bg-black/90 px-3 py-1 font-display text-lg sm:text-xl font-bold shadow-2xl tabular-nums"
            style={{
              color: b.color,
              borderColor: b.borderColor ?? b.color,
              boxShadow: `0 0 22px ${b.color}88, 0 8px 20px rgba(0,0,0,0.75)`,
            }}
            initial={{ x: b.x, y: b.y + 8, scale: 0.45, opacity: 0 }}
            animate={{ x: b.x, y: b.y - 36, scale: [0.45, 1.24, 1.05], opacity: [0, 1, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.25, times: [0, 0.2, 0.72, 1], ease: [0.16, 1, 0.3, 1] }}
          >
            {b.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
