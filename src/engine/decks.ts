import {
  Card,
  CardFace,
  CardSide,
  DARK_COLORS,
  LIGHT_COLORS,
  PresetId,
  RNG,
  RulesConfig,
} from './types';

export function getPresetRules(preset: PresetId): RulesConfig {
  switch (preset) {
    case 'classic':
      return {
        preset: 'classic',
        startingCards: 7,
        multiPlaySameNumber: false,
        multiPlayDrawStack: false,
        stacking: 'off',
        drawRule: 'draw_one',
        infiniteDrawPile: false,
        sevenZero: false,
        jumpIn: false,
        wildDraw4Challenge: true,
        forcePlay: false,
        mercyThreshold: 0,
        unoRule: 'manual',
        turnTimerSec: 25,
        targetScore: 500,
        allowReverseDrawDefend99: true,
        customWildEffect: 'reverse_all_draw1',
        expansions: {
          wild99Count: 0,
          wildNoU: false,
          reverseActionExpansions: false,
          colorRoulette: false,
          drawnTogether: false,
          pointTaken: false,
          wildShuffle: false,
        },
      };
    case 'no_mercy':
      return {
        preset: 'no_mercy',
        startingCards: 7,
        multiPlaySameNumber: false,
        multiPlayDrawStack: false,
        stacking: 'no_mercy',
        drawRule: 'draw_until_playable',
        infiniteDrawPile: false,
        sevenZero: true,
        jumpIn: false,
        wildDraw4Challenge: false,
        forcePlay: false,
        mercyThreshold: 25,
        unoRule: 'manual',
        turnTimerSec: 25,
        targetScore: 500,
        allowReverseDrawDefend99: true,
        customWildEffect: 'reverse_all_draw1',
        expansions: {
          wild99Count: 0,
          wildNoU: false,
          reverseActionExpansions: false,
          colorRoulette: true,
          drawnTogether: false,
          pointTaken: false,
          wildShuffle: false,
        },
      };
    case 'flip':
      return {
        preset: 'flip',
        startingCards: 7,
        multiPlaySameNumber: false,
        multiPlayDrawStack: false,
        stacking: 'off',
        drawRule: 'draw_one',
        infiniteDrawPile: false,
        sevenZero: false,
        jumpIn: false,
        wildDraw4Challenge: true,
        forcePlay: false,
        mercyThreshold: 0,
        unoRule: 'manual',
        turnTimerSec: 25,
        targetScore: 500,
        allowReverseDrawDefend99: true,
        customWildEffect: 'reverse_all_draw1',
        expansions: {
          wild99Count: 0,
          wildNoU: false,
          reverseActionExpansions: false,
          colorRoulette: false,
          drawnTogether: false,
          pointTaken: false,
          wildShuffle: false,
        },
      };
    case 'all_wild':
      return {
        preset: 'all_wild',
        startingCards: 7,
        multiPlaySameNumber: false,
        multiPlayDrawStack: false,
        stacking: 'off',
        drawRule: 'draw_one',
        infiniteDrawPile: false,
        sevenZero: false,
        jumpIn: false,
        wildDraw4Challenge: false,
        forcePlay: false,
        mercyThreshold: 0,
        unoRule: 'manual',
        turnTimerSec: 25,
        targetScore: 500,
        allowReverseDrawDefend99: true,
        customWildEffect: 'reverse_all_draw1',
        expansions: {
          wild99Count: 0,
          wildNoU: false,
          reverseActionExpansions: false,
          colorRoulette: false,
          drawnTogether: false,
          pointTaken: false,
          wildShuffle: false,
        },
      };
    case 'chaos_99':
      return {
        preset: 'chaos_99',
        startingCards: 7,
        multiPlaySameNumber: false,
        multiPlayDrawStack: false,
        stacking: 'no_mercy',
        drawRule: 'draw_until_playable',
        infiniteDrawPile: false,
        sevenZero: true,
        jumpIn: true,
        wildDraw4Challenge: false,
        forcePlay: false,
        mercyThreshold: 25,
        unoRule: 'manual',
        turnTimerSec: 25,
        targetScore: 500,
        allowReverseDrawDefend99: true,
        customWildEffect: 'reverse_all_draw1',
        expansions: {
          wild99Count: 2,
          wildNoU: true,
          reverseActionExpansions: true,
          colorRoulette: true,
          drawnTogether: true,
          pointTaken: true,
          wildShuffle: true,
        },
      };
  }
}

