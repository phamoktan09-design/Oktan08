export type LightColor = 'red' | 'yellow' | 'green' | 'blue';
export type DarkColor = 'pink' | 'teal' | 'orange' | 'purple';
export type CardColor = LightColor | DarkColor | 'wild';
export type ActiveColor = LightColor | DarkColor;
export type CardSide = 'light' | 'dark';

export type CardKind =
  | 'number'
  | 'skip'
  | 'reverse'
  | 'draw1'
  | 'draw2'
  | 'draw4'
  | 'draw5'
  | 'skip_everyone'
  | 'discard_all'
  | 'flip'
  | 'reverse_draw2'
  | 'reverse_skip'
  | 'wild'
  | 'wild_draw2'
  | 'wild_draw4'
  | 'wild_draw6'
  | 'wild_draw10'
  | 'wild_reverse_draw4'
  | 'wild_color_roulette'
  | 'wild_draw_color'
  | 'wild_skip'
  | 'wild_reverse'
  | 'wild_skip_two'
  | 'wild_targeted_draw2'
  | 'wild_forced_swap'
  | 'wild_shuffle'
  | 'wild_custom'
  | 'wild_99'
  | 'wild_no_u'
  | 'wild_drawn_together'
  | 'wild_point_taken';

export interface CardFace {
  color: CardColor;
  kind: CardKind;
  value?: number; // 0..9 for number cards
  drawCount?: number; // positive draw value for draw/stack cards
  isMythic?: boolean;
}

export interface Card {
  id: string;
  light: CardFace;
  dark?: CardFace;
}

export type PresetId = 'classic' | 'no_mercy' | 'flip' | 'all_wild' | 'chaos_99';

export type StackingRule = 'off' | 'same_type' | 'no_mercy';
export type DrawRule = 'draw_one' | 'draw_until_playable';
export type UnoRule = 'manual' | 'auto';
export type TargetScoreRule = 0 | 500 | 1000; // 0 = 1 round
export type TurnTimerRule = 0 | 15 | 25 | 45;
export type MercyThreshold = 0 | 25 | 40;

export interface ExpansionConfig {
  wild99Count: 0 | 1 | 2;
  wildNoU: boolean;
  reverseActionExpansions: boolean;
  colorRoulette: boolean;
  drawnTogether: boolean;
  pointTaken: boolean;
  wildShuffle: boolean;
}

export interface RulesConfig {
  preset: PresetId;
  startingCards: number; // 4..15 (default 7)
  multiPlaySameNumber: boolean;
  multiPlayDrawStack: boolean;
  stacking: StackingRule;
  drawRule: DrawRule;
  infiniteDrawPile: boolean;
  sevenZero: boolean;
  jumpIn: boolean;
  wildDraw4Challenge: boolean;
  forcePlay: boolean;
  mercyThreshold: MercyThreshold;
  unoRule: UnoRule;
  turnTimerSec: TurnTimerRule;
  targetScore: TargetScoreRule;
  allowReverseDrawDefend99: boolean;
  customWildEffect: 'reverse_all_draw1' | 'choose_skip_all' | 'swap_with_leader';
  expansions: ExpansionConfig;
}

export interface PlayerState {
  id: string;
  name: string;
  avatarId: number;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
  hand: Card[];
  score: number;
  calledUno: boolean;
  unoVulnerable: boolean;
  isEliminated: boolean;
  leftRoom?: boolean;
  leftReason?: 'manual' | 'tab_close' | 'disconnect';
  lastEmote?: { emoji: string; ts: number };
}

export interface SanitizedPlayer {
  id: string;
  name: string;
  avatarId: number;
  isBot: boolean;
  isHost: boolean;
  connected: boolean;
  cardCount: number;
  score: number;
  calledUno: boolean;
  unoVulnerable: boolean;
  isEliminated: boolean;
  leftRoom?: boolean;
  leftReason?: 'manual' | 'tab_close' | 'disconnect';
  isLinked: boolean;
  visibleBackFaces?: CardFace[]; // UNO Flip only: opposite-side faces facing opponents (never active side)
  lastEmote?: { emoji: string; ts: number };
}

export type PendingAction =
  | {
      type: 'choose_color';
      playerId: string;
      cardId: string;
      purpose: 'wild' | 'roulette_victim' | 'draw_color_caster' | 'no_u_reflect' | 'stack_wild';
      afterDraw?: number;
      isReverse?: boolean;
      targetAfterColor?: 'none' | 'swap' | 'targeted_draw2' | 'drawn_together' | 'point_taken';
      nextVictimId?: string;
    }
  | {
      type: 'select_target';
      playerId: string;
      purpose: 'swap_7' | 'forced_swap' | 'targeted_draw2' | 'drawn_together_1' | 'drawn_together_2';
      firstTargetId?: string;
      cardId?: string;
    }
  | {
      type: 'point_taken';
      initiatorId: string;
      votes: Record<string, string>; // voterId -> targetId
    }
  | {
      type: 'challenge_w4';
      challengerId: string;
      accusedId: string;
      penalty: number;
      prevColor: ActiveColor;
      guilty: boolean;
      cardId: string;
    };

