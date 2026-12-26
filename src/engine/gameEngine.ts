import {
  buildDeckForRules,
  getActiveFace,
  getCardPoints,
  getDrawValue,
  isDrawStackCard,
  shuffle,
} from './decks';
import {
  ActiveColor,
  Card,
  CardFace,
  CardKind,
  CardSide,
  COLOR_LABELS_VI,
  DARK_COLORS,
  EngineResult,
  GameAction,
  GameEvent,
  GameState,
  LIGHT_COLORS,
  PlayerState,
  RNG,
  RoundResult,
  RulesConfig,
  SanitizedGameView,
} from './types';

function cloneState(state: GameState): GameState {
  return {
    ...state,
    rules: {
      ...state.rules,
      expansions: { ...state.rules.expansions },
    },
    players: state.players.map((p) => ({
      ...p,
      hand: p.hand.slice(),
      lastEmote: p.lastEmote ? { ...p.lastEmote } : undefined,
    })),
    drawPile: state.drawPile.slice(),
    discardPile: state.discardPile.slice(),
    pendingDraw: state.pendingDraw ? { ...state.pendingDraw } : null,
    pendingAction: state.pendingAction
      ? state.pendingAction.type === 'point_taken'
        ? { ...state.pendingAction, votes: { ...state.pendingAction.votes } }
        : { ...state.pendingAction }
      : null,
    drawnTogether: state.drawnTogether ? { ...state.drawnTogether } : null,
    winnerHistory: state.winnerHistory.slice(),
    actionLog: state.actionLog.slice(),
  };
}

function pushLog(state: GameState, line: string): void {
  state.actionLog.push(line);
  if (state.actionLog.length > 40) {
    state.actionLog = state.actionLog.slice(state.actionLog.length - 40);
  }
}

export function getSideColors(side: CardSide): ActiveColor[] {
  return side === 'dark' ? DARK_COLORS : LIGHT_COLORS;
}

export function getAlivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.isEliminated);
}

export function getPlayerById(state: GameState, id: string): PlayerState | undefined {
  return state.players.find((p) => p.id === id);
}

export function getPlayerIndexById(state: GameState, id: string): number {
  return state.players.findIndex((p) => p.id === id);
}

export function getNextAliveIndex(state: GameState, fromIndex: number, steps = 1, dir: 1 | -1 = state.direction): number {
  const n = state.players.length;
  if (n === 0) return 0;
  const aliveCount = getAlivePlayers(state).length;
  if (aliveCount <= 1) {
    const aliveIdx = state.players.findIndex((p) => !p.isEliminated);
    return aliveIdx >= 0 ? aliveIdx : fromIndex;
  }
  let idx = ((fromIndex % n) + n) % n;
  let moved = 0;
  let guard = 0;
  while (moved < steps && guard < n * (steps + 3)) {
    idx = (idx + dir + n) % n;
    if (!state.players[idx].isEliminated) {
      moved++;
    }
    guard++;
  }
  return idx;
}

export function getTopDiscard(state: GameState): Card | null {
  return state.discardPile.length > 0 ? state.discardPile[state.discardPile.length - 1] : null;
}

export function countTotalCards(state: GameState): number {
  const hands = state.players.reduce((acc, p) => acc + p.hand.length, 0);
  return state.drawPile.length + state.discardPile.length + hands;
}

function getStackFamily(kind: CardKind): string {
  if (kind === 'draw1') return 'd1';
  if (kind === 'draw2' || kind === 'reverse_draw2' || kind === 'wild_draw2' || kind === 'wild_targeted_draw2') {
    return 'd2';
  }
  if (kind === 'draw4' || kind === 'wild_draw4' || kind === 'wild_reverse_draw4') {
    return 'd4';
  }
  if (kind === 'draw5') return 'd5';
  if (kind === 'wild_draw6') return 'd6';
  if (kind === 'wild_draw10') return 'd10';
  if (kind === 'wild_99') return 'd99';
  return kind;
}

export function canPlayCard(state: GameState, playerId: string, card: Card): boolean {
  const player = getPlayerById(state, playerId);
  if (!player || player.isEliminated) return false;

  const face = getActiveFace(card, state.side);

  // If responding to a pending draw stack
  if (state.pendingDraw && state.pendingDraw.amount > 0) {
    // NO U always reflects draw stack
    if (face.kind === 'wild_no_u') return true;
    // Color Roulette can NEVER stack or defend
    if (face.kind === 'wild_color_roulette' || face.kind === 'wild_draw_color') return false;

    if (state.pendingDraw.lastKind === 'wild_99') {
      if (face.kind === 'wild_99') return true;
      if (
        state.rules.allowReverseDrawDefend99 &&
        (face.kind === 'wild_reverse_draw4' || face.kind === 'reverse_draw2')
      ) {
        return true;
      }
      return false;
    }

    if (state.rules.stacking === 'off') {
      if (state.rules.multiPlayDrawStack && isDrawStackCard(face)) {
        return true;
      }
      return false;
    }
    if (state.rules.stacking === 'same_type') {
      if (face.kind === 'wild_99') return true;
      return isDrawStackCard(face) && getStackFamily(face.kind) === getStackFamily(state.pendingDraw.lastKind);
    }
    // no_mercy stacking: any draw card with drawValue >= lastDrawValue (color ignored)
    if (isDrawStackCard(face)) {
      return getDrawValue(face) >= state.pendingDraw.lastDrawValue;
    }
    return false;
  }

  // Normal play
  if (face.color === 'wild') return true;
  if (state.rules.preset === 'all_wild') return true;
  if (face.color === state.activeColor) return true;

  const top = getTopDiscard(state);
  if (!top) return true;
  const topFace = getActiveFace(top, state.side);

  if (face.kind === 'number' && topFace.kind === 'number' && face.value === topFace.value) {
    return true;
  }
  if (face.kind !== 'number' && face.kind === topFace.kind) {
    return true;
  }
  return false;
}

export function getPlayableCards(state: GameState, playerId: string): Card[] {
  const player = getPlayerById(state, playerId);
  if (!player || player.isEliminated) return [];
  if (state.drawnPlayableCardId && state.players[state.currentPlayerIndex]?.id === playerId) {
    return player.hand.filter((c) => c.id === state.drawnPlayableCardId);
  }
  return player.hand.filter((c) => canPlayCard(state, playerId, c));
}

export function canJumpInCard(state: GameState, playerId: string, card: Card): boolean {
  if (!state.rules.jumpIn) return false;
  if (state.phase !== 'playing') return false;
  if (state.pendingAction || state.pendingDraw) return false;
  const current = state.players[state.currentPlayerIndex];
  if (!current || current.id === playerId) return false;
  const player = getPlayerById(state, playerId);
  if (!player || player.isEliminated) return false;
  const top = getTopDiscard(state);
  if (!top) return false;
  const face = getActiveFace(card, state.side);
  const topFace = getActiveFace(top, state.side);
  if (face.color === 'wild' || topFace.color === 'wild') return false;
  if (face.color !== topFace.color) return false;
  if (face.kind !== topFace.kind) return false;
  if (face.kind === 'number' && face.value !== topFace.value) return false;
  return true;
}

function reshuffleDiscardIntoDraw(state: GameState, rng: RNG): void {
  if (state.discardPile.length <= 1) return;
  const top = state.discardPile[state.discardPile.length - 1];
  const rest = state.discardPile.slice(0, state.discardPile.length - 1);
  state.drawPile = shuffle([...state.drawPile, ...rest], rng);
  state.discardPile = [top];
}

let infiniteRefillSeq = 0;
function refillInfiniteDrawPile(state: GameState, rng: RNG): void {
  const tag = `inf_${state.roundNumber}_${state.turnNumber}_${++infiniteRefillSeq}_${Math.floor(rng() * 1e6)}`;
  const freshDeck = buildDeckForRules(state.rules, rng).map((c) => ({
    ...c,
    id: `${tag}_${c.id}`,
  }));
  state.drawPile = shuffle([...state.drawPile, ...freshDeck], rng);
  state.deckTotalCount += freshDeck.length;
}

function ensureDrawCardAvailable(state: GameState, rng: RNG): boolean {
  if (state.drawPile.length > 0) return true;
  reshuffleDiscardIntoDraw(state, rng);
  if (state.drawPile.length > 0) return true;
  if (state.rules.infiniteDrawPile) {
    refillInfiniteDrawPile(state, rng);
    return state.drawPile.length > 0;
  }
  return false;
}

function checkElimination(state: GameState, player: PlayerState, events: GameEvent[], rng: RNG): boolean {
  if (player.isEliminated) return true;
  if (state.rules.mercyThreshold <= 0) return false;
  if (player.hand.length >= state.rules.mercyThreshold) {
    eliminatePlayer(state, player, events, rng);
    return true;
  }
  return false;
}

function eliminatePlayer(state: GameState, player: PlayerState, events: GameEvent[], rng: RNG): void {
  if (player.isEliminated) return;
  const handCount = player.hand.length;
  // Insert eliminated player's hand underneath top discard card so deck count is conserved
  if (state.discardPile.length >= 1) {
    const top = state.discardPile[state.discardPile.length - 1];
    const under = state.discardPile.slice(0, state.discardPile.length - 1);
    state.discardPile = [...under, ...shuffle(player.hand, rng), top];
  } else {
    state.drawPile.push(...shuffle(player.hand, rng));
  }
  player.hand = [];
  player.isEliminated = true;
  player.calledUno = false;
  player.unoVulnerable = false;

  if (
    state.drawnTogether &&
    (state.drawnTogether.playerA === player.id || state.drawnTogether.playerB === player.id)
  ) {
    state.drawnTogether = null;
  }

  events.push({
    type: 'PLAYER_ELIMINATED',
    playerId: player.id,
    playerName: player.name,
    handCount,
  });
  pushLog(state, `${player.name} bị LOẠI (Mercy KO)!`);
}

