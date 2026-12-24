import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, ArrowDownUp, Hand, Layers } from 'lucide-react';
import { getActiveFace } from '../engine/decks';
import { Card, CardSide, QUICK_EMOTES, SanitizedPlayer } from '../engine/types';
import { UnoCard } from './UnoCard';

const COLOR_ORDER: Record<string, number> = {
  red: 0,
  yellow: 1,
  green: 2,
  blue: 3,
  pink: 0,
  teal: 1,
  orange: 2,
  purple: 3,
  wild: 4,
};

interface PlayerHandProps {
  hand: Card[];
  side: CardSide;
  isMyTurn: boolean;
  playableIds: Set<string>;
  jumpInIds: Set<string>;
  drawnPlayableCardId: string | null;
  pendingDrawAmount: number;
  myPlayer: SanitizedPlayer | undefined;
  unoRule: 'manual' | 'auto';
  vulnerableOpponents: SanitizedPlayer[];
  onPlayCard: (card: Card, isJumpIn: boolean) => void;
  onDrawOrPass: () => void;
  onCallUno: () => void;
  onCatchUno: (targetId: string) => void;
  onEmote: (emoji: string) => void;
}

export const PlayerHand: React.FC<PlayerHandProps> = ({
  hand,
  side,
  isMyTurn,
  playableIds,
  jumpInIds,
  drawnPlayableCardId,
  pendingDrawAmount,
  myPlayer,
  unoRule,
  vulnerableOpponents,
  onPlayCard,
  onDrawOrPass,
  onCallUno,
  onCatchUno,
  onEmote,
}) => {
  const [sorted, setSorted] = useState(false);

  const displayedHand = useMemo(() => {
    if (!sorted) return hand;
    return hand.slice().sort((a, b) => {
      const fa = getActiveFace(a, side);
      const fb = getActiveFace(b, side);
      const ca = COLOR_ORDER[fa.color] ?? 9;
      const cb = COLOR_ORDER[fb.color] ?? 9;
      if (ca !== cb) return ca - cb;
      if (fa.kind !== fb.kind) return fa.kind.localeCompare(fb.kind);
      return (fa.value ?? 0) - (fb.value ?? 0);
    });
  }, [hand, side, sorted]);

  const count = displayedHand.length;
  // Dynamically tighten horizontal overlap when holding lots of cards
  const overlapPx = count <= 7 ? -10 : count <= 12 ? -22 : count <= 18 ? -34 : count <= 26 ? -44 : -50;
  const canCallUno =
    unoRule === 'manual' &&
    myPlayer &&
    !myPlayer.isEliminated &&
    hand.length <= 2 &&
    hand.length > 0 &&
    !myPlayer.calledUno;

  return (
    <div className="relative z-20 flex w-full flex-col items-center gap-1.5 pb-2 pt-1 px-2">
      {/* Action Bar */}
      <div className="flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-1">
        {/* Left: Sort + Emotes */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSorted((s) => !s)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
              sorted
                ? 'border-amber-300/70 bg-amber-400/20 text-amber-200'
                : 'border-white/15 bg-black/40 text-white/90 hover:bg-black/55'
            }`}
            aria-label="Sắp xếp bài"
          >
            <ArrowDownUp className="h-3.5 w-3.5" />
            <span>{sorted ? 'Đã xếp' : 'Sắp xếp'}</span>
          </button>

          <div className="hidden sm:flex items-center gap-0.5 rounded-lg border border-white/10 bg-black/35 px-1 py-0.5">
            {QUICK_EMOTES.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onEmote(emoji)}
                className="h-7 w-7 rounded-md text-sm hover:bg-white/15 active:scale-90 transition-transform"
                aria-label={`Thả biểu cảm ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Catch UNO + UNO! + Draw/Pass */}
        <div className="flex items-center gap-2">
          {vulnerableOpponents.length > 0 && (
            <button
              type="button"
              onClick={() => onCatchUno(vulnerableOpponents[0].id)}
              className="flex items-center gap-1.5 rounded-lg border border-amber-300 bg-gradient-to-r from-red-600 to-orange-500 px-3 py-1.5 text-xs font-display font-bold text-white shadow-[0_0_18px_rgba(255,109,0,0.65)] animate-pulse whitespace-nowrap"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Bắt lỗi UNO! ({vulnerableOpponents[0].name})</span>
            </button>
          )}

          {unoRule === 'manual' && (
            <button
              type="button"
              onClick={onCallUno}
              disabled={!canCallUno}
              className={`rounded-lg px-3.5 py-1.5 font-display text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap transition-all ${
                canCallUno
                  ? 'bg-gradient-to-r from-[#FF1744] via-[#FF6D00] to-[#FFD600] text-black shadow-[0_0_22px_rgba(255,214,0,0.8)] animate-pulse scale-105'
                  : myPlayer?.calledUno
                  ? 'border border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border border-white/15 bg-black/35 text-white/45 cursor-not-allowed'
              }`}
              aria-label="Hô UNO"
            >
              {myPlayer?.calledUno ? 'ĐÃ HÔ UNO!' : 'UNO!'}
            </button>
          )}

          <button
            type="button"
            onClick={onDrawOrPass}
            disabled={!isMyTurn}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-bold whitespace-nowrap transition-all ${
              isMyTurn
                ? pendingDrawAmount > 0
                  ? 'bg-gradient-to-r from-red-600 to-rose-500 text-white shadow-[0_0_18px_rgba(229,57,53,0.7)] hover:brightness-110'
                  : drawnPlayableCardId
                  ? 'bg-white/90 text-slate-900 hover:bg-white'
                  : 'bg-amber-400 text-slate-950 shadow-md hover:bg-amber-300'
                : 'border border-white/15 bg-black/30 text-white/40 cursor-not-allowed'
            }`}
          >
            {drawnPlayableCardId ? (
              <>
                <Hand className="h-3.5 w-3.5" />
                <span>Qua lượt</span>
              </>
            ) : pendingDrawAmount > 0 && isMyTurn ? (
              <>
                <Layers className="h-3.5 w-3.5" />
                <span>Chịu rút +{pendingDrawAmount}</span>
              </>
            ) : (
              <>
                <Layers className="h-3.5 w-3.5" />
                <span>Rút bài</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Curved Card Fan Container */}
      <div
        className="hand-scroll relative flex w-full max-w-[1280px] items-end overflow-x-auto overflow-y-visible px-6 pb-6 pt-7 sm:justify-center"
        style={{ minHeight: 168 }}
        data-testid="player-hand"
      >
        {count === 0 ? (
          <div className="text-sm text-white/60 py-8 font-medium">Bạn không còn lá bài nào!</div>
        ) : (
          <div className="flex items-end mx-auto px-4">
            {displayedHand.map((card, idx) => {
              const t = count <= 1 ? 0 : idx / (count - 1) - 0.5; // -0.5..0.5
              const angle = count > 18 ? t * 6 : t * Math.min(18, count * 1.4) * 2;
              const archY = count > 18 ? 0 : Math.abs(t) * Math.min(10, count * 1.2);
              const isNormalPlayable = isMyTurn && playableIds.has(card.id);
              const isJumpPlayable = !isMyTurn && jumpInIds.has(card.id);
              const canClick = isNormalPlayable || isJumpPlayable;

              return (
                <motion.div
                  key={card.id}
                  layout="position"
                  initial={{ y: 28, opacity: 0, scale: 0.85 }}
                  animate={{
                    y: isNormalPlayable ? archY - 12 : isJumpPlayable ? archY - 8 : archY,
                    rotate: angle,
                    opacity: 1,
                    scale: 1,
                  }}
                  transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                  style={{
                    marginLeft: idx === 0 ? 0 : overlapPx,
                    zIndex: canClick ? 30 + idx : idx,
                  }}
                  className="relative hover:!z-[99]"
                >
                  <UnoCard
                    card={card}
                    side={side}
                    size="md"
                    playable={canClick}
                    dimmed={isMyTurn && !isNormalPlayable}
                    disabled={!canClick}
                    onClick={canClick ? () => onPlayCard(card, isJumpPlayable) : undefined}
                  />
                  {isJumpPlayable && (
                    <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-cyan-400 px-1 py-0.5 text-[9px] font-display font-bold text-slate-950 shadow whitespace-nowrap">
                      JUMP!
                    </span>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
