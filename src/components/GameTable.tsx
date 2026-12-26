import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BookOpen,
  Download,
  FlaskConical,
  Home,
  Link2,
  RotateCcw,
  RotateCw,
  Vibrate,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { getActiveFace } from '../engine/decks';
import { canJumpInCard, canPlayCard, getPlayableCards } from '../engine/gameEngine';
import {
  Card,
  COLOR_HEX,
  COLOR_LABELS_VI,
  PRESET_META,
  SanitizedGameView,
  SanitizedPlayer,
} from '../engine/types';
import { PlayerHand } from './PlayerHand';
import { CharacterExpression, SeatedCharacter } from './SeatedCharacter';
import { UnoCard } from './UnoCard';

interface GameTableProps {
  view: SanitizedGameView;
  pingMs: number | null;
  connectionStatus: 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';
  muted: boolean;
  shakeEnabled: boolean;
  fastMode: boolean;
  shakeClass: string;
  playerExpressions: Record<string, CharacterExpression>;
  speechBubbles: Record<string, string>;
  shakingPlayerIds: Set<string>;
  onToggleMute: () => void;
  onToggleShake: () => void;
  onToggleFastMode: () => void;
  onOpenRules: () => void;
  onOpenTests: () => void;
  onOpenExportZip: () => void;
  onLeaveRoom: () => void;
  onPlayCard: (card: Card, isJumpIn: boolean) => void;
  onPlayMultiCards: (cards: Card[]) => void;
  onDrawOrPass: () => void;
  onCallUno: () => void;
  onCatchUno: (targetId: string) => void;
  onEmote: (emoji: string) => void;
}