function safeDrawCards(
  state: GameState,
  playerId: string,
  count: number,
  reason: string,
  events: GameEvent[],
  rng: RNG,
  skipLink = false
): Card[] {
  const player = getPlayerById(state, playerId);
  if (!player || player.isEliminated || count <= 0) return [];

  // Instant KO optimization for +99 when Mercy Rule is enabled (avoid pushing 99 DOM nodes)
  if (count >= 99 && state.rules.mercyThreshold > 0) {
    events.push({
      type: 'CARDS_DRAWN',
      playerId: player.id,
      playerName: player.name,
      count,
      reason,
    });
    eliminatePlayer(state, player, events, rng);
    return [];
  }

  const drawn: Card[] = [];
  const hardCap = state.rules.infiniteDrawPile
    ? 2000
    : Math.max(0, state.drawPile.length + Math.max(0, state.discardPile.length - 1));
  const actualMax = Math.min(count, hardCap);

  for (let i = 0; i < actualMax; i++) {
    if (!ensureDrawCardAvailable(state, rng)) {
      break;
    }
    const card = state.drawPile.pop()!;
    player.hand.push(card);
    drawn.push(card);
  }

  if (drawn.length > 0) {
    player.calledUno = false;
    player.unoVulnerable = false;
  }

  const isCappedByDeck = drawn.length < count;
  events.push({
    type: 'CARDS_DRAWN',
    playerId: player.id,
    playerName: player.name,
    count: drawn.length,
    ...(isCappedByDeck ? { requestedCount: count } : {}),
    reason,
    cards: drawn,
  });

  if (isCappedByDeck) {
    pushLog(
      state,
      drawn.length > 0
        ? `Cạn nọc! ${player.name} chỉ rút được ${drawn.length}/${count} lá (${reason}).`
        : `Cạn nọc! ${player.name} không thể rút thêm (0/${count} lá · ${reason}).`
    );
  } else if (drawn.length > 0) {
    pushLog(state, `${player.name} rút +${drawn.length} lá (${reason}).`);
  }

  checkElimination(state, player, events, rng);

  // Drawn Together linked draw (no recursion!)
  if (!skipLink && drawn.length > 0 && state.drawnTogether) {
    const { playerA, playerB } = state.drawnTogether;
    const partnerId = playerId === playerA ? playerB : playerId === playerB ? playerA : null;
    if (partnerId) {
      const partner = getPlayerById(state, partnerId);
      if (partner && !partner.isEliminated) {
        events.push({
          type: 'DRAWN_TOGETHER_TRIGGERED',
          primaryId: playerId,
          linkedId: partnerId,
          count: drawn.length,
        });
        safeDrawCards(state, partnerId, drawn.length, 'Drawn Together', events, rng, true);
      }
    }
  }

  return drawn;
}

function updateUnoStateAfterHandChange(state: GameState, player: PlayerState, events: GameEvent[]): void {
  if (player.isEliminated) return;
  if (player.hand.length === 1) {
    if (state.rules.unoRule === 'auto') {
      player.calledUno = true;
      player.unoVulnerable = false;
      events.push({ type: 'UNO_CALLED', playerId: player.id, playerName: player.name });
    } else if (!player.calledUno) {
      player.unoVulnerable = true;
    }
  } else {
    player.calledUno = false;
    player.unoVulnerable = false;
  }
}

function concludeRound(
  state: GameState,
  winner: PlayerState,
  reason: 'empty_hand' | 'last_standing',
  events: GameEvent[]
): void {
  const koBonus = reason === 'last_standing' ? 250 : 0;
  let roundPoints = koBonus;

  const standings = state.players.map((p) => {
    const handPoints = p.id === winner.id ? 0 : p.hand.reduce((sum, c) => sum + getCardPoints(getActiveFace(c, state.side)), 0);
    roundPoints += handPoints;
    return {
      playerId: p.id,
      name: p.name,
      cardsLeft: p.hand.length,
      handPoints,
      totalScore: p.score,
      isEliminated: p.isEliminated,
    };
  });

  winner.score += roundPoints;
  standings.forEach((s) => {
    if (s.playerId === winner.id) {
      s.totalScore = winner.score;
    }
  });
  standings.sort((a, b) => b.totalScore - a.totalScore || a.cardsLeft - b.cardsLeft);

  const matchWinnerId =
    state.rules.targetScore === 0
      ? winner.id
      : winner.score >= state.rules.targetScore
      ? winner.id
      : null;

  const result: RoundResult = {
    winnerId: winner.id,
    winnerName: winner.name,
    reason,
    roundPoints,
    koBonus,
    matchWinnerId,
    standings,
  };

  state.roundResult = result;
  state.pendingAction = null;
  state.pendingDraw = null;
  state.drawnPlayableCardId = null;
  state.winnerHistory.push(winner.id);
  state.phase = matchWinnerId ? 'game_over' : 'round_end';

  events.push({ type: 'ROUND_ENDED', result });
  pushLog(
    state,
    `${winner.name} thắng ván ${state.roundNumber} (+${roundPoints}đ${koBonus > 0 ? ', bao gồm KO +250đ' : ''})!`
  );
}

function checkWinConditions(state: GameState, events: GameEvent[]): boolean {
  if (state.phase !== 'playing') return true;
  const alive = getAlivePlayers(state);
  if (alive.length === 1) {
    concludeRound(state, alive[0], 'last_standing', events);
    return true;
  }
  const emptyPlayer = alive.find((p) => p.hand.length === 0);
  if (emptyPlayer) {
    concludeRound(state, emptyPlayer, 'empty_hand', events);
    return true;
  }
  return false;
}

function passTurn(state: GameState, steps: number, events: GameEvent[]): void {
  const fromId = state.players[state.currentPlayerIndex]?.id ?? '';
  const nextIdx = getNextAliveIndex(state, state.currentPlayerIndex, steps, state.direction);
  state.currentPlayerIndex = nextIdx;
  state.turnNumber += 1;
  state.turnStartedAt = Date.now();
  state.drawnPlayableCardId = null;
  const toId = state.players[nextIdx]?.id ?? '';
  events.push({ type: 'TURN_PASSED', fromId, toId });
}

function executeColorRoulette(
  state: GameState,
  victim: PlayerState,
  targetColor: ActiveColor,
  events: GameEvent[],
  rng: RNG
): void {
  const revealed: Card[] = [];
  const hardCap = state.rules.infiniteDrawPile
    ? 200
    : Math.max(0, state.drawPile.length + Math.max(0, state.discardPile.length - 1));

  for (let i = 0; i < hardCap; i++) {
    if (!ensureDrawCardAvailable(state, rng)) break;

    const card = state.drawPile.pop()!;
    revealed.push(card);
    victim.hand.push(card);

    const face = getActiveFace(card, state.side);
    // Wild cards do NOT stop roulette!
    if (face.color !== 'wild' && face.color === targetColor) {
      break;
    }
  }

  state.activeColor = targetColor;
  events.push({
    type: 'ROULETTE_REVEAL',
    victimId: victim.id,
    victimName: victim.name,
    targetColor,
    revealed,
    count: revealed.length,
  });
  pushLog(state, `${victim.name} xoay Color Roulette (${COLOR_LABELS_VI[targetColor]}) → rút +${revealed.length} lá!`);

  victim.calledUno = false;
  victim.unoVulnerable = false;
  checkElimination(state, victim, events, rng);

  // Drawn together triggers on roulette draw too
  if (state.drawnTogether && revealed.length > 0) {
    const { playerA, playerB } = state.drawnTogether;
    const partnerId = victim.id === playerA ? playerB : victim.id === playerB ? playerA : null;
    if (partnerId) {
      const partner = getPlayerById(state, partnerId);
      if (partner && !partner.isEliminated) {
        events.push({
          type: 'DRAWN_TOGETHER_TRIGGERED',
          primaryId: victim.id,
          linkedId: partnerId,
          count: revealed.length,
        });
        safeDrawCards(state, partnerId, revealed.length, 'Drawn Together', events, rng, true);
      }
    }
  }
}

function swapHands(state: GameState, pA: PlayerState, pB: PlayerState, events: GameEvent[]): void {
  const tmp = pA.hand;
  pA.hand = pB.hand;
  pB.hand = tmp;
  pA.calledUno = false;
  pA.unoVulnerable = false;
  pB.calledUno = false;
  pB.unoVulnerable = false;
  updateUnoStateAfterHandChange(state, pA, events);
  updateUnoStateAfterHandChange(state, pB, events);
  events.push({ type: 'HANDS_SWAPPED', playerA: pA.id, playerB: pB.id });
  pushLog(state, `${pA.name} đổi bài với ${pB.name}!`);
}

function passAllHands(state: GameState, events: GameEvent[]): void {
  const alive = getAlivePlayers(state);
  if (alive.length < 2) return;
  const orderIndices = state.players
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => !p.isEliminated)
    .map(({ idx }) => idx);

  const hands = orderIndices.map((idx) => state.players[idx].hand);
  const n = orderIndices.length;
  for (let i = 0; i < n; i++) {
    const targetPos = (i + state.direction + n) % n;
    const targetPlayer = state.players[orderIndices[targetPos]];
    targetPlayer.hand = hands[i];
    targetPlayer.calledUno = false;
    targetPlayer.unoVulnerable = false;
    updateUnoStateAfterHandChange(state, targetPlayer, events);
  }
  events.push({ type: 'HANDS_PASSED_ALL', direction: state.direction });
  pushLog(state, `Tất cả chuyền tay bài theo chiều ${state.direction === 1 ? 'thuận' : 'ngược'}!`);
}

function shuffleAllHands(state: GameState, startPlayerIndex: number, events: GameEvent[], rng: RNG): void {
  const alive = getAlivePlayers(state);
  if (alive.length < 2) return;
  const pool: Card[] = [];
  for (const p of alive) {
    pool.push(...p.hand);
    p.hand = [];
    p.calledUno = false;
    p.unoVulnerable = false;
  }
  const mixed = shuffle(pool, rng);
  let cursorIdx = getNextAliveIndex(state, startPlayerIndex, 1, state.direction);
  for (const card of mixed) {
    state.players[cursorIdx].hand.push(card);
    cursorIdx = getNextAliveIndex(state, cursorIdx, 1, state.direction);
  }
  for (const p of alive) {
    updateUnoStateAfterHandChange(state, p, events);
  }
  events.push({ type: 'HANDS_SHUFFLED' });
  pushLog(state, `Wild Shuffle Hands! Gom & chia đều lại ${mixed.length} lá bài!`);
}

