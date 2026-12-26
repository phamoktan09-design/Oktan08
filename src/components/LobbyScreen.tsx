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
  Globe,
  LogOut,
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
  buildInviteLink,
  ConnectionStatus,
  DirectoryRoomEntry,
} from '../net/mqttManager';
import { PlayerAvatar } from './Avatars';
import { CharacterFigureSVG } from './SeatedCharacter';
import { UnoCard } from './UnoCard';

const PRESET_ORDER: PresetId[] = ['classic', 'no_mercy', 'flip', 'all_wild', 'chaos_99'];

export interface RoomNoticeItem {
  id: number;
  text: string;
  tone?: 'info' | 'warn' | 'danger' | 'success';
}

interface LobbyScreenProps {
  playerName: string;
  avatarId: number;
  rules: RulesConfig;
  roomCode: string;
  roomName: string;
  isPublic: boolean;
  brokerIdx: number;
  brokerName: string;
  joinCodeInput: string;
  isHost: boolean;
  inRoom: boolean;
  players: SanitizedPlayer[];
  openRooms: DirectoryRoomEntry[];
  roomNotices: RoomNoticeItem[];
  connectionStatus: ConnectionStatus;
  connectionDetail: string;
  pingMs: number | null;
  onNameChange: (name: string) => void;
  onAvatarChange: (id: number) => void;
  onRoomNameChange: (name: string) => void;
  onIsPublicChange: (val: boolean) => void;
  onSelectPreset: (preset: PresetId) => void;
  onUpdateRules: (updater: (prev: RulesConfig) => RulesConfig) => void;
  onJoinCodeChange: (code: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onJoinDirectoryRoom: (code: string, brokerIdx: number) => void;
  onRefreshDirectory: () => void;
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
  roomName,
  isPublic,
  brokerIdx,
  brokerName,
  joinCodeInput,
  isHost,
  inRoom,
  players,
  openRooms,
  roomNotices,
  connectionStatus,
  connectionDetail,
  pingMs,
  onNameChange,
  onAvatarChange,
  onRoomNameChange,
  onIsPublicChange,
  onSelectPreset,
  onUpdateRules,
  onJoinCodeChange,
  onCreateRoom,
  onJoinRoom,
  onJoinDirectoryRoom,
  onRefreshDirectory,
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
  const [copiedType, setCopiedType] = useState<'none' | 'code' | 'link'>('none');
  const [refreshSpin, setRefreshSpin] = useState(false);

  const deckCount = buildDeckForRules(rules).length;
  const inviteLink = roomCode ? buildInviteLink(roomCode, brokerIdx) : '';

  const handleRefreshClick = () => {
    setRefreshSpin(true);
    onRefreshDirectory();
    window.setTimeout(() => setRefreshSpin(false), 650);
  };

  const copyText = (text: string, kind: 'code' | 'link') => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedType(kind);
    window.setTimeout(() => setCopiedType('none'), 1600);
  };

  return (
    <div className="arena-felt-light relative flex h-dvh w-full flex-col overflow-y-auto thin-scroll text-white">
      {/* Subtle top utility bar */}
      <header className="relative z-10 flex w-full items-center justify-between gap-2 px-3 py-3 sm:px-8">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E53935] to-[#FFD000] font-display text-sm font-bold text-slate-950 shadow-lg">
            99
          </div>
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white truncate">
            UNO Arena Pro
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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
        {/* LEFT COLUMN: Centerpiece Showcase + Profile + Quick Start + Online */}
        <section className="flex flex-col gap-4 lg:col-span-5">
          {/* Fanned Card Hero Showcase */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/12 bg-black/30 p-4 sm:p-5">
            <div className="min-w-0">
              <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-white [text-wrap:balance]">
                Bàn đấu UNO <span className="text-amber-300">đa biến thể</span>
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-white/75 leading-relaxed">
                5 chế độ chuẩn luật, lá Mythic +99, phản đòn NO U và chơi Online cùng bạn bè qua sảnh phòng mở &amp; mã QR.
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
                  data-testid="lobby-leave-btn"
                  className="flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-bold text-rose-100 hover:bg-rose-500/25 whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Rời phòng</span>
                </button>
              </div>
            )}
          </div>

          {/* Online Multiplayer Panel (MQTT over WebSockets) */}
          <div className="rounded-2xl border border-white/12 bg-black/35 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-base font-bold text-white min-w-0">
                <Wifi className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="truncate">Chơi cùng bạn bè (Online)</span>
              </div>
              {connectionStatus === 'connected' && (
                <span
                  data-testid="lobby-net-badge"
                  className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300 tabular-nums whitespace-nowrap shrink-0"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span>
                    {pingMs !== null ? `Online · ${pingMs} ms` : `Online · ${brokerName || 'MQTT'}`}
                  </span>
                </span>
              )}
              {(connectionStatus === 'connecting' || connectionStatus === 'reconnecting') && (
                <span
                  data-testid="lobby-net-badge"
                  className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 whitespace-nowrap shrink-0"
                >
                  <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />
                  <span>
                    {connectionStatus === 'reconnecting' ? 'Đang kết nối lại...' : 'Đang kết nối...'}
                  </span>
                </span>
              )}
            </div>

