import { getActiveFace, getDrawValue, isDrawStackCard } from './decks';
import { getAlivePlayers, getPlayableCards, getPlayerById, getSideColors } from './gameEngine';
import { ActiveColor, Card, GameAction, GameState, RNG } from './types';

function pickBestColor(hand: Card[], side: GameState['side'], rng: RNG): ActiveColor {
  const allowed = getSideColors(side);
  const counts: Record<string, number> = {};
  for (const c of allowed) counts[c] = 0;

  for (const card of hand) {
    const face = getActiveFace(card, side);
    if (face.color !== 'wild' && face.color in counts) {
      counts[face.color] += 1;
    }
  }

  let best = allowed[0];
  let bestCount = -1;
  for (const c of allowed) {
    if (counts[c] > bestCount) {
      best = c;
      bestCount = counts[c];
    }
  }
  if (bestCount <= 0) {
    return allowed[Math.floor(rng() * allowed.length)];
  }
  return best;
}

function pickWeakestOpponent(state: GameState, botId: string): string | null {
  const others = getAlivePlayers(state).filter((p) => p.id !== botId);
  if (others.length === 0) return null;
  others.sort((a, b) => a.hand.length - b.hand.length);
  return others[0].id;
}

function scoreCard(card: Card, state: GameState, botHand: Card[]): number {
  const face = getActiveFace(card, state.side);

  // When defending against a stack, prefer weakest valid defense first (save +99 & NO U for dire situations)
  if (state.pendingDraw && state.pendingDraw.amount > 0) {
    if (face.kind === 'wild_99') return 10;
    if (face.kind === 'wild_no_u') return 20;
    if (isDrawStackCard(face)) return 100 - getDrawValue(face);
  }

  // Prefer saving wilds/NO U/+99 slightly when we have good colored cards
  if (face.kind === 'wild_99') return botHand.length <= 3 ? 120 : 18;
  if (face.kind === 'wild_no_u') return 14;
  if (face.kind === 'wild_drawn_together') return 35;
  if (face.kind === 'wild_point_taken') return 38;
  if (face.kind === 'wild_draw_color' || face.kind === 'wild_color_roulette') return 62;
  if (face.kind === 'wild_draw10') return 70;
  if (face.kind === 'wild_draw6') return 66;
  if (face.kind === 'wild_reverse_draw4') return 64;
  if (face.kind === 'wild_draw4' || face.kind === 'wild_draw2') return 55;
  if (face.kind === 'wild_forced_swap') {
    const minOpp = Math.min(...getAlivePlayers(state).filter((p) => p.id !== state.players[state.currentPlayerIndex]?.id).map((p) => p.hand.length));
    return botHand.length - minOpp >= 4 ? 110 : 5;
  }
  if (face.kind === 'wild_shuffle') return botHand.length >= 9 ? 95 : 15;
  if (face.kind === 'wild') return 22;

  // Colored cards: favor color we hold the most of!
  const sameColorCount = botHand.filter((c) => getActiveFace(c, state.side).color === face.color).length;
  let score = 40 + sameColorCount * 6;

  if (face.kind === 'discard_all') score += sameColorCount * 10;
  if (face.kind === 'skip_everyone') score += 28;
  if (face.kind === 'skip' || face.kind === 'reverse_skip') score += 16;
  if (face.kind === 'draw5' || face.kind === 'draw4') score += 24;
  if (face.kind === 'draw2' || face.kind === 'reverse_draw2' || face.kind === 'draw1') score += 18;
  if (face.kind === 'flip') score += 12;
  if (face.kind === 'number' && state.rules.sevenZero && face.value === 7) {
    const others = getAlivePlayers(state).filter((p) => p.id !== state.players[state.currentPlayerIndex]?.id);
    const minOpp = others.length > 0 ? Math.min(...others.map((p) => p.hand.length)) : 99;
    score += botHand.length > minOpp + 2 ? 45 : -20;
  }

  return score;
}