export interface PendingDrawStack {
  amount: number;
  lastKind: CardKind;
  lastDrawValue: number;
  attackerId: string;
}

export interface DrawnTogetherLink {
  playerA: string;
  playerB: string;
}

export interface RoundResult {
  winnerId: string;
  winnerName: string;
  reason: 'empty_hand' | 'last_standing';
  roundPoints: number;
  koBonus: number;
  matchWinnerId: string | null;
  standings: Array<{
    playerId: string;
    name: string;
    cardsLeft: number;
    handPoints: number;
    totalScore: number;
    isEliminated: boolean;
  }>;
}

export interface GameState {
  phase: 'lobby' | 'playing' | 'round_end' | 'game_over';
  roomCode: string;
  rules: RulesConfig;
  side: CardSide;
  players: PlayerState[];
  drawPile: Card[];
  discardPile: Card[];
  currentPlayerIndex: number;
  direction: 1 | -1;
  activeColor: ActiveColor;
  pendingDraw: PendingDrawStack | null;
  pendingAction: PendingAction | null;
  drawnTogether: DrawnTogetherLink | null;
  drawnPlayableCardId: string | null; // if player drew 1 card that is playable
  lastPlayedCard: Card | null;
  lastPlayedBy: string | null;
  roundNumber: number;
  turnNumber: number;
  turnStartedAt: number;
  deckTotalCount: number;
  roundResult: RoundResult | null;
  winnerHistory: string[];
  actionLog: string[];
}

export interface SanitizedGameView {
  phase: GameState['phase'];
  roomCode: string;
  rules: RulesConfig;
  side: CardSide;
  players: SanitizedPlayer[];
  myHand: Card[];
  myId: string;
  drawPileCount: number;
  drawPileTopBackFace?: CardFace | null; // UNO Flip only: opposite-side face visible on top of draw pile
  topDiscard: Card | null;
  discardCount: number;
  currentPlayerIndex: number;
  direction: 1 | -1;
  activeColor: ActiveColor;
  pendingDraw: PendingDrawStack | null;
  pendingAction: PendingAction | null;
  drawnTogether: DrawnTogetherLink | null;
  drawnPlayableCardId: string | null;
  lastPlayedCard: Card | null;
  lastPlayedBy: string | null;
  roundNumber: number;
  turnNumber: number;
  turnStartedAt: number;
  roundResult: RoundResult | null;
  actionLog: string[];
}