export function createLobbyState(
  roomCode: string,
  hostPlayer: { id: string; name: string; avatarId: number },
  rules: RulesConfig
): GameState {
  return {
    phase: 'lobby',
    roomCode,
    rules: { ...rules, expansions: { ...rules.expansions } },
    side: 'light',
    players: [
      {
        id: hostPlayer.id,
        name: hostPlayer.name,
        avatarId: hostPlayer.avatarId,
        isBot: false,
        isHost: true,
        connected: true,
        hand: [],
        score: 0,
        calledUno: false,
        unoVulnerable: false,
        isEliminated: false,
      },
    ],
    drawPile: [],
    discardPile: [],
    currentPlayerIndex: 0,
    direction: 1,
    activeColor: 'red',
    pendingDraw: null,
    pendingAction: null,
    drawnTogether: null,
    drawnPlayableCardId: null,
    lastPlayedCard: null,
    lastPlayedBy: null,
    roundNumber: 0,
    turnNumber: 0,
    turnStartedAt: Date.now(),
    deckTotalCount: 0,
    roundResult: null,
    winnerHistory: [],
    actionLog: [],
  };
}

export function startNewRound(state: GameState, rng: RNG = Math.random): EngineResult {
  const next = cloneState(state);
  const events: GameEvent[] = [];

  if (next.players.length < 2) {
    return { state, events, error: 'Cần ít nhất 2 người chơi để bắt đầu.' };
  }

  const deck = buildDeckForRules(next.rules, rng);
  next.deckTotalCount = deck.length;
  next.side = 'light';
  next.direction = 1;
  next.pendingDraw = null;
  next.pendingAction = null;
  next.drawnTogether = null;
  next.drawnPlayableCardId = null;
  next.roundResult = null;
  next.roundNumber = next.phase === 'lobby' || next.phase === 'game_over' ? 1 : next.roundNumber + 1;
  next.turnNumber = 1;
  next.turnStartedAt = Date.now();
  next.phase = 'playing';

  if (next.roundNumber === 1) {
    next.players.forEach((p) => {
      p.score = 0;
    });
    next.winnerHistory = [];
  }

  next.players.forEach((p) => {
    p.hand = [];
    p.calledUno = false;
    p.unoVulnerable = false;
    p.isEliminated = false;
  });

  // Deal configurable starting cards (clamped 4..15, always leaving >= 1 card for starter discard)
  const rawStart = Number(next.rules.startingCards);
  const dealCount = Number.isFinite(rawStart) ? Math.max(4, Math.min(15, Math.round(rawStart))) : 7;
  for (let i = 0; i < dealCount; i++) {
    for (const p of next.players) {
      if (deck.length > 1) {
        p.hand.push(deck.pop()!);
      }
    }
  }

  // Pick a clean starter card (prefer number card)
  let starterIdx = deck.findIndex((c) => c.light.kind === 'number');
  if (starterIdx === -1) starterIdx = deck.length - 1;
  const starterCard = deck.splice(starterIdx, 1)[0];

  next.drawPile = deck;
  next.discardPile = [starterCard];
  next.lastPlayedCard = starterCard;
  next.lastPlayedBy = null;

  const starterFace = getActiveFace(starterCard, 'light');
  next.activeColor = starterFace.color === 'wild' ? LIGHT_COLORS[Math.floor(rng() * 4)] : (starterFace.color as ActiveColor);

  next.currentPlayerIndex = Math.floor(rng() * next.players.length);
  next.actionLog = [`Ván ${next.roundNumber} bắt đầu (${next.deckTotalCount} lá)!`];

  events.push({
    type: 'GAME_STARTED',
    deckCount: next.deckTotalCount,
    preset: next.rules.preset,
  });

  return { state: next, events };
}