export function shuffle<T>(arr: T[], rng: RNG = Math.random): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function getActiveFace(card: Card, side: CardSide): CardFace {
  if (side === 'dark' && card.dark) return card.dark;
  return card.light;
}

export function getDrawValue(face: CardFace): number {
  if (typeof face.drawCount === 'number') return face.drawCount;
  switch (face.kind) {
    case 'draw1':
      return 1;
    case 'draw2':
    case 'reverse_draw2':
    case 'wild_draw2':
    case 'wild_targeted_draw2':
      return 2;
    case 'draw4':
    case 'wild_draw4':
    case 'wild_reverse_draw4':
      return 4;
    case 'draw5':
      return 5;
    case 'wild_draw6':
      return 6;
    case 'wild_draw10':
      return 10;
    case 'wild_99':
      return 99;
    default:
      return 0;
  }
}

export function isDrawStackCard(face: CardFace): boolean {
  return (
    face.kind === 'draw1' ||
    face.kind === 'draw2' ||
    face.kind === 'draw4' ||
    face.kind === 'draw5' ||
    face.kind === 'reverse_draw2' ||
    face.kind === 'wild_draw2' ||
    face.kind === 'wild_draw4' ||
    face.kind === 'wild_draw6' ||
    face.kind === 'wild_draw10' ||
    face.kind === 'wild_reverse_draw4' ||
    face.kind === 'wild_99'
  );
}

export function buildClassicDeck(idGen: () => string): Card[] {
  const cards: Card[] = [];
  for (const color of LIGHT_COLORS) {
    // 1x 0
    cards.push({ id: idGen(), light: { color, kind: 'number', value: 0 } });
    // 2x 1..9
    for (let v = 1; v <= 9; v++) {
      cards.push({ id: idGen(), light: { color, kind: 'number', value: v } });
      cards.push({ id: idGen(), light: { color, kind: 'number', value: v } });
    }
    // 2x Skip, 2x Reverse, 2x Draw Two
    for (let i = 0; i < 2; i++) {
      cards.push({ id: idGen(), light: { color, kind: 'skip' } });
      cards.push({ id: idGen(), light: { color, kind: 'reverse' } });
      cards.push({ id: idGen(), light: { color, kind: 'draw2', drawCount: 2 } });
    }
  }
  // Wilds (12)
  for (let i = 0; i < 4; i++) {
    cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild' } });
    cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_draw4', drawCount: 4 } });
  }
  cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_shuffle' } });
  for (let i = 0; i < 3; i++) {
    cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_custom' } });
  }
  // Total = 76 + 24 + 12 = 112
  return cards;
}

