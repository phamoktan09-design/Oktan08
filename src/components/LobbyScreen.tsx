import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  BookOpen,
  Bot,
  Check,
  Copy,
  Download,
  FlaskConical,
  Minus,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Users,
  Volume2,
  Wifi,
} from 'lucide-react';
import { buildDeckForRules } from '../engine/decks';
import {
  DrawRule,
  MercyThreshold,
  PRESET_META,
  PresetId,
  RulesConfig,
  SanitizedPlayer,
  StackingRule,
  TargetScoreRule,
  TurnTimerRule,
  UnoRule,
} from '../engine/types';
import {
  clearCustomTurnConfig,
  ConnectionRoute,
  ConnectionStatus,
  loadCustomTurnConfig,
  saveCustomTurnConfig,
} from '../net/peerManager';
import { PlayerAvatar } from './Avatars';
import { CharacterFigureSVG } from './SeatedCharacter';
import { UnoCard } from './UnoCard';

const PRESET_ORDER: PresetId[] = ['classic', 'no_mercy', 'flip', 'all_wild', 'chaos_99'];

interface LobbyScreenProps {
  playerName: string;
  avatarId: number;
  rules: RulesConfig;
  roomCode: string;
  joinCodeInput: string;
  isHost: boolean;
  inRoom: boolean;
  players: SanitizedPlayer[];
  connectionStatus: ConnectionStatus;
  connectionDetail: string;
  connectionRoute: ConnectionRoute;
  pingMs: number | null;
  onNameChange: (name: string) => void;
  onAvatarChange: (id: number) => void;
  onSelectPreset: (preset: PresetId) => void;
  onUpdateRules: (updater: (prev: RulesConfig) => RulesConfig) => void;
  onJoinCodeChange: (code: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onLeaveRoom: () => void;
  onQuickPlayBots: () => void;
  onStartRoomGame: () => void;
  onAddBot: () => void;
  onRemovePlayer: (playerId: string) => void;
  onOpenRules: () => void;
  onOpenTests: () => void;
  onOpenExportZip: () => void;
  onTestAudio: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  playerName,
  avatarId,
  rules,
  roomCode,
  joinCodeInput,
  isHost,
  inRoom,
  players,
  connectionStatus,
  connectionDetail,
  connectionRoute,
  pingMs,
  onNameChange,
  onAvatarChange,
  onSelectPreset,
  onUpdateRules,
  onJoinCodeChange,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onQuickPlayBots,
  onStartRoomGame,
  onAddBot,
  onRemovePlayer,
  onOpenRules,
  onOpenTests,
  onOpenExportZip,
  onTestAudio,
}) => {
  const [showAdvancedRules, setShowAdvancedRules] = useState(false);
  const [showTurnSettings, setShowTurnSettings] = useState(false);
  const [turnUrl, setTurnUrl] = useState(() => loadCustomTurnConfig().url);
  const [turnUser, setTurnUser] = useState(() => loadCustomTurnConfig().username);
  const [turnCred, setTurnCred] = useState(() => loadCustomTurnConfig().credential);
  const [turnSavedNote, setTurnSavedNote] = useState<string>('');
  const [copiedType, setCopiedType] = useState<'none' | 'code' | 'link'>('none');

  const hasSavedCustomTurn = Boolean(turnUrl.trim() && loadCustomTurnConfig().url === turnUrl.trim());

  const handleSaveTurn = () => {
    saveCustomTurnConfig({ url: turnUrl, username: turnUser, credential: turnCred });
    setTurnSavedNote(turnUrl.trim() ? 'Đã lưu TURN riêng trên trình duyệt.' : 'Đang dùng danh sách STUN/TURN mặc định.');
    window.setTimeout(() => setTurnSavedNote(''), 2500);
  };

  const handleResetTurn = () => {
    clearCustomTurnConfig();
    setTurnUrl('');
    setTurnUser('');
    setTurnCred('');
    setTurnSavedNote('Đã xóa TURN riêng — dùng danh sách mặc định.');
    window.setTimeout(() => setTurnSavedNote(''), 2500);
  };

  const deckCount = buildDeckForRules(rules).length;
  const inviteLink =
    roomCode && typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${roomCode}`
      : '';

  const copyText = (text: string, kind: 'code' | 'link') => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedType(kind);
    window.setTimeout(() => setCopiedType('none'), 1600);
  };

  return (
    <div className="arena-felt-light relative flex h-dvh w-full flex-col overflow-y-auto thin-scroll text-white">
      {/* Subtle top utility bar */}
      <header className="relative z-10 flex w-full items-center justify-between px-4 py-3 sm:px-8">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E53935] to-[#FFD000] font-display text-sm font-bold text-slate-950 shadow-lg">
            99
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            UNO Arena Pro
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTestAudio}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 whitespace-nowrap"
            aria-label="Thử âm thanh"
            title="Bấm để mở khóa & kiểm tra loa"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Thử âm thanh</span>
          </button>
          <button
            type="button"
            onClick={onOpenExportZip}
            className="flex items-center gap-1.5 rounded-lg border border-amber-300/50 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400/25 whitespace-nowrap"
            aria-label="Tải mã nguồn dự án .ZIP"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Tải .ZIP</span>
          </button>
          <button
            type="button"
            onClick={onOpenRules}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/35 px-3 py-1.5 text-xs font-semibold text-white/90 hover:bg-black/55 whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Luật chơi</span>
          </button>
          <button
            type="button"
            onClick={onOpenTests}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/35 px-3 py-1.5 text-xs font-semibold text-white/90 hover:bg-black/55 whitespace-nowrap"
            aria-label="Mở hệ thống tự kiểm thử"
          >
            <FlaskConical className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">Kiểm thử (17)</span>
          </button>
        </div>
      </header>

      {/* Main Split Lobby */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pb-8 pt-1 lg:grid lg:grid-cols-12 lg:items-start lg:gap-8 sm:px-8">
        {/* LEFT COLUMN: Centerpiece Showcase + Profile + Quick Start + P2P */}
        <section className="flex flex-col gap-4 lg:col-span-5">
          {/* Fanned Card Hero Showcase */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/12 bg-black/30 p-4 sm:p-5">
            <div className="min-w-0">
              <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-white [text-wrap:balance]">
                Bàn đấu UNO <span className="text-amber-300">đa biến thể</span>
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-white/75 leading-relaxed">
                5 chế độ chuẩn luật, lá Mythic +99, phản đòn NO U và chơi cùng bạn bè qua mã QR P2P không cần server.
              </p>
            </div>
            <div className="hidden sm:flex relative h-28 w-28 shrink-0 items-center justify-center">
              <motion.div
                initial={{ rotate: -22, x: -16 }}
                animate={{ rotate: -18, x: -14 }}
                className="absolute"
              >
                <UnoCard face={{ color: 'wild', kind: 'wild_no_u' }} size="sm" />
              </motion.div>
              <motion.div
                initial={{ rotate: 16, x: 14, y: 6 }}
                animate={{ rotate: 18, x: 14, y: 4 }}
                className="absolute"
              >
                <UnoCard face={{ color: 'wild', kind: 'wild_99', isMythic: true }} size="sm" />
              </motion.div>
            </div>
          </div>

          {/* Player Profile + Primary Quick Play CTA */}
          <div className="rounded-2xl border border-white/12 bg-black/35 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onAvatarChange((avatarId + 1) % 10)}
                className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-amber-300/70 bg-black/45 transition-transform hover:scale-105 active:scale-95"
                title="Bấm để đổi nhân vật (10 kiểu)"
                aria-label="Đổi nhân vật"
              >
                <CharacterFigureSVG avatarId={avatarId} expression="confident" size={50} />
              </button>
              <div className="flex-1 min-w-0">
                <label htmlFor="player-name-input" className="block text-[11px] font-medium text-white/65 mb-1">
                  Tên hiển thị của bạn
                </label>
                <input
                  id="player-name-input"
                  type="text"
                  maxLength={18}
                  value={playerName}
                  onChange={(e) => onNameChange(e.target.value)}
                  placeholder="Nhập tên..."
                  className="w-full rounded-lg border border-white/15 bg-black/45 px-3 py-1.5 text-sm font-semibold text-white placeholder-white/40 focus:border-amber-300 focus:outline-none"
                />
              </div>
            </div>

            {!inRoom ? (
              <button
                type="button"
                data-start="true"
                onClick={onQuickPlayBots}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 font-display text-lg font-bold text-slate-950 shadow-[0_8px_24px_rgba(251,192,45,0.4)] transition-all hover:bg-amber-300 active:scale-[0.98]"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Chơi ngay với Bot (4 người)</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                {isHost && (
                  <button
                    type="button"
                    data-start="true"
                    onClick={onStartRoomGame}
                    disabled={players.length < 2}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 font-display text-base font-bold text-slate-950 shadow-lg hover:bg-amber-300 disabled:opacity-50"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Bắt đầu ({players.length} người)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 whitespace-nowrap"
                >
                  Rời phòng
                </button>
              </div>
            )}
          </div>

          {/* P2P LAN / Online Multiplayer Panel */}
          <div className="rounded-2xl border border-white/12 bg-black/35 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-base font-bold text-white">
                <Wifi className="h-4 w-4 text-emerald-400" />
                <span>Chơi cùng bạn bè (P2P LAN / Online)</span>
              </div>
              {connectionStatus === 'connected' && (
                <span
                  data-testid="lobby-net-badge"
                  className="text-[11px] font-semibold text-emerald-300 tabular-nums whitespace-nowrap"
                >
                  {connectionRoute === 'relay'
                    ? pingMs !== null
                      ? `TURN 4G · ${pingMs} ms`
                      : 'TURN 4G'
                    : connectionRoute === 'p2p'
                    ? pingMs !== null
                      ? `P2P · ${pingMs} ms`
                      : 'P2P'
                    : pingMs !== null
                    ? `${pingMs} ms`
                    : 'Online'}
                </span>
              )}
              {connectionStatus === 'connecting' && (
                <span className="text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                  {connectionDetail || 'Đang kết nối...'}
                </span>
              )}
            </div>

            {!inRoom ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onCreateRoom}
                    disabled={connectionStatus === 'connecting'}
                    className="flex items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-600/30 px-4 py-2.5 text-sm font-bold text-emerald-100 hover:bg-emerald-600/45 disabled:opacity-50"
                  >
                    <QrCode className="h-4 w-4" />
                    <span>{connectionStatus === 'connecting' ? 'Đang mở...' : 'Tạo phòng P2P'}</span>
                  </button>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onJoinRoom();
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      maxLength={4}
                      value={joinCodeInput}
                      onChange={(e) => onJoinCodeChange(e.target.value.toUpperCase())}
                      placeholder="MÃ 4 KÝ TỰ"
                      aria-label="Nhập mã phòng"
                      className="w-full min-w-0 rounded-xl border border-white/15 bg-black/45 px-3 py-2.5 text-center font-display text-sm font-bold tracking-widest text-white placeholder-white/40 uppercase focus:border-amber-300 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={joinCodeInput.trim().length < 4 || connectionStatus === 'connecting'}
                      className="shrink-0 rounded-xl bg-white/90 px-3.5 py-2.5 text-xs font-bold text-slate-950 hover:bg-white disabled:opacity-40 whitespace-nowrap"
                    >
                      Vào
                    </button>
                  </form>
                </div>

                {connectionStatus === 'error' && (
                  <div className="rounded-xl border border-rose-400/40 bg-rose-950/50 p-3 text-xs text-rose-100 space-y-2">
                    <p>{connectionDetail}</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onCreateRoom}
                        className="flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold hover:bg-white/25"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Thử lại</span>
                      </button>
                      <button
                        type="button"
                        onClick={onQuickPlayBots}
                        className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300"
                      >
                        Chơi Offline với Bot AI
                      </button>
                    </div>
                  </div>
                )}

                {connectionStatus === 'connecting' && connectionDetail && (
                  <div className="rounded-lg border border-amber-300/30 bg-amber-950/35 px-3 py-1.5 text-[11px] font-medium text-amber-200">
                    {connectionDetail}
                  </div>
                )}

                <p className="text-[11px] text-white/50">
                  Gửi link/QR cho bạn bè sau khi Publish app (khi đang ở preview nội bộ chỉ dùng test 2 tab).
                </p>

                {/* Collapsible 4G TURN override settings (stored locally in localStorage only) */}
                <div className="border-t border-white/10 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowTurnSettings((v) => !v)}
                    aria-expanded={showTurnSettings}
                    className="flex w-full items-center justify-between text-left text-[11px] font-semibold text-white/75 hover:text-amber-200"
                  >
                    <span>
                      Cài đặt mạng 4G (TURN tùy chọn)
                      {hasSavedCustomTurn ? ' · Đang dùng riêng' : ''}
                    </span>
                    <span className="text-amber-300">{showTurnSettings ? 'Thu gọn' : 'Mở'}</span>
                  </button>

                  {showTurnSettings && (
                    <div className="mt-2 space-y-2 rounded-xl border border-white/10 bg-black/40 p-2.5 text-[11px]">
                      <p className="text-white/55 leading-snug">
                        Để trống sẽ tự dùng danh sách STUN/TURN mặc định. Chỉ lưu trên trình duyệt này (localStorage).
                      </p>
                      <input
                        type="text"
                        value={turnUrl}
                        onChange={(e) => setTurnUrl(e.target.value)}
                        placeholder="URL TURN (vd: turn:server:443?transport=tcp)"
                        aria-label="URL TURN"
                        className="w-full rounded-lg border border-white/15 bg-black/55 px-2.5 py-1.5 text-white placeholder-white/35 focus:border-amber-300 focus:outline-none"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={turnUser}
                          onChange={(e) => setTurnUser(e.target.value)}
                          placeholder="username"
                          aria-label="TURN username"
                          className="w-full rounded-lg border border-white/15 bg-black/55 px-2.5 py-1.5 text-white placeholder-white/35 focus:border-amber-300 focus:outline-none"
                        />
                        <input
                          type="password"
                          value={turnCred}
                          onChange={(e) => setTurnCred(e.target.value)}
                          placeholder="credential"
                          aria-label="TURN credential"
                          className="w-full rounded-lg border border-white/15 bg-black/55 px-2.5 py-1.5 text-white placeholder-white/35 focus:border-amber-300 focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleSaveTurn}
                          className="rounded-lg bg-emerald-500/85 px-2.5 py-1 font-bold text-slate-950 hover:bg-emerald-400"
                        >
                          Lưu
                        </button>
                        <button
                          type="button"
                          onClick={handleResetTurn}
                          className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 font-semibold text-white/85 hover:bg-white/20"
                        >
                          Xóa / Mặc định
                        </button>
                        {turnSavedNote && <span className="text-emerald-300">{turnSavedNote}</span>}
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-3">
                {/* Room Code + QR */}
                <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/40 p-3">
                  {inviteLink && (
                    <div className="shrink-0 rounded-lg bg-white p-1.5 shadow">
                      <QRCodeSVG value={inviteLink} size={84} />
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="text-[11px] text-white/65">Mã phòng mời bạn bè:</div>
                    <div className="font-display text-3xl font-bold tracking-[0.2em] text-amber-300">
                      {roomCode}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyText(roomCode, 'code')}
                        className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20"
                      >
                        {copiedType === 'code' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedType === 'code' ? 'Đã copy mã' : 'Copy mã'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(inviteLink, 'link')}
                        className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20"
                      >
                        {copiedType === 'link' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedType === 'link' ? 'Đã copy link' : 'Copy link'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Players in room */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-white/80">
                      <Users className="h-3.5 w-3.5" />
                      Người chơi trong phòng ({players.length}/10)
                    </span>
                    {isHost && players.length < 10 && (
                      <button
                        type="button"
                        onClick={onAddBot}
                        className="flex items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/15 px-2 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400/25"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Thêm Bot AI</span>
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto thin-scroll">
                    {players.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PlayerAvatar avatarId={p.avatarId} name={p.name} size={24} isBot={p.isBot} />
                          <span className="truncate font-semibold">{p.name}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {p.isBot && <Bot className="h-3 w-3 text-cyan-300" />}
                          {p.isHost && <span className="text-[10px] font-bold text-amber-300">Host</span>}
                          {isHost && !p.isHost && (
                            <button
                              type="button"
                              onClick={() => onRemovePlayer(p.id)}
                              className="text-white/40 hover:text-rose-400"
                              aria-label={`Xóa ${p.name}`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: 5 Preset Modes + House Rules & Expansion Cards */}
        <section className="flex flex-col gap-4 lg:col-span-7">
          <div className="rounded-2xl border border-white/12 bg-black/35 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-white">Chọn chế độ chơi (5 biến thể)</h2>
              <span className="text-xs font-semibold text-amber-300 tabular-nums">
                Tổng bộ bài hiện tại: {deckCount} lá
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PRESET_ORDER.map((pid) => {
                const meta = PRESET_META[pid];
                const active = rules.preset === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    disabled={inRoom && !isHost}
                    onClick={() => onSelectPreset(pid)}
                    className={`group flex flex-col items-start rounded-xl border p-3.5 text-left transition-all disabled:opacity-65 ${
                      active
                        ? 'border-amber-300 bg-white/12 shadow-[0_0_20px_rgba(255,213,79,0.25)]'
                        : 'border-white/10 bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.08]'
                    } ${pid === 'chaos_99' ? 'sm:col-span-2' : ''}`}
                  >
                    <div className="flex w-full items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: meta.accent }}
                      />
                      <span className="font-display text-base font-bold text-white leading-tight">{meta.name}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] font-medium text-amber-200/80 whitespace-nowrap">
                      {meta.badge} · {meta.cardCountLabel}
                    </div>
                    <p className="mt-1 text-xs text-white/70 leading-relaxed">{meta.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* House Rules & Expansion Cards */}
          <div className="rounded-2xl border border-white/12 bg-black/35 p-4 sm:p-5 space-y-3">
            <button
              type="button"
              onClick={() => setShowAdvancedRules((s) => !s)}
              className="flex w-full items-center justify-between text-left"
              aria-expanded={showAdvancedRules}
            >
              <span className="flex items-center gap-2 font-display text-base font-bold text-white">
                <SlidersHorizontal className="h-4 w-4 text-amber-300" />
                Tùy chỉnh luật con &amp; gói lá mở rộng
              </span>
              <span className="text-xs font-semibold text-amber-300">
                {showAdvancedRules ? 'Thu gọn' : 'Mở rộng'}
              </span>
            </button>

            {showAdvancedRules && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
                {/* Starting Cards Count (4..15) */}
                <div className="sm:col-span-2 flex flex-col gap-2 rounded-xl border border-amber-300/25 bg-white/[0.04] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="starting-cards-slider" className="font-semibold text-white">
                      Số lá chia đầu ván
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={(inRoom && !isHost) || rules.startingCards <= 4}
                        onClick={() =>
                          onUpdateRules((p) => ({
                            ...p,
                            startingCards: Math.max(4, (p.startingCards || 7) - 1),
                          }))
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/20 bg-black/45 text-white hover:bg-white/15 disabled:opacity-35"
                        aria-label="Giảm số lá chia đầu ván"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span
                        data-testid="starting-cards-value"
                        className="min-w-[52px] text-center font-display text-sm font-bold text-amber-300 tabular-nums"
                      >
                        {rules.startingCards} lá
                      </span>
                      <button
                        type="button"
                        disabled={(inRoom && !isHost) || rules.startingCards >= 15}
                        onClick={() =>
                          onUpdateRules((p) => ({
                            ...p,
                            startingCards: Math.min(15, (p.startingCards || 7) + 1),
                          }))
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/20 bg-black/45 text-white hover:bg-white/15 disabled:opacity-35"
                        aria-label="Tăng số lá chia đầu ván"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-white/55 tabular-nums">4</span>
                    <input
                      id="starting-cards-slider"
                      type="range"
                      min={4}
                      max={15}
                      step={1}
                      disabled={inRoom && !isHost}
                      value={rules.startingCards}
                      onChange={(e) =>
                        onUpdateRules((p) => ({
                          ...p,
                          startingCards: Math.max(4, Math.min(15, Number(e.target.value))),
                        }))
                      }
                      className="flex-1 accent-amber-400 cursor-pointer"
                    />
                    <span className="text-[11px] text-white/55 tabular-nums">15</span>
                  </div>
                </div>

                {/* Stacking */}
                <label className="flex flex-col gap-1">
                  <span className="text-white/70 font-medium">Cộng dồn (Stacking)</span>
                  <select
                    disabled={inRoom && !isHost}
                    value={rules.stacking}
                    onChange={(e) => {
                      const val = e.target.value as StackingRule;
                      onUpdateRules((prev) => ({
                        ...prev,
                        stacking: val,
                        wildDraw4Challenge:
                          val === 'off' || prev.multiPlayDrawStack ? prev.wildDraw4Challenge : false,
                      }));
                    }}
                    className="rounded-lg border border-white/15 bg-[#06221d] px-2.5 py-2 text-white"
                  >
                    <option value="off">Tắt</option>
                    <option value="same_type">Cùng loại (+2 với +2, +4 với +4)</option>
                    <option value="no_mercy">No Mercy (bằng hoặc lớn hơn)</option>
                  </select>
                </label>

                {/* Draw Rule */}
                <div className="flex flex-col gap-1.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-white/70 font-medium">Kiểu rút bài</span>
                    <select
                      disabled={inRoom && !isHost}
                      value={rules.drawRule}
                      onChange={(e) => onUpdateRules((prev) => ({ ...prev, drawRule: e.target.value as DrawRule }))}
                      className="rounded-lg border border-white/15 bg-[#06221d] px-2.5 py-2 text-white"
                    >
                      <option value="draw_one">Rút 1 lá rồi qua lượt</option>
                      <option value="draw_until_playable">Rút tới khi có lá đánh được</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border border-cyan-400/25 bg-cyan-950/20 px-2.5 py-1.5 cursor-pointer hover:bg-cyan-950/35">
                    <input
                      type="checkbox"
                      disabled={inRoom && !isHost}
                      checked={rules.infiniteDrawPile}
                      onChange={(e) =>
                        onUpdateRules((prev) => ({ ...prev, infiniteDrawPile: e.target.checked }))
                      }
                    />
                    <span className="font-semibold text-cyan-200">
                      Vô hạn lá ∞ (không bao giờ cạn nọc)
                    </span>
                  </label>
                </div>

                {/* Mercy Rule */}
                <label className="flex flex-col gap-1">
                  <span className="text-white/70 font-medium">Mercy Rule (Loại KO)</span>
                  <select
                    disabled={inRoom && !isHost}
                    value={rules.mercyThreshold}
                    onChange={(e) =>
                      onUpdateRules((prev) => ({ ...prev, mercyThreshold: Number(e.target.value) as MercyThreshold }))
                    }
                    className="rounded-lg border border-white/15 bg-[#06221d] px-2.5 py-2 text-white"
                  >
                    <option value={0}>Tắt</option>
                    <option value={25}>25 lá (Chuẩn No Mercy)</option>
                    <option value={40}>40 lá</option>
                  </select>
                </label>

                {/* UNO Call */}
                <label className="flex flex-col gap-1">
                  <span className="text-white/70 font-medium">Hô UNO!</span>
                  <select
                    disabled={inRoom && !isHost}
                    value={rules.unoRule}
                    onChange={(e) => onUpdateRules((prev) => ({ ...prev, unoRule: e.target.value as UnoRule }))}
                    className="rounded-lg border border-white/15 bg-[#06221d] px-2.5 py-2 text-white"
                  >
                    <option value="manual">Bật phạt +2 nếu quên</option>
                    <option value="auto">Tự động hô UNO</option>
                  </select>
                </label>

                {/* Turn Timer */}
                <label className="flex flex-col gap-1">
                  <span className="text-white/70 font-medium">Thời gian mỗi lượt</span>
                  <select
                    disabled={inRoom && !isHost}
                    value={rules.turnTimerSec}
                    onChange={(e) =>
                      onUpdateRules((prev) => ({ ...prev, turnTimerSec: Number(e.target.value) as TurnTimerRule }))
                    }
                    className="rounded-lg border border-white/15 bg-[#06221d] px-2.5 py-2 text-white"
                  >
                    <option value={0}>Không giới hạn</option>
                    <option value={15}>15 giây</option>
                    <option value={25}>25 giây</option>
                    <option value={45}>45 giây</option>
                  </select>
                </label>

                {/* Target Score */}
                <label className="flex flex-col gap-1">
                  <span className="text-white/70 font-medium">Điều kiện thắng</span>
                  <select
                    disabled={inRoom && !isHost}
                    value={rules.targetScore}
                    onChange={(e) =>
                      onUpdateRules((prev) => ({ ...prev, targetScore: Number(e.target.value) as TargetScoreRule }))
                    }
                    className="rounded-lg border border-white/15 bg-[#06221d] px-2.5 py-2 text-white"
                  >
                    <option value={0}>1 ván thắng luôn</option>
                    <option value={500}>Tích điểm 500</option>
                    <option value={1000}>Tích điểm 1000</option>
                  </select>
                </label>

                {/* Boolean house toggles */}
                <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={inRoom && !isHost}
                      checked={rules.sevenZero}
                      onChange={(e) => onUpdateRules((p) => ({ ...p, sevenZero: e.target.checked }))}
                    />
                    <span>Luật 7–0</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={inRoom && !isHost}
                      checked={rules.jumpIn}
                      onChange={(e) => onUpdateRules((p) => ({ ...p, jumpIn: e.target.checked }))}
                    />
                    <span>Jump-In</span>
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={inRoom && !isHost}
                      checked={rules.forcePlay}
                      onChange={(e) => onUpdateRules((p) => ({ ...p, forcePlay: e.target.checked }))}
                    />
                    <span>Force Play</span>
                  </label>
                  <label
                    className={`flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 ${
                      rules.stacking !== 'off' && !rules.multiPlayDrawStack
                        ? 'opacity-45 cursor-not-allowed'
                        : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={(inRoom && !isHost) || (rules.stacking !== 'off' && !rules.multiPlayDrawStack)}
                      checked={(rules.stacking === 'off' || rules.multiPlayDrawStack) && rules.wildDraw4Challenge}
                      onChange={(e) => onUpdateRules((p) => ({ ...p, wildDraw4Challenge: e.target.checked }))}
                    />
                    <span>
                      Challenge +4/+99
                      {rules.stacking !== 'off' && !rules.multiPlayDrawStack ? ' (tắt khi Cộng dồn)' : ''}
                    </span>
                  </label>
                </div>

                {/* Multi-play combo options */}
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-start gap-2.5 rounded-xl border border-cyan-400/30 bg-cyan-950/25 px-3 py-2.5 cursor-pointer hover:bg-cyan-950/40">
                    <input
                      type="checkbox"
                      className="mt-0.5 shrink-0"
                      disabled={inRoom && !isHost}
                      checked={rules.multiPlaySameNumber}
                      onChange={(e) =>
                        onUpdateRules((p) => ({ ...p, multiPlaySameNumber: e.target.checked }))
                      }
                    />
                    <span className="min-w-0">
                      <span className="block font-bold text-cyan-200">Đánh nhiều lá cùng số</span>
                      <span className="block text-[11px] text-white/65 leading-snug">
                        Cùng màu hoặc khác màu đều được, không giới hạn số lượng lá.
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-950/25 px-3 py-2.5 cursor-pointer hover:bg-amber-950/40">
                    <input
                      type="checkbox"
                      className="mt-0.5 shrink-0"
                      disabled={inRoom && !isHost}
                      checked={rules.multiPlayDrawStack}
                      onChange={(e) =>
                        onUpdateRules((p) => ({ ...p, multiPlayDrawStack: e.target.checked }))
                      }
                    />
                    <span className="min-w-0">
                      <span className="block font-bold text-amber-200">Đánh cộng dồn nhiều lá + cùng lúc</span>
                      <span className="block text-[11px] text-white/65 leading-snug">
                        Gom đánh hết các lá + trên tay; có +4/+99 vẫn chọn màu &amp; vẫn bị thách đấu.
                        {rules.multiPlayDrawStack && rules.stacking === 'off' && (
                          <span className="block text-amber-300/90 mt-0.5">
                            (Tự cho phép chồng lá + lên stack hiện tại)
                          </span>
                        )}
                      </span>
                    </span>
                  </label>
                </div>

                {/* Expansion cards section */}
                <div className="sm:col-span-2 pt-2 border-t border-white/10 space-y-2">
                  <div className="font-semibold text-amber-300">Gói lá mở rộng (Toggle từng lá)</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <label className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-red-950/35 px-2.5 py-1.5">
                      <span className="font-bold text-amber-300">WILD +99</span>
                      <select
                        disabled={inRoom && !isHost}
                        value={rules.expansions.wild99Count}
                        onChange={(e) =>
                          onUpdateRules((p) => ({
                            ...p,
                            expansions: { ...p.expansions, wild99Count: Number(e.target.value) as 0 | 1 | 2 },
                          }))
                        }
                        className="rounded bg-black/60 px-1.5 py-0.5 text-white text-xs"
                      >
                        <option value={0}>Tắt</option>
                        <option value={1}>1 lá</option>
                        <option value={2}>2 lá</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={inRoom && !isHost}
                        checked={rules.expansions.wildNoU}
                        onChange={(e) =>
                          onUpdateRules((p) => ({ ...p, expansions: { ...p.expansions, wildNoU: e.target.checked } }))
                        }
                      />
                      <span>Wild NO U</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={inRoom && !isHost}
                        checked={rules.expansions.reverseActionExpansions}
                        onChange={(e) =>
                          onUpdateRules((p) => ({
                            ...p,
                            expansions: { ...p.expansions, reverseActionExpansions: e.target.checked },
                          }))
                        }
                      />
                      <span>Rev +2 / Skip</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={inRoom && !isHost}
                        checked={rules.expansions.colorRoulette}
                        onChange={(e) =>
                          onUpdateRules((p) => ({
                            ...p,
                            expansions: { ...p.expansions, colorRoulette: e.target.checked },
                          }))
                        }
                      />
                      <span>Color Roulette</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={inRoom && !isHost}
                        checked={rules.expansions.drawnTogether}
                        onChange={(e) =>
                          onUpdateRules((p) => ({
                            ...p,
                            expansions: { ...p.expansions, drawnTogether: e.target.checked },
                          }))
                        }
                      />
                      <span>Drawn Together</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={inRoom && !isHost}
                        checked={rules.expansions.pointTaken}
                        onChange={(e) =>
                          onUpdateRules((p) => ({
                            ...p,
                            expansions: { ...p.expansions, pointTaken: e.target.checked },
                          }))
                        }
                      />
                      <span>Point Taken</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={inRoom && !isHost}
                        checked={rules.expansions.wildShuffle}
                        onChange={(e) =>
                          onUpdateRules((p) => ({
                            ...p,
                            expansions: { ...p.expansions, wildShuffle: e.target.checked },
                          }))
                        }
                      />
                      <span>Wild Chia Đều</span>
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
