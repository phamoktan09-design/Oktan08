import { chooseBotAction } from './botAI';
import {
  buildAllWildDeck,
  buildClassicDeck,
  buildDeckForRules,
  buildFlipDeck,
  buildNoMercyDeck,
  getActiveFace,
  getPresetRules,
} from './decks';
import {
  applyAction,
  canPlayCard,
  countTotalCards,
  createLobbyState,
  getPlayableCards,
  sanitizeStateForPlayer,
  startNewRound,
} from './gameEngine';
import { Card, GameState, PresetId, RNG, RulesConfig } from './types';

export interface TestResult {
  id: number;
  name: string;
  passed: boolean;
  durationMs: number;
  details: string;
}

export interface SuiteSummary {
  results: TestResult[];
  passedCount: number;
  failedCount: number;
  totalDurationMs: number;
  fuzzGamesRun: number;
  fuzzTotalMoves: number;
}

function makeSeededRng(seed: number): RNG {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    throw new Error(msg);
  }
}

function makeBaseState(rules: RulesConfig, playerCount: number): GameState {
  const s = createLobbyState('TEST', { id: 'p0', name: 'P0', avatarId: 0 }, rules);
  for (let i = 1; i < playerCount; i++) {
    s.players.push({
      id: `p${i}`,
      name: `P${i}`,
      avatarId: i % 8,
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
  const started = startNewRound(s, makeSeededRng(42));
  return started.state;
}

function setCard(id: string, color: Card['light']['color'], kind: Card['light']['kind'], value?: number, drawCount?: number): Card {
  return {
    id,
    light: { color, kind, value, drawCount, isMythic: kind === 'wild_99' },
  };
}

function resetHandsForTest(state: GameState, hands: Card[][], topCard: Card, activeColor: GameState['activeColor']): GameState {
  state.players.forEach((p, idx) => {
    p.hand = hands[idx] ? hands[idx].slice() : [];
    p.calledUno = false;
    p.unoVulnerable = false;
    p.isEliminated = false;
  });
  state.discardPile = [topCard];
  state.lastPlayedCard = topCard;
  state.activeColor = activeColor;
  state.currentPlayerIndex = 0;
  state.direction = 1;
  state.pendingAction = null;
  state.pendingDraw = null;
  state.drawnTogether = null;
  state.drawnPlayableCardId = null;
  state.phase = 'playing';
  state.deckTotalCount = countTotalCards(state);
  return state;
}

export function runAllSelfTests(): SuiteSummary {
  const suiteStart = performance.now();
  let fuzzGamesRun = 0;
  let fuzzTotalMoves = 0;

  const tests: Array<{ id: number; name: string; fn: () => string }> = [
    {
      id: 1,
      name: 'Bộ bài chuẩn (Classic 112, No Mercy 168, Flip! 112 đôi, All Wild! 112 & mở rộng)',
      fn: () => {
        let i = 0;
        const idGen = () => `t${++i}`;
        const classic = buildClassicDeck(idGen);
        assert(classic.length === 112, `Classic phải là 112 lá, nhận ${classic.length}`);
        const noMercy = buildNoMercyDeck(idGen);
        assert(noMercy.length === 168, `No Mercy phải là 168 lá, nhận ${noMercy.length}`);
        const flip = buildFlipDeck(idGen, makeSeededRng(7));
        assert(flip.length === 112, `Flip! phải là 112 lá, nhận ${flip.length}`);
        assert(flip.every((c) => Boolean(c.dark)), 'Flip! thiếu mặt dark');
        const allWild = buildAllWildDeck(idGen);
        assert(allWild.length === 112, `All Wild! phải là 112 lá, nhận ${allWild.length}`);
        const chaosRules = getPresetRules('chaos_99');
        const chaosDeck = buildDeckForRules(chaosRules, makeSeededRng(9));
        assert(chaosDeck.some((c) => c.light.kind === 'wild_99'), 'Chaos thiếu wild_99');
        assert(chaosDeck.some((c) => c.light.kind === 'wild_no_u'), 'Chaos thiếu wild_no_u');
        assert(chaosDeck.some((c) => c.light.kind === 'wild_drawn_together'), 'Chaos thiếu drawn_together');
        assert(chaosDeck.some((c) => c.light.kind === 'wild_point_taken'), 'Chaos thiếu point_taken');
        return `112 / 168 / 112 đôi / 112 / Chaos ${chaosDeck.length} lá`;
      },
    },
    {
      id: 2,
      name: 'Kiểm tra hợp lệ (màu / số / ký hiệu / Wild / Force Play)',
      fn: () => {
        const rules = getPresetRules('classic');
        rules.forcePlay = true;
        const state = makeBaseState(rules, 2);
        const r5 = setCard('r5', 'red', 'number', 5);
        const b5 = setCard('b5', 'blue', 'number', 5);
        const g9 = setCard('g9', 'green', 'number', 9);
        const wild = setCard('w1', 'wild', 'wild');
        resetHandsForTest(state, [[b5, g9, wild], [setCard('y1', 'yellow', 'number', 1)]], r5, 'red');
        assert(canPlayCard(state, 'p0', b5), 'Cùng số 5 phải đánh được');
        assert(!canPlayCard(state, 'p0', g9), 'Khác màu khác số không đánh được');
        assert(canPlayCard(state, 'p0', wild), 'Wild luôn đánh được');
        const forceRes = applyAction(state, { type: 'DRAW_CARD', playerId: 'p0' });
        assert(Boolean(forceRes.error), 'Force Play phải chặn rút khi còn lá hợp lệ');
        return 'Khớp màu/số/Wild & khóa rút Force Play chính xác';
      },
    },
    {
      id: 3,
      name: 'Edge-case 2 người (Reverse, Skip, +2 & Wild Reverse +4 phản về chính mình)',
      fn: () => {
        const rules = getPresetRules('no_mercy');
        let s = makeBaseState(rules, 2);
        const rev = setCard('rev', 'red', 'reverse');
        const skip = setCard('skp', 'red', 'skip');
        const r5 = setCard('top', 'red', 'number', 5);
        resetHandsForTest(s, [[rev, skip, setCard('k1', 'green', 'number', 1)], [setCard('o1', 'blue', 'number', 1)]], r5, 'red');
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'rev' }).state;
        assert(s.currentPlayerIndex === 0, '2 người đánh Reverse phải quay lại lượt p0');
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'skp' }).state;
        assert(s.currentPlayerIndex === 0, '2 người đánh Skip phải quay lại lượt p0');

        // Wild Reverse Draw 4 in 2p -> reflects back to caster (p0) who can stack-defend!
        const wr4 = setCard('wr4', 'wild', 'wild_reverse_draw4', undefined, 4);
        const d6 = setCard('d6', 'wild', 'wild_draw6', undefined, 6);
        resetHandsForTest(s, [[wr4, d6, setCard('keep', 'yellow', 'number', 7)], [setCard('o2', 'blue', 'number', 2), setCard('o3', 'green', 'number', 3)]], r5, 'red');
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'wr4', chosenColor: 'blue' }).state;
        assert(s.currentPlayerIndex === 0, 'Wild Reverse +4 ở 2 người phải phản về chính p0');
        assert(s.pendingDraw?.amount === 4, 'Stack phải là +4');
        assert(canPlayCard(s, 'p0', d6), 'p0 phải được phép stack đỡ bằng +6');
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'd6', chosenColor: 'green' }).state;
        assert(s.pendingDraw?.amount === 10 && s.currentPlayerIndex === 1, 'Stack lên +10 chuyển sang p1');
        return 'Reverse/Skip đi tiếp & Wild Reverse +4 tự phản + đỡ stack thành công';
      },
    },
    {
      id: 4,
      name: 'Stacking (Tắt / Cùng loại / No Mercy >=) & chặn Color Roulette',
      fn: () => {
        const offRules = getPresetRules('classic');
        let s = makeBaseState(offRules, 3);
        const d2a = setCard('d2a', 'red', 'draw2', undefined, 2);
        const d2b = setCard('d2b', 'blue', 'draw2', undefined, 2);
        const d4 = setCard('d4', 'green', 'draw4', undefined, 4);
        const rou = setCard('rou', 'wild', 'wild_color_roulette');
        resetHandsForTest(s, [[d2a, setCard('x1', 'red', 'number', 1)], [d2b, d4, rou], [setCard('x2', 'yellow', 'number', 2)]], setCard('t', 'red', 'number', 3), 'red');
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'd2a' }).state;
        assert(!canPlayCard(s, 'p1', d2b), 'Stacking Tắt không được đè +2');

        s.rules.stacking = 'same_type';
        assert(canPlayCard(s, 'p1', d2b), 'Same Type phải cho phép +2 đè +2');
        assert(!canPlayCard(s, 'p1', d4), 'Same Type không cho phép +4 đè +2');
        assert(!canPlayCard(s, 'p1', rou), 'Color Roulette không bao giờ stack');

        s.rules.stacking = 'no_mercy';
        assert(canPlayCard(s, 'p1', d4), 'No Mercy phải cho phép +4 đè +2');
        assert(!canPlayCard(s, 'p1', rou), 'No Mercy cũng cấm Color Roulette stack');

        // Verify Wild +4 stacks cleanly under same_type even if wildDraw4Challenge is accidentally true
        const stSame = getPresetRules('classic');
        stSame.stacking = 'same_type';
        stSame.wildDraw4Challenge = true;
        let s4 = makeBaseState(stSame, 3);
        const w4a = setCard('w4a', 'wild', 'wild_draw4', undefined, 4);
        const w4b = setCard('w4b', 'wild', 'wild_draw4', undefined, 4);
        const wr4 = setCard('wr4', 'wild', 'wild_reverse_draw4', undefined, 4);
        const d4c = setCard('d4c', 'blue', 'draw4', undefined, 4);
        resetHandsForTest(
          s4,
          [
            [w4a, setCard('k0', 'red', 'number', 1)],
            [w4b, setCard('k1', 'blue', 'number', 2)],
            [d4c, wr4, setCard('k2', 'yellow', 'number', 3)],
          ],
          setCard('t4', 'red', 'number', 5),
          'red'
        );
        s4 = applyAction(s4, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w4a', chosenColor: 'green' }).state;
        assert(!s4.pendingAction, 'Bật Cộng dồn same_type thì +4 KHÔNG được mở Challenge chặn stack');
        assert(s4.pendingDraw?.amount === 4 && s4.currentPlayerIndex === 1, '+4 đầu tiên phải tạo stack +4 chuyển sang p1');
        assert(canPlayCard(s4, 'p1', w4b), 'Same Type phải cho phép Wild +4 đè Wild +4');
        s4 = applyAction(s4, { type: 'PLAY_CARD', playerId: 'p1', cardId: 'w4b', chosenColor: 'blue' }).state;
        assert(s4.pendingDraw?.amount === 8 && s4.currentPlayerIndex === 2, 'Stack Wild +4 + Wild +4 phải lên +8');
        assert(canPlayCard(s4, 'p2', d4c) && canPlayCard(s4, 'p2', wr4), 'Draw 4 màu & Wild Reverse +4 đều phải đè được Wild +4');
        s4 = applyAction(s4, { type: 'PLAY_CARD', playerId: 'p2', cardId: 'd4c' }).state;
        assert(s4.pendingDraw?.amount === 12 && s4.currentPlayerIndex === 0, 'Stack +4 tiếp phải lên +12');

        // Verify sanitizeStateForPlayer hides challenge guilt truth
        const sCh = makeBaseState(getPresetRules('classic'), 2);
        resetHandsForTest(
          sCh,
          [
            [setCard('cw4', 'wild', 'wild_draw4', undefined, 4), setCard('cr2', 'red', 'number', 2)],
            [setCard('cb1', 'blue', 'number', 1)],
          ],
          setCard('cr5', 'red', 'number', 5),
          'red'
        );
        const afterCh = applyAction(sCh, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'cw4', chosenColor: 'green' }).state;
        const chView = sanitizeStateForPlayer(afterCh, 'p1');
        assert(chView.pendingAction?.type === 'challenge_w4' && chView.pendingAction.guilty === false, 'sanitizeStateForPlayer không được lộ kết quả guilty trước khi thách đấu');

        return 'Đúng cả 3 chế độ Stacking (gồm +4 đè +4/+12) & khóa Roulette';
      },
    },
    {
      id: 5,
      name: 'Wild NO U phản nguyên stack & đổi màu mới',
      fn: () => {
        const rules = getPresetRules('chaos_99');
        let s = makeBaseState(rules, 3);
        const d10 = setCard('d10', 'wild', 'wild_draw10', undefined, 10);
        const nou = setCard('nou', 'wild', 'wild_no_u');
        resetHandsForTest(s, [[d10, setCard('a', 'red', 'number', 1)], [nou, setCard('b', 'blue', 'number', 2)], [setCard('c', 'green', 'number', 3)]], setCard('top', 'red', 'number', 4), 'red');
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'd10', chosenColor: 'red' }).state;
        assert(s.pendingDraw?.amount === 10 && s.currentPlayerIndex === 1, 'p1 đang dính +10');
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p1', cardId: 'nou', chosenColor: 'yellow' }).state;
        assert(s.pendingDraw?.amount === 10, 'NO U phải giữ nguyên stack +10');
        assert(s.currentPlayerIndex === 0, 'NO U phải phản thẳng về p0');
        assert(s.activeColor === 'yellow', 'NO U phải đổi màu sang Vàng');

        // Regression: playing wild_no_u as LAST card WITHOUT chosenColor (human UI flow) must end round after picking color!
        let sLast = makeBaseState(rules, 2);
        resetHandsForTest(
          sLast,
          [[setCard('nou_last', 'wild', 'wild_no_u')], [setCard('opp_a', 'blue', 'number', 2), setCard('opp_b', 'green', 'number', 3)]],
          setCard('top2', 'red', 'number', 4),
          'red'
        );
        sLast = applyAction(sLast, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'nou_last' }).state;
        assert(sLast.pendingAction?.type === 'choose_color', 'NO U lá cuối phải cho chọn màu');
        sLast = applyAction(sLast, { type: 'CHOOSE_COLOR', playerId: 'p0', color: 'green' }).state;
        assert(sLast.phase === 'round_end' || sLast.phase === 'game_over', 'NO U lá cuối sau khi chọn màu phải kết thúc ván');
        assert(sLast.roundResult?.winnerId === 'p0', 'p0 phải là người thắng ván');
        return 'Dội nguyên +10, đổi màu & chốt thắng lá cuối NO U';
      },
    },
    {
      id: 6,
      name: 'Wild +4 Challenge (đánh láo +4 vs bắt oan +6)',
      fn: () => {
        const rules = getPresetRules('classic');
        // Guilty case (has matching red card)
        let s = makeBaseState(rules, 2);
        resetHandsForTest(
          s,
          [
            [setCard('w4', 'wild', 'wild_draw4', undefined, 4), setCard('r2', 'red', 'number', 2)],
            [setCard('b1', 'blue', 'number', 1), setCard('b2', 'blue', 'number', 2)],
          ],
          setCard('r5', 'red', 'number', 5),
          'red'
        );
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w4', chosenColor: 'green' }).state;
        assert(s.pendingAction?.type === 'challenge_w4' && s.pendingAction.guilty === true, 'Phải phát hiện đánh láo');
        const guiltyRes = applyAction(s, { type: 'CHALLENGE_W4', playerId: 'p1', challenge: true });
        s = guiltyRes.state;
        const guiltyReveal = guiltyRes.events.find((e) => e.type === 'CHALLENGE_REVEAL');
        assert(guiltyReveal && guiltyReveal.guilty && guiltyReveal.offendingCardIds.includes('r2'), 'CHALLENGE_REVEAL phải đánh dấu đúng lá phạm luật r2');
        assert(s.players[0].hand.length === 5, `Đánh láo phải rút +4 (1+4=5), nhận ${s.players[0].hand.length}`);
        assert(s.currentPlayerIndex === 1, 'Thách đúng thì p1 giữ lượt');

        // Guilty with 15 cards -> reveal capped at 12 AND still includes offending red card!
        let sBig = makeBaseState(rules, 2);
        const bigHand = [
          setCard('w4b', 'wild', 'wild_draw4', undefined, 4),
          ...Array.from({ length: 13 }, (_, i) => setCard(`bf${i}`, 'blue', 'number', i % 10)),
          setCard('r_late', 'red', 'number', 9),
        ];
        resetHandsForTest(sBig, [bigHand, [setCard('y1', 'yellow', 'number', 1)]], setCard('r5b', 'red', 'number', 5), 'red');
        sBig = applyAction(sBig, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w4b', chosenColor: 'green' }).state;
        const bigRevealRes = applyAction(sBig, { type: 'CHALLENGE_W4', playerId: 'p1', challenge: true });
        const bigRev = bigRevealRes.events.find((e) => e.type === 'CHALLENGE_REVEAL');
        assert(
          bigRev && bigRev.revealedCards.length === 12 && bigRev.offendingCardIds.includes('r_late') && bigRev.hiddenCount === 2,
          'Tay >12 lá phải giới hạn hiển thị 12 lá và luôn kèm lá phạm luật'
        );

        // Innocent when holding ONLY the NEWLY CHOSEN color (not prevColor), two-step flow!
        let s2 = makeBaseState(rules, 2);
        resetHandsForTest(
          s2,
          [
            [setCard('w4', 'wild', 'wild_draw4', undefined, 4), setCard('g2', 'green', 'number', 2)],
            [setCard('b1', 'blue', 'number', 1), setCard('b2', 'blue', 'number', 2)],
          ],
          setCard('r5', 'red', 'number', 5),
          'red'
        );
        s2 = applyAction(s2, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w4' }).state;
        s2 = applyAction(s2, { type: 'CHOOSE_COLOR', playerId: 'p0', color: 'green' }).state;
        assert(s2.pendingAction?.type === 'challenge_w4' && s2.pendingAction.guilty === false, 'Cầm lá màu mới chọn (Xanh lá) nhưng KHÔNG có màu cũ (Đỏ) vẫn hợp lệ');
        const innRes = applyAction(s2, { type: 'CHALLENGE_W4', playerId: 'p1', challenge: true });
        s2 = innRes.state;
        const innReveal = innRes.events.find((e) => e.type === 'CHALLENGE_REVEAL');
        assert(innReveal && !innReveal.guilty && innReveal.offendingCardIds.length === 0, 'CHALLENGE_REVEAL trong sạch không có lá phạm luật');
        assert(s2.players[1].hand.length === 8, `Bắt oan phải rút +6 (2+6=8), nhận ${s2.players[1].hand.length}`);

        // Self-consistency guard: even if pa.guilty were stale/false, accused STILL caught if matching prevColor card is in hand!
        let sGuard = makeBaseState(rules, 2);
        resetHandsForTest(
          sGuard,
          [
            [setCard('w4g', 'wild', 'wild_draw4', undefined, 4), setCard('r9g', 'red', 'number', 9)],
            [setCard('b1g', 'blue', 'number', 1)],
          ],
          setCard('r5g', 'red', 'number', 5),
          'red'
        );
        sGuard = applyAction(sGuard, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w4g' }).state;
        sGuard = applyAction(sGuard, { type: 'CHOOSE_COLOR', playerId: 'p0', color: 'yellow' }).state;
        if (sGuard.pendingAction?.type === 'challenge_w4') {
          sGuard.pendingAction.guilty = false; // simulate stale flag
        }
        const guardRes = applyAction(sGuard, { type: 'CHALLENGE_W4', playerId: 'p1', challenge: true });
        const guardRev = guardRes.events.find((e) => e.type === 'CHALLENGE_REVEAL');
        assert(guardRev && guardRev.guilty && guardRev.offendingCardIds.includes('r9g'), 'CHALLENGE_W4 phải tự đối chiếu tay bài thật để không bao giờ minh oan nhầm');
        assert(guardRes.state.players[0].hand.length === 5, 'Người đánh láo vẫn phải rút +4');

        // Small drawPile + discard reshuffle still delivers full +6 wrong-challenge penalty
        let sResh = makeBaseState(rules, 2);
        resetHandsForTest(
          sResh,
          [
            [setCard('w4r', 'wild', 'wild_draw4', undefined, 4), setCard('g7r', 'green', 'number', 7)],
            [setCard('b1r', 'blue', 'number', 1)],
          ],
          setCard('r5r', 'red', 'number', 5),
          'red'
        );
        sResh.drawPile = [setCard('dr_a', 'yellow', 'number', 1)];
        sResh.discardPile = [...Array.from({ length: 8 }, (_, i) => setCard(`disc_${i}`, 'blue', 'number', i)), setCard('r5r', 'red', 'number', 5)];
        sResh.deckTotalCount = countTotalCards(sResh);
        sResh = applyAction(sResh, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w4r', chosenColor: 'green' }).state;
        sResh = applyAction(sResh, { type: 'CHALLENGE_W4', playerId: 'p1', challenge: true }).state;
        assert(sResh.players[1].hand.length === 7, `Nọc cạn có bài bỏ vẫn phải xào lại rút đủ +6 (1+6=7), nhận ${sResh.players[1].hand.length}`);
        return 'Đánh láo +4, bắt oan +6, xào nọc cạn & đối chiếu thật tay bài chuẩn';
      },
    },
    {
      id: 7,
      name: "7's Swap & 0's Pass bảo toàn tổng số lá",
      fn: () => {
        const rules = getPresetRules('no_mercy');
        let s = makeBaseState(rules, 3);
        const c7 = setCard('r7', 'red', 'number', 7);
        const c0 = setCard('r0', 'red', 'number', 0);
        resetHandsForTest(
          s,
          [
            [c7, setCard('a1', 'blue', 'number', 1), setCard('a2', 'blue', 'number', 2)],
            [setCard('b1', 'green', 'number', 3)],
            [c0, setCard('c1', 'yellow', 'number', 4)],
          ],
          setCard('top', 'red', 'number', 5),
          'red'
        );
        const totalBefore = countTotalCards(s);
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'r7', targetId: 'p1' }).state;
        assert(s.players[0].hand.length === 1 && s.players[1].hand.length === 2, '7 Swap đổi sai tay bài');
        assert(s.players[0].unoVulnerable, 'Đổi trúng tay còn 1 lá phải bật UNO vulnerable');
        assert(countTotalCards(s) === totalBefore, 'Mất bài khi Swap 7');

        s.currentPlayerIndex = 2;
        s.activeColor = 'red';
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p2', cardId: 'r0' }).state;
        assert(countTotalCards(s) === totalBefore, 'Mất bài khi Pass 0');
        return `Bảo toàn nguyên vẹn ${totalBefore} lá & kiểm tra UNO sau swap`;
      },
    },
    {
      id: 8,
      name: 'Discard All (xả sạch cùng màu & chốt thắng)',
      fn: () => {
        const rules = getPresetRules('no_mercy');
        let s = makeBaseState(rules, 2);
        const da = setCard('da', 'red', 'discard_all');
        const r1 = setCard('r1', 'red', 'number', 1);
        const r2 = setCard('r2', 'red', 'number', 2);
        resetHandsForTest(s, [[da, r1, r2], [setCard('b5', 'blue', 'number', 5)]], setCard('top', 'red', 'number', 9), 'red');
        const totalBefore = countTotalCards(s);
        const res = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'da' });
        s = res.state;
        assert(s.players[0].hand.length === 0, 'Phải bỏ sạch cả 3 lá đỏ');
        assert(s.phase === 'round_end' || s.phase === 'game_over', 'Hết bài bằng Discard All phải thắng ván');
        assert(countTotalCards(s) === totalBefore, 'Mất bài sau Discard All');
        return 'Xả đúng 2 lá cùng màu & chốt thắng tức thì';
      },
    },
    {
      id: 9,
      name: 'Color Roulette (Wild không dừng vòng lặp)',
      fn: () => {
        const rules = getPresetRules('no_mercy');
        let s = makeBaseState(rules, 2);
        resetHandsForTest(
          s,
          [[setCard('rou', 'wild', 'wild_color_roulette'), setCard('x', 'blue', 'number', 1)], [setCard('y', 'green', 'number', 2)]],
          setCard('top', 'red', 'number', 1),
          'red'
        );
        // Set drawPile (popped from end): green -> wild -> blue (match!)
        s.drawPile = [
          setCard('end', 'red', 'number', 9),
          setCard('match', 'blue', 'number', 4),
          setCard('wild_mid', 'wild', 'wild'),
          setCard('miss', 'green', 'number', 3),
        ];
        s.deckTotalCount = countTotalCards(s);
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'rou' }).state;
        assert(s.pendingAction?.type === 'choose_color' && s.pendingAction.playerId === 'p1', 'Nạn nhân p1 phải chọn màu');
        s = applyAction(s, { type: 'CHOOSE_COLOR', playerId: 'p1', color: 'blue' }).state;
        assert(s.players[1].hand.length === 4, `p1 phải rút miss + wild_mid + match (1+3=4), nhận ${s.players[1].hand.length}`);
        return 'Wild giữa đường không dừng, trúng Xanh dương mới dừng (+3 lá)';
      },
    },
    {
      id: 10,
      name: 'UNO Flip! lật 2 mặt (light ↔ dark) & cập nhật màu đỉnh',
      fn: () => {
        const rules = getPresetRules('flip');
        let s = makeBaseState(rules, 2);
        const flipCard: Card = {
          id: 'fl1',
          light: { color: 'red', kind: 'flip' },
          dark: { color: 'teal', kind: 'flip' },
        };
        const topCard: Card = {
          id: 't1',
          light: { color: 'red', kind: 'number', value: 4 },
          dark: { color: 'pink', kind: 'number', value: 8 },
        };
        resetHandsForTest(s, [[flipCard, { id: 'k', light: { color: 'blue', kind: 'number', value: 2 }, dark: { color: 'purple', kind: 'draw5', drawCount: 5 } }], [topCard]], topCard, 'red');
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'fl1' }).state;
        assert(s.side === 'dark', 'Phải lật sang mặt dark');
        assert(s.activeColor === 'teal', `Màu đỉnh mới phải là teal, nhận ${s.activeColor}`);
        return 'Chuyển mượt light → dark & đổi màu đỉnh thành Teal';
      },
    },
    {
      id: 11,
      name: 'Drawn Together & Point Taken (liên kết rút & hủy liên kết)',
      fn: () => {
        const rules = getPresetRules('chaos_99');
        let s = makeBaseState(rules, 3);
        resetHandsForTest(
          s,
          [
            [setCard('dt', 'wild', 'wild_drawn_together'), setCard('pt', 'wild', 'wild_point_taken')],
            [setCard('p1a', 'blue', 'number', 2), setCard('p1b', 'blue', 'number', 3)],
            [setCard('p2a', 'green', 'number', 4)],
          ],
          setCard('top', 'red', 'number', 1),
          'red'
        );
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'dt', targetId: 'p1', secondTargetId: 'p2' }).state;
        assert(s.drawnTogether?.playerA === 'p1' && s.drawnTogether?.playerB === 'p2', 'Phải liên kết p1-p2');
        const p2Before = s.players[2].hand.length;
        // Force p1 to draw via normal draw
        s.currentPlayerIndex = 1;
        s.drawPile.push(setCard('dr1', 'yellow', 'number', 9), setCard('dr2', 'yellow', 'number', 8));
        s = applyAction(s, { type: 'DRAW_CARD', playerId: 'p1' }).state;
        assert(s.players[2].hand.length > p2Before, 'p2 liên kết phải rút cùng số lá với p1');

        // Point Taken clears link!
        s.currentPlayerIndex = 0;
        s.pendingAction = null;
        s.drawnPlayableCardId = null;
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'pt' }).state;
        assert(s.drawnTogether === null, 'Point Taken phải gỡ liên kết Drawn Together');
        s = applyAction(s, { type: 'POINT_TAKEN_VOTE', playerId: 'p0', targetId: 'p1' }).state;
        s = applyAction(s, { type: 'POINT_TAKEN_VOTE', playerId: 'p1', targetId: 'p2' }).state;
        s = applyAction(s, { type: 'POINT_TAKEN_VOTE', playerId: 'p2', targetId: 'p1' }).state;
        assert(s.pendingAction === null, 'Hoàn tất bình chọn Point Taken');
        return 'Liên kết rút chia sẻ chuẩn & Point Taken gỡ dây sạch';
      },
    },
    {
      id: 12,
      name: 'Mercy Rule (KO 25 lá, trả bài về chồng, thắng +250đ)',
      fn: () => {
        const rules = getPresetRules('no_mercy');
        rules.mercyThreshold = 25;
        let s = makeBaseState(rules, 2);
        const p1Cards = Array.from({ length: 22 }, (_, i) => setCard(`m${i}`, 'blue', 'number', i % 10));
        resetHandsForTest(s, [[setCard('d4', 'red', 'draw4', undefined, 4), setCard('k', 'red', 'number', 1)], p1Cards], setCard('top', 'red', 'number', 5), 'red');
        const totalBefore = countTotalCards(s);
        s = applyAction(s, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'd4' }).state;
        s = applyAction(s, { type: 'DRAW_CARD', playerId: 'p1' }).state;
        assert(s.players[1].isEliminated, 'p1 cầm >= 25 lá phải bị KO');
        assert(s.roundResult?.winnerId === 'p0' && s.roundResult?.koBonus === 250, 'Người cuối phải thắng kèm bonus +250đ');
        assert(countTotalCards(s) === totalBefore, 'Bài của người KO phải trả đủ về chồng bài');
        return `KO đúng ngưỡng 25 lá, bonus +250đ & bảo toàn ${totalBefore} lá`;
      },
    },
    {
      id: 13,
      name: 'WILD +99 Chaos & chống lặp vô tận (Mercy ON / OFF / NO U / +99)',
      fn: () => {
        // Mercy ON -> instant KO
        const rOn = getPresetRules('chaos_99');
        rOn.mercyThreshold = 25;
        let s1 = makeBaseState(rOn, 2);
        resetHandsForTest(s1, [[setCard('w99', 'wild', 'wild_99', undefined, 99), setCard('k', 'red', 'number', 1)], [setCard('b', 'blue', 'number', 2)]], setCard('top', 'red', 'number', 1), 'red');
        s1 = applyAction(s1, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w99', chosenColor: 'red' }).state;
        s1 = applyAction(s1, { type: 'DRAW_CARD', playerId: 'p1' }).state;
        assert(s1.players[1].isEliminated, 'Bật Mercy phải KO tức thì khi dính +99');

        // Mercy OFF -> draws at most available deck without infinite loop!
        const rOff = getPresetRules('chaos_99');
        rOff.mercyThreshold = 0;
        let s2 = makeBaseState(rOff, 2);
        resetHandsForTest(s2, [[setCard('w99', 'wild', 'wild_99', undefined, 99), setCard('k', 'red', 'number', 1)], [setCard('b', 'blue', 'number', 2)]], setCard('top', 'red', 'number', 1), 'red');
        s2.drawPile = Array.from({ length: 12 }, (_, i) => setCard(`lim${i}`, 'green', 'number', i % 10));
        // After p0 plays w99, previous discard card also becomes reshufflable (total 13 available)
        const avail = s2.drawPile.length + s2.discardPile.length;
        const total = countTotalCards(s2);
        s2 = applyAction(s2, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w99', chosenColor: 'red' }).state;
        s2 = applyAction(s2, { type: 'DRAW_CARD', playerId: 'p1' }).state;
        assert(s2.players[1].hand.length === 1 + avail, `Tắt Mercy phải rút tối đa nọc hiện có (${1 + avail}), nhận ${s2.players[1].hand.length}`);
        assert(countTotalCards(s2) === total, 'Bảo toàn tổng bài khi cạn nọc +99');

        // Defend +99 with another +99 or NO U
        let s3 = makeBaseState(rOn, 2);
        const nou = setCard('nou', 'wild', 'wild_no_u');
        const w99b = setCard('w99b', 'wild', 'wild_99', undefined, 99);
        resetHandsForTest(s3, [[setCard('w99a', 'wild', 'wild_99', undefined, 99), setCard('k', 'red', 'number', 1)], [nou, w99b]], setCard('top', 'red', 'number', 1), 'red');
        s3 = applyAction(s3, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w99a', chosenColor: 'red' }).state;
        assert(canPlayCard(s3, 'p1', nou), 'NO U phải đỡ được +99');
        assert(canPlayCard(s3, 'p1', w99b), '+99 phải stack được lên +99');
        s3 = applyAction(s3, { type: 'PLAY_CARD', playerId: 'p1', cardId: 'w99b', chosenColor: 'blue' }).state;
        assert(s3.pendingDraw?.amount === 198, 'Stack 2 lá +99 phải thành +198');

        // Bot & Human equal deck-exhaustion reporting when Mercy OFF and deck runs completely dry (0/136)
        const rZeroDeck = getPresetRules('chaos_99');
        rZeroDeck.mercyThreshold = 0;
        const sDry = makeBaseState(rZeroDeck, 2);
        sDry.players[1].isBot = true;
        resetHandsForTest(
          sDry,
          [[setCard('h1', 'red', 'number', 1)], [setCard('b1', 'blue', 'number', 2)]],
          setCard('topDry', 'red', 'number', 3),
          'red'
        );
        sDry.drawPile = [];
        sDry.currentPlayerIndex = 1;
        sDry.pendingDraw = { amount: 136, lastKind: 'wild_99', lastDrawValue: 99, attackerId: 'p0' };
        const dryTotal = countTotalCards(sDry);
        const dryRes = applyAction(sDry, { type: 'DRAW_CARD', playerId: 'p1' });
        const drawEvt = dryRes.events.find((e) => e.type === 'CARDS_DRAWN');
        assert(drawEvt && drawEvt.type === 'CARDS_DRAWN' && drawEvt.count === 0 && drawEvt.requestedCount === 136, 'Khi cạn nọc hoàn toàn, Bot vẫn phải phát event CARDS_DRAWN với requestedCount=136');
        assert(dryRes.state.actionLog.some((l) => l.includes('Cạn nọc!')), 'Khi cạn nọc hoàn toàn phải ghi log Cạn nọc rõ ràng');
        assert(countTotalCards(dryRes.state) === dryTotal, 'Bảo toàn tổng lá khi nọc về 0');

        // stacking='off' + multiPlayDrawStack=true MUST still allow +99 onto +36!
        const rOffMulti = { ...getPresetRules('classic'), stacking: 'off' as const, multiPlayDrawStack: true, mercyThreshold: 0 as const };
        let sOffMulti = makeBaseState(rOffMulti, 2);
        const w99Off = setCard('w99off', 'wild', 'wild_99', undefined, 99);
        resetHandsForTest(sOffMulti, [[w99Off, setCard('rk', 'red', 'number', 1)], [setCard('bk', 'blue', 'number', 2)]], setCard('topOff', 'red', 'number', 3), 'red');
        sOffMulti.pendingDraw = { amount: 36, lastKind: 'wild_draw10', lastDrawValue: 10, attackerId: 'p1' };
        assert(canPlayCard(sOffMulti, 'p0', w99Off), 'Khi bật multiPlayDrawStack, +99 phải chồng được lên +36 dù stacking=off');
        sOffMulti = applyAction(sOffMulti, { type: 'PLAY_CARD', playerId: 'p0', cardId: 'w99off', chosenColor: 'red' }).state;
        assert(sOffMulti.pendingDraw?.amount === 135, `36 + 99 phải lên đúng 135, nhận ${sOffMulti.pendingDraw?.amount}`);

        // infiniteDrawPile=true -> both Human and Bot draw full +136 repeatedly even starting from 0 draw pile!
        const rInf = { ...getPresetRules('chaos_99'), infiniteDrawPile: true, mercyThreshold: 0 as const };
        let sInf = makeBaseState(rInf, 2);
        sInf.players[1].isBot = true;
        resetHandsForTest(
          sInf,
          [[setCard('ih1', 'red', 'number', 1)], [setCard('ib1', 'blue', 'number', 2)]],
          setCard('topInf', 'red', 'number', 3),
          'red'
        );
        sInf.drawPile = [];
        sInf.deckTotalCount = countTotalCards(sInf);
        sInf.currentPlayerIndex = 0;
        sInf.pendingDraw = { amount: 136, lastKind: 'wild_99', lastDrawValue: 99, attackerId: 'p1' };
        sInf = applyAction(sInf, { type: 'DRAW_CARD', playerId: 'p0' }).state;
        assert(sInf.players[0].hand.length === 137, `Vô hạn lá: người phải rút đủ +136 (có ${sInf.players[0].hand.length})`);
        sInf.pendingDraw = { amount: 136, lastKind: 'wild_99', lastDrawValue: 99, attackerId: 'p0' };
        sInf.currentPlayerIndex = 1;
        sInf = applyAction(sInf, { type: 'DRAW_CARD', playerId: 'p1' }).state;
        assert(sInf.players[1].hand.length === 137, `Vô hạn lá: bot phải rút đủ +136 (có ${sInf.players[1].hand.length})`);
        assert(countTotalCards(sInf) === sInf.deckTotalCount, 'Vô hạn lá vẫn khớp deckTotalCount sau refill');
        const allIds = [...sInf.drawPile, ...sInf.discardPile, ...sInf.players.flatMap((p) => p.hand)].map((c) => c.id);
        assert(new Set(allIds).size === allIds.length, 'Mọi lá refill vô hạn phải có ID duy nhất');

        return 'KO tức thì / log cạn nọc / vô hạn lá +136 / stack 36+99=135 & +198 / NO U';
      },
    },
    {
      id: 14,
      name: 'Jump-In (trùng tuyệt đối chen ngang, sai phạt +1)',
      fn: () => {
        const rules = getPresetRules('chaos_99');
        rules.jumpIn = true;
        let s = makeBaseState(rules, 3);
        const exact = setCard('ex', 'red', 'number', 5);
        const wrong = setCard('wr', 'blue', 'number', 5);
        resetHandsForTest(
          s,
          [[setCard('a', 'green', 'number', 1)], [exact, setCard('b', 'yellow', 'number', 2)], [wrong, setCard('c', 'yellow', 'number', 3)]],
          setCard('top', 'red', 'number', 5),
          'red'
        );
        // Wrong Jump-In by p2 -> +1 penalty
        const p2Len = s.players[2].hand.length;
        s = applyAction(s, { type: 'JUMP_IN', playerId: 'p2', cardId: 'wr' }).state;
        assert(s.players[2].hand.length === p2Len + 1, 'Jump-In sai phải phạt +1 lá');
        // Valid Jump-In by p1
        s = applyAction(s, { type: 'JUMP_IN', playerId: 'p1', cardId: 'ex' }).state;
        assert(s.lastPlayedBy === 'p1', 'Jump-In hợp lệ phải cướp lượt thành công');
        return 'Sai phạt +1, đúng cướp lượt tức thì';
      },
    },
    {
      id: 15,
      name: 'sanitizeStateForPlayer() chống gian lận rò rỉ tay bài đối thủ',
      fn: () => {
        const s = makeBaseState(getPresetRules('classic'), 4);
        const view = sanitizeStateForPlayer(s, 'p0');
        assert(Array.isArray(view.myHand) && view.myHand.length === 7, 'Chủ view phải thấy đúng tay mình');
        const json = JSON.stringify(view.players);
        assert(!json.includes('"hand"'), 'Tuyệt đối không được gửi trường hand của đối thủ');
        assert(view.players.every((p) => typeof p.cardCount === 'number'), 'Mọi người chơi phải chỉ có cardCount');
        assert(view.players.every((p) => p.visibleBackFaces === undefined), 'Chế độ thường không được gửi mặt sau bài');
        assert(view.drawPileTopBackFace === undefined, 'Chế độ thường không được gửi mặt sau nọc');

        // UNO Flip double-sided visibility: expose ONLY the opposite side (never the opponent's active side or viewer's own back)
        const sFlip = makeBaseState(getPresetRules('flip'), 4);
        const flipLightView = sanitizeStateForPlayer(sFlip, 'p0');
        const p0View = flipLightView.players.find((p) => p.id === 'p0');
        const p1View = flipLightView.players.find((p) => p.id === 'p1');
        assert(p0View?.visibleBackFaces === undefined, 'Chủ view không được thấy mặt sau bài trên tay chính mình');
        assert(Array.isArray(p1View?.visibleBackFaces) && p1View.visibleBackFaces.length === sFlip.players[1].hand.length, 'Đối thủ UNO Flip phải hiện đúng số mặt sau');
        assert(
          JSON.stringify(p1View?.visibleBackFaces) === JSON.stringify(sFlip.players[1].hand.map((c) => c.dark)),
          'Khi đang ở Mặt sáng, chỉ được gửi Mặt tối của đối thủ'
        );
        const topDraw = sFlip.drawPile[sFlip.drawPile.length - 1];
        assert(
          JSON.stringify(flipLightView.drawPileTopBackFace) === JSON.stringify(topDraw.dark),
          'Đỉnh nọc UNO Flip phải lộ Mặt tối khi bàn đang chơi Mặt sáng'
        );

        // After flipping to Dark side, visibleBackFaces switches strictly to Light faces
        sFlip.side = 'dark';
        const flipDarkView = sanitizeStateForPlayer(sFlip, 'p0');
        const p1DarkView = flipDarkView.players.find((p) => p.id === 'p1');
        assert(
          JSON.stringify(p1DarkView?.visibleBackFaces) === JSON.stringify(sFlip.players[1].hand.map((c) => c.light)),
          'Khi đang ở Mặt tối, chỉ được gửi Mặt sáng của đối thủ'
        );
        assert(
          JSON.stringify(flipDarkView.drawPileTopBackFace) === JSON.stringify(topDraw.light),
          'Đỉnh nọc UNO Flip phải lộ Mặt sáng khi bàn đang chơi Mặt tối'
        );
        assert(!JSON.stringify(flipDarkView.players).includes('"hand"'), 'UNO Flip cũng không được rò rỉ mảng hand');
        return 'Chặn leak hand · UNO Flip lộ đúng mặt đối diện (Sáng↔Tối)';
      },
    },
    {
      id: 16,
      name: 'Fuzz Simulation 50 ván Bot vs Bot (5 presets × 10 ván, 2/4/6/8 người)',
      fn: () => {
        const presets: PresetId[] = ['classic', 'no_mercy', 'flip', 'all_wild', 'chaos_99'];
        const counts = [2, 4, 6, 8];
        let totalMoves = 0;

        for (let pIdx = 0; pIdx < presets.length; pIdx++) {
          const preset = presets[pIdx];
          for (let g = 0; g < 10; g++) {
            const seed = 1000 + pIdx * 100 + g;
            const rng = makeSeededRng(seed);
            const playerCount = counts[g % counts.length];
            const rules = getPresetRules(preset);
            // Enable 1 round fast finish for fuzz verification
            rules.targetScore = 0;
            const lobby = createLobbyState(`FZ${g}`, { id: 'p0', name: 'Bot0', avatarId: 0 }, rules);
            lobby.players[0].isBot = true;
            for (let k = 1; k < playerCount; k++) {
              lobby.players.push({
                id: `p${k}`,
                name: `Bot${k}`,
                avatarId: k % 8,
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
            let st = startNewRound(lobby, rng).state;
            const expectedTotal = countTotalCards(st);

            let moves = 0;
            const maxMoves = 900;
            while (st.phase === 'playing' && moves < maxMoves) {
              moves++;
              totalMoves++;
              let acted = false;

              if (st.pendingAction) {
                if (st.pendingAction.type === 'point_taken') {
                  for (const pl of st.players) {
                    if (!pl.isEliminated && !st.pendingAction.votes[pl.id]) {
                      const act = chooseBotAction(st, pl.id, rng);
                      if (act) {
                        st = applyAction(st, act, rng).state;
                        acted = true;
                        break;
                      }
                    }
                  }
                  if (!acted) {
                    st = applyAction(st, { type: 'POINT_TAKEN_FORCE_RESOLVE' }, rng).state;
                    acted = true;
                  }
                } else {
                  const targetBotId =
                    st.pendingAction.type === 'challenge_w4'
                      ? st.pendingAction.challengerId
                      : st.pendingAction.playerId;
                  const act = chooseBotAction(st, targetBotId, rng);
                  if (act) {
                    st = applyAction(st, act, rng).state;
                    acted = true;
                  }
                }
              } else {
                const cur = st.players[st.currentPlayerIndex];
                const act = chooseBotAction(st, cur.id, rng);
                if (act) {
                  const res = applyAction(st, act, rng);
                  if (res.error) {
                    // Fallback draw if bot ever hit restricted action
                    st = applyAction(st, { type: 'DRAW_CARD', playerId: cur.id }, rng).state;
                  } else {
                    st = res.state;
                  }
                  acted = true;
                }
              }

              assert(acted, `Ván ${preset}#${g} bị kẹt không có hành động ở nước ${moves}`);
              const curTotal = countTotalCards(st);
              assert(
                curTotal === expectedTotal,
                `Ván ${preset}#${g} nước ${moves}: lệch tổng bài (${curTotal} != ${expectedTotal})`
              );
              assert(
                Number.isFinite(st.currentPlayerIndex) &&
                  st.currentPlayerIndex >= 0 &&
                  st.currentPlayerIndex < st.players.length,
                `Ván ${preset}#${g}: currentPlayerIndex hỏng`
              );
              assert(
                st.players.every((p) => Number.isFinite(p.score)),
                `Ván ${preset}#${g}: điểm NaN`
              );
              // Break stale loop if deck truly stalled in All Wild edge case
              if (moves === maxMoves - 1 && st.phase === 'playing') {
                // Verify all playable checks don't throw
                getPlayableCards(st, st.players[st.currentPlayerIndex].id);
              }
            }

            assert(
              st.phase === 'game_over' || st.phase === 'round_end',
              `Ván ${preset}#${g} (${playerCount} người) chưa kết thúc sau ${maxMoves} nước`
            );
            assert(Boolean(st.roundResult?.winnerId), `Ván ${preset}#${g} thiếu người thắng`);
            fuzzGamesRun++;
          }
        }

        fuzzTotalMoves = totalMoves;
        return `${fuzzGamesRun}/50 ván kết thúc sạch (${totalMoves.toLocaleString('vi-VN')} nước đi), bảo toàn 100% bài`;
      },
    },
    {
      id: 17,
      name: 'Số lá chia (4..15), đánh nhiều lá cùng số & combo nhiều lá + (+4/+99)',
      fn: () => {
        // 1. startingCards clamp 4..15
        const rMin = { ...getPresetRules('classic'), startingCards: 2 };
        const sMin = makeBaseState(rMin, 2);
        assert(sMin.players.every((p) => p.hand.length === 4), `startingCards=2 phải clamp về 4, nhận ${sMin.players[0].hand.length}`);

        const rMax = { ...getPresetRules('no_mercy'), startingCards: 20 };
        const sMax = makeBaseState(rMax, 2);
        assert(sMax.players.every((p) => p.hand.length === 15), `startingCards=20 phải clamp về 15, nhận ${sMax.players[0].hand.length}`);

        const r12 = { ...getPresetRules('classic'), startingCards: 12 };
        const s12 = makeBaseState(r12, 3);
        assert(s12.players.every((p) => p.hand.length === 12), `startingCards=12 phải chia đúng 12 lá`);

        // 2. multiPlaySameNumber (same/different color, unlimited count)
        const rNum = { ...getPresetRules('classic'), multiPlaySameNumber: false };
        let sNum = makeBaseState(rNum, 2);
        const n1 = setCard('nr5', 'red', 'number', 5);
        const n2 = setCard('nb5', 'blue', 'number', 5);
        const n3 = setCard('ng5', 'green', 'number', 5);
        const n4 = setCard('ny5', 'yellow', 'number', 5);
        resetHandsForTest(sNum, [[n1, n2, n3, n4, setCard('k1', 'red', 'number', 9)], [setCard('o1', 'blue', 'number', 1)]], setCard('top5', 'red', 'number', 2), 'red');
        const blockedRes = applyAction(sNum, { type: 'PLAY_MULTI_CARDS', playerId: 'p0', cardIds: ['nr5', 'nb5', 'ng5'] });
        assert(Boolean(blockedRes.error), 'Khi tắt multiPlaySameNumber phải chặn đánh nhiều lá cùng số');

        sNum.rules.multiPlaySameNumber = true;
        const okNumRes = applyAction(sNum, { type: 'PLAY_MULTI_CARDS', playerId: 'p0', cardIds: ['nr5', 'nb5', 'ng5', 'ny5'] });
        assert(!okNumRes.error, `multiPlaySameNumber phải cho phép đánh 4 lá số 5: ${okNumRes.error}`);
        sNum = okNumRes.state;
        assert(sNum.players[0].hand.length === 1 && sNum.activeColor === 'yellow', 'Phải còn 1 lá & màu mới là Vàng (lá cuối)');
        assert(sNum.currentPlayerIndex === 1, 'Phải chuyển lượt sang p1');

        // 3. multiPlayDrawStack (sum +4/+99, still pick color & still challengeable!)
        const rStack: RulesConfig = {
          ...getPresetRules('chaos_99'),
          multiPlayDrawStack: true,
          wildDraw4Challenge: true,
          mercyThreshold: 0,
        };
        let sStk = makeBaseState(rStack, 2);
        const cD2 = setCard('md2', 'red', 'draw2', undefined, 2);
        const cW4 = setCard('mw4', 'wild', 'wild_draw4', undefined, 4);
        const c99 = setCard('m99', 'wild', 'wild_99', undefined, 99);
        const cBluff = setCard('mred', 'red', 'number', 8);
        resetHandsForTest(sStk, [[cD2, cW4, c99, cBluff], [setCard('opp1', 'blue', 'number', 1)]], setCard('topR', 'red', 'number', 3), 'red');
        const totalBefore = countTotalCards(sStk);

        // Play combo WITHOUT chosenColor -> must ask caster to choose color!
        let stStep = applyAction(sStk, { type: 'PLAY_MULTI_CARDS', playerId: 'p0', cardIds: ['md2', 'mw4', 'm99'] }).state;
        assert(stStep.pendingAction?.type === 'choose_color' && stStep.pendingAction.playerId === 'p0', 'Combo có +4/+99 phải cho phép chọn màu');
        stStep = applyAction(stStep, { type: 'CHOOSE_COLOR', playerId: 'p0', color: 'green' }).state;
        assert(stStep.activeColor === 'green', 'Màu mới phải là Xanh lá');
        assert(stStep.pendingAction?.type === 'challenge_w4' && stStep.pendingAction.penalty === 105, 'Combo có +4/+99 phải vẫn bị thách đấu với penalty +105');
        assert(stStep.pendingAction?.type === 'challenge_w4' && stStep.pendingAction.guilty === true, 'Đang cầm thêm lá đỏ khác nên phải tính đánh láo');
        const chRes = applyAction(stStep, { type: 'CHALLENGE_W4', playerId: 'p1', challenge: true });
        assert(chRes.state.currentPlayerIndex === 1, 'Thách đấu thắng thì p1 giữ lượt');
        assert(countTotalCards(chRes.state) === totalBefore, 'Bảo toàn tổng số lá sau combo + challenge');

        // Also test innocent combo accepted -> stack penalty +105 works cleanly with Mercy OFF
        resetHandsForTest(sStk, [[cD2, cW4, c99, setCard('mb', 'blue', 'number', 4)], [setCard('opp2', 'yellow', 'number', 2)]], setCard('topR2', 'red', 'number', 3), 'red');
        sStk = applyAction(sStk, { type: 'PLAY_MULTI_CARDS', playerId: 'p0', cardIds: ['md2', 'mw4', 'm99'], chosenColor: 'blue' }).state;
        assert(sStk.pendingAction?.type === 'challenge_w4' && sStk.pendingAction.guilty === false, 'Không còn lá đỏ khác trên tay phải là trong sạch');
        sStk = applyAction(sStk, { type: 'CHALLENGE_W4', playerId: 'p1', challenge: true }).state;
        assert(sStk.currentPlayerIndex === 0, 'Bắt oan thì p1 mất lượt quay về p0');

        // 4. Order-independent draw-stack combo: [+2, +99] on top of +36 (lastDrawValue=10) -> +137!
        const rOrd: RulesConfig = {
          ...getPresetRules('chaos_99'),
          stacking: 'no_mercy',
          multiPlayDrawStack: true,
          mercyThreshold: 0,
        };
        const sOrd = makeBaseState(rOrd, 2);
        const ordD2 = setCard('ordD2', 'red', 'draw2', undefined, 2);
        const ordD4 = setCard('ordD4', 'wild', 'wild_draw4', undefined, 4);
        const ord99 = setCard('ord99', 'wild', 'wild_99', undefined, 99);
        resetHandsForTest(
          sOrd,
          [[ordD2, ordD4, ord99, setCard('ok1', 'green', 'number', 1)], [setCard('ob1', 'blue', 'number', 2)]],
          setCard('topOrd', 'red', 'number', 3),
          'red'
        );
        sOrd.pendingDraw = { amount: 36, lastKind: 'wild_draw10', lastDrawValue: 10, attackerId: 'p1' };
        const ordRes = applyAction(sOrd, { type: 'PLAY_MULTI_CARDS', playerId: 'p0', cardIds: ['ordD2', 'ord99'], chosenColor: 'red' });
        assert(!ordRes.error && ordRes.state.pendingDraw?.amount === 137, `Chọn [+2, +99] ngược thứ tự trên +36 phải lên +137 (err=${ordRes.error}, amt=${ordRes.state.pendingDraw?.amount})`);
        // Illegal combo without +99 onto active +99 MUST still be rejected
        const sIll = makeBaseState(rOrd, 2);
        resetHandsForTest(
          sIll,
          [[ordD2, ordD4, setCard('ok2', 'green', 'number', 1)], [setCard('ob2', 'blue', 'number', 2)]],
          setCard('topIll', 'red', 'number', 3),
          'red'
        );
        sIll.pendingDraw = { amount: 135, lastKind: 'wild_99', lastDrawValue: 99, attackerId: 'p1' };
        const illRes = applyAction(sIll, { type: 'PLAY_MULTI_CARDS', playerId: 'p0', cardIds: ['ordD2', 'ordD4'], chosenColor: 'red' });
        assert(Boolean(illRes.error), 'Combo không hợp lệ [+2, +4] trên +99 vẫn phải bị chặn');

        return 'Clamp 4..15, đánh 4 lá số 5 & combo +2/+4/+99 (chọn màu, thách đấu, ngược thứ tự +137) chuẩn';
      },
    },
  ];

  const results: TestResult[] = tests.map((t) => {
    const start = performance.now();
    try {
      const details = t.fn();
      return {
        id: t.id,
        name: t.name,
        passed: true,
        durationMs: Math.round((performance.now() - start) * 10) / 10,
        details,
      };
    } catch (err) {
      return {
        id: t.id,
        name: t.name,
        passed: false,
        durationMs: Math.round((performance.now() - start) * 10) / 10,
        details: err instanceof Error ? err.message : String(err),
      };
    }
  });

  const passedCount = results.filter((r) => r.passed).length;
  return {
    results,
    passedCount,
    failedCount: results.length - passedCount,
    totalDurationMs: Math.round((performance.now() - suiteStart) * 10) / 10,
    fuzzGamesRun,
    fuzzTotalMoves,
  };
}