function resolveAfterCardPlay(
  state: GameState,
  caster: PlayerState,
  card: Card,
  face: CardFace,
  prevActiveColor: ActiveColor,
  chosenColor: ActiveColor | undefined,
  targetId: string | undefined,
  secondTargetId: string | undefined,
  hadMatchingColorBeforePlay: boolean,
  events: GameEvent[],
  rng: RNG
): void {
  const aliveCount = getAlivePlayers(state).length;
  const casterIdx = getPlayerIndexById(state, caster.id);
  const sideColors = getSideColors(state.side);

  // Set base color if colored card
  if (face.color !== 'wild') {
    state.activeColor = face.color as ActiveColor;
  }

  // Update UNO status for caster (unless card will end game or add cards)
  updateUnoStateAfterHandChange(state, caster, events);

  // Handle Discard All first (can immediately win round!)
  if (face.kind === 'discard_all' && face.color !== 'wild') {
    const matching = caster.hand.filter((c) => getActiveFace(c, state.side).color === face.color);
    if (matching.length > 0) {
      caster.hand = caster.hand.filter((c) => getActiveFace(c, state.side).color !== face.color);
      // Place discarded cards UNDER the discard_all top card
      const top = state.discardPile.pop()!;
      state.discardPile.push(...matching, top);
      events.push({
        type: 'DISCARD_ALL',
        playerId: caster.id,
        color: face.color as ActiveColor,
        count: matching.length,
      });
      pushLog(state, `${caster.name} xả sạch ${matching.length} lá màu ${COLOR_LABELS_VI[face.color as ActiveColor]}!`);
      updateUnoStateAfterHandChange(state, caster, events);
    }
    if (checkWinConditions(state, events)) return;
    passTurn(state, 1, events);
    return;
  }

  // Handle NO U card
  if (face.kind === 'wild_no_u') {
    if (state.pendingDraw && state.pendingDraw.amount > 0) {
      const reflectAmount = state.pendingDraw.amount;
      const attackerId = state.pendingDraw.attackerId;
      state.direction = state.direction === 1 ? -1 : 1;
      events.push({ type: 'DIRECTION_REVERSED', direction: state.direction });
      const targetPlayer = getPlayerById(state, attackerId);
      const safeTargetId =
        targetPlayer && !targetPlayer.isEliminated && attackerId !== caster.id
          ? attackerId
          : state.players[getNextAliveIndex(state, casterIdx, 1)].id;

      state.pendingDraw = {
        amount: reflectAmount,
        lastKind: state.pendingDraw.lastKind,
        lastDrawValue: state.pendingDraw.lastDrawValue,
        attackerId: caster.id,
      };
      events.push({
        type: 'NO_U_REFLECTED',
        fromId: caster.id,
        toId: safeTargetId,
        amount: reflectAmount,
      });
      pushLog(state, `${caster.name} tung NO U!! Phản đòn +${reflectAmount} ngược lại!`);

      if (chosenColor && sideColors.includes(chosenColor)) {
        state.activeColor = chosenColor;
        events.push({ type: 'COLOR_CHANGED', color: chosenColor, playerId: caster.id });
        if (checkWinConditions(state, events)) return;
        state.currentPlayerIndex = getPlayerIndexById(state, safeTargetId);
        state.turnNumber += 1;
        state.turnStartedAt = Date.now();
        state.drawnPlayableCardId = null;
        return;
      }

      state.pendingAction = {
        type: 'choose_color',
        playerId: caster.id,
        cardId: card.id,
        purpose: 'no_u_reflect',
        afterDraw: reflectAmount,
        nextVictimId: safeTargetId,
      };
      return;
    } else {
      // Played normally as Wild + Reverse
      state.direction = state.direction === 1 ? -1 : 1;
      events.push({ type: 'DIRECTION_REVERSED', direction: state.direction });
      if (chosenColor && sideColors.includes(chosenColor)) {
        state.activeColor = chosenColor;
        events.push({ type: 'COLOR_CHANGED', color: chosenColor, playerId: caster.id });
        if (checkWinConditions(state, events)) return;
        passTurn(state, aliveCount === 2 ? 2 : 1, events);
        return;
      }
      state.pendingAction = {
        type: 'choose_color',
        playerId: caster.id,
        cardId: card.id,
        purpose: 'wild',
        isReverse: true,
      };
      return;
    }
  }

  // Handle WILD +99 Mythic
  if (face.kind === 'wild_99') {
    const newAmount = (state.pendingDraw?.amount ?? 0) + 99;
    const nextIdx = getNextAliveIndex(state, casterIdx, 1);
    const targetPlayer = state.players[nextIdx];
    const instantKO = state.rules.mercyThreshold > 0;

    state.pendingDraw = {
      amount: newAmount,
      lastKind: 'wild_99',
      lastDrawValue: 99,
      attackerId: caster.id,
    };
    events.push({ type: 'STACK_UPDATED', amount: newAmount, lastKind: 'wild_99' });
    events.push({
      type: 'MYTHIC_99',
      playerId: caster.id,
      targetId: targetPlayer.id,
      totalStack: newAmount,
      instantKO,
    });
    pushLog(state, `${caster.name} thả WILD +99!! Stack: +${newAmount}!`);

    // If caster has 0 cards left, resolve penalty immediately on next victim and end round
    if (caster.hand.length === 0) {
      safeDrawCards(state, targetPlayer.id, newAmount, 'WILD +99!', events, rng);
      state.pendingDraw = null;
      checkWinConditions(state, events);
      return;
    }

    if (chosenColor && sideColors.includes(chosenColor)) {
      state.activeColor = chosenColor;
      events.push({ type: 'COLOR_CHANGED', color: chosenColor, playerId: caster.id });
      passTurn(state, 1, events);
      return;
    }

    state.pendingAction = {
      type: 'choose_color',
      playerId: caster.id,
      cardId: card.id,
      purpose: 'stack_wild',
      afterDraw: newAmount,
      nextVictimId: targetPlayer.id,
    };
    return;
  }

  // Handle Wild Reverse Draw 4 (with 2-player self-reflect edge case!)
  if (face.kind === 'wild_reverse_draw4') {
    state.direction = state.direction === 1 ? -1 : 1;
    events.push({ type: 'DIRECTION_REVERSED', direction: state.direction });
    const newAmount = (state.pendingDraw?.amount ?? 0) + 4;
    state.pendingDraw = {
      amount: newAmount,
      lastKind: 'wild_reverse_draw4',
      lastDrawValue: 4,
      attackerId: caster.id,
    };
    events.push({ type: 'STACK_UPDATED', amount: newAmount, lastKind: 'wild_reverse_draw4' });

    // In 2-player mode: reverse flips direction, skips opponent, reflects BACK TO CASTER!
    const victimIdx = aliveCount === 2 ? casterIdx : getNextAliveIndex(state, casterIdx, 1);
    const victim = state.players[victimIdx];
    if (aliveCount === 2) {
      pushLog(state, `Wild Reverse +4 ở bàn 2 người → phản ngược về ${caster.name}!`);
    }

    if (caster.hand.length === 0) {
      safeDrawCards(state, victim.id, newAmount, 'Wild Reverse +4', events, rng);
      state.pendingDraw = null;
      checkWinConditions(state, events);
      return;
    }

    if (chosenColor && sideColors.includes(chosenColor)) {
      state.activeColor = chosenColor;
      events.push({ type: 'COLOR_CHANGED', color: chosenColor, playerId: caster.id });
      state.currentPlayerIndex = victimIdx;
      state.turnNumber += 1;
      state.turnStartedAt = Date.now();
      state.drawnPlayableCardId = null;
      return;
    }

    state.pendingAction = {
      type: 'choose_color',
      playerId: caster.id,
      cardId: card.id,
      purpose: 'stack_wild',
      afterDraw: newAmount,
      nextVictimId: victim.id,
    };
    return;
  }

  // Handle Wild Draw 2/4/6/10
  if (
    face.kind === 'wild_draw2' ||
    face.kind === 'wild_draw4' ||
    face.kind === 'wild_draw6' ||
    face.kind === 'wild_draw10'
  ) {
    const val = getDrawValue(face);
    const wasStacking = state.pendingDraw !== null && state.pendingDraw.amount > 0;
    const newAmount = (state.pendingDraw?.amount ?? 0) + val;
    const nextIdx = getNextAliveIndex(state, casterIdx, 1);
    const victim = state.players[nextIdx];

    // If caster empties hand on draw card: still apply penalty to next player then conclude
    if (caster.hand.length === 0) {
      safeDrawCards(state, victim.id, newAmount, `+${val}`, events, rng);
      state.pendingDraw = null;
      checkWinConditions(state, events);
      return;
    }

    const canChallengeThis =
      !wasStacking &&
      state.rules.wildDraw4Challenge &&
      state.rules.stacking === 'off' &&
      (face.kind === 'wild_draw4' || (state.rules.preset === 'flip' && face.kind === 'wild_draw2'));

    if (!canChallengeThis) {
      state.pendingDraw = {
        amount: newAmount,
        lastKind: face.kind,
        lastDrawValue: val,
        attackerId: caster.id,
      };
      events.push({ type: 'STACK_UPDATED', amount: newAmount, lastKind: face.kind });
    }

    const finalizeColor = (color: ActiveColor) => {
      state.activeColor = color;
      events.push({ type: 'COLOR_CHANGED', color, playerId: caster.id });
      if (canChallengeThis) {
        state.turnStartedAt = Date.now();
        state.pendingAction = {
          type: 'challenge_w4',
          challengerId: victim.id,
          accusedId: caster.id,
          penalty: val,
          prevColor: prevActiveColor,
          guilty: hadMatchingColorBeforePlay,
          cardId: card.id,
        };
      } else {
        passTurn(state, 1, events);
      }
    };

    if (chosenColor && sideColors.includes(chosenColor)) {
      finalizeColor(chosenColor);
      return;
    }

    if (canChallengeThis) {
      state.pendingDraw = null;
      state.turnStartedAt = Date.now();
      state.pendingAction = {
        type: 'choose_color',
        playerId: caster.id,
        cardId: card.id,
        purpose: 'wild',
        afterDraw: val,
        nextVictimId: victim.id,
      };
      (state.pendingAction as { _challengePrevColor?: ActiveColor; _challengeGuilty?: boolean })._challengePrevColor = prevActiveColor;
      (state.pendingAction as { _challengePrevColor?: ActiveColor; _challengeGuilty?: boolean })._challengeGuilty = hadMatchingColorBeforePlay;
      return;
    }

    state.pendingAction = {
      type: 'choose_color',
      playerId: caster.id,
      cardId: card.id,
      purpose: 'stack_wild',
      afterDraw: newAmount,
      nextVictimId: victim.id,
    };
    return;
  }

  // Handle Wild Color Roulette (NEXT player chooses color!)
  if (face.kind === 'wild_color_roulette') {
    const nextIdx = getNextAliveIndex(state, casterIdx, 1);
    const victim = state.players[nextIdx];
    if (checkWinConditions(state, events)) return;
    state.turnStartedAt = Date.now();
    state.pendingAction = {
      type: 'choose_color',
      playerId: victim.id,
      cardId: card.id,
      purpose: 'roulette_victim',
      nextVictimId: victim.id,
    };
    pushLog(state, `${caster.name} tung Color Roulette! ${victim.name} phải chọn màu xoay nọc!`);
    return;
  }

  // Handle Flip Dark Wild Draw Color (CASTER chooses color, next player draws until match!)
  if (face.kind === 'wild_draw_color') {
    const nextIdx = getNextAliveIndex(state, casterIdx, 1);
    const victim = state.players[nextIdx];
    if (chosenColor && sideColors.includes(chosenColor)) {
      executeColorRoulette(state, victim, chosenColor, events, rng);
      if (checkWinConditions(state, events)) return;
      passTurn(state, 2, events);
      return;
    }
    state.pendingAction = {
      type: 'choose_color',
      playerId: caster.id,
      cardId: card.id,
      purpose: 'draw_color_caster',
      nextVictimId: victim.id,
    };
    return;
  }

  // Handle colored Draw cards (draw1, draw2, draw4, draw5, reverse_draw2)
  if (
    face.kind === 'draw1' ||
    face.kind === 'draw2' ||
    face.kind === 'draw4' ||
    face.kind === 'draw5' ||
    face.kind === 'reverse_draw2'
  ) {
    if (face.kind === 'reverse_draw2') {
      state.direction = state.direction === 1 ? -1 : 1;
      events.push({ type: 'DIRECTION_REVERSED', direction: state.direction });
    }
    const val = getDrawValue(face);
    const newAmount = (state.pendingDraw?.amount ?? 0) + val;
    const nextIdx = getNextAliveIndex(state, casterIdx, 1);
    const victim = state.players[nextIdx];

    if (caster.hand.length === 0) {
      safeDrawCards(state, victim.id, newAmount, `+${val}`, events, rng);
      state.pendingDraw = null;
      checkWinConditions(state, events);
      return;
    }

    state.pendingDraw = {
      amount: newAmount,
      lastKind: face.kind,
      lastDrawValue: val,
      attackerId: caster.id,
    };
    events.push({ type: 'STACK_UPDATED', amount: newAmount, lastKind: face.kind });
    passTurn(state, 1, events);
    return;
  }

  // Handle Skip / Skip Everyone / Wild Skip / Wild Skip Two / Reverse Skip
  if (face.kind === 'skip' || face.kind === 'wild_skip') {
    if (checkWinConditions(state, events)) return;
    const skipped = state.players[getNextAliveIndex(state, casterIdx, 1)];
    events.push({ type: 'PLAYER_SKIPPED', playerId: skipped.id, playerName: skipped.name });
    pushLog(state, `${skipped.name} bị bỏ lượt!`);
    passTurn(state, 2, events);
    return;
  }

  if (face.kind === 'skip_everyone') {
    if (checkWinConditions(state, events)) return;
    events.push({ type: 'PLAYER_SKIPPED', playerId: caster.id, playerName: caster.name, everyone: true });
    pushLog(state, `${caster.name} đánh Skip Everyone — được đi tiếp!`);
    passTurn(state, aliveCount, events);
    return;
  }

  if (face.kind === 'wild_skip_two') {
    if (checkWinConditions(state, events)) return;
    const s1 = state.players[getNextAliveIndex(state, casterIdx, 1)];
    const s2 = state.players[getNextAliveIndex(state, casterIdx, 2)];
    events.push({ type: 'PLAYER_SKIPPED', playerId: s1.id, playerName: s1.name });
    if (aliveCount > 2) {
      events.push({ type: 'PLAYER_SKIPPED', playerId: s2.id, playerName: s2.name });
      pushLog(state, `${s1.name} và ${s2.name} bị bỏ lượt!`);
      passTurn(state, 3, events);
    } else {
      pushLog(state, `${s1.name} bị bỏ lượt!`);
      passTurn(state, 2, events);
    }
    return;
  }

  if (face.kind === 'reverse' || face.kind === 'wild_reverse') {
    state.direction = state.direction === 1 ? -1 : 1;
    events.push({ type: 'DIRECTION_REVERSED', direction: state.direction });
    pushLog(state, `Đổi chiều đánh (${state.direction === 1 ? 'thuận' : 'ngược'} kim đồng hồ)!`);
    if (checkWinConditions(state, events)) return;
    // In 2-player games, Reverse acts like Skip (caster goes again)
    passTurn(state, aliveCount === 2 ? 2 : 1, events);
    return;
  }

  if (face.kind === 'reverse_skip') {
    state.direction = state.direction === 1 ? -1 : 1;
    events.push({ type: 'DIRECTION_REVERSED', direction: state.direction });
    if (checkWinConditions(state, events)) return;
    const skipped = state.players[getNextAliveIndex(state, casterIdx, 1)];
    events.push({ type: 'PLAYER_SKIPPED', playerId: skipped.id, playerName: skipped.name });
    pushLog(state, `Reverse + Skip! ${skipped.name} bị mất lượt!`);
    passTurn(state, 2, events);
    return;
  }

  // Handle Flip!
  if (face.kind === 'flip') {
    const newSide: CardSide = state.side === 'light' ? 'dark' : 'light';
    state.side = newSide;
    const newTopFace = getActiveFace(card, newSide);
    const colors = getSideColors(newSide);
    state.activeColor = newTopFace.color === 'wild' ? colors[0] : (newTopFace.color as ActiveColor);
    events.push({ type: 'SIDE_FLIPPED', side: newSide, newColor: state.activeColor });
    pushLog(state, `FLIP!! Lật toàn bàn sang mặt ${newSide === 'dark' ? 'TỐI NEON' : 'SÁNG'}!`);
    if (checkWinConditions(state, events)) return;
    passTurn(state, 1, events);
    return;
  }

  // Handle Wild Targeted Draw 2 (opponent draws 2, does NOT lose turn!)
  if (face.kind === 'wild_targeted_draw2') {
    if (checkWinConditions(state, events)) return;
    if (targetId && targetId !== caster.id) {
      const target = getPlayerById(state, targetId);
      if (target && !target.isEliminated) {
        safeDrawCards(state, targetId, 2, 'Targeted +2', events, rng);
        if (checkWinConditions(state, events)) return;
        passTurn(state, 1, events);
        return;
      }
    }
    state.pendingAction = {
      type: 'select_target',
      playerId: caster.id,
      purpose: 'targeted_draw2',
      cardId: card.id,
    };
    return;
  }

  // Handle Wild Forced Swap
  if (face.kind === 'wild_forced_swap') {
    if (checkWinConditions(state, events)) return;
    const opponents = getAlivePlayers(state).filter((p) => p.id !== caster.id);
    if (opponents.length === 1) {
      swapHands(state, caster, opponents[0], events);
      if (checkWinConditions(state, events)) return;
      passTurn(state, 1, events);
      return;
    }
    if (targetId && targetId !== caster.id) {
      const target = getPlayerById(state, targetId);
      if (target && !target.isEliminated) {
        swapHands(state, caster, target, events);
        if (checkWinConditions(state, events)) return;
        passTurn(state, 1, events);
        return;
      }
    }
    state.pendingAction = {
      type: 'select_target',
      playerId: caster.id,
      purpose: 'forced_swap',
      cardId: card.id,
    };
    return;
  }

  // Handle Wild Shuffle Hands
  if (face.kind === 'wild_shuffle') {
    if (checkWinConditions(state, events)) return;
    shuffleAllHands(state, casterIdx, events, rng);
    if (chosenColor && sideColors.includes(chosenColor)) {
      state.activeColor = chosenColor;
      events.push({ type: 'COLOR_CHANGED', color: chosenColor, playerId: caster.id });
      passTurn(state, 1, events);
      return;
    }
    state.pendingAction = {
      type: 'choose_color',
      playerId: caster.id,
      cardId: card.id,
      purpose: 'wild',
    };
    return;
  }

  // Handle Wild Customizable
  if (face.kind === 'wild_custom') {
    if (checkWinConditions(state, events)) return;
    if (state.rules.customWildEffect === 'reverse_all_draw1') {
      state.direction = state.direction === 1 ? -1 : 1;
      events.push({ type: 'DIRECTION_REVERSED', direction: state.direction });
      for (const p of getAlivePlayers(state)) {
        if (p.id !== caster.id) {
          safeDrawCards(state, p.id, 1, 'Wild Tùy Chỉnh', events, rng);
        }
      }
      if (checkWinConditions(state, events)) return;
    } else if (state.rules.customWildEffect === 'choose_skip_all') {
      events.push({ type: 'PLAYER_SKIPPED', playerId: caster.id, playerName: caster.name, everyone: true });
    } else if (state.rules.customWildEffect === 'swap_with_leader') {
      const others = getAlivePlayers(state).filter((p) => p.id !== caster.id);
      if (others.length > 0) {
        const fewest = others.reduce((min, p) => (p.hand.length < min.hand.length ? p : min), others[0]);
        swapHands(state, caster, fewest, events);
      }
      if (checkWinConditions(state, events)) return;
    }

    if (chosenColor && sideColors.includes(chosenColor)) {
      state.activeColor = chosenColor;
      events.push({ type: 'COLOR_CHANGED', color: chosenColor, playerId: caster.id });
      passTurn(state, state.rules.customWildEffect === 'choose_skip_all' ? aliveCount : 1, events);
      return;
    }
    state.pendingAction = {
      type: 'choose_color',
      playerId: caster.id,
      cardId: card.id,
      purpose: 'wild',
      targetAfterColor: 'none',
    };
    return;
  }

  // Handle Wild Drawn Together
  if (face.kind === 'wild_drawn_together') {
    if (checkWinConditions(state, events)) return;
    const alive = getAlivePlayers(state);
    if (alive.length === 2) {
      state.drawnTogether = { playerA: alive[0].id, playerB: alive[1].id };
      events.push({ type: 'DRAWN_TOGETHER_LINKED', playerA: alive[0].id, playerB: alive[1].id });
      pushLog(state, `${alive[0].name} và ${alive[1].name} bị nối dây Drawn Together!`);
      passTurn(state, 1, events);
      return;
    }
    if (targetId && secondTargetId && targetId !== secondTargetId) {
      state.drawnTogether = { playerA: targetId, playerB: secondTargetId };
      events.push({ type: 'DRAWN_TOGETHER_LINKED', playerA: targetId, playerB: secondTargetId });
      passTurn(state, 1, events);
      return;
    }
    state.pendingAction = {
      type: 'select_target',
      playerId: caster.id,
      purpose: 'drawn_together_1',
      cardId: card.id,
    };
    return;
  }

  // Handle Wild Point Taken
  if (face.kind === 'wild_point_taken') {
    state.drawnTogether = null;
    if (checkWinConditions(state, events)) return;
    state.pendingAction = {
      type: 'point_taken',
      initiatorId: caster.id,
      votes: {},
    };
    events.push({ type: 'POINT_TAKEN_STARTED', initiatorId: caster.id });
    pushLog(state, `${caster.name} kích hoạt Point Taken! Mọi người chỉ tay!`);
    return;
  }

  // Handle plain Wild
  if (face.kind === 'wild') {
    if (checkWinConditions(state, events)) return;
    if (chosenColor && sideColors.includes(chosenColor)) {
      state.activeColor = chosenColor;
      events.push({ type: 'COLOR_CHANGED', color: chosenColor, playerId: caster.id });
      passTurn(state, 1, events);
      return;
    }
    state.pendingAction = {
      type: 'choose_color',
      playerId: caster.id,
      cardId: card.id,
      purpose: 'wild',
    };
    return;
  }

  // Handle Number cards (with 7-0 rule!)
  if (face.kind === 'number') {
    if (checkWinConditions(state, events)) return;
    if (state.rules.sevenZero && face.value === 0) {
      passAllHands(state, events);
      if (checkWinConditions(state, events)) return;
      passTurn(state, 1, events);
      return;
    }
    if (state.rules.sevenZero && face.value === 7) {
      const opponents = getAlivePlayers(state).filter((p) => p.id !== caster.id);
      if (opponents.length === 1) {
        swapHands(state, caster, opponents[0], events);
        if (checkWinConditions(state, events)) return;
        passTurn(state, 1, events);
        return;
      }
      if (targetId && targetId !== caster.id) {
        const target = getPlayerById(state, targetId);
        if (target && !target.isEliminated) {
          swapHands(state, caster, target, events);
          if (checkWinConditions(state, events)) return;
          passTurn(state, 1, events);
          return;
        }
      }
      state.pendingAction = {
        type: 'select_target',
        playerId: caster.id,
        purpose: 'swap_7',
        cardId: card.id,
      };
      return;
    }
  }

  if (checkWinConditions(state, events)) return;
  passTurn(state, 1, events);
}