            {!inRoom ? (
              <>
                {/* Room Name + Public Directory Toggle */}
                <div className="space-y-2 rounded-xl border border-white/10 bg-black/25 p-3">
                  <div className="flex items-center gap-2">
                    <label htmlFor="room-name-input" className="text-[11px] font-medium text-white/65 whitespace-nowrap">
                      Tên phòng
                    </label>
                    <input
                      id="room-name-input"
                      type="text"
                      maxLength={28}
                      value={roomName}
                      onChange={(e) => onRoomNameChange(e.target.value)}
                      placeholder={`Phòng của ${playerName.trim() || 'Bạn'}`}
                      className="w-full min-w-0 rounded-lg border border-white/15 bg-black/45 px-2.5 py-1.5 text-xs font-semibold text-white placeholder-white/35 focus:border-amber-300 focus:outline-none"
                    />
                  </div>
                  <label className="flex items-center justify-between gap-2 text-[11px] cursor-pointer select-none">
                    <span className="flex items-center gap-1.5 font-medium text-white/80">
                      <Globe className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                      <span>Hiện công khai trên sảnh</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={isPublic}
                      onChange={(e) => onIsPublicChange(e.target.checked)}
                      className="h-4 w-4 accent-emerald-400 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onCreateRoom}
                    disabled={connectionStatus === 'connecting'}
                    data-testid="create-online-room-btn"
                    className="flex items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-600/30 px-4 py-2.5 text-sm font-bold text-emerald-100 hover:bg-emerald-600/45 disabled:opacity-50"
                  >
                    <QrCode className="h-4 w-4" />
                    <span>{connectionStatus === 'connecting' ? 'Đang mở...' : 'Tạo phòng Online'}</span>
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
                    <div className="flex flex-wrap items-center gap-2">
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

                {/* Open Rooms Directory */}
                <div
                  className="mt-1 rounded-xl border border-white/12 bg-white/[0.04] backdrop-blur-md p-3 space-y-2.5"
                  data-testid="open-rooms-panel"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-display text-sm font-bold text-white truncate">Phòng đang mở</span>
                      <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 tabular-nums">
                        {openRooms.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRefreshClick}
                      className="flex items-center gap-1 rounded-lg border border-white/15 bg-black/35 px-2 py-1 text-[11px] font-semibold text-white/85 hover:bg-white/10 whitespace-nowrap"
                      aria-label="Làm mới danh sách phòng"
                    >
                      <RefreshCw className={`h-3 w-3 ${refreshSpin ? 'animate-spin' : ''}`} />
                      <span>Làm mới</span>
                    </button>
                  </div>

                  {openRooms.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-white/15 bg-black/20 px-3 py-4 text-center text-[11px] text-white/60 leading-relaxed">
                      Chưa có phòng công khai nào đang mở. Tạo phòng mới hoặc nhập mã 4 ký tự để vào chơi cùng bạn bè!
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto thin-scroll pr-0.5">
                      {openRooms.map((room) => {
                        const isFull = room.playerCount >= room.maxPlayers;
                        const isPlaying = room.status === 'playing';
                        const canJoin = !isFull && !isPlaying && connectionStatus !== 'connecting';
                        return (
                          <div
                            key={room.roomCode}
                            className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-black/35 p-2.5 transition-colors hover:border-amber-300/35"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <PlayerAvatar avatarId={room.hostAvatar} name={room.hostName} size={32} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="truncate text-xs font-bold text-white">{room.roomName}</span>
                                  <span className="shrink-0 rounded bg-white/10 px-1 py-0.5 font-display text-[10px] font-bold tracking-wider text-amber-300">
                                    {room.roomCode}
                                  </span>
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-white/65">
                                  <span className="truncate max-w-[90px]">{room.hostName}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate max-w-[100px]">{room.modeLabel}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums font-semibold text-white/85">
                                    {room.playerCount}/{room.maxPlayers}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[9px] font-bold whitespace-nowrap ${
                                  isPlaying
                                    ? 'bg-amber-400/20 text-amber-300'
                                    : isFull
                                    ? 'bg-white/10 text-white/55'
                                    : 'bg-emerald-500/20 text-emerald-300'
                                }`}
                              >
                                {isPlaying ? 'Đang chơi' : isFull ? 'Đầy' : 'Đang chờ'}
                              </span>
                              <button
                                type="button"
                                disabled={!canJoin}
                                onClick={() => onJoinDirectoryRoom(room.roomCode, room.brokerIdx)}
                                className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 disabled:bg-white/10 disabled:text-white/40 disabled:cursor-not-allowed whitespace-nowrap"
                              >
                                {isPlaying ? 'Đang đấu' : isFull ? 'Đã đầy' : 'Tham gia'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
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
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-semibold text-white/85">
                        {roomName.trim() || `Phòng ${roomCode}`}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          isPublic ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/60'
                        }`}
                      >
                        {isPublic ? 'Công khai' : 'Riêng tư'}
                      </span>
                    </div>
                    <div className="font-display text-3xl font-bold tracking-[0.2em] text-amber-300 leading-none">
                      {roomCode}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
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

                {/* Waiting room history notices (joins / leaves / disconnects) */}
                {roomNotices.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 space-y-1 max-h-24 overflow-y-auto thin-scroll">
                    {roomNotices.map((n) => (
                      <div
                        key={n.id}
                        className={`text-[11px] leading-snug ${
                          n.tone === 'danger'
                            ? 'text-rose-300'
                            : n.tone === 'warn'
                            ? 'text-amber-300'
                            : n.tone === 'success'
                            ? 'text-emerald-300'
                            : 'text-white/75'
                        }`}
                      >
                        • {n.text}
                      </div>
                    ))}
                  </div>
                )}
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
