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
}> = ({ flyingCards, beams }) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-35 overflow-hidden" aria-hidden="true">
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

      {/* Flying cards traveling between actual DOM coordinates */}
      <AnimatePresence>
        {flyingCards.map((fc) => {
          const midX = (fc.fromX + fc.toX) / 2;
          const midY = (fc.fromY + fc.toY) / 2 - 42;
          const flipMid = fc.faceDownStart !== fc.faceDownEnd;
          return (
            <motion.div
              key={fc.id}
              className="fixed left-0 top-0"
              style={{ marginLeft: -33, marginTop: -46 }}
              initial={{
                x: fc.fromX,
                y: fc.fromY,
                scale: (fc.scale ?? 0.92) * 0.78,
                rotate: -14,
                opacity: 1,
              }}
              animate={{
                x: [fc.fromX, midX, fc.toX],
                y: [fc.fromY, midY, fc.toY],
                scale: [0.85, (fc.scale ?? 1) * 1.15, 0.95],
                rotate: [-12, 8, fc.rotateEnd ?? 6],
                rotateY: flipMid ? [0, 90, 0] : 0,
                opacity: [1, 1, 0.2],
              }}
              exit={{ opacity: 0 }}
              transition={{
                duration: fc.durationMs / 1000,
                delay: (fc.delayMs ?? 0) / 1000,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <UnoCard
                card={fc.card}
                side={fc.side}
                faceDown={fc.faceDownEnd}
                size="sm"
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