function resolvePointTaken(state: GameState, events: GameEvent[], rng: RNG): void {
  if (!state.pendingAction || state.pendingAction.type !== 'point_taken') return;
  const votes = state.pendingAction.votes;
  const alive = getAlivePlayers(state);

  // Fill any missing votes deterministically with RNG
  for (const p of alive) {
    if (!votes[p.id]) {
      const others = alive.filter((o) => o.id !== p.id);
      if (others.length > 0) {
        votes[p.id] = others[Math.floor(rng() * others.length)].id;
      }
    }
  }

  const counts: Record<string, number> = {};
  for (const voter of alive) {
    const target = votes[voter.id];
    if (target) {
      counts[target] = Math.min(5, (counts[target] ?? 0) + 1);
    }
  }

  state.pendingAction = null;
  events.push({ type: 'POINT_TAKEN_RESOLVED', counts });

  for (const p of alive) {
    const n = counts[p.id] ?? 0;
    if (n > 0) {
      safeDrawCards(state, p.id, n, `Point Taken (${n} ngón)`, events, rng);
    }
  }

  if (checkWinConditions(state, events)) return;
  passTurn(state, 1, events);
}

export function applyAction(state: GameState, action: GameAction, rng: RNG = Math.random): EngineResult {
  if (action.type === 'START_GAME' || action.type === 'NEXT_ROUND') {
    return startNewRound(state, rng);
  }

  if (action.type === 'EMOTE') {
    const next = cloneState(state);
    const player = getPlayerById(next, action.playerId);
    if (!player) return { state, events: [], error: 'Không tìm thấy người chơi' };
    player.lastEmote = { emoji: action.emoji, ts: Date.now() };
    return {
      state: next,
      events: [{ type: 'EMOTE', playerId: action.playerId, emoji: action.emoji }],
    };
  }

  if (state.phase !== 'playing') {
    return { state, events: [], error: 'Ván chơi chưa bắt đầu hoặc đã kết thúc' };
  }

  const next = cloneState(state);
  const events: GameEvent[] = [];

  if (action.type === 'CALL_UNO') {
    const player = getPlayerById(next, action.playerId);
    if (!player || player.isEliminated) return { state, events: [] };
    if (player.hand.length <= 2) {
      player.calledUno = true;
      player.unoVulnerable = false;
      events.push({ type: 'UNO_CALLED', playerId: player.id, playerName: player.name });
      pushLog(next, `${player.name} hô UNO!`);
    }
    return { state: next, events };
  }

  if (action.type === 'CATCH_UNO') {
    const catcher = getPlayerById(next, action.playerId);
    const victim = getPlayerById(next, action.targetId);
    if (!catcher || !victim || victim.isEliminated || catcher.id === victim.id) {
      return { state, events: [] };
    }
    if (victim.unoVulnerable && victim.hand.length === 1 && !victim.calledUno) {
      victim.unoVulnerable = false;
      events.push({
        type: 'UNO_CAUGHT',
        catcherId: catcher.id,
        victimId: victim.id,
        victimName: victim.name,
      });
      pushLog(next, `${catcher.name} bắt lỗi quên hô UNO của ${victim.name} (+2 lá)!`);
      safeDrawCards(next, victim.id, 2, 'Quên hô UNO!', events, rng);
      checkWinConditions(next, events);
      return { state: next, events };
    }
    return { state, events: [], error: 'Đối thủ không ở trạng thái quên UNO' };
  }

  if (action.type === 'JUMP_IN') {
    if (!next.rules.jumpIn) return { state, events: [], error: 'Jump-In đang tắt' };
    if (next.pendingAction || next.pendingDraw) return { state, events: [], error: 'Không thể Jump-In lúc này' };
    const player = getPlayerById(next, action.playerId);
    if (!player || player.isEliminated) return { state, events: [] };
    const cardIdx = player.hand.findIndex((c) => c.id === action.cardId);
    if (cardIdx === -1) return { state, events: [], error: 'Không tìm thấy lá bài' };
    const card = player.hand[cardIdx];

    if (!canJumpInCard(next, action.playerId, card)) {
      events.push({ type: 'JUMP_IN_FAILED', playerId: player.id, playerName: player.name });
      pushLog(next, `${player.name} Jump-In sai → phạt +1 lá!`);
      safeDrawCards(next, player.id, 1, 'Phạt Jump-In sai', events, rng);
      checkWinConditions(next, events);
      return { state: next, events };
    }

    // Valid Jump-In!
    const prevColor = next.activeColor;
    const face = getActiveFace(card, next.side);
    const hadMatch = player.hand.some((c) => c.id !== card.id && getActiveFace(c, next.side).color === prevColor);
    player.hand.splice(cardIdx, 1);
    next.discardPile.push(card);
    next.lastPlayedCard = card;
    next.lastPlayedBy = player.id;
    next.currentPlayerIndex = getPlayerIndexById(next, player.id);
    next.drawnPlayableCardId = null;

    events.push({ type: 'CARD_PLAYED', playerId: player.id, playerName: player.name, card, face, isJumpIn: true });
    pushLog(next, `${player.name} chen ngang JUMP-IN!`);
    resolveAfterCardPlay(next, player, card, face, prevColor, action.chosenColor, undefined, undefined, hadMatch, events, rng);
    return { state: next, events };
  }

  // Pending Action handlers
  if (action.type === 'POINT_TAKEN_VOTE') {
    if (!next.pendingAction || next.pendingAction.type !== 'point_taken') {
      return { state, events: [], error: 'Không ở pha Point Taken' };
    }
    const voter = getPlayerById(next, action.playerId);
    const target = getPlayerById(next, action.targetId);
    if (!voter || voter.isEliminated || !target || target.isEliminated || voter.id === target.id) {
      return { state, events: [], error: 'Lựa chọn không hợp lệ' };
    }
    next.pendingAction.votes[voter.id] = target.id;
    const alive = getAlivePlayers(next);
    if (alive.every((p) => Boolean(next.pendingAction && next.pendingAction.type === 'point_taken' && next.pendingAction.votes[p.id]))) {
      resolvePointTaken(next, events, rng);
    }
    return { state: next, events };
  }

  if (action.type === 'POINT_TAKEN_FORCE_RESOLVE') {
    if (!next.pendingAction || next.pendingAction.type !== 'point_taken') {
      return { state, events: [] };
    }
    resolvePointTaken(next, events, rng);
    return { state: next, events };
  }

  if (action.type === 'CHOOSE_COLOR') {
    const pa = next.pendingAction;
    if (!pa || pa.type !== 'choose_color' || pa.playerId !== action.playerId) {
      return { state, events: [], error: 'Chưa đến lúc chọn màu' };
    }
    const allowed = getSideColors(next.side);
    if (!allowed.includes(action.color)) {
      return { state, events: [], error: 'Màu không hợp lệ với mặt bài hiện tại' };
    }

    const meta = pa as typeof pa & { _challengePrevColor?: ActiveColor; _challengeGuilty?: boolean };
    next.pendingAction = null;
    next.activeColor = action.color;
    events.push({ type: 'COLOR_CHANGED', color: action.color, playerId: action.playerId });

    if (pa.purpose === 'roulette_victim' && pa.nextVictimId) {
      const victim = getPlayerById(next, pa.nextVictimId);
      if (victim && !victim.isEliminated) {
        executeColorRoulette(next, victim, action.color, events, rng);
      }
      if (checkWinConditions(next, events)) return { state: next, events };
      passTurn(next, 2, events);
      return { state: next, events };
    }

    if (pa.purpose === 'draw_color_caster' && pa.nextVictimId) {
      const victim = getPlayerById(next, pa.nextVictimId);
      if (victim && !victim.isEliminated) {
        executeColorRoulette(next, victim, action.color, events, rng);
      }
      if (checkWinConditions(next, events)) return { state: next, events };
      passTurn(next, 2, events);
      return { state: next, events };
    }

    if (pa.purpose === 'no_u_reflect' && pa.nextVictimId) {
      const victimIdx = getPlayerIndexById(next, pa.nextVictimId);
      if (checkWinConditions(next, events)) return { state: next, events };
      next.currentPlayerIndex = victimIdx >= 0 ? victimIdx : getNextAliveIndex(next, next.currentPlayerIndex, 1);
      next.turnNumber += 1;
      next.turnStartedAt = Date.now();
      next.drawnPlayableCardId = null;
      return { state: next, events };
    }

    if (pa.purpose === 'stack_wild' && pa.nextVictimId) {
      if (checkWinConditions(next, events)) return { state: next, events };
      const victimIdx = getPlayerIndexById(next, pa.nextVictimId);
      next.currentPlayerIndex = victimIdx >= 0 ? victimIdx : getNextAliveIndex(next, next.currentPlayerIndex, 1);
      next.turnNumber += 1;
      next.turnStartedAt = Date.now();
      next.drawnPlayableCardId = null;
      return { state: next, events };
    }

    if (meta._challengePrevColor && pa.nextVictimId && pa.afterDraw) {
      next.turnStartedAt = Date.now();
      next.pendingAction = {
        type: 'challenge_w4',
        challengerId: pa.nextVictimId,
        accusedId: pa.playerId,
        penalty: pa.afterDraw,
        prevColor: meta._challengePrevColor,
        guilty: Boolean(meta._challengeGuilty),
        cardId: pa.cardId,
      };
      return { state: next, events };
    }

    if (checkWinConditions(next, events)) return { state: next, events };
    const aliveCount = getAlivePlayers(next).length;
    passTurn(next, pa.isReverse && aliveCount === 2 ? 2 : 1, events);
    return { state: next, events };
  }

  if (action.type === 'SELECT_TARGET') {
    const pa = next.pendingAction;
    if (!pa || pa.type !== 'select_target' || pa.playerId !== action.playerId) {
      return { state, events: [], error: 'Chưa đến lúc chọn mục tiêu' };
    }
    const actor = getPlayerById(next, action.playerId);
    const target = getPlayerById(next, action.targetId);
    if (!actor || !target || target.isEliminated) {
      return { state, events: [], error: 'Mục tiêu không hợp lệ' };
    }

    if (pa.purpose === 'swap_7' || pa.purpose === 'forced_swap') {
      if (target.id === actor.id) return { state, events: [], error: 'Phải chọn người khác' };
      next.pendingAction = null;
      swapHands(next, actor, target, events);
      if (checkWinConditions(next, events)) return { state: next, events };
      passTurn(next, 1, events);
      return { state: next, events };
    }

    if (pa.purpose === 'targeted_draw2') {
      if (target.id === actor.id) return { state, events: [], error: 'Phải chọn người khác' };
      next.pendingAction = null;
      safeDrawCards(next, target.id, 2, 'Targeted +2', events, rng);
      if (checkWinConditions(next, events)) return { state: next, events };
      passTurn(next, 1, events);
      return { state: next, events };
    }

    if (pa.purpose === 'drawn_together_1') {
      next.pendingAction = {
        type: 'select_target',
        playerId: actor.id,
        purpose: 'drawn_together_2',
        firstTargetId: target.id,
        cardId: pa.cardId,
      };
      return { state: next, events };
    }

    if (pa.purpose === 'drawn_together_2') {
      if (!pa.firstTargetId || pa.firstTargetId === target.id) {
        return { state, events: [], error: 'Phải chọn 2 người khác nhau' };
      }
      next.pendingAction = null;
      next.drawnTogether = { playerA: pa.firstTargetId, playerB: target.id };
      events.push({ type: 'DRAWN_TOGETHER_LINKED', playerA: pa.firstTargetId, playerB: target.id });
      const pA = getPlayerById(next, pa.firstTargetId);
      pushLog(next, `${pA?.name ?? 'A'} và ${target.name} bị liên kết Drawn Together!`);
      if (checkWinConditions(next, events)) return { state: next, events };
      passTurn(next, 1, events);
      return { state: next, events };
    }
  }

  if (action.type === 'CHALLENGE_W4') {
    const pa = next.pendingAction;
    if (!pa || pa.type !== 'challenge_w4' || pa.challengerId !== action.playerId) {
      return { state, events: [], error: 'Không có yêu cầu Challenge nào cho bạn' };
    }
    const challenger = getPlayerById(next, pa.challengerId);
    const accused = getPlayerById(next, pa.accusedId);
    if (!challenger || !accused) return { state, events: [] };

    next.pendingAction = null;
    if (!action.challenge) {
      // Accept penalty and lose turn
      safeDrawCards(next, challenger.id, pa.penalty, `Chấp nhận +${pa.penalty}`, events, rng);
      if (checkWinConditions(next, events)) return { state: next, events };
      next.currentPlayerIndex = getNextAliveIndex(next, getPlayerIndexById(next, challenger.id), 1);
      next.turnNumber += 1;
      next.turnStartedAt = Date.now();
      next.drawnPlayableCardId = null;
      return { state: next, events };
    }

    // Build temporary anti-cheat reveal payload (max 12 cards; always includes offending card if guilty)
    const fullHand = accused.hand.slice();
    const matching = fullHand.filter((c) => getActiveFace(c, next.side).color === pa.prevColor);
    const nonMatching = fullHand.filter((c) => getActiveFace(c, next.side).color !== pa.prevColor);
    // Always verify guilt directly against the accused player's actual remaining hand and prevColor
    // so the verdict, penalty, and revealed offending cards can never diverge.
    const isGuilty = matching.length > 0;
    const maxReveal = 12;
    let revealedCards: Card[];
    if (isGuilty) {
      const keepMatching = matching.slice(0, maxReveal);
      const room = Math.max(0, maxReveal - keepMatching.length);
      // Put non-matching first so the offending card dramatically reveals near the end!
      revealedCards = [...nonMatching.slice(0, room), ...keepMatching];
    } else {
      revealedCards = fullHand.slice(0, maxReveal);
    }
    const offendingCardIds = isGuilty ? matching.slice(0, maxReveal).map((c) => c.id) : [];
    const totalHandCount = fullHand.length;
    const hiddenCount = Math.max(0, totalHandCount - revealedCards.length);

    if (isGuilty) {
      // Caught bluffing! Accused draws penalty, challenger keeps turn!
      events.push({
        type: 'CHALLENGE_REVEAL',
        challengerId: challenger.id,
        challengerName: challenger.name,
        accusedId: accused.id,
        accusedName: accused.name,
        accusedAvatarId: accused.avatarId,
        accusedIsBot: accused.isBot,
        guilty: true,
        penalty: pa.penalty,
        prevColor: pa.prevColor,
        revealedCards,
        offendingCardIds,
        totalHandCount,
        hiddenCount,
        side: next.side,
      });
      events.push({
        type: 'CHALLENGE_RESOLVED',
        challengerId: challenger.id,
        accusedId: accused.id,
        guilty: true,
        loserId: accused.id,
        penalty: pa.penalty,
      });
      pushLog(next, `${challenger.name} thách đấu THÀNH CÔNG! ${accused.name} đánh láo → rút +${pa.penalty}!`);
      safeDrawCards(next, accused.id, pa.penalty, 'Bị bắt đánh láo +4', events, rng);
      if (checkWinConditions(next, events)) return { state: next, events };
      next.currentPlayerIndex = getPlayerIndexById(next, challenger.id);
      next.turnNumber += 1;
      next.turnStartedAt = Date.now();
      next.drawnPlayableCardId = null;
    } else {
      // Innocent! Challenger draws penalty + 2 (i.e., +6 for +4) and loses turn!
      const extraPenalty = pa.penalty + 2;
      events.push({
        type: 'CHALLENGE_REVEAL',
        challengerId: challenger.id,
        challengerName: challenger.name,
        accusedId: accused.id,
        accusedName: accused.name,
        accusedAvatarId: accused.avatarId,
        accusedIsBot: accused.isBot,
        guilty: false,
        penalty: extraPenalty,
        prevColor: pa.prevColor,
        revealedCards,
        offendingCardIds: [],
        totalHandCount,
        hiddenCount,
        side: next.side,
      });
      events.push({
        type: 'CHALLENGE_RESOLVED',
        challengerId: challenger.id,
        accusedId: accused.id,
        guilty: false,
        loserId: challenger.id,
        penalty: extraPenalty,
      });
      pushLog(next, `${challenger.name} bắt OAN! Rút +${extraPenalty} và mất lượt!`);
      safeDrawCards(next, challenger.id, extraPenalty, 'Bắt oan Challenge', events, rng);
      if (checkWinConditions(next, events)) return { state: next, events };
      next.currentPlayerIndex = getNextAliveIndex(next, getPlayerIndexById(next, challenger.id), 1);
      next.turnNumber += 1;
      next.turnStartedAt = Date.now();
      next.drawnPlayableCardId = null;
    }
    return { state: next, events };
  }

  // Must be current player turn if no global pending action
  if (next.pendingAction) {
    return { state, events: [], error: 'Đang chờ hoàn tất hành động trước đó' };
  }

  const currentPlayer = next.players[next.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.id !== action.playerId || currentPlayer.isEliminated) {
    return { state, events: [], error: 'Chưa tới lượt bạn' };
  }

  if (action.type === 'PLAY_CARD') {
    const cardIdx = currentPlayer.hand.findIndex((c) => c.id === action.cardId);
    if (cardIdx === -1) return { state, events: [], error: 'Lá bài không có trên tay' };
    if (next.drawnPlayableCardId && action.cardId !== next.drawnPlayableCardId) {
      return { state, events: [], error: 'Chỉ được đánh lá vừa rút hoặc qua lượt' };
    }
    const card = currentPlayer.hand[cardIdx];
    if (!canPlayCard(next, currentPlayer.id, card)) {
      return { state, events: [], error: 'Lá bài này không hợp lệ để đánh' };
    }

    const prevColor = next.activeColor;
    const face = getActiveFace(card, next.side);
    const hadMatchingColor = currentPlayer.hand.some(
      (c) => c.id !== card.id && getActiveFace(c, next.side).color === prevColor
    );

    currentPlayer.hand.splice(cardIdx, 1);
    next.discardPile.push(card);
    next.lastPlayedCard = card;
    next.lastPlayedBy = currentPlayer.id;
    next.drawnPlayableCardId = null;

    events.push({ type: 'CARD_PLAYED', playerId: currentPlayer.id, playerName: currentPlayer.name, card, face });

    resolveAfterCardPlay(
      next,
      currentPlayer,
      card,
      face,
      prevColor,
      action.chosenColor,
      action.targetId,
      action.secondTargetId,
      hadMatchingColor,
      events,
      rng
    );
    return { state: next, events };
  }

  if (action.type === 'PLAY_MULTI_CARDS') {
    const uniqueIds: string[] = [];
    for (const id of action.cardIds) {
      if (!uniqueIds.includes(id)) uniqueIds.push(id);
    }
    if (uniqueIds.length === 0) {
      return { state, events: [], error: 'Chưa chọn lá bài nào' };
    }
    if (uniqueIds.length === 1) {
      return applyAction(
        state,
        {
          type: 'PLAY_CARD',
          playerId: action.playerId,
          cardId: uniqueIds[0],
          chosenColor: action.chosenColor,
          targetId: action.targetId,
        },
        rng
      );
    }
    if (next.drawnPlayableCardId) {
      return { state, events: [], error: 'Chỉ được đánh lá vừa rút hoặc qua lượt' };
    }

    const idSet = new Set(uniqueIds);
    const cards: Card[] = [];
    for (const id of uniqueIds) {
      const found = currentPlayer.hand.find((c) => c.id === id);
      if (!found) {
        return { state, events: [], error: 'Có lá bài không còn trên tay' };
      }
      cards.push(found);
    }

    const faces = cards.map((c) => getActiveFace(c, next.side));
    const firstFace = faces[0];
    const lastCard = cards[cards.length - 1];
    const lastFace = faces[faces.length - 1];

    const allSameNumber =
      firstFace.kind === 'number' &&
      faces.every((f) => f.kind === 'number' && f.value === firstFace.value);

    const allDrawStack = faces.every((f) => isDrawStackCard(f));

    // Allow any card in the selected batch to serve as the legal anchor card
    // (fixes e.g. selecting [+2, +99] in either order against an active +10/+36 stack!)
    const hasPlayableAnchor = cards.some((c) => canPlayCard(next, currentPlayer.id, c));
    if (!hasPlayableAnchor) {
      return { state, events: [], error: 'Chưa có lá bài hợp lệ nào trong nhóm đã chọn để đánh lên bàn' };
    }

    if (allSameNumber) {
      if (!next.rules.multiPlaySameNumber) {
        return { state, events: [], error: 'Luật đánh nhiều lá cùng số đang tắt' };
      }
      if (next.pendingDraw && next.pendingDraw.amount > 0) {
        return { state, events: [], error: 'Đang bị cộng dồn — không thể đánh lá số' };
      }

      currentPlayer.hand = currentPlayer.hand.filter((c) => !idSet.has(c.id));
      next.discardPile.push(...cards);
      next.lastPlayedCard = lastCard;
      next.lastPlayedBy = currentPlayer.id;
      next.drawnPlayableCardId = null;

      if (lastFace.color !== 'wild') {
        next.activeColor = lastFace.color as ActiveColor;
      }

      cards.forEach((c, idx) => {
        events.push({
          type: 'CARD_PLAYED',
          playerId: currentPlayer.id,
          playerName: currentPlayer.name,
          card: c,
          face: faces[idx],
        });
      });
      pushLog(next, `${currentPlayer.name} đánh cùng lúc ${cards.length} lá số ${firstFace.value}!`);
      updateUnoStateAfterHandChange(next, currentPlayer, events);

      if (checkWinConditions(next, events)) return { state: next, events };

      if (next.rules.sevenZero && firstFace.value === 0) {
        passAllHands(next, events);
        if (checkWinConditions(next, events)) return { state: next, events };
        passTurn(next, 1, events);
        return { state: next, events };
      }
      if (next.rules.sevenZero && firstFace.value === 7) {
        const opponents = getAlivePlayers(next).filter((p) => p.id !== currentPlayer.id);
        if (opponents.length === 1) {
          swapHands(next, currentPlayer, opponents[0], events);
          if (checkWinConditions(next, events)) return { state: next, events };
          passTurn(next, 1, events);
          return { state: next, events };
        }
        if (action.targetId && action.targetId !== currentPlayer.id) {
          const target = getPlayerById(next, action.targetId);
          if (target && !target.isEliminated) {
            swapHands(next, currentPlayer, target, events);
            if (checkWinConditions(next, events)) return { state: next, events };
            passTurn(next, 1, events);
            return { state: next, events };
          }
        }
        next.pendingAction = {
          type: 'select_target',
          playerId: currentPlayer.id,
          purpose: 'swap_7',
          cardId: lastCard.id,
        };
        return { state: next, events };
      }

      passTurn(next, 1, events);
      return { state: next, events };
    }

    if (allDrawStack) {
      if (!next.rules.multiPlayDrawStack) {
        return { state, events: [], error: 'Luật đánh cộng dồn nhiều lá + đang tắt' };
      }

      const prevColor = next.activeColor;
      const wasStacking = next.pendingDraw !== null && next.pendingDraw.amount > 0;
      const hadMatchingColorBeforePlay = currentPlayer.hand.some(
        (c) => !idSet.has(c.id) && getActiveFace(c, next.side).color === prevColor
      );

      const batchDraw = faces.reduce((sum, f) => sum + getDrawValue(f), 0);
      const newAmount = (next.pendingDraw?.amount ?? 0) + batchDraw;
      const reverseFlips = faces.filter(
        (f) => f.kind === 'reverse_draw2' || f.kind === 'wild_reverse_draw4'
      ).length;
      const hasWildDraw = faces.some((f) => f.color === 'wild');
      const hasMythic99 = faces.some((f) => f.kind === 'wild_99');
      const hasChallengeableCard = faces.some(
        (f) =>
          f.kind === 'wild_draw4' ||
          f.kind === 'wild_99' ||
          (next.rules.preset === 'flip' && f.kind === 'wild_draw2')
      );

      let strongestFace = lastFace;
      let strongestVal = getDrawValue(lastFace);
      for (const f of faces) {
        const v = getDrawValue(f);
        if (v >= strongestVal) {
          strongestVal = v;
          strongestFace = f;
        }
      }

      currentPlayer.hand = currentPlayer.hand.filter((c) => !idSet.has(c.id));
      next.discardPile.push(...cards);
      next.lastPlayedCard = lastCard;
      next.lastPlayedBy = currentPlayer.id;
      next.drawnPlayableCardId = null;

      cards.forEach((c, idx) => {
        events.push({
          type: 'CARD_PLAYED',
          playerId: currentPlayer.id,
          playerName: currentPlayer.name,
          card: c,
          face: faces[idx],
        });
      });

      if (reverseFlips % 2 === 1) {
        next.direction = next.direction === 1 ? -1 : 1;
        events.push({ type: 'DIRECTION_REVERSED', direction: next.direction });
      }

      const aliveCount = getAlivePlayers(next).length;
      const casterIdx = getPlayerIndexById(next, currentPlayer.id);
      const victimIdx =
        aliveCount === 2 && reverseFlips % 2 === 1
          ? casterIdx
          : getNextAliveIndex(next, casterIdx, 1);
      const victim = next.players[victimIdx];
      const sideColors = getSideColors(next.side);

      if (hasMythic99) {
        events.push({
          type: 'MYTHIC_99',
          playerId: currentPlayer.id,
          targetId: victim.id,
          totalStack: newAmount,
          instantKO: next.rules.mercyThreshold > 0,
        });
      }

      pushLog(
        next,
        `${currentPlayer.name} xả combo ${cards.length} lá + (+${batchDraw}, tổng stack +${newAmount})!`
      );
      updateUnoStateAfterHandChange(next, currentPlayer, events);

      // If caster empties hand with this combo, apply draw penalty immediately and win round
      if (currentPlayer.hand.length === 0) {
        safeDrawCards(next, victim.id, newAmount, `Combo +${newAmount}`, events, rng);
        next.pendingDraw = null;
        checkWinConditions(next, events);
        return { state: next, events };
      }

      const canChallengeThis =
        !wasStacking && next.rules.wildDraw4Challenge && hasChallengeableCard;

      if (hasWildDraw) {
        if (!canChallengeThis) {
          next.pendingDraw = {
            amount: newAmount,
            lastKind: strongestFace.kind,
            lastDrawValue: strongestVal,
            attackerId: currentPlayer.id,
          };
          events.push({ type: 'STACK_UPDATED', amount: newAmount, lastKind: strongestFace.kind });
        } else {
          next.pendingDraw = null;
        }

        if (action.chosenColor && sideColors.includes(action.chosenColor)) {
          next.activeColor = action.chosenColor;
          events.push({ type: 'COLOR_CHANGED', color: action.chosenColor, playerId: currentPlayer.id });
          if (canChallengeThis) {
            next.turnStartedAt = Date.now();
            next.pendingAction = {
              type: 'challenge_w4',
              challengerId: victim.id,
              accusedId: currentPlayer.id,
              penalty: newAmount,
              prevColor,
              guilty: hadMatchingColorBeforePlay,
              cardId: lastCard.id,
            };
          } else {
            next.currentPlayerIndex = victimIdx;
            next.turnNumber += 1;
            next.turnStartedAt = Date.now();
            next.drawnPlayableCardId = null;
          }
          return { state: next, events };
        }

        if (canChallengeThis) {
          next.turnStartedAt = Date.now();
          next.pendingAction = {
            type: 'choose_color',
            playerId: currentPlayer.id,
            cardId: lastCard.id,
            purpose: 'wild',
            afterDraw: newAmount,
            nextVictimId: victim.id,
          };
          const meta = next.pendingAction as typeof next.pendingAction & {
            _challengePrevColor?: ActiveColor;
            _challengeGuilty?: boolean;
          };
          meta._challengePrevColor = prevColor;
          meta._challengeGuilty = hadMatchingColorBeforePlay;
          return { state: next, events };
        }

        next.pendingAction = {
          type: 'choose_color',
          playerId: currentPlayer.id,
          cardId: lastCard.id,
          purpose: 'stack_wild',
          afterDraw: newAmount,
          nextVictimId: victim.id,
        };
        return { state: next, events };
      }

      // Colored draw-stack combo (no wild color pick needed)
      next.activeColor = lastFace.color as ActiveColor;
      next.pendingDraw = {
        amount: newAmount,
        lastKind: strongestFace.kind,
        lastDrawValue: strongestVal,
        attackerId: currentPlayer.id,
      };
      events.push({ type: 'STACK_UPDATED', amount: newAmount, lastKind: strongestFace.kind });
      next.currentPlayerIndex = victimIdx;
      next.turnNumber += 1;
      next.turnStartedAt = Date.now();
      next.drawnPlayableCardId = null;
      return { state: next, events };
    }

    return {
      state,
      events: [],
      error: 'Các lá bài đã chọn không cùng số hoặc không phải cùng nhóm lá +',
    };
  }

  if (action.type === 'DRAW_CARD') {
    // If responding to pendingDraw stack -> draw entire stack and lose turn
    if (next.pendingDraw && next.pendingDraw.amount > 0) {
      const amount = next.pendingDraw.amount;
      const reason = next.pendingDraw.lastKind === 'wild_99' ? 'Dính WILD +99!' : `Dính stack +${amount}`;
      next.pendingDraw = null;
      safeDrawCards(next, currentPlayer.id, amount, reason, events, rng);
      if (checkWinConditions(next, events)) return { state: next, events };
      passTurn(next, 1, events);
      return { state: next, events };
    }

    if (next.drawnPlayableCardId) {
      passTurn(next, 1, events);
      return { state: next, events };
    }

    if (next.rules.forcePlay) {
      const playable = getPlayableCards(next, currentPlayer.id);
      if (playable.length > 0) {
        return { state, events: [], error: 'Luật Force Play đang bật — bạn phải đánh lá hợp lệ!' };
      }
    }

    if (next.rules.drawRule === 'draw_until_playable') {
      const hardCap = next.rules.infiniteDrawPile
        ? 200
        : Math.max(0, next.drawPile.length + Math.max(0, next.discardPile.length - 1));
      let drewPlayable = false;
      for (let i = 0; i < hardCap; i++) {
        const drawn = safeDrawCards(next, currentPlayer.id, 1, 'Rút tới khi đánh được', events, rng);
        if (currentPlayer.isEliminated || checkWinConditions(next, events)) {
          return { state: next, events };
        }
        if (drawn.length === 0) break;
        if (canPlayCard(next, currentPlayer.id, drawn[0])) {
          next.drawnPlayableCardId = drawn[0].id;
          drewPlayable = true;
          break;
        }
      }
      if (!drewPlayable) {
        passTurn(next, 1, events);
      }
      return { state: next, events };
    }

    // draw_one
    const drawn = safeDrawCards(next, currentPlayer.id, 1, 'Rút bài', events, rng);
    if (checkWinConditions(next, events)) return { state: next, events };
    if (drawn.length > 0 && canPlayCard(next, currentPlayer.id, drawn[0])) {
      next.drawnPlayableCardId = drawn[0].id;
      return { state: next, events };
    }
    passTurn(next, 1, events);
    return { state: next, events };
  }

  if (action.type === 'PASS_AFTER_DRAW') {
    if (!next.drawnPlayableCardId) {
      return { state, events: [], error: 'Chưa rút bài' };
    }
    passTurn(next, 1, events);
    return { state: next, events };
  }

  if (action.type === 'TURN_TIMEOUT') {
    // Auto-draw or pass cleanly
    return applyAction(next, { type: 'DRAW_CARD', playerId: currentPlayer.id }, rng);
  }

  return { state, events: [], error: 'Hành động không hợp lệ' };
}

