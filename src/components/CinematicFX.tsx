import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { soundFX } from '../audio/soundFX';
import { getActiveFace } from '../engine/decks';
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
  victimId: string;
  victimName: string;
  targetColor: ActiveColor;
  revealed: Card[];
  side: CardSide;
  isDrawColor?: boolean;
}

const RouletteRevealOverlay: React.FC<{
  roulette: RouletteOverlayData;
  fastMode?: boolean;
  onComplete: (data: RouletteOverlayData) => void;
}> = ({ roulette, fastMode = false, onComplete }) => {
  const [dealtCount, setDealtCount] = useState(0);
  const [hitDone, setHitDone] = useState(false);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const total = roulette.revealed.length;
  const lastCard = total > 0 ? roulette.revealed[total - 1] : null;
  const lastFace = lastCard ? getActiveFace(lastCard, roulette.side) : null;
  const matchedTarget = Boolean(lastFace && lastFace.color !== 'wild' && lastFace.color === roulette.targetColor);
  const targetHex = COLOR_HEX[roulette.targetColor];

  useEffect(() => {
    completedRef.current = false;
    setDealtCount(0);
    setHitDone(false);

    const timers: number[] = [];
    const introMs = fastMode ? 180 : 340;
    const stepMs = fastMode ? 140 : total <= 5 ? 360 : total <= 9 ? 280 : 210;

    if (total === 0) {
      timers.push(
        window.setTimeout(() => {
          setHitDone(true);
        }, introMs)
      );
      timers.push(
        window.setTimeout(() => {
          if (!completedRef.current) {
            completedRef.current = true;
            onCompleteRef.current(roulette);
          }
        }, introMs + 750)
      );
      return () => timers.forEach((id) => window.clearTimeout(id));
    }

    for (let i = 0; i < total; i++) {
      timers.push(
        window.setTimeout(() => {
          setDealtCount(i + 1);
          const f = getActiveFace(roulette.revealed[i], roulette.side);
          const isMatch = f.color !== 'wild' && f.color === roulette.targetColor && i === total - 1;
          if (isMatch) {
            soundFX.unoCall();
          } else {
            soundFX.revealFlip();
          }
        }, introMs + i * stepMs)
      );
    }

    const doneDelay = introMs + total * stepMs + (fastMode ? 150 : 260);
    timers.push(window.setTimeout(() => setHitDone(true), doneDelay));

    const finishDelay = doneDelay + (fastMode ? 550 : 1050);
    timers.push(
      window.setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true;
          onCompleteRef.current(roulette);
        }
      }, finishDelay)
    );

    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [roulette.id, roulette.side, roulette.targetColor, total, fastMode]);

  // Show up to latest 7 cards in a crisp sliding window so mobile never overflows
  const maxShown = 7;
  const startIdx = Math.max(0, dealtCount - maxShown);
  const visibleSlice = roulette.revealed.slice(startIdx, dealtCount);
  const isSpinning = dealtCount > 0 && dealtCount < total;

  return (
    <motion.div
      key={roulette.id}
      initial={{ opacity: 0, scale: 0.9, y: 18 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.92, y: -14 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="fixed left-1/2 top-1/2 z-50 w-[min(94vw,660px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 bg-black/90 px-4 py-4 sm:px-6 sm:py-5 shadow-2xl backdrop-blur-md"
      style={{
        borderColor: hitDone && matchedTarget ? targetHex : 'rgba(255,255,255,0.22)',
        boxShadow:
          hitDone && matchedTarget
            ? `0 0 42px ${targetHex}99, 0 18px 46px rgba(0,0,0,0.85)`
            : '0 18px 46px rgba(0,0,0,0.85)',
      }}
      role="status"
      aria-label={`Color Roulette: ${roulette.victimName}`}
      data-testid="roulette-overlay"
    >
      {/* Header */}
      <div className="mb-3 flex flex-col items-center text-center">
        <div className="font-display text-lg sm:text-xl font-bold text-white tracking-wide">
          {roulette.isDrawColor ? 'Rút Tới Màu!' : 'Color Roulette'} ·{' '}
          <span className="text-amber-300">{roulette.victimName}</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-white/85">
          <span>Tìm màu:</span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-white/75 px-2.5 py-0.5 font-bold text-white shadow"
            style={{ backgroundColor: `${targetHex}CC` }}
          >
            <span className="h-2.5 w-2.5 rounded-full bg-white/95" />
            {COLOR_LABELS_VI[roulette.targetColor]}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-display font-bold text-amber-300 tabular-nums">
            Đã lật: {dealtCount}/{total} lá
          </span>
        </div>
      </div>

      {/* Main Stage: Mini Draw Deck on left -> Sequential 3D Flip Reveal Track on right */}
      <div className="flex items-center gap-3 sm:gap-4 rounded-xl border border-white/10 bg-white/5 px-3 py-3">
        {/* Mini Draw Deck */}
        <div className="relative shrink-0 pr-1">
          <div className="absolute -bottom-1.5 -right-0.5 opacity-70">
            <UnoCard faceDown side={roulette.side} size="xs" />
          </div>
          <motion.div
            animate={
              isSpinning
                ? { x: [0, -4, 3, 0], scale: [1, 1.08, 1] }
                : { x: 0, scale: 1 }
            }
            transition={{ duration: 0.22 }}
            className="relative"
          >
            <UnoCard faceDown side={roulette.side} size="xs" />
            <span className="absolute bottom-1 left-1/2 -translate-x-1/2 rounded bg-black/85 px-1.5 py-0.5 font-display text-[9px] font-bold text-amber-300 tabular-nums">
              {Math.max(0, total - dealtCount)}
            </span>
          </motion.div>
        </div>

        <motion.span
          animate={{ x: [0, 4, 0] }}
          transition={{ repeat: Infinity, duration: 0.75 }}
          className="shrink-0 font-display text-base font-bold text-white/60"
        >
          ➜
        </motion.span>

        {/* Revealed card track */}
        <div className="relative flex flex-1 min-h-[104px] items-center justify-center sm:justify-start gap-1.5 sm:gap-2 overflow-hidden py-1">
          {startIdx > 0 && (
            <div className="shrink-0 rounded-lg border border-white/15 bg-black/60 px-2 py-1 text-[10px] font-bold text-white/75 tabular-nums">
              +{startIdx} trước
            </div>
          )}

          {total === 0 ? (
            <div className="w-full text-center font-display text-sm font-bold text-orange-300">
              Cạn nọc! Không còn lá để rút.
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {visibleSlice.map((card, localIdx) => {
                const absIdx = startIdx + localIdx;
                const face = getActiveFace(card, roulette.side);
                const isWild = face.color === 'wild';
                const isFinalHit = absIdx === total - 1 && matchedTarget;

                return (
                  <motion.div
                    key={card.id}
                    initial={{ x: -72, scale: 0.5, rotateY: 180, opacity: 0 }}
                    animate={{
                      x: 0,
                      scale: isFinalHit ? 1.1 : 1,
                      rotateY: 0,
                      opacity: isFinalHit || absIdx === dealtCount - 1 ? 1 : isWild ? 0.92 : 0.72,
                    }}
                    exit={{ scale: 0.75, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                    className="relative shrink-0"
                    style={{ transformStyle: 'preserve-3d' }}
                  >
                    <div
                      className={`relative rounded-lg ${isFinalHit ? 'ring-4' : ''}`}
                      style={
                        isFinalHit
                          ? {
                              boxShadow: `0 0 24px ${targetHex}, 0 0 8px #FFFFFF`,
                              borderColor: targetHex,
                              ['--tw-ring-color' as string]: targetHex,
                            }
                          : undefined
                      }
                    >
                      <UnoCard card={card} side={roulette.side} size="sm" />
                    </div>

                    {/* Per-card status micro label */}
                    {isFinalHit ? (
                      <motion.span
                        initial={{ scale: 1.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white px-2 py-0.5 font-display text-[9px] font-bold text-white shadow-lg"
                        style={{ backgroundColor: targetHex }}
                      >
                        TRÚNG!
                      </motion.span>
                    ) : isWild ? (
                      <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-300/80 bg-black/90 px-1.5 py-0.5 font-display text-[8px] font-bold text-amber-300 shadow">
                        Wild · Bỏ qua
                      </span>
                    ) : (
                      <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/80 px-1.5 py-0.5 text-[8px] font-semibold text-white/75">
                        Trượt
                      </span>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* Bottom status / transfer cue */}
      <div className="mt-3 flex items-center justify-center text-center">
        {hitDone ? (
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="font-display text-sm sm:text-base font-bold"
            style={{ color: matchedTarget ? '#FFD54F' : '#FF8A65' }}
          >
            {matchedTarget
              ? `Trúng ${COLOR_LABELS_VI[roulette.targetColor]}! Chuyển +${total} lá cho ${roulette.victimName}...`
              : total > 0
              ? `Cạn nọc! ${roulette.victimName} nhận +${total} lá.`
              : `Cạn nọc! ${roulette.victimName} không rút thêm lá nào.`}
          </motion.div>
        ) : (
          <div className="text-xs font-medium text-white/70">
            Đang lật liên tục từ nọc tới khi ra đúng màu {COLOR_LABELS_VI[roulette.targetColor]} (lá Wild không tính)...
          </div>
        )}
      </div>
    </motion.div>
  );
};

export const CinematicFX: React.FC<{
  banner: CinematicBanner | null;
  roulette: RouletteOverlayData | null;
  fastMode?: boolean;
  onRouletteComplete: (data: RouletteOverlayData) => void;
  mythicFlash: boolean;
  noUFlash: boolean;
  flipFlash: boolean;
}> = ({ banner, roulette, fastMode = false, onRouletteComplete, mythicFlash, noUFlash, flipFlash }) => {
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

      {/* Color Roulette / Wild Draw Color Sequential Flip Reveal Overlay */}
      <AnimatePresence>
        {roulette && (
          <RouletteRevealOverlay
            key={roulette.id}
            roulette={roulette}
            fastMode={fastMode}
            onComplete={onRouletteComplete}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
