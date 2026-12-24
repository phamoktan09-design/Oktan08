import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ActiveColor, Card, CardSide, COLOR_HEX, COLOR_LABELS_VI } from '../engine/types';
import { UnoCard } from './UnoCard';

export interface CinematicBanner {
  id: number;
  title: string;
  subtitle?: string;
  kind: 'info' | 'reverse' | 'skip' | 'uno' | 'flip' | 'no_u' | 'mythic_99' | 'ko' | 'challenge' | 'discard_all';
  accentColor?: string;
}

export interface RouletteOverlayData {
  id: number;
  victimName: string;
  targetColor: ActiveColor;
  revealed: Card[];
  side: CardSide;
}

export const CinematicFX: React.FC<{
  banner: CinematicBanner | null;
  roulette: RouletteOverlayData | null;
  mythicFlash: boolean;
  noUFlash: boolean;
  flipFlash: boolean;
}> = ({ banner, roulette, mythicFlash, noUFlash, flipFlash }) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
      {/* Mythic +99 dark slam + shockwave */}
      <AnimatePresence>
        {mythicFlash && (
          <motion.div
            key="mythic-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.9, 0.65, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.45, ease: 'easeOut' }}
            className="absolute inset-0 flex items-center justify-center"
            style={{
              background: 'radial-gradient(circle, rgba(255,20,40,0.45) 0%, rgba(12,0,3,0.92) 65%)',
            }}
          >
            <motion.div
              initial={{ scale: 0.15, opacity: 1 }}
              animate={{ scale: 3.4, opacity: 0 }}
              transition={{ duration: 1.0, ease: [0.16, 1, 0.3, 1] }}
              className="h-56 w-56 rounded-full border-[10px] border-[#FFD000] shadow-[0_0_60px_rgba(255,30,56,0.95)]"
            />
            <motion.div
              initial={{ scale: 0.1, opacity: 0.95 }}
              animate={{ scale: 2.6, opacity: 0 }}
              transition={{ duration: 0.85, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="absolute h-48 w-48 rounded-full border-[8px] border-[#FF1E38]"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* NO U Laser Shield Flash */}
      <AnimatePresence>
        {noUFlash && (
          <motion.div
            key="nou-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.85, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65 }}
            className="absolute inset-0"
            style={{
              background: 'linear-gradient(125deg, rgba(0,229,255,0.32) 0%, rgba(255,208,0,0.22) 50%, transparent 100%)',
            }}
          >
            <motion.div
              initial={{ x: '-30%', scaleX: 0.2, opacity: 1 }}
              animate={{ x: '45%', scaleX: 1.4, opacity: 0 }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
              className="absolute top-1/2 left-1/4 h-2.5 w-1/2 -translate-y-1/2 rounded-full bg-gradient-to-r from-[#00E5FF] via-white to-[#FFD000] shadow-[0_0_28px_#00E5FF]"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Flip! Dimension Wave */}
      <AnimatePresence>
        {flipFlash && (
          <motion.div
            key="flip-overlay"
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: [0, 0.7, 0], scale: [0.4, 2.5, 3] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            className="absolute left-1/2 top-1/2 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(255,46,147,0.65), rgba(0,229,255,0.5), transparent 70%)',
            }}
          />
        )}
      </AnimatePresence>

      {/* Dramatic center toast banner */}
      <AnimatePresence mode="wait">
        {banner && (
          <motion.div
            key={banner.id}
            initial={{ opacity: 0, scale: 0.65, y: -18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 1.15, y: -12 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            className="absolute left-1/2 top-[22%] -translate-x-1/2 flex flex-col items-center text-center px-6 py-3 rounded-2xl border border-white/25 shadow-2xl"
            style={{
              background:
                banner.kind === 'mythic_99'
                  ? 'linear-gradient(135deg, rgba(160,8,22,0.95), rgba(32,2,6,0.95))'
                  : banner.kind === 'no_u'
                  ? 'linear-gradient(135deg, rgba(0,115,155,0.94), rgba(18,32,68,0.94))'
                  : banner.kind === 'flip'
                  ? 'linear-gradient(135deg, rgba(156,39,176,0.94), rgba(255,46,147,0.92))'
                  : banner.kind === 'ko'
                  ? 'linear-gradient(135deg, rgba(120,0,0,0.96), rgba(24,0,0,0.96))'
                  : 'rgba(6, 28, 24, 0.88)',
              boxShadow:
                banner.kind === 'mythic_99'
                  ? '0 0 40px rgba(255,208,0,0.7), 0 12px 32px rgba(0,0,0,0.7)'
                  : '0 12px 32px rgba(0,0,0,0.55)',
            }}
          >
            <div
              className="font-display font-bold tracking-wide whitespace-nowrap drop-shadow"
              style={{
                fontSize: banner.kind === 'mythic_99' ? 'clamp(1.6rem, 4vw, 2.75rem)' : 'clamp(1.1rem, 2.4vw, 1.7rem)',
                color: banner.kind === 'mythic_99' ? '#FFD000' : banner.accentColor ?? '#FFFFFF',
              }}
            >
              {banner.title}
            </div>
            {banner.subtitle && (
              <div className="text-xs sm:text-sm font-medium text-white/85 mt-0.5 whitespace-nowrap">
                {banner.subtitle}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Color Roulette reveal strip */}
      <AnimatePresence>
        {roulette && (
          <motion.div
            key={roulette.id}
            initial={{ opacity: 0, y: 24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.25 }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 max-w-[92vw] rounded-2xl border border-white/25 bg-black/85 px-5 py-4 shadow-2xl"
          >
            <div className="text-center mb-2">
              <div className="font-display text-lg font-bold text-white">
                Color Roulette · {roulette.victimName}
              </div>
              <div className="text-xs text-white/80 flex items-center justify-center gap-2 mt-0.5">
                <span>Tìm màu:</span>
                <span
                  className="inline-block h-3 w-3 rounded-full border border-white"
                  style={{ backgroundColor: COLOR_HEX[roulette.targetColor] }}
                />
                <span className="font-semibold text-white">{COLOR_LABELS_VI[roulette.targetColor]}</span>
                <span>· Rút {roulette.revealed.length} lá</span>
              </div>
            </div>
            <div className="flex items-center justify-center gap-1.5 overflow-hidden py-1">
              {roulette.revealed.slice(-7).map((c, idx) => (
                <motion.div
                  key={c.id}
                  initial={{ scale: 0.4, rotateY: 90, opacity: 0 }}
                  animate={{ scale: 1, rotateY: 0, opacity: 1 }}
                  transition={{ delay: idx * 0.08, duration: 0.2 }}
                >
                  <UnoCard card={c} side={roulette.side} size="xs" />
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
