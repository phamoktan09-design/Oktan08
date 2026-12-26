import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { CheckCircle2 } from 'lucide-react';
import { soundFX } from './audio/soundFX';
import { ChallengeShowdown, ChallengeShowdownData } from './components/ChallengeShowdown';
import { CinematicBanner, CinematicFX, RouletteOverlayData } from './components/CinematicFX';
import { ExportZipModal } from './components/ExportZipModal';
import { GameTable } from './components/GameTable';
import { LobbyScreen, RoomNoticeItem } from './components/LobbyScreen';
import {
  ChallengeModal,
  ColorPickerModal,
  HostLeftModal,
  LeaveConfirmModal,
  PointTakenModal,
  RulesModal,
  TargetPickerModal,
  VictoryModal,
} from './components/Modals';
import { CharacterExpression } from './components/SeatedCharacter';
import {
  FloatingBadgeAnim,
  FlyingCardAnim,
  getCenterPilePos,
  getPlayerSeatCenter,
  NeonBeamAnim,
  TableAnimations,
} from './components/TableAnimations';
import { TestRunnerModal } from './components/TestRunnerModal';
import { chooseBotAction } from './engine/botAI';
import { getPresetRules } from './engine/decks';
import { applyAction, createLobbyState, getSideColors, sanitizeStateForPlayer, startNewRound } from './engine/gameEngine';
import { runAllSelfTests, SuiteSummary } from './engine/selfTests';
import {
  ActiveColor,
  BOT_NAMES,
  Card,
  COLOR_HEX,
  COLOR_LABELS_VI,
  GameAction,
  GameEvent,
  GameState,
  PRESET_META,
  PresetId,
  RulesConfig,
  SanitizedGameView,
} from './engine/types';
import {
  ConnectionStatus,
  DirectoryRoomEntry,
  generateRoomCode,
  LeaveReason,
  MQTT_BROKERS,
  MqttDirectoryWatcher,
  MqttRoomManager,
  SharedRoomEvent,
} from './net/mqttManager';