export const GameTable: React.FC<GameTableProps> = ({
  view,
  pingMs,
  connectionStatus,
  muted,
  shakeEnabled,
  fastMode,
  shakeClass,
  playerExpressions,
  speechBubbles,
  shakingPlayerIds,
  onToggleMute,
  onToggleShake,
  onToggleFastMode,
  onOpenRules,
  onOpenTests,
  onOpenExportZip,
  onLeaveRoom,
  onPlayCard,
  onPlayMultiCards,
  onDrawOrPass,
  onCallUno,
  onCatchUno,
  onEmote,
}) => {
  const isDark = view.side === 'dark';
  const myIndex = view.players.findIndex((p) => p.id === view.myId);
  const myPlayer = myIndex >= 0 ? view.players[myIndex] : undefined;
  const currentPlayer = view.players[view.currentPlayerIndex];
  const isMyTurn = Boolean(currentPlayer && currentPlayer.id === view.myId && !view.pendingAction);

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 680 : false
  );
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 680);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Order opponents around the semi-circular arc clockwise starting after me
  const opponents = useMemo(() => {
    const out: SanitizedPlayer[] = [];
    const n = view.players.length;
    const start = myIndex >= 0 ? myIndex : 0;
    for (let i = 1; i < n; i++) {
      out.push(view.players[(start + i) % n]);
    }
    return out;
  }, [view.players, myIndex]);

  // Turn timer display
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  useEffect(() => {
    if (view.phase !== 'playing' || view.rules.turnTimerSec <= 0) {
      setRemainingSec(null);
      return;
    }
    const tick = () => {
      const elapsed = Math.floor((Date.now() - view.turnStartedAt) / 1000);
      setRemainingSec(Math.max(0, view.rules.turnTimerSec - elapsed));
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [view.phase, view.rules.turnTimerSec, view.turnStartedAt, view.turnNumber]);

  // Compute playable & jump-in card IDs from sanitized view
  const { playableIds, jumpInIds } = useMemo(() => {
    const pIds = new Set<string>();
    const jIds = new Set<string>();
    if (view.phase !== 'playing' || !myPlayer || myPlayer.isEliminated || view.pendingAction) {
      return { playableIds: pIds, jumpInIds: jIds };
    }
    const pseudoState = {
      phase: view.phase,
      roomCode: view.roomCode,
      rules: view.rules,
      side: view.side,
      players: view.players.map((p) => ({
        ...p,
        hand: p.id === view.myId ? view.myHand : [],
      })),
      drawPile: [],
      discardPile: view.topDiscard ? [view.topDiscard] : [],
      currentPlayerIndex: view.currentPlayerIndex,
      direction: view.direction,
      activeColor: view.activeColor,
      pendingDraw: view.pendingDraw,
      pendingAction: view.pendingAction,
      drawnTogether: view.drawnTogether,
      drawnPlayableCardId: view.drawnPlayableCardId,
      lastPlayedCard: view.lastPlayedCard,
      lastPlayedBy: view.lastPlayedBy,
      roundNumber: view.roundNumber,
      turnNumber: view.turnNumber,
      turnStartedAt: view.turnStartedAt,
      deckTotalCount: 0,
      roundResult: view.roundResult,
      winnerHistory: [],
      actionLog: view.actionLog,
    };
    if (isMyTurn) {
      getPlayableCards(pseudoState, view.myId).forEach((c) => pIds.add(c.id));
    } else if (view.rules.jumpIn) {
      for (const c of view.myHand) {
        if (canJumpInCard(pseudoState, view.myId, c) && canPlayCard(pseudoState, view.myId, c)) {
          jIds.add(c.id);
        }
      }
    }
    return { playableIds: pIds, jumpInIds: jIds };
  }, [view, myPlayer, isMyTurn]);

  const vulnerableOpponents = useMemo(
    () =>
      view.rules.unoRule === 'manual'
        ? view.players.filter((p) => p.id !== view.myId && !p.isEliminated && p.unoVulnerable && p.cardCount === 1 && !p.calledUno)
        : [],
    [view.players, view.myId, view.rules.unoRule]
  );

  const discardRotation = useMemo(() => {
    if (!view.topDiscard) return 0;
    let hash = 0;
    for (let i = 0; i < view.topDiscard.id.length; i++) {
      hash = (hash * 31 + view.topDiscard.id.charCodeAt(i)) | 0;
    }
    return (Math.abs(hash) % 15) - 7;
  }, [view.topDiscard]);

  const activeHex = COLOR_HEX[view.activeColor];
  const stackAmount = view.pendingDraw?.amount ?? 0;
  const winnerId = view.roundResult?.winnerId ?? null;

  const getExpression = (p: SanitizedPlayer): CharacterExpression => {
    if (p.isEliminated) return 'dizzy';
    if (playerExpressions[p.id]) return playerExpressions[p.id];
    if (winnerId === p.id) return 'confident';
    if (p.unoVulnerable && p.cardCount === 1 && !p.calledUno) return 'panicked';
    if (currentPlayer?.id === p.id && stackAmount >= 4) return 'panicked';
    if (p.cardCount <= 2) return 'confident';
    if (currentPlayer?.id === p.id) return 'thinking';
    return 'normal';
  };

  // Compute semi-circular seating coordinates around the opposite side of the oval table
  const getSeatPosition = (idx: number, total: number): React.CSSProperties => {
    if (total === 1) {
      return { left: '50%', top: isMobile ? '10px' : '12px', transform: 'translateX(-50%)' };
    }
    const t = idx / (total - 1); // 0..1 left-to-right
    // Slight arc: center sits highest, outer seats gently dip toward table sides
    const xMin = isMobile ? (total <= 3 ? 18 : 11) : total <= 3 ? 22 : 10;
    const xMax = 100 - xMin;
    const xPct = xMin + t * (xMax - xMin);
    const arch = Math.pow((t - 0.5) * 2, 2); // 0 at center, 1 at ends
    const yTopPx = isMobile ? 2 + arch * 18 : 4 + arch * (total >= 5 ? 58 : 34);
    return {
      left: `${xPct}%`,
      top: `${yTopPx}px`,
      transform: 'translateX(-50%)',
    };
  };

  const compactSeats = isMobile || opponents.length >= 6;

  return (
    <div
      className={`relative flex h-dvh w-full flex-col justify-between overflow-hidden ${
        isDark ? 'arena-felt-dark' : 'arena-felt-light'
      } ${shakeClass}`}
    >
      {/* Active Color Ambient Spotlight */}
      <div
        className="pointer-events-none fixed inset-0 transition-all duration-500"
        style={{
          background: `radial-gradient(circle 480px at 50% 48%, ${activeHex}28 0%, transparent 72%)`,
        }}
      />

      {/* TOP UTILITY BAR */}
      <header className="relative z-30 flex items-center justify-between gap-2 px-3 pt-2 sm:px-4">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-black/45 px-2.5 text-xs font-semibold text-white/90 hover:bg-black/65 transition-colors"
            aria-label="Thoát phòng"
            title="Thoát phòng"
            data-testid="table-exit-btn"
          >
            <Home className="h-4 w-4" />
            <span className="hidden sm:inline">Thoát</span>
          </button>
          <div className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
            <span className="font-display font-bold text-white truncate">
              {PRESET_META[view.rules.preset].name}
            </span>
            <span className="text-white/40 hidden sm:inline" aria-hidden="true">·</span>
            <span className="text-white/75 whitespace-nowrap tabular-nums hidden sm:inline">Ván {view.roundNumber}</span>
            {view.rules.preset === 'flip' && (
              <>
                <span className="text-white/40" aria-hidden="true">·</span>
                <span className={`font-semibold whitespace-nowrap ${isDark ? 'text-cyan-300' : 'text-amber-300'}`}>
                  {isDark ? 'Dark' : 'Light'}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap tabular-nums mr-1">
            {connectionStatus === 'connected' ? (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-200">
                  Online · {pingMs !== null ? `${pingMs} ms` : 'Host'}
                </span>
              </>
            ) : connectionStatus === 'reconnecting' || connectionStatus === 'connecting' ? (
              <>
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />
                <Wifi className="h-3.5 w-3.5 text-amber-300" />
                <span className="text-amber-200">Đang kết nối lại...</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-white/50" />
                <span className="text-white/65">Offline</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleFastMode}
            className={`flex h-9 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition-colors ${
              fastMode
                ? 'border-amber-300/70 bg-amber-400/20 text-amber-200'
                : 'border-white/15 bg-black/40 text-white/60 hover:bg-black/60'
            }`}
            aria-label={fastMode ? 'Đang bật xem nhanh' : 'Bật chế độ xem nhanh'}
            title="Xem nhanh animation (phù hợp bàn 6–10 người)"
          >
            <Zap className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Xem nhanh</span>
          </button>

          <button
            type="button"
            onClick={onOpenExportZip}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/40 text-amber-300 hover:bg-black/65"
            aria-label="Tải mã nguồn .ZIP"
            title="Tải .ZIP dự án"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/40 text-white/90 hover:bg-black/65"
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleShake}
            className={`hidden sm:flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/40 hover:bg-black/65 ${
              shakeEnabled ? 'text-amber-300' : 'text-white/40'
            }`}
            aria-label={shakeEnabled ? 'Tắt rung màn hình' : 'Bật rung màn hình'}
            title="Rung màn hình"
          >
            <Vibrate className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/40 text-white/90 hover:bg-black/65"
            aria-label="Luật chơi"
            title="Luật chơi"
          >
            <BookOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenTests}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/40 text-white/90 hover:bg-black/65"
            aria-label="Chạy bộ kiểm thử tự động"
            title="Kiểm thử tự động"
          >
            <FlaskConical className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* MIDDLE ARENA: Semi-3D Seated Opponents Arc + Oval Tabletop */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-start px-2 pt-1 min-h-0">
        {/* Seated Opponents positioned along upper arc */}
        <div
          className={`relative w-full max-w-[1260px] shrink-0 ${
            isMobile
              ? opponents.length >= 6
                ? view.rules.preset === 'flip'
                  ? 'h-[146px] overflow-x-auto flex items-start gap-2 px-2'
                  : 'h-[126px] overflow-x-auto flex items-start gap-1.5 px-2'
                : view.rules.preset === 'flip'
                ? 'h-[154px]'
                : 'h-[138px]'
              : opponents.length >= 5
              ? view.rules.preset === 'flip'
                ? 'h-[232px]'
                : 'h-[205px]'
              : view.rules.preset === 'flip'
              ? 'h-[202px]'
              : 'h-[175px]'
          }`}
          data-testid="opponents-arc"
        >
          {opponents.map((opp, idx) => {
            const isActive = currentPlayer?.id === opp.id && view.phase === 'playing';
            const seatEl = (
              <SeatedCharacter
                player={opp}
                side={view.side}
                isFlip={view.rules.preset === 'flip'}
                isActive={isActive}
                expression={getExpression(opp)}
                speechBubble={speechBubbles[opp.id] ?? null}
                compact={compactSeats}
                isWinner={winnerId === opp.id}
                isShaking={shakingPlayerIds.has(opp.id)}
              />
            );

            // On mobile with 6–9 players, lay them cleanly side-by-side scrollable so none clip
            if (isMobile && opponents.length >= 6) {
              return (
                <div key={opp.id} className="shrink-0">
                  {seatEl}
                </div>
              );
            }

            return (
              <div
                key={opp.id}
                className="absolute transition-all duration-300"
                style={getSeatPosition(idx, opponents.length)}
              >
                {seatEl}
              </div>
            );
          })}
        </div>

        {/* Semi-3D Perspective Oval Tabletop */}
        <div className="relative flex flex-1 w-full max-w-[960px] items-center justify-center -mt-3 sm:-mt-5 min-h-[190px]">
          {/* Outer wooden/neon oval table rim */}
          <div
            className="pointer-events-none absolute inset-x-4 sm:inset-x-8 top-1/2 -translate-y-1/2 rounded-[50%]"
            style={{
              height: isMobile ? 210 : 285,
              background: isDark
                ? 'radial-gradient(ellipse at center, rgba(66,22,128,0.88) 0%, rgba(22,8,52,0.94) 68%, rgba(8,2,22,0.98) 100%)'
                : 'radial-gradient(ellipse at center, rgba(22,138,114,0.85) 0%, rgba(8,70,58,0.94) 68%, rgba(3,34,29,0.98) 100%)',
              border: isDark ? '5px solid #00E5FF' : '7px solid #5D4037',
              boxShadow: isDark
                ? '0 0 0 2px #FF2E93, 0 0 38px rgba(0,229,255,0.4), inset 0 0 40px rgba(0,0,0,0.65), 0 20px 44px rgba(0,0,0,0.72)'
                : '0 0 0 2px #D7A86E, inset 0 0 42px rgba(0,0,0,0.52), 0 22px 46px rgba(0,0,0,0.72)',
            }}
          />

          {/* Table Center Content */}
          <div className="relative z-10 flex flex-col items-center justify-center">
            {/* Drawn Together link pill */}
            {view.drawnTogether && (
              <div className="mb-1.5 flex items-center gap-1.5 rounded-full border border-cyan-400/55 bg-cyan-950/80 px-3 py-0.5 text-[10px] sm:text-[11px] font-semibold text-cyan-200 shadow-[0_0_16px_rgba(0,229,255,0.35)]">
                <Link2 className="h-3 w-3" />
                <span>
                  {view.players.find((p) => p.id === view.drawnTogether?.playerA)?.name} ⚡{' '}
                  {view.players.find((p) => p.id === view.drawnTogether?.playerB)?.name}
                </span>
              </div>
            )}

            {/* Stack Danger Callout */}
            <AnimatePresence>
              {stackAmount > 0 && (
                <motion.div
                  key="stack-badge"
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.7, opacity: 0 }}
                  className="mb-1.5 rounded-xl border-2 border-amber-300 bg-gradient-to-r from-[#8E0000] via-[#E53935] to-[#FF6D00] px-4 py-1 font-display text-base sm:text-xl font-bold text-white shadow-[0_0_28px_rgba(255,40,40,0.85)] animate-pulse tabular-nums"
                >
                  STACK: +{stackAmount}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Direction Ring + Draw & Discard Piles */}
            <div className="relative flex h-[160px] w-[250px] sm:h-[200px] sm:w-[340px] items-center justify-center">
              <svg
                viewBox="0 0 320 320"
                className={`pointer-events-none absolute h-[195px] w-[195px] sm:h-[248px] sm:w-[248px] opacity-85 ${
                  view.direction === 1 ? 'ring-cw' : 'ring-ccw'
                }`}
                aria-hidden="true"
              >
                <circle
                  cx="160"
                  cy="160"
                  r="140"
                  fill="none"
                  stroke={activeHex}
                  strokeWidth="4.5"
                  strokeDasharray="18 22"
                  strokeOpacity="0.68"
                />
                {[0, 120, 240].map((deg) => (
                  <g key={deg} transform={`rotate(${deg} 160 160)`}>
                    <polygon
                      points={view.direction === 1 ? '160,10 174,24 150,26' : '160,10 146,24 170,26'}
                      fill={activeHex}
                    />
                  </g>
                ))}
              </svg>

              <div className="relative z-10 flex items-center gap-5 sm:gap-9">
                {/* Draw Pile 3D stack */}
                <button
                  type="button"
                  data-pile="draw"
                  onClick={onDrawOrPass}
                  disabled={!isMyTurn}
                  aria-label={
                    view.rules.infiniteDrawPile
                      ? 'Rút bài (Vô hạn lá)'
                      : `Rút bài (${view.drawPileCount} lá còn lại)`
                  }
                  className={`group relative transition-transform ${
                    isMyTurn && playableIds.size === 0 ? 'scale-105 animate-pulse' : 'hover:scale-105 active:scale-95'
                  } ${!isMyTurn ? 'cursor-default opacity-95' : ''}`}
                >
                  {view.rules.preset === 'flip' && view.drawPileTopBackFace ? (
                    (() => {
                      const backSide = view.side === 'light' ? 'dark' : 'light';
                      return (
                        <>
                          <div className="absolute -bottom-1.5 -right-1.5 opacity-85">
                            <UnoCard faceDown side={backSide} size={isMobile ? 'md' : 'lg'} />
                          </div>
                          <div className="absolute -bottom-0.5 -right-0.5 opacity-95">
                            <UnoCard faceDown side={backSide} size={isMobile ? 'md' : 'lg'} />
                          </div>
                          <motion.div
                            key={`draw-flip-${backSide}-${view.drawPileCount}`}
                            initial={{ rotateY: 90, opacity: 0.7 }}
                            animate={{ rotateY: 0, opacity: 1 }}
                            transition={{ duration: 0.34, ease: 'easeOut' }}
                            className="relative"
                          >
                            <UnoCard
                              face={view.drawPileTopBackFace}
                              side={backSide}
                              size={isMobile ? 'md' : 'lg'}
                            />
                            <span
                              className={`pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border px-1.5 py-0.5 font-display text-[9px] font-bold shadow ${
                                backSide === 'dark'
                                  ? 'border-cyan-300/80 bg-[#120521] text-cyan-200'
                                  : 'border-amber-200/90 bg-white text-slate-900'
                              }`}
                            >
                              {backSide === 'dark' ? 'Mặt tối' : 'Mặt sáng'}
                            </span>
                            <span
                              className={`absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-black/85 px-2 py-0.5 font-bold tabular-nums shadow ${
                                view.rules.infiniteDrawPile
                                  ? 'text-xs sm:text-sm text-cyan-300'
                                  : 'text-[10px] sm:text-[11px] text-white'
                              }`}
                            >
                              {view.rules.infiniteDrawPile ? '∞' : view.drawPileCount}
                            </span>
                          </motion.div>
                        </>
                      );
                    })()
                  ) : (
                    <>
                      <div className="absolute -bottom-1.5 -right-1.5 opacity-80">
                        <UnoCard faceDown side={view.side} size={isMobile ? 'md' : 'lg'} />
                      </div>
                      <div className="absolute -bottom-0.5 -right-0.5 opacity-90">
                        <UnoCard faceDown side={view.side} size={isMobile ? 'md' : 'lg'} />
                      </div>
                      <div className="relative">
                        <UnoCard faceDown side={view.side} size={isMobile ? 'md' : 'lg'} />
                        <span
                          className={`absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-black/80 px-2 py-0.5 font-bold tabular-nums shadow ${
                            view.rules.infiniteDrawPile
                              ? 'text-xs sm:text-sm text-cyan-300'
                              : 'text-[10px] sm:text-[11px] text-white'
                          }`}
                        >
                          {view.rules.infiniteDrawPile ? '∞' : view.drawPileCount}
                        </span>
                      </div>
                    </>
                  )}
                </button>

                {/* Discard Pile */}
                <div className="relative" data-pile="discard">
                  {view.topDiscard && (
                    <motion.div
                      key={`${view.topDiscard.id}-${view.side}`}
                      initial={{ scale: 0.72, y: -22, rotateY: view.rules.preset === 'flip' ? 90 : 0, opacity: 0.65 }}
                      animate={{ scale: 1, y: 0, rotateY: 0, opacity: 1, rotate: discardRotation }}
                      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                    >
                      <UnoCard card={view.topDiscard} side={view.side} size={isMobile ? 'md' : 'lg'} />
                    </motion.div>
                  )}
                  {view.rules.preset === 'flip' && (
                    <span
                      className={`pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border px-1.5 py-0.5 font-display text-[9px] font-bold shadow ${
                        isDark
                          ? 'border-cyan-300/80 bg-[#120521] text-cyan-200'
                          : 'border-amber-200/90 bg-white text-slate-900'
                      }`}
                    >
                      {isDark ? 'Mặt tối' : 'Mặt sáng'}
                    </span>
                  )}
                  {view.topDiscard && getActiveFace(view.topDiscard, view.side).color === 'wild' && (
                    <div className="pointer-events-none absolute -bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full border border-white/60 bg-black/85 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-lg whitespace-nowrap">
                      <span className="h-2.5 w-2.5 rounded-full border border-white" style={{ backgroundColor: activeHex }} />
                      <span>{COLOR_LABELS_VI[view.activeColor]}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Turn Status Strip */}
            <div className="mt-2 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 py-1 text-[11px] sm:text-xs font-medium shadow-md">
              <span className="h-2.5 w-2.5 rounded-full border border-white/80 shrink-0" style={{ backgroundColor: activeHex }} />
              <span className="text-white/85 whitespace-nowrap">{COLOR_LABELS_VI[view.activeColor]}</span>
              <span className="text-white/35" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-0.5 text-white/85 whitespace-nowrap">
                {view.direction === 1 ? <RotateCw className="h-3 w-3" /> : <RotateCcw className="h-3 w-3" />}
                <span>{view.direction === 1 ? 'Thuận' : 'Ngược'}</span>
              </span>
              <span className="text-white/35" aria-hidden="true">·</span>
              <span className={`font-bold truncate max-w-[130px] ${isMyTurn ? 'text-amber-300' : 'text-white'}`}>
                {isMyTurn ? 'Lượt của bạn!' : currentPlayer?.name ?? '...'}
              </span>
              {remainingSec !== null && view.phase === 'playing' && (
                <>
                  <span className="text-white/35" aria-hidden="true">·</span>
                  <span className={`font-display font-bold tabular-nums ${remainingSec <= 5 ? 'text-red-400 animate-pulse' : 'text-white/90'}`}>
                    {remainingSec}s
                  </span>
                </>
              )}
            </div>

            {view.actionLog.length > 0 && (
              <div className="mt-1 max-w-[85vw] truncate text-center text-[10px] sm:text-[11px] text-white/70">
                {view.actionLog[view.actionLog.length - 1]}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* BOTTOM TIER: Local Player Hand Dock */}
      <footer
        data-player-id={view.myId}
        className="relative z-20 w-full bg-gradient-to-t from-black/75 via-black/35 to-transparent"
      >
        <PlayerHand
          hand={view.myHand}
          side={view.side}
          isMyTurn={isMyTurn}
          playableIds={playableIds}
          jumpInIds={jumpInIds}
          drawnPlayableCardId={view.drawnPlayableCardId}
          pendingDrawAmount={stackAmount}
          myPlayer={myPlayer}
          unoRule={view.rules.unoRule}
          multiPlaySameNumber={view.rules.multiPlaySameNumber}
          multiPlayDrawStack={view.rules.multiPlayDrawStack}
          vulnerableOpponents={vulnerableOpponents}
          onPlayCard={onPlayCard}
          onPlayMultiCards={onPlayMultiCards}
          onDrawOrPass={onDrawOrPass}
          onCallUno={onCallUno}
          onCatchUno={onCatchUno}
          onEmote={onEmote}
        />
      </footer>
    </div>
  );
};
