import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Award, Check, DoorOpen, LogOut, ShieldAlert, Trophy, X } from 'lucide-react';
import { getSideColors } from '../engine/gameEngine';
import {
  ActiveColor,
  CardSide,
  COLOR_HEX,
  COLOR_LABELS_VI,
  RoundResult,
  SanitizedPlayer,
} from '../engine/types';
import { PlayerAvatar } from './Avatars';

export const ColorPickerModal: React.FC<{
  side: CardSide;
  title: string;
  subtitle?: string;
  onSelect: (color: ActiveColor) => void;
}> = ({ side, title, subtitle, onSelect }) => {
  const colors = getSideColors(side);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-sm rounded-2xl border border-white/25 bg-[#08211d] p-5 text-center shadow-2xl"
      >
        <h2 className="font-display text-2xl font-bold text-white">{title}</h2>
        {subtitle && <p className="mt-1 text-xs text-white/75">{subtitle}</p>}
        <div className="mt-5 grid grid-cols-2 gap-3">
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onSelect(c)}
              className="flex h-20 flex-col items-center justify-center rounded-xl border-2 border-white/70 font-display text-lg font-bold text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
              style={{
                backgroundColor: COLOR_HEX[c],
                textShadow: '0 2px 4px rgba(0,0,0,0.55)',
              }}
            >
              {COLOR_LABELS_VI[c]}
            </button>
          ))}
        </div>
      </motion.div>
    </div>
  );
};