export type GameEvent =
  | { type: 'GAME_STARTED'; deckCount: number; preset: PresetId }
  | { type: 'CARD_PLAYED'; playerId: string; playerName: string; card: Card; face: CardFace; isJumpIn?: boolean }
  | { type: 'CARDS_DRAWN'; playerId: string; playerName: string; count: number; requestedCount?: number; reason: string; cards?: Card[] }
  | { type: 'TURN_PASSED'; fromId: string; toId: string }
  | { type: 'DIRECTION_REVERSED'; direction: 1 | -1 }
  | { type: 'PLAYER_SKIPPED'; playerId: string; playerName: string; everyone?: boolean }
  | { type: 'COLOR_CHANGED'; color: ActiveColor; playerId: string }
  | { type: 'SIDE_FLIPPED'; side: CardSide; newColor: ActiveColor }
  | { type: 'STACK_UPDATED'; amount: number; lastKind: CardKind }
  | { type: 'NO_U_REFLECTED'; fromId: string; toId: string; amount: number }
  | { type: 'MYTHIC_99'; playerId: string; targetId: string; totalStack: number; instantKO: boolean }
  | { type: 'DISCARD_ALL'; playerId: string; color: ActiveColor; count: number }
  | { type: 'HANDS_SWAPPED'; playerA: string; playerB: string }
  | { type: 'HANDS_PASSED_ALL'; direction: 1 | -1 }
  | { type: 'HANDS_SHUFFLED' }
  | { type: 'ROULETTE_REVEAL'; victimId: string; victimName: string; targetColor: ActiveColor; revealed: Card[]; count: number }
  | { type: 'DRAWN_TOGETHER_LINKED'; playerA: string; playerB: string }
  | { type: 'DRAWN_TOGETHER_TRIGGERED'; primaryId: string; linkedId: string; count: number }
  | { type: 'POINT_TAKEN_STARTED'; initiatorId: string }
  | { type: 'POINT_TAKEN_RESOLVED'; counts: Record<string, number> }
  | { type: 'UNO_CALLED'; playerId: string; playerName: string }
  | { type: 'UNO_CAUGHT'; catcherId: string; victimId: string; victimName: string }
  | { type: 'CHALLENGE_RESOLVED'; challengerId: string; accusedId: string; guilty: boolean; loserId: string; penalty: number }
  | {
      type: 'CHALLENGE_REVEAL';
      challengerId: string;
      challengerName: string;
      accusedId: string;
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
  | { type: 'JUMP_IN_FAILED'; playerId: string; playerName: string }
  | { type: 'PLAYER_ELIMINATED'; playerId: string; playerName: string; handCount: number }
  | { type: 'ROUND_ENDED'; result: RoundResult }
  | { type: 'EMOTE'; playerId: string; emoji: string }
  | { type: 'TOAST'; message: string; tone?: 'info' | 'warn' | 'danger' | 'success' };

export type GameAction =
  | { type: 'PLAY_CARD'; playerId: string; cardId: string; chosenColor?: ActiveColor; targetId?: string; secondTargetId?: string }
  | { type: 'PLAY_MULTI_CARDS'; playerId: string; cardIds: string[]; chosenColor?: ActiveColor; targetId?: string }
  | { type: 'DRAW_CARD'; playerId: string }
  | { type: 'PASS_AFTER_DRAW'; playerId: string }
  | { type: 'CHOOSE_COLOR'; playerId: string; color: ActiveColor }
  | { type: 'SELECT_TARGET'; playerId: string; targetId: string }
  | { type: 'POINT_TAKEN_VOTE'; playerId: string; targetId: string }
  | { type: 'POINT_TAKEN_FORCE_RESOLVE' }
  | { type: 'CHALLENGE_W4'; playerId: string; challenge: boolean }
  | { type: 'CALL_UNO'; playerId: string }
  | { type: 'CATCH_UNO'; playerId: string; targetId: string }
  | { type: 'JUMP_IN'; playerId: string; cardId: string; chosenColor?: ActiveColor }
  | { type: 'EMOTE'; playerId: string; emoji: string }
  | { type: 'TURN_TIMEOUT'; playerId: string }
  | { type: 'NEXT_ROUND' }
  | { type: 'START_GAME' };

export interface EngineResult {
  state: GameState;
  events: GameEvent[];
  error?: string;
}

export type RNG = () => number;

export type NetMessage =
  | { type: 'HELLO'; playerId: string; name: string; avatarId: number }
  | { type: 'WELCOME'; playerId: string; view: SanitizedGameView }
  | { type: 'STATE_SYNC'; view: SanitizedGameView; events: GameEvent[] }
  | { type: 'ACTION'; action: GameAction }
  | { type: 'PING'; ts: number }
  | { type: 'PONG'; ts: number }
  | { type: 'ERROR'; message: string }
  | { type: 'ROOM_CLOSED' };

export const LIGHT_COLORS: LightColor[] = ['red', 'yellow', 'green', 'blue'];
export const DARK_COLORS: DarkColor[] = ['pink', 'teal', 'orange', 'purple'];

export const COLOR_LABELS_VI: Record<ActiveColor, string> = {
  red: 'Đỏ',
  yellow: 'Vàng',
  green: 'Xanh lá',
  blue: 'Xanh dương',
  pink: 'Hồng Neon',
  teal: 'Xanh Teal',
  orange: 'Cam Rực',
  purple: 'Tím Neon',
};

export const COLOR_HEX: Record<ActiveColor, string> = {
  red: '#E53935',
  yellow: '#FBC02D',
  green: '#2E9E45',
  blue: '#1E88E5',
  pink: '#FF2E93',
  teal: '#00E5FF',
  orange: '#FF6D00',
  purple: '#9C27B0',
};

export const PRESET_META: Record<
  PresetId,
  { name: string; subtitle: string; badge: string; cardCountLabel: string; accent: string }
> = {
  classic: {
    name: 'Classic UNO',
    subtitle: 'Chuẩn Mattel 2018 · Đủ 112 lá, Wild Shuffle & Challenge +4.',
    badge: 'Cổ điển',
    cardCountLabel: '112 lá',
    accent: '#E53935',
  },
  no_mercy: {
    name: "Show 'Em No Mercy",
    subtitle: 'Tàn khốc 168 lá · Stacking >=, +6/+10, Roulette, 7–0 & KO 25 lá.',
    badge: 'Tàn khốc',
    cardCountLabel: '168 lá',
    accent: '#FF6D00',
  },
  flip: {
    name: 'UNO Flip!',
    subtitle: '112 lá 2 mặt Sáng / Tối · Lật toàn bàn sang Dark Neon Cyberpunk!',
    badge: 'Hai mặt',
    cardCountLabel: '112 lá đôi',
    accent: '#9C27B0',
  },
  all_wild: {
    name: 'UNO All Wild!',
    subtitle: '112 lá 100% Wild · Đánh tự do, Skip Two, Targeted +2, Forced Swap.',
    badge: 'Siêu tốc',
    cardCountLabel: '112 lá',
    accent: '#00E5FF',
  },
  chaos_99: {
    name: 'Hỗn Loạn 99+',
    subtitle: 'Chaos Party · WILD +99 Mythic, NO U phản đòn, Drawn Together & Point Taken!',
    badge: 'Cực cháy',
    cardCountLabel: '188+ lá',
    accent: '#FFD000',
  },
};

export const BOT_NAMES = [
  'Minh Bot',
  'Linh Pro',
  'Khôi Fox',
  'Bảo Nova',
  'Vy Flash',
  'Huy Ace',
  'Trang Neo',
  'Nam Blitz',
  'Thảo Zen',
];

export const QUICK_EMOTES = ['😂', '😭', '🔥', '😡', '👏', '😱'];
