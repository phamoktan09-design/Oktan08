import { Peer, DataConnection } from 'peerjs';
import { GameAction, GameEvent, NetMessage, SanitizedGameView } from '../engine/types';

const PEER_PREFIX = 'uno-arena-pro-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No 0/O/1/I
const CUSTOM_TURN_STORAGE_KEY = 'uno_arena_custom_turn_v1';

const HOST_OPEN_TIMEOUT_MS = 20000;
const JOIN_TOTAL_TIMEOUT_MS = 20000;
const JOIN_RELAY_FALLBACK_MS = 8000;
const PEER_RECONNECT_DELAY_MS = 1500;
const PING_INTERVAL_MS = 3500;
const HEARTBEAT_MISS_WARN_MS = 16000; // Tolerate transient 4G jitter (~4+ missed pings)

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';
export type ConnectionRoute = 'unknown' | 'p2p' | 'relay';

export interface CustomTurnConfig {
  url: string;
  username: string;
  credential: string;
}

export interface PeerCallbacks {
  onStatusChange?: (status: ConnectionStatus, detail?: string) => void;
  onPingUpdate?: (ms: number | null) => void;
  onRouteChange?: (route: ConnectionRoute) => void;
  onClientJoin?: (connId: string, playerId: string, name: string, avatarId: number) => void;
  onClientLeave?: (connId: string, playerId: string) => void;
  onClientAction?: (playerId: string, action: GameAction) => void;
  onStateSync?: (view: SanitizedGameView, events: GameEvent[]) => void;
  onWelcome?: (playerId: string, view: SanitizedGameView) => void;
  onError?: (msg: string) => void;
  onRoomClosed?: () => void;
}

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:openrelay.metered.ca:80' },
  {
    urls: 'turn:openrelay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turns:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:eu-0.turn.peerjs.com:3478',
    username: 'peerjs',
    credential: 'peerjsp',
  },
];

export function loadCustomTurnConfig(): CustomTurnConfig {
  if (typeof window === 'undefined') {
    return { url: '', username: '', credential: '' };
  }
  try {
    const raw = window.localStorage.getItem(CUSTOM_TURN_STORAGE_KEY);
    if (!raw) return { url: '', username: '', credential: '' };
    const parsed = JSON.parse(raw) as Partial<CustomTurnConfig>;
    return {
      url: typeof parsed.url === 'string' ? parsed.url.trim() : '',
      username: typeof parsed.username === 'string' ? parsed.username.trim() : '',
      credential: typeof parsed.credential === 'string' ? parsed.credential.trim() : '',
    };
  } catch {
    return { url: '', username: '', credential: '' };
  }
}