export function buildNoMercyDeck(idGen: () => string): Card[] {
  const cards: Card[] = [];
  for (const color of LIGHT_COLORS) {
    // 2x 0..9 = 20 per color (80 total)
    for (let v = 0; v <= 9; v++) {
      cards.push({ id: idGen(), light: { color, kind: 'number', value: v } });
      cards.push({ id: idGen(), light: { color, kind: 'number', value: v } });
    }
    // 3x Draw Two (12)
    for (let i = 0; i < 3; i++) {
      cards.push({ id: idGen(), light: { color, kind: 'draw2', drawCount: 2 } });
    }
    // 2x Colored Draw Four (8)
    for (let i = 0; i < 2; i++) {
      cards.push({ id: idGen(), light: { color, kind: 'draw4', drawCount: 4 } });
    }
    // 3x Skip (12)
    for (let i = 0; i < 3; i++) {
      cards.push({ id: idGen(), light: { color, kind: 'skip' } });
    }
    // 2x Skip Everyone (8)
    for (let i = 0; i < 2; i++) {
      cards.push({ id: idGen(), light: { color, kind: 'skip_everyone' } });
    }
    // 3x Reverse (12)
    for (let i = 0; i < 3; i++) {
      cards.push({ id: idGen(), light: { color, kind: 'reverse' } });
    }
    // 3x Discard All (12)
    for (let i = 0; i < 3; i++) {
      cards.push({ id: idGen(), light: { color, kind: 'discard_all' } });
    }
  }
  // Wilds (24)
  for (let i = 0; i < 8; i++) {
    cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_reverse_draw4', drawCount: 4 } });
  }
  for (let i = 0; i < 4; i++) {
    cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_draw6', drawCount: 6 } });
  }
  for (let i = 0; i < 4; i++) {
    cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_draw10', drawCount: 10 } });
  }
  for (let i = 0; i < 8; i++) {
    cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_color_roulette' } });
  }
  // Total = 80 + 12 + 8 + 12 + 8 + 12 + 12 + 24 = 168
  return cards;
}

export function buildFlipDeck(idGen: () => string, rng: RNG = Math.random): Card[] {
  const lightFaces: CardFace[] = [];
  for (const color of LIGHT_COLORS) {
    for (let v = 1; v <= 9; v++) {
      lightFaces.push({ color, kind: 'number', value: v });
      lightFaces.push({ color, kind: 'number', value: v });
    }
    for (let i = 0; i < 2; i++) {
      lightFaces.push({ color, kind: 'draw1', drawCount: 1 });
      lightFaces.push({ color, kind: 'reverse' });
      lightFaces.push({ color, kind: 'skip' });
      lightFaces.push({ color, kind: 'flip' });
    }
  }
  for (let i = 0; i < 4; i++) {
    lightFaces.push({ color: 'wild', kind: 'wild' });
    lightFaces.push({ color: 'wild', kind: 'wild_draw2', drawCount: 2 });
  }

  const darkFaces: CardFace[] = [];
  for (const color of DARK_COLORS) {
    for (let v = 1; v <= 9; v++) {
      darkFaces.push({ color, kind: 'number', value: v });
      darkFaces.push({ color, kind: 'number', value: v });
    }
    for (let i = 0; i < 2; i++) {
      darkFaces.push({ color, kind: 'draw5', drawCount: 5 });
      darkFaces.push({ color, kind: 'reverse' });
      darkFaces.push({ color, kind: 'skip_everyone' });
      darkFaces.push({ color, kind: 'flip' });
    }
  }
  for (let i = 0; i < 4; i++) {
    darkFaces.push({ color: 'wild', kind: 'wild' });
    darkFaces.push({ color: 'wild', kind: 'wild_draw_color' });
  }

  const shuffledDark = shuffle(darkFaces, rng);
  // 112 dual-sided cards
  return lightFaces.map((light, idx) => ({
    id: idGen(),
    light,
    dark: shuffledDark[idx],
  }));
}

export function buildAllWildDeck(idGen: () => string): Card[] {
  const cards: Card[] = [];
  for (let i = 0; i < 54; i++) cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild' } });
  for (let i = 0; i < 10; i++) cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_draw2', drawCount: 2 } });
  for (let i = 0; i < 14; i++) cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_skip' } });
  for (let i = 0; i < 14; i++) cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_reverse' } });
  for (let i = 0; i < 6; i++) cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_skip_two' } });
  for (let i = 0; i < 4; i++) cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_targeted_draw2', drawCount: 2 } });
  for (let i = 0; i < 6; i++) cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_draw4', drawCount: 4 } });
  for (let i = 0; i < 4; i++) cards.push({ id: idGen(), light: { color: 'wild', kind: 'wild_forced_swap' } });
  // Total = 54 + 10 + 14 + 14 + 6 + 4 + 6 + 4 = 112
  return cards;
}