export function chooseBotAction(state: GameState, botId: string, rng: RNG = Math.random): GameAction | null {
  if (state.phase !== 'playing') return null;
  const bot = getPlayerById(state, botId);
  if (!bot || bot.isEliminated) return null;

  // Global pending action handling
  const pa = state.pendingAction;
  if (pa) {
    if (pa.type === 'point_taken') {
      if (!pa.votes[botId]) {
        const target = pickWeakestOpponent(state, botId);
        if (target) return { type: 'POINT_TAKEN_VOTE', playerId: botId, targetId: target };
      }
      return null;
    }

    if (pa.type === 'choose_color' && pa.playerId === botId) {
      const color =
        pa.purpose === 'roulette_victim'
          ? getSideColors(state.side)[Math.floor(rng() * 4)]
          : pickBestColor(bot.hand, state.side, rng);
      return { type: 'CHOOSE_COLOR', playerId: botId, color };
    }

    if (pa.type === 'select_target' && pa.playerId === botId) {
      const alive = getAlivePlayers(state);
      if (pa.purpose === 'drawn_together_1') {
        const others = alive.filter((p) => p.id !== botId).sort((a, b) => a.hand.length - b.hand.length);
        const pick = others[0]?.id ?? alive[0].id;
        return { type: 'SELECT_TARGET', playerId: botId, targetId: pick };
      }
      if (pa.purpose === 'drawn_together_2') {
        const candidates = alive.filter((p) => p.id !== pa.firstTargetId).sort((a, b) => a.hand.length - b.hand.length);
        const pick = candidates.find((p) => p.id !== botId)?.id ?? candidates[0]?.id;
        if (pick) return { type: 'SELECT_TARGET', playerId: botId, targetId: pick };
      }
      const target = pickWeakestOpponent(state, botId);
      if (target) return { type: 'SELECT_TARGET', playerId: botId, targetId: target };
      return null;
    }

    if (pa.type === 'challenge_w4' && pa.challengerId === botId) {
      // Challenge ~45% baseline (~65% if accused holds lots of cards) so players experience the showdown
      const accused = getPlayerById(state, pa.accusedId);
      const prob = accused && accused.hand.length >= 6 ? 0.65 : 0.42;
      return { type: 'CHALLENGE_W4', playerId: botId, challenge: rng() < prob };
    }

    return null;
  }

  // Catch careless opponents who forgot UNO (~70% chance to catch)
  if (state.rules.unoRule === 'manual') {
    const forgot = getAlivePlayers(state).find((p) => p.id !== botId && p.unoVulnerable && p.hand.length === 1 && !p.calledUno);
    if (forgot && rng() < 0.65) {
      return { type: 'CATCH_UNO', playerId: botId, targetId: forgot.id };
    }
  }

  // Only act if it is bot's turn
  const current = state.players[state.currentPlayerIndex];
  if (!current || current.id !== botId) return null;

  const playable = getPlayableCards(state, botId);
  if (playable.length === 0) {
    return { type: 'DRAW_CARD', playerId: botId };
  }

  // Call UNO before playing second-to-last card (~82% reliable, ~18% forgetful!)
  if (state.rules.unoRule === 'manual' && bot.hand.length === 2 && !bot.calledUno && rng() < 0.82) {
    return { type: 'CALL_UNO', playerId: botId };
  }

  const ranked = playable
    .map((card) => ({ card, score: scoreCard(card, state, bot.hand) + rng() * 6 }))
    .sort((a, b) => b.score - a.score);

  const chosen = ranked[0].card;
  const chosenFace = getActiveFace(chosen, state.side);
  const chosenColor = chosenFace.color === 'wild' ? pickBestColor(bot.hand.filter((c) => c.id !== chosen.id), state.side, rng) : undefined;
  const targetId = pickWeakestOpponent(state, botId) ?? undefined;

  return {
    type: 'PLAY_CARD',
    playerId: botId,
    cardId: chosen.id,
    chosenColor,
    targetId,
  };
}