export function saveCustomTurnConfig(config: CustomTurnConfig): void {
  if (typeof window === 'undefined') return;
  const clean: CustomTurnConfig = {
    url: config.url.trim(),
    username: config.username.trim(),
    credential: config.credential.trim(),
  };
  try {
    if (!clean.url) {
      window.localStorage.removeItem(CUSTOM_TURN_STORAGE_KEY);
    } else {
      window.localStorage.setItem(CUSTOM_TURN_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearCustomTurnConfig(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CUSTOM_TURN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function buildIceConfig(
  policy: RTCIceTransportPolicy = 'all',
  customTurn?: CustomTurnConfig | null
): RTCConfiguration {
  const custom = customTurn ?? loadCustomTurnConfig();
  const servers: RTCIceServer[] = [];

  if (custom.url) {
    const entry: RTCIceServer = { urls: custom.url };
    if (custom.username) entry.username = custom.username;
    if (custom.credential) entry.credential = custom.credential;
    servers.push(entry);
  }

  for (const srv of DEFAULT_ICE_SERVERS) {
    servers.push({ ...srv });
  }

  return {
    iceServers: servers,
    iceTransportPolicy: policy,
    iceCandidatePoolSize: 10,
  };
}

async function detectConnectionRoute(conn: DataConnection | null | undefined): Promise<ConnectionRoute> {
  if (!conn) return 'unknown';
  try {
    const pc = (conn as unknown as { peerConnection?: RTCPeerConnection }).peerConnection;
    if (!pc || typeof pc.getStats !== 'function') return 'unknown';
    const stats = await pc.getStats();

    let selectedPairId: string | undefined;
    const candidatePairs: RTCStats[] = [];
    const localCandidates = new Map<string, { candidateType?: string }>();
    const remoteCandidates = new Map<string, { candidateType?: string }>();

    stats.forEach((report) => {
      const r = report as RTCStats & {
        selectedCandidatePairId?: string;
        state?: string;
        nominated?: boolean;
        localCandidateId?: string;
        remoteCandidateId?: string;
        candidateType?: string;
      };
      if (r.type === 'transport' && r.selectedCandidatePairId) {
        selectedPairId = r.selectedCandidatePairId;
      } else if (r.type === 'candidate-pair') {
        candidatePairs.push(r);
      } else if (r.type === 'local-candidate') {
        localCandidates.set(r.id, { candidateType: r.candidateType });
      } else if (r.type === 'remote-candidate') {
        remoteCandidates.set(r.id, { candidateType: r.candidateType });
      }
    });

    type PairStats = RTCStats & {
      state?: string;
      nominated?: boolean;
      localCandidateId?: string;
      remoteCandidateId?: string;
    };

    const chosenPair = (candidatePairs as PairStats[]).find(
      (p) =>
        (selectedPairId && p.id === selectedPairId) ||
        (p.state === 'succeeded' && p.nominated)
    ) ?? (candidatePairs as PairStats[]).find((p) => p.state === 'succeeded');

    if (!chosenPair) return 'unknown';

    const localType = chosenPair.localCandidateId
      ? localCandidates.get(chosenPair.localCandidateId)?.candidateType
      : undefined;
    const remoteType = chosenPair.remoteCandidateId
      ? remoteCandidates.get(chosenPair.remoteCandidateId)?.candidateType
      : undefined;

    if (localType === 'relay' || remoteType === 'relay') {
      return 'relay';
    }
    if (
      localType === 'host' ||
      localType === 'srflx' ||
      localType === 'prflx' ||
      remoteType === 'host' ||
      remoteType === 'srflx' ||
      remoteType === 'prflx'
    ) {
      return 'p2p';
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export class PeerManager {
  private peer: Peer | null = null;
  private role: 'none' | 'host' | 'client' = 'none';
  private roomCode = '';
  private hostConn: DataConnection | null = null;
  private clientConns = new Map<string, { conn: DataConnection; playerId: string }>();
  private pingTimer: number | null = null;
  private timeoutTimer: number | null = null;
  private fallbackTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private statsTimer: number | null = null;
  private lastPongAt = 0;
  private currentRoute: ConnectionRoute = 'unknown';
  private destroyed = false;
  private sessionToken = 0;
  private callbacks: PeerCallbacks = {};
  private visibilityListener: (() => void) | null = null;

  constructor(callbacks: PeerCallbacks) {
    this.callbacks = callbacks;
  }

  public setCallbacks(callbacks: PeerCallbacks): void {
    this.callbacks = callbacks;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public getRole(): 'none' | 'host' | 'client' {
    return this.role;
  }

  public getConnectionRoute(): ConnectionRoute {
    return this.currentRoute;
  }

  private setRoute(route: ConnectionRoute): void {
    if (this.currentRoute !== route) {
      this.currentRoute = route;
      this.callbacks.onRouteChange?.(route);
    }
  }

  private attachVisibilityListener(): void {
    if (typeof document === 'undefined' || this.visibilityListener) return;
    this.visibilityListener = () => {
      if (this.destroyed || document.visibilityState !== 'visible') return;
      this.tryReconnectPeer();
      if (this.role === 'client' && this.hostConn?.open) {
        try {
          this.hostConn.send({ type: 'PING', ts: Date.now() } satisfies NetMessage);
        } catch {
          // ignore transient send error
        }
        this.refreshRouteStats();
      }
    };
    document.addEventListener('visibilitychange', this.visibilityListener);
  }

  private detachVisibilityListener(): void {
    if (typeof document === 'undefined' || !this.visibilityListener) return;
    document.removeEventListener('visibilitychange', this.visibilityListener);
    this.visibilityListener = null;
  }

  private tryReconnectPeer(): void {
    if (this.destroyed || !this.peer || this.peer.destroyed) return;
    if (this.peer.disconnected) {
      try {
        this.peer.reconnect();
      } catch {
        // ignore reconnect errors when signaling server is briefly unreachable
      }
    }
  }

  private schedulePeerReconnect(token: number): void {
    this.clearReconnectTimer();
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.destroyed || this.sessionToken !== token) return;
      this.tryReconnectPeer();
    }, PEER_RECONNECT_DELAY_MS);
  }

  private bindPeerAutoReconnect(peer: Peer, token: number): void {
    peer.on('disconnected', () => {
      if (this.destroyed || this.sessionToken !== token) return;
      this.schedulePeerReconnect(token);
    });
  }

  private async refreshRouteStats(): Promise<void> {
    if (this.destroyed) return;
    if (this.role === 'client') {
      if (!this.hostConn?.open) return;
      const route = await detectConnectionRoute(this.hostConn);
      if (this.destroyed) return;
      if (route !== 'unknown') {
        this.setRoute(route);
      }
      return;
    }
    if (this.role === 'host') {
      let sawP2P = false;
      for (const entry of this.clientConns.values()) {
        if (!entry.conn.open) continue;
        const route = await detectConnectionRoute(entry.conn);
        if (this.destroyed) return;
        if (route === 'relay') {
          this.setRoute('relay');
          return;
        }
        if (route === 'p2p') sawP2P = true;
      }
      if (sawP2P) this.setRoute('p2p');
    }
  }

  private scheduleStatsProbe(token: number): void {
    this.clearStatsTimer();
    this.refreshRouteStats();
    this.statsTimer = window.setTimeout(() => {
      this.statsTimer = null;
      if (this.destroyed || this.sessionToken !== token) return;
      this.refreshRouteStats();
    }, 1200);
  }

  public async hostRoom(preferredCode?: string, attempt = 0): Promise<string> {
    this.destroy();
    this.destroyed = false;
    const token = ++this.sessionToken;
    this.role = 'host';
    this.setRoute('unknown');
    this.attachVisibilityListener();

    const code = (preferredCode || generateRoomCode()).toUpperCase();
    this.roomCode = code;
    this.callbacks.onStatusChange?.('connecting', `Đang mở phòng ${code}...`);

    return new Promise<string>((resolve, reject) => {
      let settled = false;
      const peerId = `${PEER_PREFIX}${code}`;
      const peer = new Peer(peerId, {
        debug: 0,
        config: buildIceConfig('all'),
      });
      this.peer = peer;
      this.bindPeerAutoReconnect(peer, token);

      this.timeoutTimer = window.setTimeout(() => {
        if (settled || this.destroyed || this.sessionToken !== token || peer.open) return;
        settled = true;
        const msg =
          'Quá 20 giây không kết nối được máy chủ tín hiệu P2P (có thể do mạng 4G/Wi-Fi đang chặn hoặc mất mạng).';
        this.callbacks.onStatusChange?.('error', msg);
        this.destroy();
        reject(new Error(msg));
      }, HOST_OPEN_TIMEOUT_MS);

      peer.on('open', () => {
        if (this.destroyed || this.sessionToken !== token) return;
        this.clearTimeoutTimer();
        this.callbacks.onStatusChange?.('connected', `Phòng ${code} đã sẵn sàng`);
        this.callbacks.onPingUpdate?.(0);
        if (!settled) {
          settled = true;
          resolve(code);
        }
      });

      peer.on('connection', (conn) => {
        if (this.destroyed || this.sessionToken !== token) return;
        this.setupHostConnection(conn, token);
      });

      peer.on('error', (err) => {
        if (this.destroyed || this.sessionToken !== token) return;
        const type = (err as { type?: string })?.type;
        if (type === 'unavailable-id' && attempt < 3 && !settled) {
          this.clearTimeoutTimer();
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          this.peer = null;
          this.hostRoom(generateRoomCode(), attempt + 1).then(resolve).catch(reject);
          return;
        }
        // If room is already open, don't kill the whole session on a transient signaling blip
        if (settled && (type === 'network' || type === 'socket-error' || type === 'disconnected')) {
          this.schedulePeerReconnect(token);
          return;
        }
        this.clearTimeoutTimer();
        const msg =
          type === 'network' || type === 'server-error' || type === 'socket-error'
            ? 'Không thể kết nối mạng P2P. Có thể mạng 4G/Wi-Fi đang chặn WebRTC hoặc mất Internet.'
            : type === 'unavailable-id'
            ? 'Mã phòng đang được sử dụng. Vui lòng thử tạo lại.'
            : `Lỗi kết nối P2P: ${err.message || type}`;
        this.callbacks.onStatusChange?.('error', msg);
        this.callbacks.onError?.(msg);
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        }
      });
    });
  }

  private setupHostConnection(conn: DataConnection, token: number): void {
    conn.on('open', () => {
      if (this.destroyed || this.sessionToken !== token) return;
      this.scheduleStatsProbe(token);
    });

    conn.on('data', (raw) => {
      const msg = raw as NetMessage;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'HELLO') {
        const cleanPid = (msg.playerId || '').trim() || `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        this.clientConns.set(conn.connectionId, { conn, playerId: cleanPid });
        this.callbacks.onClientJoin?.(conn.connectionId, cleanPid, msg.name, msg.avatarId);
        this.scheduleStatsProbe(token);
      } else if (msg.type === 'ACTION') {
        const entry = this.clientConns.get(conn.connectionId);
        if (!entry) return;
        // Authoritative guard: always overwrite playerId from authenticated connection entry
        const safeAction =
          'playerId' in msg.action ? { ...msg.action, playerId: entry.playerId } : msg.action;
        this.callbacks.onClientAction?.(entry.playerId, safeAction);
      } else if (msg.type === 'PING') {
        if (conn.open) {
          conn.send({ type: 'PONG', ts: msg.ts } satisfies NetMessage);
        }
      }
    });

    const handleDisconnect = () => {
      if (this.destroyed || this.sessionToken !== token) return;
      const entry = this.clientConns.get(conn.connectionId);
      if (!entry) return;
      this.clientConns.delete(conn.connectionId);
      // Do not mark player offline if they already reconnected on a newer socket
      const stillConnected = Array.from(this.clientConns.values()).some(
        (other) => other.playerId === entry.playerId && other.conn.open
      );
      if (!stillConnected) {
        this.callbacks.onClientLeave?.(conn.connectionId, entry.playerId);
      }
    };

    conn.on('close', handleDisconnect);
    conn.on('error', () => {
      if (!conn.open) {
        handleDisconnect();
      }
    });
  }

  public reassignClientPlayerId(connId: string, newPlayerId: string): void {
    const entry = this.clientConns.get(connId);
    if (entry) {
      entry.playerId = newPlayerId;
    }
  }

  public sendErrorToConn(connId: string, message: string): void {
    const entry = this.clientConns.get(connId);
    if (entry && entry.conn.open) {
      entry.conn.send({ type: 'ERROR', message } satisfies NetMessage);
    }
  }

  public sendErrorAndSync(playerId: string, message: string, view: SanitizedGameView): void {
    for (const entry of this.clientConns.values()) {
      if (entry.playerId === playerId && entry.conn.open) {
        entry.conn.send({ type: 'ERROR', message } satisfies NetMessage);
        entry.conn.send({ type: 'STATE_SYNC', view, events: [] } satisfies NetMessage);
      }
    }
  }

  public async joinRoom(code: string, playerId: string, name: string, avatarId: number): Promise<void> {
    this.destroy();
    this.destroyed = false;
    const token = ++this.sessionToken;
    this.role = 'client';
    this.setRoute('unknown');
    this.attachVisibilityListener();

    const cleanCode = code.trim().toUpperCase();
    this.roomCode = cleanCode;
    const startedAt = Date.now();

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      let fallbackTriggered = false;
      let currentPolicy: RTCIceTransportPolicy = 'all';

      const failJoin = (msg: string) => {
        if (settled || this.destroyed || this.sessionToken !== token) return;
        settled = true;
        this.clearTimeoutTimer();
        this.clearFallbackTimer();
        this.callbacks.onStatusChange?.('error', msg);
        this.callbacks.onError?.(msg);
        this.destroy();
        reject(new Error(msg));
      };

      const startAttempt = (policy: RTCIceTransportPolicy) => {
        if (settled || this.destroyed || this.sessionToken !== token) return;
        currentPolicy = policy;
        this.clearFallbackTimer();

        if (this.hostConn) {
          try {
            this.hostConn.close();
          } catch {
            // ignore
          }
          this.hostConn = null;
        }
        if (this.peer) {
          try {
            this.peer.destroy();
          } catch {
            // ignore
          }
          this.peer = null;
        }

        const attemptTag = policy === 'relay' ? 'relay' : 'all';
        this.callbacks.onStatusChange?.(
          'connecting',
          policy === 'relay' ? 'Đang thử cầu nối 4G (TURN)...' : 'Đang kết nối...'
        );

        const peer = new Peer({
          debug: 0,
          config: buildIceConfig(policy),
        });
        this.peer = peer;
        this.bindPeerAutoReconnect(peer, token);

        const triggerRelayFallback = () => {
          if (
            settled ||
            this.destroyed ||
            this.sessionToken !== token ||
            this.hostConn?.open ||
            fallbackTriggered ||
            currentPolicy === 'relay'
          ) {
            return;
          }
          fallbackTriggered = true;
          startAttempt('relay');
        };

        // Step 1 -> Step 2 automatic TURN relay fallback after 8s if still not open
        if (policy === 'all') {
          this.fallbackTimer = window.setTimeout(() => {
            triggerRelayFallback();
          }, JOIN_RELAY_FALLBACK_MS);
        }

        peer.on('open', () => {
          if (settled || this.destroyed || this.sessionToken !== token || this.peer !== peer) return;

          const conn = peer.connect(`${PEER_PREFIX}${cleanCode}`, {
            reliable: true,
          });
          this.hostConn = conn;

          // Monitor ICE state transitions to jump to TURN relay immediately if P2P ICE fails
          const attachIceWatch = () => {
            const pc = (conn as unknown as { peerConnection?: RTCPeerConnection }).peerConnection;
            if (!pc) return;
            const onIceChange = () => {
              if (settled || this.destroyed || this.sessionToken !== token || this.hostConn !== conn) {
                pc.removeEventListener('iceconnectionstatechange', onIceChange);
                return;
              }
              if (
                !conn.open &&
                policy === 'all' &&
                (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected')
              ) {
                pc.removeEventListener('iceconnectionstatechange', onIceChange);
                triggerRelayFallback();
              }
            };
            pc.addEventListener('iceconnectionstatechange', onIceChange);
          };
          attachIceWatch();
          window.setTimeout(() => {
            if (!settled && this.hostConn === conn) attachIceWatch();
          }, 150);

          conn.on('open', () => {
            if (this.destroyed || this.sessionToken !== token || this.hostConn !== conn) return;
            this.clearTimeoutTimer();
            this.clearFallbackTimer();
            settled = true;
            this.lastPongAt = Date.now();
            if (attemptTag === 'relay') {
              this.setRoute('relay');
            }
            this.callbacks.onStatusChange?.('connected', `Đã vào phòng ${cleanCode}`);
            conn.send({ type: 'HELLO', playerId, name, avatarId } satisfies NetMessage);
            this.startPingLoop(token);
            this.scheduleStatsProbe(token);
            resolve();
          });

          conn.on('data', (raw) => {
            if (this.destroyed || this.sessionToken !== token || this.hostConn !== conn) return;
            const msg = raw as NetMessage;
            if (!msg || typeof msg !== 'object') return;
            if (msg.type === 'WELCOME') {
              this.callbacks.onWelcome?.(msg.playerId, msg.view);
            } else if (msg.type === 'STATE_SYNC') {
              this.callbacks.onStateSync?.(msg.view, msg.events);
            } else if (msg.type === 'PONG') {
              this.lastPongAt = Date.now();
              const ms = Math.max(1, Math.round(Date.now() - msg.ts));
              this.callbacks.onPingUpdate?.(ms);
            } else if (msg.type === 'ERROR') {
              this.callbacks.onError?.(msg.message);
            } else if (msg.type === 'ROOM_CLOSED') {
              this.callbacks.onRoomClosed?.();
            }
          });

          conn.on('close', () => {
            if (this.destroyed || this.sessionToken !== token || this.hostConn !== conn) return;
            if (!settled) {
              if (policy === 'all') {
                triggerRelayFallback();
              } else {
                failJoin('Không thể mở kết nối tới chủ phòng qua 4G (TURN). Vui lòng thử lại.');
              }
              return;
            }
            this.stopPingLoop();
            this.setRoute('unknown');
            this.callbacks.onStatusChange?.('error', 'Mất kết nối với chủ phòng.');
            this.callbacks.onPingUpdate?.(null);
          });

          conn.on('error', () => {
            if (this.destroyed || this.sessionToken !== token || this.hostConn !== conn) return;
            if (!settled && policy === 'all') {
              triggerRelayFallback();
              return;
            }
            if (settled) {
              this.callbacks.onStatusChange?.('error', 'Không thể duy trì kết nối tới chủ phòng.');
            }
          });
        });

        peer.on('error', (err) => {
          if (this.destroyed || this.sessionToken !== token || this.peer !== peer) return;
          const type = (err as { type?: string })?.type;
          if (type === 'peer-unavailable') {
            failJoin(`Không tìm thấy phòng ${cleanCode}. Hãy kiểm tra lại mã phòng!`);
            return;
          }
          if (settled && (type === 'network' || type === 'socket-error' || type === 'disconnected')) {
            this.schedulePeerReconnect(token);
            return;
          }
          if (!settled && policy === 'all') {
            triggerRelayFallback();
            return;
          }
          failJoin('Không thể kết nối mạng P2P qua 4G. Bạn có thể thử lại hoặc nhập TURN riêng.');
        });
      };

      // Overall 20s timeout across both attempts
      this.timeoutTimer = window.setTimeout(() => {
        if (!this.hostConn?.open && !settled && !this.destroyed && this.sessionToken === token) {
          const elapsed = Math.round((Date.now() - startedAt) / 1000);
          failJoin(
            `Quá ${elapsed} giây không vào được phòng. Kiểm tra mã phòng hoặc thử dán TURN riêng trong "Cài đặt mạng 4G".`
          );
        }
      }, JOIN_TOTAL_TIMEOUT_MS);

      startAttempt('all');
    });
  }

  public sendWelcome(playerId: string, view: SanitizedGameView): void {
    for (const entry of this.clientConns.values()) {
      if (entry.playerId === playerId && entry.conn.open) {
        entry.conn.send({ type: 'WELCOME', playerId, view } satisfies NetMessage);
      }
    }
  }

  public broadcastSanitized(
    getViewForPlayer: (playerId: string) => SanitizedGameView,
    events: GameEvent[]
  ): void {
    for (const entry of this.clientConns.values()) {
      if (entry.conn.open) {
        entry.conn.send({
          type: 'STATE_SYNC',
          view: getViewForPlayer(entry.playerId),
          events,
        } satisfies NetMessage);
      }
    }
  }

  public sendActionToHost(action: GameAction): void {
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'ACTION', action } satisfies NetMessage);
    } else {
      this.callbacks.onError?.('Mất kết nối tới chủ phòng. Vui lòng thử lại!');
    }
  }

  private startPingLoop(token: number): void {
    this.stopPingLoop();
    let tickCount = 0;
    const sendPing = () => {
      if (this.destroyed || this.sessionToken !== token) return;
      tickCount += 1;
      if (this.hostConn && this.hostConn.open) {
        try {
          this.hostConn.send({ type: 'PING', ts: Date.now() } satisfies NetMessage);
        } catch {
          // ignore transient send error
        }
        // Refresh route stats occasionally without hammering WebRTC
        if (tickCount % 4 === 0) {
          this.refreshRouteStats();
        }
        // Tolerate transient 4G lag: do not disconnect on 1 missed ping
        if (this.lastPongAt > 0 && Date.now() - this.lastPongAt > HEARTBEAT_MISS_WARN_MS) {
          this.tryReconnectPeer();
        }
      }
    };
    sendPing();
    this.pingTimer = window.setInterval(sendPing, PING_INTERVAL_MS);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearTimeoutTimer(): void {
    if (this.timeoutTimer !== null) {
      window.clearTimeout(this.timeoutTimer);
      this.timeoutTimer = null;
    }
  }

  private clearFallbackTimer(): void {
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearStatsTimer(): void {
    if (this.statsTimer !== null) {
      window.clearTimeout(this.statsTimer);
      this.statsTimer = null;
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.sessionToken += 1;
    this.detachVisibilityListener();
    this.stopPingLoop();
    this.clearTimeoutTimer();
    this.clearFallbackTimer();
    this.clearReconnectTimer();
    this.clearStatsTimer();
    if (this.role === 'host') {
      for (const entry of this.clientConns.values()) {
        try {
          if (entry.conn.open) {
            entry.conn.send({ type: 'ROOM_CLOSED' } satisfies NetMessage);
            entry.conn.close();
          }
        } catch {
          // ignore
        }
      }
    }
    this.clientConns.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.role = 'none';
    this.currentRoute = 'unknown';
  }
}