export function buildDeckForRules(rules: RulesConfig, rng: RNG = Math.random): Card[] {
  let seq = 0;
  const idGen = () => `c_${rules.preset}_${++seq}`;

  let cards: Card[];
  switch (rules.preset) {
    case 'classic':
      cards = buildClassicDeck(idGen);
      break;
    case 'no_mercy':
      cards = buildNoMercyDeck(idGen);
      break;
    case 'flip':
      cards = buildFlipDeck(idGen, rng);
      break;
    case 'all_wild':
      cards = buildAllWildDeck(idGen);
      break;
    case 'chaos_99':
      cards = buildNoMercyDeck(idGen);
      break;
  }

  const isFlip = rules.preset === 'flip';
  const makeExpCard = (light: CardFace, darkOverride?: CardFace): Card => ({
    id: idGen(),
    light,
    dark: isFlip ? darkOverride ?? light : undefined,
  });

  const exp = rules.expansions;
  if (exp.wild99Count > 0) {
    for (let i = 0; i < exp.wild99Count; i++) {
      cards.push(makeExpCard({ color: 'wild', kind: 'wild_99', drawCount: 99, isMythic: true }));
    }
  }
  if (exp.wildNoU) {
    for (let i = 0; i < 4; i++) {
      cards.push(makeExpCard({ color: 'wild', kind: 'wild_no_u' }));
    }
  }
  if (exp.reverseActionExpansions) {
    for (let i = 0; i < LIGHT_COLORS.length; i++) {
      cards.push(
        makeExpCard(
          { color: LIGHT_COLORS[i], kind: 'reverse_draw2', drawCount: 2 },
          { color: DARK_COLORS[i], kind: 'reverse_draw2', drawCount: 2 }
        )
      );
      cards.push(
        makeExpCard(
          { color: LIGHT_COLORS[i], kind: 'reverse_skip' },
          { color: DARK_COLORS[i], kind: 'reverse_skip' }
        )
      );
    }
  }
  // Color roulette is already inside No Mercy / Chaos base decks
  if (exp.colorRoulette && rules.preset !== 'no_mercy' && rules.preset !== 'chaos_99') {
    for (let i = 0; i < 4; i++) {
      cards.push(makeExpCard({ color: 'wild', kind: 'wild_color_roulette' }));
    }
  }
  if (exp.drawnTogether) {
    for (let i = 0; i < 4; i++) {
      cards.push(makeExpCard({ color: 'wild', kind: 'wild_drawn_together' }));
    }
  }
  if (exp.pointTaken) {
    for (let i = 0; i < 4; i++) {
      cards.push(makeExpCard({ color: 'wild', kind: 'wild_point_taken' }));
    }
  }
  // Wild shuffle is already 1x in Classic
  if (exp.wildShuffle && rules.preset !== 'classic') {
    for (let i = 0; i < 2; i++) {
      cards.push(makeExpCard({ color: 'wild', kind: 'wild_shuffle' }));
    }
  }

  return shuffle(cards, rng);
}

export function getCardPoints(face: CardFace): number {
  switch (face.kind) {
    case 'number':
      return face.value ?? 0;
    case 'skip':
    case 'reverse':
    case 'draw1':
    case 'draw2':
    case 'draw4':
    case 'draw5':
    case 'skip_everyone':
    case 'discard_all':
    case 'flip':
    case 'reverse_draw2':
    case 'reverse_skip':
      return 20;
    case 'wild_shuffle':
    case 'wild_forced_swap':
      return 40;
    case 'wild_99':
      return 99;
    default:
      return 50;
  }
}
