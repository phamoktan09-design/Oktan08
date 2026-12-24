import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, ArrowDownUp, Check, Hand, Layers, X } from 'lucide-react';
import { getActiveFace, getDrawValue, isDrawStackCard } from '../engine/decks';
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

type ComboMode = 'same_number' | 'draw_stack' | null;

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
  multiPlaySameNumber: boolean;
  multiPlayDrawStack: boolean;
  vulnerableOpponents: SanitizedPlayer[];
  onPlayCard: (card: Card, isJumpIn: boolean) => void;
  onPlayMultiCards: (cards: Card[]) => void;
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
  multiPlaySameNumber,
  multiPlayDrawStack,
  vulnerableOpponents,
  onPlayCard,
  onPlayMultiCards,
  onDrawOrPass,
  onCallUno,
  onCatchUno,
  onEmote,
}) => {
  const [sorted, setSorted] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const multiEnabled = (multiPlaySameNumber || multiPlayDrawStack) && !drawnPlayableCardId;

  // Keep selectedIds valid if hand/turn changes
  useEffect(() => {
    if (!isMyTurn || !multiEnabled) {
      if (selectedIds.length > 0) setSelectedIds([]);
      return;
    }
    const validSet = new Set(hand.map((c) => c.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => validSet.has(id));
      if (next.length > 0 && !playableIds.has(next[0])) return [];
      return next.length === prev.length ? prev : next;
    });
  }, [hand, isMyTurn, multiEnabled, playableIds]);

  const cardById = useMemo(() => {
    const map = new Map<string, Card>();
    hand.forEach((c) => map.set(c.id, c));
    return map;
  }, [hand]);

  const selectedCards = useMemo(
    () => selectedIds.map((id) => cardById.get(id)).filter((c): c is Card => Boolean(c)),
    [selectedIds, cardById]
  );

  const anchorCard = selectedCards[0] ?? null;
  const anchorFace = anchorCard ? getActiveFace(anchorCard, side) : null;

  const comboMode: ComboMode = useMemo(() => {
    if (!anchorFace) return null;
    if (multiPlaySameNumber && pendingDrawAmount <= 0 && anchorFace.kind === 'number') {
      return 'same_number';
    }
    if (multiPlayDrawStack && isDrawStackCard(anchorFace)) {
      return 'draw_stack';
    }
    return null;
  }, [anchorFace, multiPlaySameNumber, multiPlayDrawStack, pendingDrawAmount]);

  const isCompatibleWithCombo = (card: Card): boolean => {
    if (!anchorFace || !comboMode) return false;
    const face = getActiveFace(card, side);
    if (comboMode === 'same_number') {
      return face.kind === 'number' && face.value === anchorFace.value;
    }
    return isDrawStackCard(face);
  };

  const compatibleCardsForAnchor = useMemo(() => {
    if (!comboMode || !anchorCard) return [];
    return hand.filter((c) => isCompatibleWithCombo(c));
  }, [hand, comboMode, anchorCard, anchorFace, side]);

  const getCompanionsForCard = (card: Card): Card[] => {
    const face = getActiveFace(card, side);
    if (multiPlaySameNumber && pendingDrawAmount <= 0 && face.kind === 'number') {
      return hand.filter((c) => {
        if (c.id === card.id) return false;
        const f = getActiveFace(c, side);
        return f.kind === 'number' && f.value === face.value;
      });
    }
    if (multiPlayDrawStack && isDrawStackCard(face)) {
      return hand.filter((c) => c.id !== card.id && isDrawStackCard(getActiveFace(c, side)));
    }
    return [];
  };

  const handleCardClick = (card: Card, isJumpPlayable: boolean) => {
    if (isJumpPlayable || !isMyTurn || !multiEnabled) {
      onPlayCard(card, isJumpPlayable);
      return;
    }

    const existingIdx = selectedIds.indexOf(card.id);
    if (existingIdx !== -1) {
      // Double-tapping a single selected card plays it immediately
      if (selectedIds.length === 1) {
        setSelectedIds([]);
        onPlayCard(card, false);
        return;
      }
      // Remove card from batch (if removing anchor, clear rest if new anchor wouldn't be playable)
      const next = selectedIds.filter((id) => id !== card.id);
      if (existingIdx === 0 && next.length > 0 && !playableIds.has(next[0])) {
        setSelectedIds([]);
      } else {
        setSelectedIds(next);
      }
      return;
    }

    if (selectedIds.length === 0) {
      const companions = getCompanionsForCard(card);
      if (companions.length === 0) {
        onPlayCard(card, false);
        return;
      }
      setSelectedIds([card.id]);
      return;
    }

    if (isCompatibleWithCombo(card)) {
      setSelectedIds((prev) => [...prev, card.id]);
      return;
    }

    // Clicked an unrelated playable card -> switch selection or play immediately
    if (playableIds.has(card.id)) {
      const companions = getCompanionsForCard(card);
      if (companions.length === 0) {
        setSelectedIds([]);
        onPlayCard(card, false);
      } else {
        setSelectedIds([card.id]);
      }
    }
  };

  const handlePlaySelected = () => {
    if (selectedCards.length === 0) return;
    const batch = selectedCards.slice();
    setSelectedIds([]);
    if (batch.length === 1) {
      onPlayCard(batch[0], false);
    } else {
      onPlayMultiCards(batch);
    }
  };

  const handleSelectAllCompatible = () => {
    if (!anchorCard || !comboMode) return;
    const rest = compatibleCardsForAnchor.filter((c) => c.id !== anchorCard.id).map((c) => c.id);
    setSelectedIds([anchorCard.id, ...rest]);
  };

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

  const comboDrawSum =
    comboMode === 'draw_stack'
      ? selectedCards.reduce((sum, c) => sum + getDrawValue(getActiveFace(c, side)), 0)
      : 0;

  return (
    <div className="relative z-20 flex w-full flex-col items-center gap-1.5 pb-2 pt-1 px-2">
      {/* Multi-card combo action bar */}
      {isMyTurn && selectedCards.length > 0 && comboMode && (
        <div
          data-testid="multi-play-bar"
          className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-amber-300/60 bg-black/85 px-3 py-1.5 text-xs shadow-[0_8px_24px_rgba(0,0,0,0.65)]"
        >
          <span className="font-semibold text-amber-200 whitespace-nowrap">
            {comboMode === 'same_number'
              ? `Đã chọn ${selectedCards.length} lá số ${anchorFace?.value}`
              : pendingDrawAmount > 0
              ? `Đã chọn ${selectedCards.length} lá + (+${comboDrawSum} → tổng +${pendingDrawAmount + comboDrawSum})`
              : `Đã chọn ${selectedCards.length} lá + (+${comboDrawSum})`}
          </span>

          {compatibleCardsForAnchor.length > selectedCards.length && (
            <button
              type="button"
              onClick={handleSelectAllCompatible}
              className="rounded-lg border border-cyan-300/50 bg-cyan-500/20 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/35 whitespace-nowrap"
            >
              Chọn tất cả ({compatibleCardsForAnchor.length})
            </button>
          )}

          <button
            type="button"
            onClick={handlePlaySelected}
            className="flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-display font-bold text-slate-950 hover:bg-amber-300 whitespace-nowrap"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Đánh {selectedCards.length} lá</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-[11px] font-semibold text-white/85 hover:bg-white/20 whitespace-nowrap"
            aria-label="Bỏ chọn"
          >
            <X className="h-3 w-3" />
            <span>Bỏ chọn</span>
          </button>
        </div>
      )}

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
              const selectedOrder = selectedIds.indexOf(card.id);
              const isSelected = selectedOrder !== -1;
              const isComboCompanion =
                isMyTurn && selectedIds.length > 0 && !isSelected && isCompatibleWithCombo(card);
              const isNormalPlayable = isMyTurn && (playableIds.has(card.id) || isComboCompanion);
              const isJumpPlayable = !isMyTurn && jumpInIds.has(card.id);
              const canClick = isNormalPlayable || isJumpPlayable || isSelected;

              return (
                <motion.div
                  key={card.id}
                  layout="position"
                  initial={{ y: 28, opacity: 0, scale: 0.85 }}
                  animate={{
                    y: isSelected
                      ? archY - 26
                      : isNormalPlayable
                      ? archY - 12
                      : isJumpPlayable
                      ? archY - 8
                      : archY,
                    rotate: isSelected ? angle * 0.4 : angle,
                    opacity: 1,
                    scale: isSelected ? 1.06 : 1,
                  }}
                  transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                  style={{
                    marginLeft: idx === 0 ? 0 : overlapPx,
                    zIndex: isSelected ? 70 + selectedOrder : canClick ? 30 + idx : idx,
                  }}
                  className="relative hover:!z-[99]"
                >
                  <UnoCard
                    card={card}
                    side={side}
                    size="md"
                    playable={canClick}
                    dimmed={isMyTurn && !isNormalPlayable && !isSelected}
                    disabled={!canClick}
                    onClick={canClick ? () => handleCardClick(card, isJumpPlayable) : undefined}
                  />
                  {isSelected && (
                    <span className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 flex h-5 min-w-5 items-center justify-center rounded-full border border-slate-950 bg-amber-400 px-1 text-[10px] font-display font-bold text-slate-950 shadow-lg">
                      #{selectedOrder + 1}
                    </span>
                  )}
                  {!isSelected && isComboCompanion && (
                    <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-cyan-400 px-1 py-0.5 text-[9px] font-display font-bold text-slate-950 shadow whitespace-nowrap">
                      +GHÉP
                    </span>
                  )}
                  {!isSelected && !isComboCompanion && isJumpPlayable && (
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