function getStoredPlayerId(): string {
  // Use sessionStorage so opening 2 tabs in the same browser gives each tab a UNIQUE playerId!
  try {
    const existing = sessionStorage.getItem('uno_arena_pid');
    if (existing) return existing;
    const created = `u_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem('uno_arena_pid', created);
    return created;
  } catch {
    return `u_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export default function App() {
  const myIdRef = useRef<string>(getStoredPlayerId());
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('uno_arena_name') || 'Bạn';
    } catch {
      return 'Bạn';
    }
  });
  const [avatarId, setAvatarId] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('uno_arena_avatar') || '0') % 10;
    } catch {
      return 0;
    }
  });

  const [rules, setRules] = useState<RulesConfig>(() => getPresetRules('classic'));
  const [muted, setMuted] = useState<boolean>(false);
  const [shakeEnabled, setShakeEnabled] = useState<boolean>(true);
  const [fastMode, setFastMode] = useState<boolean>(false);
  const [shakeClass, setShakeClass] = useState<string>('');

  // Network & Room state (MQTT over WebSockets)
  const mqttRef = useRef<MqttRoomManager | null>(null);
  const directoryRef = useRef<MqttDirectoryWatcher | null>(null);
  const [role, setRole] = useState<'offline' | 'host' | 'client'>('offline');
  const [roomCode, setRoomCode] = useState<string>('');
  const [roomName, setRoomName] = useState<string>('');
  const [isPublic, setIsPublic] = useState<boolean>(true);
  const [brokerIdx, setBrokerIdx] = useState<number>(0);
  const [joinCodeInput, setJoinCodeInput] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return (new URLSearchParams(window.location.search).get('room') || '').toUpperCase().slice(0, 4);
  });
  const urlBrokerIdxRef = useRef<number | null>(
    typeof window !== 'undefined'
      ? (() => {
          const bRaw = new URLSearchParams(window.location.search).get('b');
          if (bRaw === null || bRaw === '') return null;
          const bNum = Number(bRaw);
          return Number.isInteger(bNum) && bNum >= 0 && bNum < MQTT_BROKERS.length ? bNum : null;
        })()
      : null
  );
  const [openRooms, setOpenRooms] = useState<DirectoryRoomEntry[]>([]);
  const [roomNotices, setRoomNotices] = useState<RoomNoticeItem[]>([]);
  const roomNoticeSeqRef = useRef<number>(0);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('idle');
  const [connectionDetail, setConnectionDetail] = useState<string>('');
  const [pingMs, setPingMs] = useState<number | null>(null);

  // Authoritative host state ref + rendered sanitized view
  const hostStateRef = useRef<GameState | null>(null);
  const [view, setView] = useState<SanitizedGameView | null>(null);
  const [inRoom, setInRoom] = useState<boolean>(false);

  // Modals & VFX
  const [showRules, setShowRules] = useState<boolean>(false);
  const [showTests, setShowTests] = useState<boolean>(false);
  const [showExportZip, setShowExportZip] = useState<boolean>(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState<boolean>(false);
  const [hostClosedInfo, setHostClosedInfo] = useState<{ hostName: string; reason: 'manual' | 'disconnect' } | null>(null);
  const [exportToast, setExportToast] = useState<string | null>(null);
  const [testSummary, setTestSummary] = useState<SuiteSummary | null>(null);
  const [testsRunning, setTestsRunning] = useState<boolean>(false);

  const [banner, setBanner] = useState<CinematicBanner | null>(null);
  const [roulette, setRoulette] = useState<RouletteOverlayData | null>(null);
  const [showdown, setShowdown] = useState<ChallengeShowdownData | null>(null);
  const [flyingCards, setFlyingCards] = useState<FlyingCardAnim[]>([]);
  const [beams, setBeams] = useState<NeonBeamAnim[]>([]);
  const [floatingBadges, setFloatingBadges] = useState<FloatingBadgeAnim[]>([]);
  const [playerExpressions, setPlayerExpressions] = useState<Record<string, CharacterExpression>>({});
  const [speechBubbles, setSpeechBubbles] = useState<Record<string, string>>({});
  const [shakingPlayerIds, setShakingPlayerIds] = useState<Set<string>>(() => new Set());

  const [mythicFlash, setMythicFlash] = useState<boolean>(false);
  const [noUFlash, setNoUFlash] = useState<boolean>(false);
  const [flipFlash, setFlipFlash] = useState<boolean>(false);
  const eventSeqRef = useRef(0);
  const shakeTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const exportToastTimerRef = useRef<number | null>(null);
  const pendingChallengeDrawsRef = useRef<Array<{ ev: Extract<GameEvent, { type: 'CARDS_DRAWN' }>; side: 'light' | 'dark' }>>([]);
  const exprTimersRef = useRef<Map<string, number>>(new Map());
  const bubbleTimersRef = useRef<Map<string, number>>(new Map());
  const seatShakeTimersRef = useRef<Map<string, number>>(new Map());

  // Refs for latest preferences inside callbacks
  const shakeEnabledRef = useRef(shakeEnabled);
  shakeEnabledRef.current = shakeEnabled;
  const fastModeRef = useRef(fastMode);
  const showdownOpenRef = useRef(false);
  showdownOpenRef.current = Boolean(showdown);
  const rouletteOpenRef = useRef(false);
  rouletteOpenRef.current = Boolean(roulette);
  fastModeRef.current = fastMode;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const avatarIdRef = useRef(avatarId);
  avatarIdRef.current = avatarId;
  const viewRef = useRef(view);
  viewRef.current = view;
  const roomNameRef = useRef(roomName);
  roomNameRef.current = roomName;
  const isPublicRef = useRef(isPublic);
  isPublicRef.current = isPublic;
  const roleRef = useRef(role);
  roleRef.current = role;

  // Save profile prefs
  useEffect(() => {
    try {
      localStorage.setItem('uno_arena_name', playerName);
      localStorage.setItem('uno_arena_avatar', String(avatarId));
    } catch {
      // ignore
    }
  }, [playerName, avatarId]);

  useEffect(() => {
    soundFX.setMuted(muted);
  }, [muted]);

  // Sync document.body.dataset.state
  useEffect(() => {
    if (!view || view.phase === 'lobby') {
      document.body.dataset.state = 'title';
    } else if (view.phase === 'playing') {
      document.body.dataset.state = 'playing';
    } else {
      document.body.dataset.state = 'gameover';
    }
  }, [view]);

  // Keep Web Audio unlocked across mobile app switching, screen locks, and tab focus changes
  useEffect(() => {
    const unlock = () => soundFX.unlock();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        soundFX.unlock();
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    window.addEventListener('pageshow', unlock);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('pageshow', unlock);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const triggerShake = useCallback((level: 'light' | 'heavy' | 'mythic') => {
    if (!shakeEnabledRef.current) return;
    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    setShakeClass('');
    window.requestAnimationFrame(() => {
      setShakeClass(level === 'mythic' ? 'shake-mythic' : level === 'heavy' ? 'shake-heavy' : 'shake-light');
      shakeTimerRef.current = window.setTimeout(() => setShakeClass(''), level === 'mythic' ? 760 : 500);
    });
  }, []);

  const showBanner = useCallback((data: Omit<CinematicBanner, 'id'>, durationMs = 1500) => {
    const id = ++eventSeqRef.current;
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    setBanner({ ...data, id });
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner((prev) => (prev?.id === id ? null : prev));
    }, durationMs);
  }, []);

  const showExportToast = useCallback((msg: string) => {
    if (exportToastTimerRef.current) window.clearTimeout(exportToastTimerRef.current);
    setExportToast(msg);
    exportToastTimerRef.current = window.setTimeout(() => setExportToast(null), 3200);
  }, []);

  const addRoomNotice = useCallback((text: string, tone: RoomNoticeItem['tone'] = 'info') => {
    const id = ++roomNoticeSeqRef.current;
    setRoomNotices((prev) => [...prev.slice(-14), { id, text, tone }]);
  }, []);

  const spawnFlyingCard = useCallback((opts: Omit<FlyingCardAnim, 'id'>) => {
    const id = ++eventSeqRef.current;
    const durationMs = fastModeRef.current ? Math.max(180, Math.round(opts.durationMs * 0.58)) : opts.durationMs;
    const delayMs = fastModeRef.current ? Math.round((opts.delayMs ?? 0) * 0.45) : opts.delayMs ?? 0;
    const anim: FlyingCardAnim = { ...opts, id, durationMs, delayMs };
    setFlyingCards((prev) => [...prev.slice(-24), anim]);
    window.setTimeout(() => {
      setFlyingCards((prev) => prev.filter((item) => item.id !== id));
    }, durationMs + delayMs + 140);
  }, []);

  const spawnFloatingBadge = useCallback((opts: Omit<FloatingBadgeAnim, 'id'>) => {
    const id = ++eventSeqRef.current;
    const anim: FloatingBadgeAnim = { ...opts, id };
    setFloatingBadges((prev) => [...prev.slice(-8), anim]);
    window.setTimeout(() => {
      setFloatingBadges((prev) => prev.filter((item) => item.id !== id));
    }, 1350);
  }, []);

  const spawnBeam = useCallback((opts: Omit<NeonBeamAnim, 'id'>, durationMs = 950) => {
    const id = ++eventSeqRef.current;
    const anim: NeonBeamAnim = { ...opts, id };
    setBeams((prev) => [...prev.slice(-10), anim]);
    window.setTimeout(() => {
      setBeams((prev) => prev.filter((item) => item.id !== id));
    }, durationMs);
  }, []);

  const flashExpression = useCallback((playerId: string, expr: CharacterExpression, ms = 1700) => {
    const existing = exprTimersRef.current.get(playerId);
    if (existing) window.clearTimeout(existing);
    setPlayerExpressions((prev) => ({ ...prev, [playerId]: expr }));
    const timer = window.setTimeout(() => {
      setPlayerExpressions((prev) => {
        if (!(playerId in prev)) return prev;
        const next = { ...prev };
        delete next[playerId];
        return next;
      });
      exprTimersRef.current.delete(playerId);
    }, fastModeRef.current ? Math.round(ms * 0.65) : ms);
    exprTimersRef.current.set(playerId, timer);
  }, []);

  const flashBubble = useCallback((playerId: string, text: string, ms = 1500) => {
    const existing = bubbleTimersRef.current.get(playerId);
    if (existing) window.clearTimeout(existing);
    setSpeechBubbles((prev) => ({ ...prev, [playerId]: text }));
    const timer = window.setTimeout(() => {
      setSpeechBubbles((prev) => {
        if (!(playerId in prev)) return prev;
        const next = { ...prev };
        delete next[playerId];
        return next;
      });
      bubbleTimersRef.current.delete(playerId);
    }, fastModeRef.current ? Math.round(ms * 0.65) : ms);
    bubbleTimersRef.current.set(playerId, timer);
  }, []);

  const shakeSeat = useCallback((playerId: string, ms = 620) => {
    const existing = seatShakeTimersRef.current.get(playerId);
    if (existing) window.clearTimeout(existing);
    setShakingPlayerIds((prev) => {
      const next = new Set(prev);
      next.add(playerId);
      return next;
    });
    const timer = window.setTimeout(() => {
      setShakingPlayerIds((prev) => {
        if (!prev.has(playerId)) return prev;
        const next = new Set(prev);
        next.delete(playerId);
        return next;
      });
      seatShakeTimersRef.current.delete(playerId);
    }, ms);
    seatShakeTimersRef.current.set(playerId, timer);
  }, []);

  const playDrawBurstFX = useCallback(
    (ev: Extract<GameEvent, { type: 'CARDS_DRAWN' }>, currentSide: 'light' | 'dark') => {
      const drawPos = getCenterPilePos('draw');
      const targetPos = getPlayerSeatCenter(ev.playerId);
      const isMe = ev.playerId === myIdRef.current;
      const isPenalty = ev.count >= 2;
      const flyCount = ev.count >= 99 ? 12 : Math.min(ev.count, 10);
      const glowColor =
        ev.count >= 99
          ? 'rgba(255, 30, 56, 0.9)'
          : ev.count >= 4
          ? 'rgba(255, 109, 0, 0.85)'
          : ev.count >= 2
          ? 'rgba(255, 213, 79, 0.78)'
          : undefined;

      for (let i = 0; i < flyCount; i++) {
        const revealedSelfCard = isMe && ev.cards && ev.cards[i] ? ev.cards[i] : undefined;
        spawnFlyingCard({
          card: revealedSelfCard,
          side: currentSide,
          faceDownStart: true,
          faceDownEnd: revealedSelfCard ? false : true,
          fromX: drawPos.x,
          fromY: drawPos.y,
          toX: targetPos.x + (i - (flyCount - 1) / 2) * (flyCount > 5 ? 9 : 13),
          toY: targetPos.y + (isMe ? -18 : 0),
          durationMs: isPenalty ? 490 : 520,
          delayMs: i * (flyCount >= 8 ? 68 : 85),
          rotateEnd: (i - (flyCount - 1) / 2) * 6,
          arcHeight: isPenalty ? 76 : 56,
          glowColor,
        });
      }

      if (ev.count > 0) {
        spawnFloatingBadge({
          x: targetPos.x,
          y: isMe ? targetPos.y - 72 : targetPos.y - 24,
          text: `+${ev.count}`,
          color: ev.count >= 99 ? '#FFD000' : ev.count >= 4 ? '#FF7043' : isPenalty ? '#FFD54F' : '#80DEEA',
          borderColor: ev.count >= 99 ? '#FF1E38' : ev.count >= 4 ? '#FF5252' : '#FFD54F',
        });
      }

      if (ev.requestedCount && ev.count < ev.requestedCount) {
        flashExpression(ev.playerId, 'panicked', 2000);
        flashBubble(ev.playerId, ev.count > 0 ? `+${ev.count} (CẠN)` : 'CẠN NỌC!', 1800);
        shakeSeat(ev.playerId, 680);
        showBanner(
          {
            title: `CẠN NỌC · ${ev.playerName}`,
            subtitle: `Rút ${ev.count}/${ev.requestedCount} lá (bật Mercy để KO tức thì)`,
            kind: 'info',
            accentColor: '#FF8A65',
          },
          2100
        );
      } else if (ev.count >= 4) {
        flashExpression(ev.playerId, 'panicked', 2000);
        flashBubble(ev.playerId, `+${ev.count}!`, 1700);
        shakeSeat(ev.playerId, 720);
      } else if (ev.count >= 2) {
        flashExpression(ev.playerId, 'panicked', 1300);
        flashBubble(ev.playerId, `+${ev.count}`, 1200);
      }

      if (ev.count >= 99) {
        soundFX.mythic99();
        triggerShake('mythic');
      } else if (ev.count >= 6 || (ev.requestedCount ?? 0) >= 6) {
        soundFX.drawPenalty(ev.count || ev.requestedCount || 6);
        triggerShake('heavy');
      } else if (ev.count >= 2) {
        soundFX.drawPenalty(ev.count);
        triggerShake('light');
      } else {
        soundFX.cardDraw();
      }
    },
    [spawnFlyingCard, spawnFloatingBadge, flashExpression, flashBubble, shakeSeat, showBanner, triggerShake]
  );

  const handleEventsFX = useCallback(
    (
      events: GameEvent[],
      currentSide: 'light' | 'dark' = 'light',
      playersSnapshot?: Array<{ id: string; isEliminated: boolean }>,
      lastPlayedBy?: string | null
    ) => {
      const hasChallengeReveal = events.some((e) => e.type === 'CHALLENGE_REVEAL');
      const alivePlayers = (playersSnapshot ?? viewRef.current?.players ?? []).filter((p) => !p.isEliminated);

      for (const ev of events) {
        switch (ev.type) {
          case 'GAME_STARTED':
            soundFX.shuffle();
            showBanner({ title: 'BẮT ĐẦU!', subtitle: `${ev.deckCount} lá bài`, kind: 'info' }, 1300);
            break;
          case 'CARD_PLAYED': {
            soundFX.cardPlay();
            const from = getPlayerSeatCenter(ev.playerId);
            const to = getCenterPilePos('discard');
            spawnFlyingCard({
              card: ev.card,
              side: currentSide,
              faceDownStart: ev.playerId !== myIdRef.current,
              faceDownEnd: false,
              fromX: from.x,
              fromY: from.y,
              toX: to.x,
              toY: to.y,
              durationMs: 440,
              rotateEnd: Math.round((Math.random() - 0.5) * 16),
            });
            if (ev.isJumpIn) {
              flashBubble(ev.playerId, 'JUMP-IN!', 1200);
              flashExpression(ev.playerId, 'confident', 1300);
              showBanner({ title: 'JUMP-IN!', subtitle: `${ev.playerName} chen ngang!`, kind: 'info', accentColor: '#00E5FF' }, 1300);
            }
            break;
          }
          case 'CARDS_DRAWN': {
            if (hasChallengeReveal) {
              // Defer penalty draw flight until ChallengeShowdown finishes so players actually SEE cards leave the draw pile!
              pendingChallengeDrawsRef.current.push({ ev, side: currentSide });
              break;
            }
            playDrawBurstFX(ev, currentSide);
            break;
          }
          case 'DIRECTION_REVERSED':
            soundFX.reverse();
            if (lastPlayedBy) {
              flashBubble(lastPlayedBy, 'ĐẢO CHIỀU!', 1100);
              flashExpression(lastPlayedBy, 'confident', 1100);
            }
            showBanner({ title: 'ĐẢO CHIỀU!', kind: 'reverse', accentColor: '#FFD54F' }, 1050);
            break;
          case 'PLAYER_SKIPPED':
            soundFX.skip();
            if (ev.everyone) {
              flashBubble(ev.playerId, 'CẤM HẾT!', 1200);
              flashExpression(ev.playerId, 'confident', 1200);
            } else {
              flashBubble(ev.playerId, 'BỊ CẤM!', 1200);
              flashExpression(ev.playerId, 'angry', 1400);
              shakeSeat(ev.playerId, 460);
            }
            showBanner(
              {
                title: ev.everyone ? 'CẤM TẤT CẢ!' : 'BỎ LƯỢT!',
                subtitle: ev.everyone ? `${ev.playerName} đi tiếp` : ev.playerName,
                kind: 'skip',
                accentColor: '#FF8A65',
              },
              1050
            );
            break;
          case 'SIDE_FLIPPED':
            soundFX.flipSide();
            setFlipFlash(true);
            window.setTimeout(() => setFlipFlash(false), 750);
            showBanner(
              {
                title: ev.side === 'dark' ? 'MẶT TỐI NEON!' : 'MẶT SÁNG!',
                subtitle: `Màu hiện tại: ${COLOR_LABELS_VI[ev.newColor]}`,
                kind: 'flip',
              },
              1500
            );
            break;
          case 'NO_U_REFLECTED': {
            soundFX.noUReflect();
            triggerShake('heavy');
            setNoUFlash(true);
            window.setTimeout(() => setNoUFlash(false), 700);
            const fromPos = getPlayerSeatCenter(ev.fromId);
            const toPos = getPlayerSeatCenter(ev.toId);
            spawnBeam({ fromX: fromPos.x, fromY: fromPos.y, toX: toPos.x, toY: toPos.y, color: '#00E5FF' }, 1050);
            flashBubble(ev.fromId, 'NO U!', 1400);
            flashExpression(ev.fromId, 'confident', 1500);
            flashBubble(ev.toId, `OH NO +${ev.amount}!`, 1500);
            flashExpression(ev.toId, 'angry', 1800);
            shakeSeat(ev.toId, 760);
            showBanner({ title: 'NO U! PHẢN ĐÒN!', subtitle: `Dội ngược +${ev.amount} lá!`, kind: 'no_u', accentColor: '#00E5FF' }, 1750);
            break;
          }
          case 'MYTHIC_99': {
            soundFX.mythic99();
            triggerShake('mythic');
            setMythicFlash(true);
            window.setTimeout(() => setMythicFlash(false), 1500);
            const atkPos = getPlayerSeatCenter(ev.playerId);
            const vicPos = getPlayerSeatCenter(ev.targetId);
            spawnBeam({ fromX: atkPos.x, fromY: atkPos.y, toX: vicPos.x, toY: vicPos.y, color: '#FF2A4B' }, 1250);
            flashExpression(ev.targetId, 'panicked', 2400);
            flashBubble(ev.targetId, '+99!!', 1900);
            shakeSeat(ev.targetId, 950);
            showBanner(
              {
                title: 'WILD +99!! CHẤM HẾT!',
                subtitle: ev.instantKO ? `Stack +${ev.totalStack} · Nguy cơ KO tức thì!` : `Stack +${ev.totalStack}!`,
                kind: 'mythic_99',
              },
              2200
            );
            break;
          }
          case 'DISCARD_ALL':
            soundFX.flipSide();
            flashBubble(ev.playerId, `XẢ ${ev.count} LÁ!`, 1300);
            flashExpression(ev.playerId, 'confident', 1300);
            showBanner({ title: 'XẢ SẠCH MÀU!', subtitle: `Bỏ ${ev.count} lá ${COLOR_LABELS_VI[ev.color]}`, kind: 'discard_all' }, 1350);
            break;
          case 'ROULETTE_REVEAL': {
            soundFX.cardDraw();
            flashExpression(ev.victimId, 'panicked', 2600);
            const id = ++eventSeqRef.current;
            setRoulette({
              id,
              victimId: ev.victimId,
              victimName: ev.victimName,
              targetColor: ev.targetColor,
              revealed: ev.revealed,
              side: currentSide,
              isDrawColor: currentSide === 'dark',
            });
            break;
          }
          case 'POINT_TAKEN_RESOLVED': {
            const entries = Object.entries(ev.counts).filter(([, c]) => c > 0);
            for (const [targetId, count] of entries) {
              const toPos = getPlayerSeatCenter(targetId);
              const others = alivePlayers.filter((p) => p.id !== targetId).slice(0, 3);
              others.forEach((voter) => {
                const fromPos = getPlayerSeatCenter(voter.id);
                spawnBeam({ fromX: fromPos.x, fromY: fromPos.y, toX: toPos.x, toY: toPos.y, color: '#FFD54F' }, 1050);
              });
              flashExpression(targetId, 'panicked', 1600);
              flashBubble(targetId, `BỊ CHỈ x${count}!`, 1400);
              shakeSeat(targetId, 520);
            }
            break;
          }
          case 'UNO_CALLED':
            soundFX.unoCall();
            flashExpression(ev.playerId, 'confident', 1600);
            flashBubble(ev.playerId, 'UNO!', 1600);
            showBanner({ title: 'UNO!', subtitle: `${ev.playerName} chỉ còn 1 lá!`, kind: 'uno', accentColor: '#FFD54F' }, 1400);
            break;
          case 'UNO_CAUGHT':
            soundFX.unoCaught();
            triggerShake('light');
            flashExpression(ev.victimId, 'panicked', 1800);
            flashBubble(ev.victimId, 'QUÊN UNO!', 1500);
            shakeSeat(ev.victimId, 600);
            showBanner({ title: 'BẮT LỖI UNO!', subtitle: `${ev.victimName} quên hô → +2 lá!`, kind: 'uno', accentColor: '#FF5252' }, 1650);
            break;
          case 'CHALLENGE_REVEAL': {
            const cPos = getPlayerSeatCenter(ev.challengerId);
            const aPos = getPlayerSeatCenter(ev.accusedId);
            spawnBeam({ fromX: cPos.x, fromY: cPos.y, toX: aPos.x, toY: aPos.y, color: '#FFD54F' }, 1000);
            flashExpression(ev.accusedId, ev.guilty ? 'panicked' : 'confident', 2400);
            flashExpression(ev.challengerId, ev.guilty ? 'confident' : 'panicked', 2400);
            const id = ++eventSeqRef.current;
            setShowdown({
              id,
              challengerId: ev.challengerId,
              challengerName: ev.challengerName,
              accusedId: ev.accusedId,
              accusedName: ev.accusedName,
              accusedAvatarId: ev.accusedAvatarId,
              accusedIsBot: ev.accusedIsBot,
              guilty: ev.guilty,
              penalty: ev.penalty,
              prevColor: ev.prevColor,
              revealedCards: ev.revealedCards,
              offendingCardIds: ev.offendingCardIds,
              totalHandCount: ev.totalHandCount,
              hiddenCount: ev.hiddenCount,
              side: ev.side,
            });
            break;
          }
          case 'CHALLENGE_RESOLVED':
            if (hasChallengeReveal) break;
            if (ev.guilty) {
              soundFX.unoCall();
              showBanner({ title: 'BẮT BÀI THÀNH CÔNG!', subtitle: `Người đánh láo rút +${ev.penalty}!`, kind: 'challenge', accentColor: '#69F0AE' }, 1800);
            } else {
              soundFX.unoCaught();
              triggerShake('heavy');
              showBanner({ title: 'BẮT OAN!', subtitle: `Người thách chịu +${ev.penalty}!`, kind: 'challenge', accentColor: '#FF5252' }, 1800);
            }
            break;
          case 'PLAYER_ELIMINATED': {
            soundFX.mythic99();
            triggerShake('heavy');
            flashExpression(ev.playerId, 'dizzy', 5000);
            flashBubble(ev.playerId, 'KO!!', 2000);
            shakeSeat(ev.playerId, 820);
            const koPos = getPlayerSeatCenter(ev.playerId);
            for (let i = 0; i < 6; i++) {
              const ang = (Math.PI * 2 * i) / 6;
              spawnFlyingCard({
                side: currentSide,
                faceDownStart: true,
                faceDownEnd: true,
                fromX: koPos.x,
                fromY: koPos.y,
                toX: koPos.x + Math.cos(ang) * 140,
                toY: koPos.y + Math.sin(ang) * 110,
                durationMs: 650,
                delayMs: i * 35,
                rotateEnd: Math.round((i % 2 === 0 ? 1 : -1) * 120),
                scale: 0.72,
              });
            }
            showBanner({ title: `KO · ${ev.playerName}`, subtitle: 'Vượt ngưỡng Mercy Rule!', kind: 'ko', accentColor: '#FF5252' }, 1900);
            break;
          }
          case 'ROUND_ENDED':
            soundFX.victory();
            flashExpression(ev.result.winnerId, 'confident', 4000);
            flashBubble(ev.result.winnerId, 'THẮNG RỒI!', 2400);
            confetti({
              particleCount: 110,
              spread: 80,
              origin: { y: 0.6 },
              colors: ['#E53935', '#FBC02D', '#2E9E45', '#1E88E5', '#FFFFFF'],
            });
            break;
          case 'JUMP_IN_FAILED':
            soundFX.unoCaught();
            flashExpression(ev.playerId, 'angry', 1200);
            flashBubble(ev.playerId, 'HỤT!', 1100);
            showBanner({ title: 'JUMP-IN SAI!', subtitle: `${ev.playerName} +1 lá`, kind: 'skip', accentColor: '#FF5252' }, 1200);
            break;
          case 'HANDS_SWAPPED': {
            soundFX.reverse();
            const posA = getPlayerSeatCenter(ev.playerA);
            const posB = getPlayerSeatCenter(ev.playerB);
            for (let i = 0; i < 2; i++) {
              spawnFlyingCard({
                side: currentSide,
                faceDownStart: true,
                faceDownEnd: true,
                fromX: posA.x,
                fromY: posA.y,
                toX: posB.x,
                toY: posB.y,
                durationMs: 520,
                delayMs: i * 70,
                rotateEnd: 24,
              });
              spawnFlyingCard({
                side: currentSide,
                faceDownStart: true,
                faceDownEnd: true,
                fromX: posB.x,
                fromY: posB.y,
                toX: posA.x,
                toY: posA.y,
                durationMs: 520,
                delayMs: i * 70,
                rotateEnd: -24,
              });
            }
            flashBubble(ev.playerA, 'ĐỔI BÀI!', 1300);
            flashBubble(ev.playerB, 'ĐỔI BÀI!', 1300);
            showBanner({ title: 'ĐỔI TAY BÀI!', kind: 'info', accentColor: '#FFD54F' }, 1200);
            break;
          }
          case 'HANDS_PASSED_ALL': {
            soundFX.reverse();
            if (alivePlayers.length >= 2) {
              alivePlayers.forEach((p, idx) => {
                const nextIdx = (idx + ev.direction + alivePlayers.length) % alivePlayers.length;
                const fromPos = getPlayerSeatCenter(p.id);
                const toPos = getPlayerSeatCenter(alivePlayers[nextIdx].id);
                spawnFlyingCard({
                  side: currentSide,
                  faceDownStart: true,
                  faceDownEnd: true,
                  fromX: fromPos.x,
                  fromY: fromPos.y,
                  toX: toPos.x,
                  toY: toPos.y,
                  durationMs: 560,
                  delayMs: idx * 45,
                  rotateEnd: ev.direction * 18,
                });
                flashBubble(p.id, 'CHUYỀN!', 1000);
              });
            }
            showBanner({ title: '0 · CHUYỀN TẤT CẢ!', kind: 'info', accentColor: '#80DEEA' }, 1300);
            break;
          }
          case 'HANDS_SHUFFLED':
            soundFX.shuffle();
            showBanner({ title: 'SHUFFLE HANDS!', subtitle: 'Gom & chia đều toàn bàn!', kind: 'info', accentColor: '#FFD54F' }, 1500);
            break;
          case 'EMOTE':
            flashBubble(ev.playerId, ev.emoji, 1900);
            break;
          default:
            break;
        }
      }
    },
    [showBanner, triggerShake, spawnFlyingCard, spawnBeam, flashExpression, flashBubble, shakeSeat, playDrawBurstFX]
  );

  const handleShowdownComplete = useCallback(() => {
    setShowdown(null);
    const queued = pendingChallengeDrawsRef.current.splice(0);
    if (queued.length > 0) {
      window.setTimeout(() => {
        for (const item of queued) {
          playDrawBurstFX(item.ev, item.side);
        }
      }, 60);
    }
  }, [playDrawBurstFX]);

  const handleRouletteComplete = useCallback(
    (data: RouletteOverlayData) => {
      setRoulette((prev) => (prev?.id === data.id ? null : prev));
      const drawPos = getCenterPilePos('draw');
      const targetPos = getPlayerSeatCenter(data.victimId);
      const isMe = data.victimId === myIdRef.current;
      const total = data.revealed.length;
      if (total <= 0) return;

      // Always keep the last matching-color card at the end of the flying stream!
      const flySlice = data.revealed.slice(-Math.min(total, 10));
      const targetHex = COLOR_HEX[data.targetColor];

      window.setTimeout(() => {
        flySlice.forEach((card, idx) => {
          const isFinal = idx === flySlice.length - 1;
          spawnFlyingCard({
            card,
            side: data.side,
            faceDownStart: false,
            faceDownEnd: false,
            fromX: drawPos.x,
            fromY: drawPos.y,
            toX: targetPos.x + (idx - (flySlice.length - 1) / 2) * 10,
            toY: targetPos.y + (isMe ? -18 : 0),
            durationMs: 520,
            delayMs: idx * 75,
            rotateEnd: (idx - (flySlice.length - 1) / 2) * 6,
            arcHeight: 82,
            glowColor: isFinal ? targetHex : undefined,
          });
        });

        spawnFloatingBadge({
          x: targetPos.x,
          y: isMe ? targetPos.y - 74 : targetPos.y - 24,
          text: `+${total}`,
          color: targetHex,
          borderColor: '#FFFFFF',
        });

        soundFX.drawPenalty(total);
        flashExpression(data.victimId, 'panicked', 2000);
        flashBubble(data.victimId, `+${total}!`, 1700);
        shakeSeat(data.victimId, 720);
        if (total >= 4) triggerShake('heavy');
        else if (total >= 2) triggerShake('light');
      }, 60);
    },
    [spawnFlyingCard, spawnFloatingBadge, flashExpression, flashBubble, shakeSeat, triggerShake]
  );

  // Host directory metadata sync helper
  const syncHostDirectoryMeta = useCallback((st: GameState) => {
    if (!mqttRef.current || mqttRef.current.getRole() !== 'host') return;
    const isPlaying = st.phase !== 'lobby';
    const cleanHost = playerNameRef.current.trim() || 'Chủ phòng';
    const effectiveName = roomNameRef.current.trim() || `Phòng của ${cleanHost}`;
    const count = isPlaying
      ? st.players.filter((p) => !p.leftRoom).length
      : st.players.length;
    mqttRef.current.updateHostMeta({
      roomName: effectiveName,
      hostName: cleanHost,
      hostAvatar: avatarIdRef.current,
      modeLabel: PRESET_META[st.rules.preset].name,
      playerCount: count,
      maxPlayers: 10,
      status: isPlaying ? 'playing' : 'lobby',
      isPublic: isPublicRef.current,
    });
  }, []);

  // Host commit & broadcast helper
  const commitHostState = useCallback(
    (nextState: GameState, events: GameEvent[]) => {
      hostStateRef.current = nextState;
      const myView = sanitizeStateForPlayer(nextState, myIdRef.current);
      setView(myView);
      handleEventsFX(events, nextState.side, nextState.players, nextState.lastPlayedBy);
      if (mqttRef.current && mqttRef.current.getRole() === 'host') {
        mqttRef.current.broadcastSanitized(
          (pid) => sanitizeStateForPlayer(nextState, pid),
          events,
          nextState.side,
          nextState.lastPlayedBy
        );
        syncHostDirectoryMeta(nextState);
      }
    },
    [handleEventsFX, syncHostDirectoryMeta]
  );

  const dispatchHostAction = useCallback(
    (action: GameAction) => {
      const current = hostStateRef.current;
      if (!current) return;
      const res = applyAction(current, action);
      if (res.error) {
        if (!('playerId' in action) || action.playerId === myIdRef.current) {
          showBanner({ title: res.error, kind: 'info', accentColor: '#FF8A65' }, 1600);
        } else if (mqttRef.current && mqttRef.current.getRole() === 'host') {
          // Always inform remote client and re-sync authoritative state so they never get stuck silently!
          mqttRef.current.sendErrorAndSync(
            action.playerId,
            res.error,
            sanitizeStateForPlayer(current, action.playerId)
          );
        }
        return;
      }
      if (action.type === 'START_GAME' || action.type === 'NEXT_ROUND') {
        pendingChallengeDrawsRef.current = [];
        setShowdown(null);
        setRoulette(null);
      }
      commitHostState(res.state, res.events);
    },
    [commitHostState, showBanner]
  );

  const dispatchAction = useCallback(
    (action: GameAction) => {
      if (role === 'client' && mqttRef.current) {
        mqttRef.current.sendActionToHost(action);
      } else {
        dispatchHostAction(action);
      }
    },
    [role, dispatchHostAction]
  );

  // Run tests helper
  const handleRunTests = useCallback(() => {
    setShowTests(true);
    setTestsRunning(true);
    window.setTimeout(() => {
      const summary = runAllSelfTests();
      setTestSummary(summary);
      setTestsRunning(false);
    }, 30);
  }, []);

  // Quick Play with 3 Bots (offline instant start!)
  const handleQuickPlayBots = useCallback(() => {
    if (mqttRef.current) {
      mqttRef.current.destroy();
      mqttRef.current = null;
    }
    const cleanName = playerNameRef.current.trim() || 'Bạn';
    const lobby = createLobbyState('SOLO', { id: myIdRef.current, name: cleanName, avatarId: avatarIdRef.current }, rules);
    for (let i = 0; i < 3; i++) {
      lobby.players.push({
        id: `bot_${i + 1}`,
        name: BOT_NAMES[i],
        avatarId: (avatarIdRef.current + i + 1) % 10,
        isBot: true,
        isHost: false,
        connected: true,
        hand: [],
        score: 0,
        calledUno: false,
        unoVulnerable: false,
        isEliminated: false,
      });
    }
    const started = startNewRound(lobby);
    setRole('offline');
    setRoomCode('SOLO');
    setInRoom(true);
    setRoomNotices([]);
    setConnectionStatus('idle');
    setPingMs(null);
    commitHostState(started.state, started.events);
  }, [rules, commitHostState]);

  // Query params: ?test=1 and ?autostart=1
  const initFlagsRef = useRef(false);
  useEffect(() => {
    if (initFlagsRef.current) return;
    initFlagsRef.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get('test') === '1') {
      handleRunTests();
    } else if (params.get('autostart') === '1') {
      handleQuickPlayBots();
    }
  }, [handleRunTests, handleQuickPlayBots]);

  // Enter / Space shortcut on lobby
  useEffect(() => {
    if (view && view.phase !== 'lobby') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (showRules || showTests || showExportZip || showLeaveConfirm || hostClosedInfo) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (inRoom && role === 'host' && hostStateRef.current && hostStateRef.current.players.length >= 2) {
          dispatchHostAction({ type: 'START_GAME' });
        } else if (!inRoom) {
          handleQuickPlayBots();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, inRoom, role, showRules, showTests, showExportZip, showLeaveConfirm, hostClosedInfo, dispatchHostAction, handleQuickPlayBots]);

  // Lightweight Lobby Directory Watcher (active only while browsing lobby outside any room)
  useEffect(() => {
    const inGameTable = Boolean(view && view.phase !== 'lobby');
    if (inRoom || inGameTable) {
      directoryRef.current?.destroy();
      directoryRef.current = null;
      return;
    }
    const watcher = new MqttDirectoryWatcher((rooms) => {
      setOpenRooms(rooms);
    });
    directoryRef.current = watcher;
    return () => {
      watcher.destroy();
      if (directoryRef.current === watcher) {
        directoryRef.current = null;
      }
    };
  }, [inRoom, view?.phase]);

  // Cleanup MQTT room connection on unmount (StrictMode safe)
  useEffect(() => {
    return () => {
      mqttRef.current?.destroy();
      mqttRef.current = null;
      directoryRef.current?.destroy();
      directoryRef.current = null;
    };
  }, []);

  // Reset UI back to lobby cleanly
  const resetToLobby = useCallback(() => {
    mqttRef.current?.destroy();
    mqttRef.current = null;
    hostStateRef.current = null;
    setRole('offline');
    setInRoom(false);
    setRoomCode('');
    setView(null);
    setRoomNotices([]);
    setShowLeaveConfirm(false);
    setHostClosedInfo(null);
    setConnectionStatus('idle');
    setConnectionDetail('');
    setPingMs(null);
    setRoulette(null);
    setShowdown(null);
    pendingChallengeDrawsRef.current = [];
    setFlyingCards([]);
    setBeams([]);
    setFloatingBadges([]);
    setPlayerExpressions({});
    setSpeechBubbles({});
    setShakingPlayerIds(new Set());
  }, []);

  const handleRefreshDirectory = useCallback(() => {
    directoryRef.current?.refresh();
  }, []);

  const handleIsPublicChange = useCallback((val: boolean) => {
    setIsPublic(val);
    if (mqttRef.current && mqttRef.current.getRole() === 'host') {
      mqttRef.current.updateHostMeta({ isPublic: val });
    }
  }, []);

  // Create Online MQTT Host Room
  const handleCreateRoom = useCallback(async () => {
    mqttRef.current?.destroy();
    const cleanName = playerNameRef.current.trim() || 'Chủ phòng';
    const effectiveRoomName = roomNameRef.current.trim() || `Phòng của ${cleanName}`;
    setRoomName(effectiveRoomName);
    setRoomNotices([]);
    setHostClosedInfo(null);

    const initialCode = generateRoomCode();
    const lobby = createLobbyState(initialCode, { id: myIdRef.current, name: cleanName, avatarId: avatarIdRef.current }, rules);
    hostStateRef.current = lobby;

    const mgr = new MqttRoomManager({
      onStatusChange: (status, detail) => {
        setConnectionStatus(status);
        setConnectionDetail(detail || '');
      },
      onBrokerChange: (b) => {
        setBrokerIdx(b.id);
      },
      onPingUpdate: (ms) => setPingMs(ms),
      onClientReconnect: (pid) => {
        const cur = hostStateRef.current;
        if (!cur) return;
        const existing = cur.players.find((p) => p.id === pid);
        if (!existing) return;
        const wasLeft = Boolean(existing.leftRoom);
        existing.connected = true;
        existing.leftRoom = false;
        existing.leftReason = undefined;
        if (wasLeft) {
          existing.isBot = false;
          const msg = `${existing.name} đã quay lại bàn!`;
          addRoomNotice(msg, 'success');
          showBanner({ title: msg, kind: 'info', accentColor: '#69F0AE' }, 2000);
          mgr.publishSharedEvent({
            type: 'PLAYER_RECONNECTED',
            playerId: pid,
            playerName: existing.name,
            ts: Date.now(),
          });
          commitHostState(
            {
              ...cur,
              players: cur.players.slice(),
              actionLog: [...cur.actionLog, msg].slice(-20),
            },
            []
          );
        }
      },
      onClientJoin: (pid, name, avId) => {
        const cur = hostStateRef.current;
        if (!cur) return;

        const existing = cur.players.find((p) => p.id === pid);
        if (existing) {
          existing.connected = true;
          existing.name = name || existing.name;
          existing.avatarId = avId;
          const welcomeView = sanitizeStateForPlayer(cur, pid);
          mgr.sendWelcome(pid, welcomeView);
          return;
        }

        if (cur.phase !== 'lobby') {
          mgr.sendErrorToClient(pid, 'Phòng đang chơi dở, không thể vào thêm lúc này!');
          return;
        }
        if (cur.players.length >= 10) {
          mgr.sendErrorToClient(pid, 'Phòng đã đầy (tối đa 10 người chơi).');
          return;
        }

        const cleanGuest = name || 'Khách';
        cur.players.push({
          id: pid,
          name: cleanGuest,
          avatarId: avId,
          isBot: false,
          isHost: false,
          connected: true,
          hand: [],
          score: 0,
          calledUno: false,
          unoVulnerable: false,
          isEliminated: false,
        });
        const welcomeView = sanitizeStateForPlayer(cur, pid);
        mgr.sendWelcome(pid, welcomeView);
        addRoomNotice(`${cleanGuest} đã vào phòng`, 'success');
        commitHostState({ ...cur, players: cur.players.slice() }, [
          { type: 'TOAST', message: `${cleanGuest} đã vào phòng!` },
        ]);
      },
      onClientSyncRequest: (pid) => {
        const cur = hostStateRef.current;
        if (!cur) return;
        const existing = cur.players.find((p) => p.id === pid);
        if (!existing) return;
        mgr.sendWelcome(pid, sanitizeStateForPlayer(cur, pid));
      },
      onClientLeave: (pid, reason: LeaveReason, isLwt: boolean) => {
        const cur = hostStateRef.current;
        if (!cur) return;
        const idx = cur.players.findIndex((pl) => pl.id === pid);
        if (idx < 0) return;
        const leavingPlayer = cur.players[idx];

        if (cur.phase === 'lobby') {
          const nextPlayers = cur.players.filter((pl) => pl.id !== pid);
          mgr.removeKnownClient(pid);
          const msg =
            isLwt || reason === 'disconnect'
              ? `${leavingPlayer.name} đã mất kết nối`
              : `${leavingPlayer.name} đã rời phòng`;
          addRoomNotice(msg, isLwt || reason === 'disconnect' ? 'warn' : 'danger');
          showBanner({ title: msg, kind: 'info', accentColor: '#FF8A65' }, 2200);
          mgr.publishSharedEvent({
            type: 'PLAYER_LEFT',
            playerId: pid,
            playerName: leavingPlayer.name,
            reason,
            ts: Date.now(),
          });
          commitHostState({ ...cur, players: nextPlayers }, []);
        } else {
          // During active game: keep player entry to conserve cards, mark leftRoom & let Bot AI take over temporarily
          if (leavingPlayer.leftRoom) return;
          leavingPlayer.leftRoom = true;
          leavingPlayer.leftReason = reason;
          leavingPlayer.isBot = true;
          leavingPlayer.connected = false;
          const msg = `${leavingPlayer.name} đã thoát khỏi ván đấu! Bot sẽ đánh thay.`;
          addRoomNotice(msg, 'warn');
          showBanner(
            {
              title: `${leavingPlayer.name} đã thoát!`,
              subtitle: 'Bot AI sẽ đánh thay',
              kind: 'info',
              accentColor: '#FFD54F',
            },
            2500
          );
          mgr.publishSharedEvent({
            type: 'PLAYER_LEFT',
            playerId: pid,
            playerName: leavingPlayer.name,
            reason,
            ts: Date.now(),
          });
          commitHostState(
            {
              ...cur,
              players: cur.players.slice(),
              actionLog: [...cur.actionLog, msg].slice(-20),
            },
            []
          );
        }
      },
      onClientAction: (_pid, action) => {
        dispatchHostAction(action);
      },
      onError: (msg) => {
        showBanner({ title: msg, kind: 'info', accentColor: '#FF8A65' }, 2200);
      },
    });
    mqttRef.current = mgr;
    setRole('host');

    try {
      const result = await mgr.hostRoom(initialCode, myIdRef.current, {
        roomName: effectiveRoomName,
        hostName: cleanName,
        hostAvatar: avatarIdRef.current,
        modeLabel: PRESET_META[rules.preset].name,
        playerCount: lobby.players.length,
        maxPlayers: 10,
        status: 'lobby',
        isPublic: isPublicRef.current,
      });
      if (hostStateRef.current) {
        hostStateRef.current.roomCode = result.roomCode;
      }
      setBrokerIdx(result.brokerIdx);
      setRoomCode(result.roomCode);
      setInRoom(true);
      setView(sanitizeStateForPlayer(hostStateRef.current!, myIdRef.current));
      addRoomNotice(`Đã tạo phòng ${result.roomCode} trên ${MQTT_BROKERS[result.brokerIdx].name}`, 'success');
    } catch {
      setRole('offline');
    }
  }, [rules, addRoomNotice, commitHostState, dispatchHostAction, showBanner]);

  // Join Online MQTT Room as Client (from code input or Open Rooms directory)
  const handleJoinRoom = useCallback(
    async (overrideCode?: string, overrideBrokerIdx?: number | null) => {
      const code = (overrideCode ?? joinCodeInput).trim().toUpperCase();
      if (code.length < 4) return;
      mqttRef.current?.destroy();
      const cleanName = playerNameRef.current.trim() || 'Người chơi';
      setRoomNotices([]);
      setHostClosedInfo(null);

      const preferredBroker =
        overrideBrokerIdx !== undefined
          ? overrideBrokerIdx
          : code === joinCodeInput.trim().toUpperCase()
          ? urlBrokerIdxRef.current
          : null;

      const mgr = new MqttRoomManager({
        onStatusChange: (status, detail) => {
          setConnectionStatus(status);
          setConnectionDetail(detail || '');
        },
        onBrokerChange: (b) => {
          setBrokerIdx(b.id);
        },
        onPingUpdate: (ms) => setPingMs(ms),
        onWelcome: (assignedPid, joinedRoomName, welcomeView) => {
          myIdRef.current = assignedPid;
          try {
            sessionStorage.setItem('uno_arena_pid', assignedPid);
          } catch {
            // ignore
          }
          setRoomName(joinedRoomName);
          setView(welcomeView);
          setRules(welcomeView.rules);
          setRoomCode(welcomeView.roomCode);
          setInRoom(true);
        },
        onStateSync: (nextView, events) => {
          setView(nextView);
          setRules(nextView.rules);
          handleEventsFX(events, nextView.side, nextView.players, nextView.lastPlayedBy);
        },
        onSharedRoomEvent: (ev: SharedRoomEvent) => {
          // Ignore GAME_EVENTS because private STATE_SYNC already delivers personalized events + drawn cards
          if (ev.type === 'GAME_EVENTS') return;
          if (ev.type === 'PLAYER_LEFT') {
            const curView = viewRef.current;
            const inGame = Boolean(curView && curView.phase !== 'lobby');
            const msg = inGame
              ? `${ev.playerName} đã thoát khỏi ván đấu! Bot sẽ đánh thay.`
              : ev.reason === 'disconnect'
              ? `${ev.playerName} đã mất kết nối`
              : `${ev.playerName} đã rời phòng`;
            addRoomNotice(msg, inGame || ev.reason === 'disconnect' ? 'warn' : 'danger');
            showBanner(
              {
                title: inGame ? `${ev.playerName} đã thoát!` : msg,
                subtitle: inGame ? 'Bot AI sẽ đánh thay' : undefined,
                kind: 'info',
                accentColor: inGame ? '#FFD54F' : '#FF8A65',
              },
              2400
            );
          } else if (ev.type === 'PLAYER_RECONNECTED') {
            const msg = `${ev.playerName} đã quay lại bàn!`;
            addRoomNotice(msg, 'success');
            showBanner({ title: msg, kind: 'info', accentColor: '#69F0AE' }, 2000);
          } else if (ev.type === 'ROOM_STATE_NOTICE') {
            addRoomNotice(ev.message, ev.tone ?? 'info');
            showBanner({ title: ev.message, kind: 'info' }, 1800);
          }
        },
        onHostLeft: (hostName, reason) => {
          mqttRef.current?.destroy();
          mqttRef.current = null;
          setHostClosedInfo({ hostName, reason });
        },
        onError: (msg) => {
          showBanner({ title: msg, kind: 'info', accentColor: '#FF8A65' }, 2200);
        },
      });
      mqttRef.current = mgr;
      setRole('client');

      try {
        const res = await mgr.joinRoom(code, myIdRef.current, cleanName, avatarIdRef.current, preferredBroker);
        setBrokerIdx(res.brokerIdx);
      } catch {
        setRole('offline');
      }
    },
    [joinCodeInput, addRoomNotice, handleEventsFX, showBanner]
  );

  // Trigger in-app leave confirmation modal (never window.confirm!)
  const handleRequestLeaveRoom = useCallback(() => {
    setShowLeaveConfirm(true);
  }, []);

  const handleConfirmLeaveRoom = useCallback(async () => {
    setShowLeaveConfirm(false);
    const mgr = mqttRef.current;
    if (mgr && roleRef.current !== 'offline') {
      await mgr.leaveGracefully();
    }
    resetToLobby();
  }, [resetToLobby]);

  const handleSelectPreset = useCallback(
    (preset: PresetId) => {
      const nextRules = getPresetRules(preset);
      setRules(nextRules);
      if (hostStateRef.current && hostStateRef.current.phase === 'lobby') {
        const next = { ...hostStateRef.current, rules: nextRules };
        commitHostState(next, []);
      }
    },
    [commitHostState]
  );

  const handleUpdateRules = useCallback(
    (updater: (prev: RulesConfig) => RulesConfig) => {
      setRules((prev) => {
        const nextRules = updater(prev);
        if (hostStateRef.current && hostStateRef.current.phase === 'lobby') {
          commitHostState({ ...hostStateRef.current, rules: nextRules }, []);
        }
        return nextRules;
      });
    },
    [commitHostState]
  );

  const handleAddBot = useCallback(() => {
    const cur = hostStateRef.current;
    if (!cur || cur.players.length >= 10) return;
    const usedNames = new Set(cur.players.map((p) => p.name));
    const botName = BOT_NAMES.find((n) => !usedNames.has(n)) || `Bot ${cur.players.length}`;
    cur.players.push({
      id: `bot_${Date.now()}_${Math.floor(Math.random() * 99)}`,
      name: botName,
      avatarId: cur.players.length % 10,
      isBot: true,
      isHost: false,
      connected: true,
      hand: [],
      score: 0,
      calledUno: false,
      unoVulnerable: false,
      isEliminated: false,
    });
    commitHostState({ ...cur, players: cur.players.slice() }, []);
  }, [commitHostState]);

  const handleRemovePlayer = useCallback(
    (pid: string) => {
      const cur = hostStateRef.current;
      if (!cur) return;
      const target = cur.players.find((p) => p.id === pid);
      const next = { ...cur, players: cur.players.filter((p) => p.id !== pid || p.isHost) };
      if (target && !target.isHost && mqttRef.current?.getRole() === 'host') {
        mqttRef.current.removeKnownClient(pid);
        addRoomNotice(`${target.name} đã bị mời khỏi phòng`, 'danger');
      }
      commitHostState(next, []);
    },
    [addRoomNotice, commitHostState]
  );

  // Bot AI driver loop (only runs on Host / Offline!)
  useEffect(() => {
    if (role === 'client') return;
    // Let Challenge Showdown & Roulette animations finish cleanly before the next bot moves
    if (showdown || roulette) return;
    const st = hostStateRef.current;
    if (!st || st.phase !== 'playing') return;

    // Determine if any bot should act right now
    let activeBotId: string | null = null;
    if (st.pendingAction) {
      if (st.pendingAction.type === 'point_taken') {
        const votes = st.pendingAction.votes;
        const unvotedBot = st.players.find((p) => p.isBot && !p.isEliminated && !votes[p.id]);
        if (unvotedBot) activeBotId = unvotedBot.id;
      } else {
        const targetId =
          st.pendingAction.type === 'challenge_w4'
            ? st.pendingAction.challengerId
            : st.pendingAction.playerId;
        const p = st.players.find((pl) => pl.id === targetId);
        if (p?.isBot) activeBotId = p.id;
      }
    } else {
      // Check if a bot can catch a careless human who forgot UNO
      const carelessHuman =
        st.rules.unoRule === 'manual'
          ? st.players.find((p) => !p.isBot && !p.isEliminated && p.unoVulnerable && p.hand.length === 1 && !p.calledUno)
          : undefined;
      if (carelessHuman && Math.random() < 0.35) {
        const catcher = st.players.find((p) => p.isBot && !p.isEliminated);
        if (catcher) {
          const timer = window.setTimeout(() => {
            dispatchHostAction({ type: 'CATCH_UNO', playerId: catcher.id, targetId: carelessHuman.id });
          }, 1800);
          return () => window.clearTimeout(timer);
        }
      }

      const curPlayer = st.players[st.currentPlayerIndex];
      if (curPlayer?.isBot && !curPlayer.isEliminated) {
        activeBotId = curPlayer.id;
      }
    }

    if (!activeBotId) return;
    const botId = activeBotId;
    const delay = st.pendingAction?.type === 'point_taken' ? 420 : 680 + Math.random() * 340;

    const timer = window.setTimeout(() => {
      const latest = hostStateRef.current;
      if (!latest || latest.phase !== 'playing') return;
      const action = chooseBotAction(latest, botId);
      if (action) {
        dispatchHostAction(action);
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [view, role, showdown, roulette, dispatchHostAction]);

  // Turn timer enforcement (Host only) — also unblocks stuck pendingAction if a player goes AFK/disconnects
  const lastBeepSecRef = useRef<number>(-1);
  useEffect(() => {
    lastBeepSecRef.current = -1;
  }, [view?.turnNumber, view?.pendingAction?.type]);

  useEffect(() => {
    if (!view || view.phase !== 'playing' || view.rules.turnTimerSec <= 0) return;
    const interval = window.setInterval(() => {
      if (showdownOpenRef.current || rouletteOpenRef.current) return;
      const elapsed = Math.floor((Date.now() - view.turnStartedAt) / 1000);
      const left = view.rules.turnTimerSec - elapsed;
      if (left <= 5 && left > 0 && left !== lastBeepSecRef.current) {
        lastBeepSecRef.current = left;
        soundFX.tickUrgent();
      }
      if (left <= 0 && role !== 'client' && hostStateRef.current) {
        const st = hostStateRef.current;
        if (st.phase !== 'playing') return;
        if (st.pendingAction) {
          const pend = st.pendingAction;
          if (pend.type === 'choose_color') {
            const actor = st.players.find((p) => p.id === pend.playerId);
            if (actor && !actor.isBot) {
              const allowed = getSideColors(st.side);
              const pick = allowed.includes(st.activeColor) ? st.activeColor : allowed[0];
              dispatchHostAction({ type: 'CHOOSE_COLOR', playerId: actor.id, color: pick });
            }
          } else if (pend.type === 'select_target') {
            const actor = st.players.find((p) => p.id === pend.playerId);
            if (actor && !actor.isBot) {
              const candidate = st.players.find(
                (p) =>
                  !p.isEliminated &&
                  (pend.purpose.startsWith('drawn_together') ? p.id !== pend.firstTargetId : p.id !== actor.id)
              );
              if (candidate) {
                dispatchHostAction({ type: 'SELECT_TARGET', playerId: actor.id, targetId: candidate.id });
              }
            }
          } else if (pend.type === 'challenge_w4') {
            const challenger = st.players.find((p) => p.id === pend.challengerId);
            if (challenger && !challenger.isBot) {
              dispatchHostAction({ type: 'CHALLENGE_W4', playerId: challenger.id, challenge: false });
            }
          } else if (pend.type === 'point_taken') {
            dispatchHostAction({ type: 'POINT_TAKEN_FORCE_RESOLVE' });
          }
          return;
        }
        const cur = st.players[st.currentPlayerIndex];
        if (cur && !cur.isBot) {
          dispatchHostAction({ type: 'TURN_TIMEOUT', playerId: cur.id });
        }
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [view, role, dispatchHostAction]);

  // Play card / Draw / UNO handlers
  const handlePlayCard = useCallback(
    (card: Card, isJumpIn: boolean) => {
      if (!view) return;
      if (isJumpIn) {
        dispatchAction({ type: 'JUMP_IN', playerId: myIdRef.current, cardId: card.id });
      } else {
        dispatchAction({ type: 'PLAY_CARD', playerId: myIdRef.current, cardId: card.id });
      }
    },
    [view, dispatchAction]
  );

  const handlePlayMultiCards = useCallback(
    (cards: Card[]) => {
      if (!view || cards.length === 0) return;
      if (cards.length === 1) {
        dispatchAction({ type: 'PLAY_CARD', playerId: myIdRef.current, cardId: cards[0].id });
      } else {
        dispatchAction({
          type: 'PLAY_MULTI_CARDS',
          playerId: myIdRef.current,
          cardIds: cards.map((c) => c.id),
        });
      }
    },
    [view, dispatchAction]
  );

  const handleTestAudio = useCallback(() => {
    setMuted(false);
    soundFX.setMuted(false);
    soundFX.testChime();
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundFX.setMuted(next);
      if (!next) {
        soundFX.testChime();
      }
      return next;
    });
  }, []);

  const handleDrawOrPass = useCallback(() => {
    if (!view) return;
    if (view.drawnPlayableCardId) {
      dispatchAction({ type: 'PASS_AFTER_DRAW', playerId: myIdRef.current });
    } else {
      dispatchAction({ type: 'DRAW_CARD', playerId: myIdRef.current });
    }
  }, [view, dispatchAction]);

  // Highlight tension bolt beam between challenger & accused during Wild +4 challenge prompt
  useEffect(() => {
    const pAction = view?.pendingAction;
    if (!view || view.phase !== 'playing' || !pAction || pAction.type !== 'challenge_w4') return;
    const fromPos = getPlayerSeatCenter(pAction.challengerId);
    const toPos = getPlayerSeatCenter(pAction.accusedId);
    spawnBeam({ fromX: fromPos.x, fromY: fromPos.y, toX: toPos.x, toY: toPos.y, color: '#FFD54F' }, 1100);
  }, [view?.pendingAction, view?.phase, spawnBeam]);

  const showGameTable = view && view.phase !== 'lobby';
  const pa = view?.pendingAction;

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      {!showGameTable ? (
        <LobbyScreen
          playerName={playerName}
          avatarId={avatarId}
          rules={rules}
          roomCode={roomCode}
          roomName={roomName}
          isPublic={isPublic}
          brokerIdx={brokerIdx}
          brokerName={MQTT_BROKERS[brokerIdx]?.name ?? 'HiveMQ'}
          joinCodeInput={joinCodeInput}
          isHost={role !== 'client'}
          inRoom={inRoom}
          players={view?.players ?? []}
          openRooms={openRooms}
          roomNotices={roomNotices}
          connectionStatus={connectionStatus}
          connectionDetail={connectionDetail}
          pingMs={pingMs}
          onNameChange={setPlayerName}
          onAvatarChange={setAvatarId}
          onRoomNameChange={setRoomName}
          onIsPublicChange={handleIsPublicChange}
          onSelectPreset={handleSelectPreset}
          onUpdateRules={handleUpdateRules}
          onJoinCodeChange={setJoinCodeInput}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={() => handleJoinRoom()}
          onJoinDirectoryRoom={(code, bIdx) => handleJoinRoom(code, bIdx)}
          onRefreshDirectory={handleRefreshDirectory}
          onLeaveRoom={handleRequestLeaveRoom}
          onQuickPlayBots={handleQuickPlayBots}
          onStartRoomGame={() => dispatchHostAction({ type: 'START_GAME' })}
          onAddBot={handleAddBot}
          onRemovePlayer={handleRemovePlayer}
          onOpenRules={() => setShowRules(true)}
          onOpenTests={handleRunTests}
          onOpenExportZip={() => setShowExportZip(true)}
          onTestAudio={handleTestAudio}
        />
      ) : (
        <GameTable
          view={view}
          pingMs={pingMs}
          connectionStatus={connectionStatus}
          muted={muted}
          shakeEnabled={shakeEnabled}
          fastMode={fastMode}
          shakeClass={shakeClass}
          playerExpressions={playerExpressions}
          speechBubbles={speechBubbles}
          shakingPlayerIds={shakingPlayerIds}
          onToggleMute={handleToggleMute}
          onToggleShake={() => setShakeEnabled((s) => !s)}
          onToggleFastMode={() => setFastMode((f) => !f)}
          onOpenRules={() => setShowRules(true)}
          onOpenTests={handleRunTests}
          onOpenExportZip={() => setShowExportZip(true)}
          onLeaveRoom={handleRequestLeaveRoom}
          onPlayCard={handlePlayCard}
          onPlayMultiCards={handlePlayMultiCards}
          onDrawOrPass={handleDrawOrPass}
          onCallUno={() => dispatchAction({ type: 'CALL_UNO', playerId: myIdRef.current })}
          onCatchUno={(targetId) => dispatchAction({ type: 'CATCH_UNO', playerId: myIdRef.current, targetId })}
          onEmote={(emoji) => dispatchAction({ type: 'EMOTE', playerId: myIdRef.current, emoji })}
        />
      )}

      {/* Pending Action Modals (only shown to the player who must act!) */}
      {showGameTable && pa?.type === 'choose_color' && pa.playerId === myIdRef.current && (
        <ColorPickerModal
          side={view.side}
          title={
            pa.purpose === 'roulette_victim'
              ? 'Color Roulette: Chọn màu để xoay!'
              : pa.purpose === 'no_u_reflect'
              ? 'NO U! Chọn màu mới'
              : 'Chọn màu tiếp theo'
          }
          subtitle={
            pa.purpose === 'roulette_victim'
              ? 'Nọc sẽ lật liên tục tới khi trúng màu bạn chọn (Wild không tính).'
              : pa.purpose === 'wild' && pa.afterDraw
              ? `Lưu ý: Challenge xét theo màu CŨ trên bàn (${COLOR_LABELS_VI[view.activeColor]}), không phải màu mới bạn chọn.`
              : undefined
          }
          onSelect={(color: ActiveColor) => dispatchAction({ type: 'CHOOSE_COLOR', playerId: myIdRef.current, color })}
        />
      )}

      {showGameTable && pa?.type === 'select_target' && pa.playerId === myIdRef.current && (
        <TargetPickerModal
          title={
            pa.purpose === 'swap_7' || pa.purpose === 'forced_swap'
              ? 'Chọn người để đổi tay bài'
              : pa.purpose === 'targeted_draw2'
              ? 'Chọn đối thủ rút +2 lá'
              : pa.purpose === 'drawn_together_1'
              ? 'Drawn Together: Chọn người thứ 1'
              : 'Drawn Together: Chọn người thứ 2'
          }
          candidates={view.players.filter((p) => !p.isEliminated && (pa.purpose.startsWith('drawn_together') || p.id !== myIdRef.current))}
          disabledId={pa.purpose === 'drawn_together_2' ? pa.firstTargetId : undefined}
          onSelect={(targetId) => dispatchAction({ type: 'SELECT_TARGET', playerId: myIdRef.current, targetId })}
        />
      )}

      {showGameTable && pa?.type === 'point_taken' && (
        <PointTakenModal
          candidates={view.players.filter((p) => !p.isEliminated && p.id !== myIdRef.current)}
          myVote={pa.votes[myIdRef.current]}
          totalAlive={view.players.filter((p) => !p.isEliminated).length}
          votesCast={Object.keys(pa.votes).length}
          onVote={(targetId) => dispatchAction({ type: 'POINT_TAKEN_VOTE', playerId: myIdRef.current, targetId })}
          onForceResolve={() => {
            if (role !== 'client') {
              dispatchHostAction({ type: 'POINT_TAKEN_FORCE_RESOLVE' });
            }
          }}
        />
      )}

      {showGameTable && pa?.type === 'challenge_w4' && pa.challengerId === myIdRef.current && (
        <ChallengeModal
          accusedName={view.players.find((p) => p.id === pa.accusedId)?.name ?? 'Đối thủ'}
          penalty={pa.penalty}
          prevColor={pa.prevColor}
          onRespond={(challenge) => dispatchAction({ type: 'CHALLENGE_W4', playerId: myIdRef.current, challenge })}
        />
      )}

      {/* Victory / Round Summary Modal */}
      {showGameTable && !showdown && !roulette && (view.phase === 'round_end' || view.phase === 'game_over') && view.roundResult && (
        <VictoryModal
          result={view.roundResult}
          isMatchOver={view.phase === 'game_over'}
          isHost={role !== 'client'}
          onNextRound={() => dispatchHostAction({ type: 'NEXT_ROUND' })}
          onBackToLobby={handleRequestLeaveRoom}
        />
      )}

      {/* Coordinate-tracked flying cards & neon beams layer */}
      <TableAnimations flyingCards={flyingCards} beams={beams} floatingBadges={floatingBadges} />

      {/* Cinematic VFX Layer */}
      <CinematicFX
        banner={banner}
        roulette={roulette}
        fastMode={fastMode}
        onRouletteComplete={handleRouletteComplete}
        mythicFlash={mythicFlash}
        noUFlash={noUFlash}
        flipFlash={flipFlash}
      />

      {/* Challenge Showdown Reveal Overlay */}
      <ChallengeShowdown
        data={showdown}
        fastMode={fastMode}
        onComplete={handleShowdownComplete}
      />

      {/* Export Project .ZIP Modal */}
      {showExportZip && (
        <ExportZipModal
          onClose={() => setShowExportZip(false)}
          onExportedToast={showExportToast}
        />
      )}

      {/* Green export completion toast */}
      <AnimatePresence>
        {exportToast && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            className="fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-emerald-400/60 bg-emerald-950/95 px-4 py-2.5 text-sm font-semibold text-emerald-200 shadow-2xl"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="whitespace-nowrap">{exportToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rules Modal */}
      {showRules && <RulesModal onClose={() => setShowRules(false)} />}

      {/* Self-Test Suite Modal */}
      {showTests && (
        <TestRunnerModal
          summary={testSummary}
          running={testsRunning}
          onRerun={handleRunTests}
          onClose={() => setShowTests(false)}
        />
      )}

      {/* In-app Leave Confirmation Modal */}
      {showLeaveConfirm && (
        <LeaveConfirmModal
          isHost={role === 'host'}
          isOnline={role !== 'offline'}
          inGame={Boolean(showGameTable)}
          onCancel={() => setShowLeaveConfirm(false)}
          onConfirm={handleConfirmLeaveRoom}
        />
      )}

      {/* Host Closed Room Modal (clients only) */}
      {hostClosedInfo && (
        <HostLeftModal
          hostName={hostClosedInfo.hostName}
          reason={hostClosedInfo.reason}
          onBackToLobby={resetToLobby}
        />
      )}
    </div>
  );
}
