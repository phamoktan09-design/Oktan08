import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { soundFX } from '../audio/soundFX';
import { ActiveColor, Card, CardSide, COLOR_HEX, COLOR_LABELS_VI } from '../engine/types';
import { CharacterFigureSVG } from './SeatedCharacter';
import { UnoCard } from './UnoCard';

export interface ChallengeShowdownData {
  id: number;
  challengerName: string;
  accusedName: string;
  accusedAvatarId: number;
  accusedIsBot: boolean;
  guilty: boolean;
  penalty: number;
  prevColor: ActiveColor;
  revealedCards: Card[];
  offendingCardIds: string[];
  totalHandCount: number;
  hiddenCount: number;
  side: CardSide;
}

export const ChallengeShowdown: React.FC<{
  data: ChallengeShowdownData | null;
  fastMode?: boolean;
  onComplete: () => void;
}> = ({ data, fastMode = false, onComplete }) => {
  const [revealedCount, setRevealedCount] = useState(0);
  const [verdictShown, setVerdictShown] = useState(false);

  useEffect(() => {
    if (!data) {
      setRevealedCount(0);
      setVerdictShown(false);
      return;
    }

    setRevealedCount(0);
    setVerdictShown(false);
    soundFX.heartbeat();

    const stepMs = fastMode ? 70 : Math.max(85, Math.min(180, 1250 / Math.max(1, data.revealedCards.length)));
    const timers: number[] = [];

    data.revealedCards.forEach((_, idx) => {
      const t = window.setTimeout(() => {
        setRevealedCount(idx + 1);
        soundFX.revealFlip();
      }, (fastMode ? 180 : 380) + idx * stepMs);
      timers.push(t);
    });

    const verdictDelay = (fastMode ? 180 : 380) + data.revealedCards.length * stepMs + (fastMode ? 160 : 280);
    timers.push(
      window.setTimeout(() => {
        setVerdictShown(true);
        if (data.guilty) {
          soundFX.buzzer();
        } else {
          soundFX.unoCall();
        }
      }, verdictDelay)
    );

    const endDelay = verdictDelay + (fastMode ? 900 : 1400);
    timers.push(window.setTimeout(onComplete, endDelay));

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [data, fastMode, onComplete]);

  if (!data) return null;

  const offenderSet = new Set(data.offendingCardIds);
  const speech = verdictShown
    ? data.guilty
      ? 'Toang rồi...'
      : 'Haha, sạch bong!'
    : 'Kiểm tra bài đi!';

  return (
    <AnimatePresence>
      <motion.div
        key={data.id}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/82 p-4"
        style={{
          background:
            'radial-gradient(circle at 50% 34%, rgba(255,213,79,0.22) 0%, rgba(4,12,10,0.92) 60%, rgba(0,0,0,0.97) 100%)',
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Đối chất thách đấu Wild +4"
      >
        {/* Top banner */}
        <div className="mb-3 text-center">
          <div className="font-display text-sm sm:text-base font-bold tracking-wider text-amber-300 uppercase">
            Showdown thách đấu · {data.challengerName} vs {data.accusedName}
          </div>
          <div className="mt-0.5 flex items-center justify-center gap-2 text-xs text-white/80">
            <span>Tìm màu phạm luật:</span>
            <span
              className="inline-block h-3 w-3 rounded-full border border-white"
              style={{ backgroundColor: COLOR_HEX[data.prevColor] }}
            />
            <span className="font-bold text-white">{COLOR_LABELS_VI[data.prevColor]}</span>
          </div>
        </div>

        {/* Spotlighted Accused Character */}
        <motion.div
          initial={{ scale: 0.72, y: -16 }}
          animate={{ scale: 1.15, y: 0 }}
          className="relative flex flex-col items-center mb-4"
        >
          <div className="mb-1 rounded-xl border border-amber-300/70 bg-black/90 px-3 py-1 font-display text-xs sm:text-sm font-bold text-amber-200 shadow-lg">
            &ldquo;{speech}&rdquo;
          </div>
          <CharacterFigureSVG
            avatarId={data.accusedAvatarId}
            expression={verdictShown ? (data.guilty ? 'panicked' : 'confident') : 'thinking'}
            isBot={data.accusedIsBot}
            size={96}
          />
        </motion.div>

        {/* Rapid 3D Flip Reveal Grid (max 12 cards) */}
        <div className="relative flex max-w-2xl flex-wrap items-center justify-center gap-2 sm:gap-2.5 px-2">
          {data.revealedCards.map((card, idx) => {
            const isFlipped = idx < revealedCount;
            const isOffender = verdictShown && offenderSet.has(card.id);
            return (
              <motion.div
                key={card.id}
                animate={
                  isOffender
                    ? { scale: 1.24, y: -8, rotate: [0, -4, 4, 0] }
                    : isFlipped
                    ? { scale: 1, rotateY: 0 }
                    : { scale: 0.94 }
                }
                transition={{ duration: 0.25 }}
                className={`relative rounded-xl ${
                  isOffender ? 'z-30 ring-4 ring-red-500 shadow-[0_0_28px_rgba(255,40,40,0.95)]' : ''
                }`}
              >
                <UnoCard
                  card={card}
                  side={data.side}
                  faceDown={!isFlipped}
                  size="sm"
                />
                {isOffender && (
                  <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-red-600 px-1.5 py-0.5 font-display text-[9px] font-bold text-white shadow whitespace-nowrap">
                    PHẠM LUẬT!
                  </span>
                )}
              </motion.div>
            );
          })}
          {data.hiddenCount > 0 && (
            <div className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white/80">
              +{data.hiddenCount} lá khác
            </div>
          )}
        </div>

        {/* Verdict Stamp */}
        <AnimatePresence>
          {verdictShown && (
            <motion.div
              initial={{ scale: 2.2, opacity: 0, rotate: -18 }}
              animate={{ scale: 1, opacity: 1, rotate: -6 }}
              transition={{ type: 'spring', stiffness: 420, damping: 20 }}
              className={`mt-6 rounded-2xl border-4 px-7 py-2.5 text-center shadow-2xl ${
                data.guilty
                  ? 'border-red-400 bg-red-950/95 shadow-[0_0_40px_rgba(255,40,40,0.85)]'
                  : 'border-emerald-400 bg-emerald-950/95 shadow-[0_0_40px_rgba(16,185,129,0.8)]'
              }`}
            >
              <div
                className={`font-display text-2xl sm:text-4xl font-bold tracking-wide ${
                  data.guilty ? 'text-red-300' : 'text-emerald-300'
                }`}
              >
                {data.guilty ? 'BẮT QUẢ TANG!' : 'TRONG SẠCH!'}
              </div>
              <div className="text-xs sm:text-sm font-bold text-white mt-0.5">
                {data.guilty
                  ? `${data.accusedName} đánh láo → rút +${data.penalty} lá!`
                  : `BẮT OAN! ${data.challengerName} chịu +${data.penalty} lá!`}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </AnimatePresence>
  );
};