export function sanitizeStateForPlayer(state: GameState, viewerId: string): SanitizedGameView {
  const viewer = getPlayerById(state, viewerId);
  const topDiscard = getTopDiscard(state);
  const isFlip = state.rules.preset === 'flip';
  const oppositeSide: CardSide = state.side === 'light' ? 'dark' : 'light';
  const topDrawCard = state.drawPile.length > 0 ? state.drawPile[state.drawPile.length - 1] : null;
  return {
    phase: state.phase,
    roomCode: state.roomCode,
    rules: state.rules,
    side: state.side,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatarId: p.avatarId,
      isBot: p.isBot,
      isHost: p.isHost,
      connected: p.connected,
      cardCount: p.hand.length,
      score: p.score,
      calledUno: p.calledUno,
      unoVulnerable: p.unoVulnerable,
      isEliminated: p.isEliminated,
      ...(p.leftRoom ? { leftRoom: true, leftReason: p.leftReason } : {}),
      isLinked: Boolean(
        state.drawnTogether && (state.drawnTogether.playerA === p.id || state.drawnTogether.playerB === p.id)
      ),
      ...(isFlip && p.id !== viewerId
        ? { visibleBackFaces: p.hand.map((c) => getActiveFace(c, oppositeSide)) }
        : {}),
      lastEmote: p.lastEmote,
    })),
    myHand: viewer ? viewer.hand.slice() : [],
    myId: viewerId,
    drawPileCount: state.drawPile.length,
    ...(isFlip ? { drawPileTopBackFace: topDrawCard ? getActiveFace(topDrawCard, oppositeSide) : null } : {}),
    topDiscard,
    discardCount: state.discardPile.length,
    currentPlayerIndex: state.currentPlayerIndex,
    direction: state.direction,
    activeColor: state.activeColor,
    pendingDraw: state.pendingDraw ? { ...state.pendingDraw } : null,
    pendingAction: state.pendingAction
      ? state.pendingAction.type === 'choose_color'
        ? {
            type: state.pendingAction.type,
            playerId: state.pendingAction.playerId,
            cardId: state.pendingAction.cardId,
            purpose: state.pendingAction.purpose,
            afterDraw: state.pendingAction.afterDraw,
            isReverse: state.pendingAction.isReverse,
            targetAfterColor: state.pendingAction.targetAfterColor,
            nextVictimId: state.pendingAction.nextVictimId,
          }
        : state.pendingAction.type === 'challenge_w4'
        ? {
            ...state.pendingAction,
            // Do not leak guilt truth to clients before challenge is resolved!
            guilty: false,
          }
        : state.pendingAction.type === 'point_taken'
        ? { ...state.pendingAction, votes: { ...state.pendingAction.votes } }
        : { ...state.pendingAction }
      : null,
    drawnTogether: state.drawnTogether ? { ...state.drawnTogether } : null,
    drawnPlayableCardId: state.drawnPlayableCardId,
    lastPlayedCard: state.lastPlayedCard,
    lastPlayedBy: state.lastPlayedBy,
    roundNumber: state.roundNumber,
    turnNumber: state.turnNumber,
    turnStartedAt: state.turnStartedAt,
    roundResult: state.roundResult,
    actionLog: state.actionLog.slice(-12),
  };
}