export const TargetPickerModal: React.FC<{
  title: string;
  subtitle?: string;
  candidates: SanitizedPlayer[];
  disabledId?: string;
  onSelect: (targetId: string) => void;
}> = ({ title, subtitle, candidates, disabledId, onSelect }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <motion.div
        initial={{ scale: 0.88, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-md rounded-2xl border border-white/25 bg-[#08211d] p-5 shadow-2xl"
      >
        <h2 className="font-display text-2xl font-bold text-center text-white">{title}</h2>
        {subtitle && <p className="mt-1 text-center text-xs text-white/75">{subtitle}</p>}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {candidates.map((p) => {
            const disabled = p.id === disabledId;
            return (
              <button
                key={p.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelect(p.id)}
                className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-left transition-all hover:border-amber-300 hover:bg-amber-400/15 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <PlayerAvatar avatarId={p.avatarId} name={p.name} size={36} isBot={p.isBot} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">{p.name}</div>
                  <div className="text-[11px] text-amber-300 tabular-nums">{p.cardCount} lá</div>
                </div>
              </button>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
};

export const PointTakenModal: React.FC<{
  candidates: SanitizedPlayer[];
  myVote: string | undefined;
  totalAlive: number;
  votesCast: number;
  onVote: (targetId: string) => void;
  onForceResolve: () => void;
}> = ({ candidates, myVote, totalAlive, votesCast, onVote, onForceResolve }) => {
  const [countdown, setCountdown] = useState(3);
  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (countdown === 0) {
      const t = window.setTimeout(onForceResolve, 350);
      return () => window.clearTimeout(t);
    }
  }, [countdown, onForceResolve]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Point Taken"
    >
      <motion.div
        initial={{ scale: 0.88, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-md rounded-2xl border-2 border-amber-300 bg-[#1a1004] p-5 text-center shadow-2xl"
      >
        <div className="font-display text-3xl font-bold text-amber-300">
          POINT TAKEN! {countdown > 0 ? countdown : 'CHỈ!'}
        </div>
        <p className="mt-1 text-xs text-white/80">
          Chọn 1 đối thủ để chỉ tay! Ai bị N ngón chỉ phải rút N lá (tối đa 5) và gỡ liên kết Drawn Together.
        </p>
        <div className="mt-1 text-[11px] text-white/55 tabular-nums">
          Đã chọn: {votesCast}/{totalAlive}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {candidates.map((p) => {
            const picked = myVote === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onVote(p.id)}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                  picked
                    ? 'border-amber-300 bg-amber-400/25 ring-2 ring-amber-300'
                    : 'border-white/15 bg-white/5 hover:border-amber-300/70 hover:bg-white/10'
                }`}
              >
                <PlayerAvatar avatarId={p.avatarId} name={p.name} size={34} isBot={p.isBot} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-white">{p.name}</div>
                  <div className="text-[11px] text-white/70 tabular-nums">{p.cardCount} lá</div>
                </div>
                {picked && <Check className="h-4 w-4 text-amber-300 shrink-0" />}
              </button>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
};

export const ChallengeModal: React.FC<{
  accusedName: string;
  penalty: number;
  prevColor: ActiveColor;
  onRespond: (challenge: boolean) => void;
}> = ({ accusedName, penalty, prevColor, onRespond }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Thách đấu Wild Draw"
    >
      <motion.div
        initial={{ scale: 0.88, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-sm rounded-2xl border border-amber-300/60 bg-[#0d1f1b] p-5 text-center shadow-2xl"
      >
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-amber-400/20 text-amber-300">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="font-display text-xl font-bold text-white">
          Đối chất +{penalty} của {accusedName}?
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-white/80">
          Luật Challenge xét theo màu <strong>CŨ trên bàn</strong> trước khi đánh +{penalty} (không tính màu mới vừa đổi). Nếu {accusedName} vẫn còn lá màu{' '}
          <strong style={{ color: COLOR_HEX[prevColor] }}>{COLOR_LABELS_VI[prevColor]}</strong> trên tay → họ bị bắt quả tang và rút +{penalty}! Nếu trong sạch → bạn chịu phạt <strong>+{penalty + 2}</strong> và mất lượt!
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onRespond(false)}
            className="rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-white/20"
          >
            Tin tưởng (Rút +{penalty})
          </button>
          <button
            type="button"
            onClick={() => onRespond(true)}
            className="rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_0_18px_rgba(255,193,7,0.6)] hover:brightness-110"
          >
            Thách đấu! (Check bài)
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export const VictoryModal: React.FC<{
  result: RoundResult;
  isMatchOver: boolean;
  isHost: boolean;
  onNextRound: () => void;
  onBackToLobby: () => void;
}> = ({ result, isMatchOver, isHost, onNextRound, onBackToLobby }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kết quả ván đấu"
    >
      <motion.div
        initial={{ scale: 0.85, y: 20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        className="w-full max-w-lg rounded-2xl border border-amber-300/60 bg-[#07211d] p-6 text-white shadow-2xl"
      >
        <div className="flex flex-col items-center text-center">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-amber-400/20 text-amber-300 ring-2 ring-amber-300/60">
            {isMatchOver ? <Trophy className="h-8 w-8" /> : <Award className="h-8 w-8" />}
          </div>
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            {isMatchOver ? 'Nhà vô địch chung cuộc' : 'Kết thúc ván đấu'}
          </div>
          <h2 className="mt-1 font-display text-3xl font-bold text-white">{result.winnerName} chiến thắng!</h2>
          <p className="mt-1 text-xs text-white/75">
            {result.reason === 'last_standing'
              ? `Người sống sót cuối cùng (Mercy KO bonus +${result.koBonus}đ)`
              : 'Hết bài đầu tiên'}
            {' · '}+{result.roundPoints} điểm ván này
          </p>
        </div>

        {/* Standings Table */}
        <div className="mt-5 max-h-56 overflow-y-auto thin-scroll rounded-xl border border-white/10 bg-black/30">
          <table className="w-full text-left text-xs sm:text-sm tabular-nums">
            <thead className="border-b border-white/10 text-white/60">
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Người chơi</th>
                <th className="px-3 py-2 text-right">Còn lại</th>
                <th className="px-3 py-2 text-right">Điểm ván</th>
                <th className="px-3 py-2 text-right">Tổng</th>
              </tr>
            </thead>
            <tbody>
              {result.standings.map((s, idx) => (
                <tr
                  key={s.playerId}
                  className={`border-b border-white/5 last:border-b-0 ${
                    s.playerId === result.winnerId ? 'bg-amber-400/15 text-amber-200 font-bold' : 'text-white/90'
                  }`}
                >
                  <td className="px-3 py-2">{idx + 1}</td>
                  <td className="px-3 py-2">
                    {s.name} {s.isEliminated ? '(KO)' : ''}
                  </td>
                  <td className="px-3 py-2 text-right">{s.cardsLeft} lá</td>
                  <td className="px-3 py-2 text-right">{s.handPoints}đ</td>
                  <td className="px-3 py-2 text-right font-bold">{s.totalScore}đ</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onBackToLobby}
            className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/20"
          >
            Về sảnh chờ
          </button>
          {isHost ? (
            <button
              type="button"
              onClick={onNextRound}
              data-start="true"
              className="rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-display font-bold text-slate-950 shadow-lg hover:bg-amber-300"
            >
              {isMatchOver ? 'Ván mới' : 'Ván tiếp theo'}
            </button>
          ) : (
            <div className="text-xs text-white/65">Đang chờ chủ phòng bắt đầu ván mới...</div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export const RulesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Hướng dẫn luật chơi UNO Arena Pro"
    >
      <motion.div
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="flex max-h-[86dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#071f1b] text-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-xl font-bold">Luật chơi &amp; Biến thể</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 hover:bg-white/15"
            aria-label="Đóng hướng dẫn"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="thin-scroll flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs sm:text-sm leading-relaxed text-white/85">
          <section>
            <h3 className="font-display text-base font-bold text-amber-300">5 Bộ bài chuẩn xác</h3>
            <ul className="mt-1.5 list-disc pl-5 space-y-1">
              <li><strong>Classic UNO (112 lá):</strong> Chuẩn Mattel 2018, có Wild Shuffle Hands &amp; Wild +4 Challenge.</li>
              <li><strong>Show &apos;Em No Mercy (168 lá):</strong> Stacking &gt;= giá trị, Draw +6/+10, Discard All, Skip Everyone, Color Roulette, luật 7–0 và Mercy Rule KO 25 lá.</li>
              <li><strong>UNO Flip! (112 lá đôi):</strong> Đánh lá FLIP lật toàn bàn Sáng ↔ Tối Neon (Draw +5, Skip Everyone, Wild Draw Color).</li>
              <li><strong>UNO All Wild! (112 lá):</strong> 100% lá Wild đánh tự do, có Skip Two, Targeted +2 (không mất lượt) &amp; Forced Swap.</li>
              <li><strong>Hỗn Loạn 99+:</strong> Khung No Mercy kèm bộ lá mở rộng cực cháy: <strong>WILD +99</strong>, <strong>NO U</strong>, Reverse+2/Skip, Drawn Together, Point Taken.</li>
            </ul>
          </section>
          <section>
            <h3 className="font-display text-base font-bold text-amber-300">Lá đặc biệt Chaos &amp; Party</h3>
            <ul className="mt-1.5 list-disc pl-5 space-y-1">
              <li><strong>WILD +99 (Mythic):</strong> Đè mọi stack. Nếu bật Mercy Rule, dính +99 không đỡ được sẽ KO bay màu ngay lập tức. Chỉ đỡ được bằng +99 khác, NO U hoặc Reverse Draw (nếu bật).</li>
              <li><strong>NO U (Phản đòn):</strong> Dội nguyên chồng đòn rút (+2/+4/+6/+10/+99) ngược về người vừa đánh và chọn màu mới.</li>
              <li><strong>Color Roulette / Dark Draw Color:</strong> Lật liên tục từ nọc tới khi trúng màu chỉ định (lá Wild KHÔNG tính là trúng màu!). Không thể stack.</li>
              <li><strong>Drawn Together:</strong> Nối tia sét giữa 2 người — một người rút bao nhiêu lá thì người kia cũng rút bấy nhiêu.</li>
              <li><strong>Point Taken:</strong> Đếm ngược 3-2-1, mọi người chỉ tay vào 1 đối thủ — bị N ngón chỉ rút N lá (tối đa 5) và gỡ liên kết Drawn Together.</li>
            </ul>
          </section>
          <section>
            <h3 className="font-display text-base font-bold text-amber-300">Chơi Online cùng bạn bè (MQTT)</h3>
            <p className="mt-1">
              Kết nối trực tiếp qua MQTT over WebSockets (TLS 443) xuyên Wi-Fi &amp; 4G/5G không cần server riêng. Host làm trọng tài và gửi state đã che bài riêng cho từng người chơi. Có thể mở phòng công khai trên sảnh <strong>Phòng đang mở</strong>, gửi link hoặc quét mã QR.
            </p>
          </section>
        </div>
      </motion.div>
    </div>
  );
};

export const LeaveConfirmModal: React.FC<{
  isHost: boolean;
  isOnline: boolean;
  inGame: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ isHost, isOnline, inGame, onCancel, onConfirm }) => {
  const description = isOnline
    ? isHost
      ? 'Bạn đang là chủ phòng. Nếu thoát ngay bây giờ, phòng sẽ đóng lại với tất cả người chơi khác.'
      : inGame
      ? 'Bạn sắp rời khỏi ván đấu đang diễn ra. Hệ thống sẽ thông báo cho cả phòng và để Bot AI đánh thay cho tới khi bạn quay lại.'
      : 'Bạn chắc chắn muốn rời khỏi phòng chờ này?'
    : 'Bạn muốn thoát ván chơi hiện tại và quay về sảnh chính?';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Xác nhận thoát phòng"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-sm rounded-2xl border border-rose-400/40 bg-[#14171a] p-5 text-center text-white shadow-2xl"
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/20 text-rose-300">
          <LogOut className="h-6 w-6" />
        </div>
        <h2 className="font-display text-xl font-bold">
          {isOnline ? (isHost ? 'Đóng & thoát phòng?' : 'Rời khỏi phòng?') : 'Thoát ván đấu?'}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-white/80">{description}</p>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-sm font-bold text-white hover:bg-white/20"
          >
            Ở lại
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-testid="confirm-leave-btn"
            className="rounded-xl bg-rose-500 px-3 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-rose-400"
          >
            {isOnline && isHost ? 'Đóng phòng' : 'Thoát ngay'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export const HostLeftModal: React.FC<{
  hostName: string;
  reason: 'manual' | 'disconnect';
  onBackToLobby: () => void;
}> = ({ hostName, reason, onBackToLobby }) => {
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chủ phòng đã thoát"
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-sm rounded-2xl border border-amber-300/50 bg-[#0d1f1b] p-6 text-center text-white shadow-2xl"
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-400/20 text-amber-300">
          <DoorOpen className="h-6 w-6" />
        </div>
        <h2 className="font-display text-xl font-bold text-white">
          Chủ phòng ({hostName}) đã thoát — phòng đã đóng!
        </h2>
        <p className="mt-2 text-xs text-white/75">
          {reason === 'disconnect'
            ? 'Kết nối tới chủ phòng bị gián đoạn đột ngột.'
            : 'Chủ phòng đã chủ động đóng phòng chơi.'}
        </p>
        <button
          type="button"
          onClick={onBackToLobby}
          className="mt-5 w-full rounded-xl bg-amber-400 px-5 py-2.5 font-display text-sm font-bold text-slate-950 shadow-lg hover:bg-amber-300"
        >
          Về sảnh chính
        </button>
      </motion.div>
    </div>
  );
};
