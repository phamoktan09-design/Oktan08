import { Peer, DataConnection } from 'peerjs';
import { GameAction, GameEvent, NetMessage, SanitizedGameView } from '../engine/types';

const PEER_PREFIX = 'uno-arena-pro-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No 0/O/1/I

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';

export interface PeerCallbacks {
  onStatusChange?: (status: ConnectionStatus, detail?: string) => void;
  onPingUpdate?: (ms: number | null) => void;
  onClientJoin?: (connId: string, playerId: string, name: string, avatarId: number) => void;
  onClientLeave?: (connId: string, playerId: string) => void;
  onClientAction?: (playerId: string, action: GameAction) => void;
  onStateSync?: (view: SanitizedGameView, events: GameEvent[]) => void;
  onWelcome?: (playerId: string, view: SanitizedGameView) => void;
  onError?: (msg: string) => void;
  onRoomClosed?: () => void;
}

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class PeerManager {
  private peer: Peer | null = null;
  private role: 'none' | 'host' | 'client' = 'none';
  private roomCode = '';
  private hostConn: DataConnection | null = null;
  private clientConns = new Map<string, { conn: DataConnection; playerId: string }>();
  private pingTimer: number | null = null;
  private timeoutTimer: number | null = null;
  private destroyed = false;
  private callbacks: PeerCallbacks = {};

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

  public async hostRoom(preferredCode?: string, attempt = 0): Promise<string> {
    this.destroy();
    this.destroyed = false;
    this.role = 'host';
    const code = (preferredCode || generateRoomCode()).toUpperCase();
    this.roomCode = code;
    this.callbacks.onStatusChange?.('connecting', `Đang mở phòng ${code}...`);

    return new Promise<string>((resolve, reject) => {
      const peerId = `${PEER_PREFIX}${code}`;
      const peer = new Peer(peerId, {
        debug: 0,
        config: ICE_CONFIG,
      });
      this.peer = peer;

      this.timeoutTimer = window.setTimeout(() => {
        if (!peer.open && !this.destroyed) {
          this.callbacks.onStatusChange?.('error', 'Quá 10 giây không kết nối được máy chủ tín hiệu P2P (có thể do Wi-Fi chặn P2P hoặc mất mạng).');
          this.destroy();
          reject(new Error('Kết nối quá thời gian (10s).'));
        }
      }, 10000);

      peer.on('open', () => {
        if (this.destroyed) return;
        this.clearTimeoutTimer();
        this.callbacks.onStatusChange?.('connected', `Phòng ${code} đã sẵn sàng`);
        this.callbacks.onPingUpdate?.(0);
        resolve(code);
      });

      peer.on('connection', (conn) => {
        this.setupHostConnection(conn);
      });

      peer.on('error', (err) => {
        if (this.destroyed) return;
        const type = (err as { type?: string })?.type;
        if (type === 'unavailable-id' && attempt < 3) {
          this.clearTimeoutTimer();
          peer.destroy();
          this.peer = null;
          this.hostRoom(generateRoomCode(), attempt + 1).then(resolve).catch(reject);
          return;
        }
        this.clearTimeoutTimer();
        const msg =
          type === 'network' || type === 'server-error' || type === 'socket-error'
            ? 'Không thể kết nối mạng P2P. Có thể mạng Wi-Fi đang chặn WebRTC hoặc mất Internet.'
            : type === 'unavailable-id'
            ? 'Mã phòng đang được sử dụng. Vui lòng thử tạo lại.'
            : `Lỗi kết nối P2P: ${err.message || type}`;
        this.callbacks.onStatusChange?.('error', msg);
        this.callbacks.onError?.(msg);
        reject(new Error(msg));
      });
    });
  }

  private setupHostConnection(conn: DataConnection): void {
    conn.on('data', (raw) => {
      const msg = raw as NetMessage;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'HELLO') {
        const cleanPid = (msg.playerId || '').trim() || `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        this.clientConns.set(conn.connectionId, { conn, playerId: cleanPid });
        this.callbacks.onClientJoin?.(conn.connectionId, cleanPid, msg.name, msg.avatarId);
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
    conn.on('error', handleDisconnect);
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
    this.role = 'client';
    const cleanCode = code.trim().toUpperCase();
    this.roomCode = cleanCode;
    this.callbacks.onStatusChange?.('connecting', `Đang vào phòng ${cleanCode}...`);

    return new Promise<void>((resolve, reject) => {
      const peer = new Peer({
        debug: 0,
        config: ICE_CONFIG,
      });
      this.peer = peer;

      this.timeoutTimer = window.setTimeout(() => {
        if (!this.hostConn?.open && !this.destroyed) {
          const msg = 'Quá 10 giây không vào được phòng. Kiểm tra mã phòng hoặc mạng Wi-Fi (AP Isolation có thể chặn P2P).';
          this.callbacks.onStatusChange?.('error', msg);
          this.destroy();
          reject(new Error(msg));
        }
      }, 10000);

      peer.on('open', () => {
        if (this.destroyed) return;
        const conn = peer.connect(`${PEER_PREFIX}${cleanCode}`, {
          reliable: true,
        });
        this.hostConn = conn;

        conn.on('open', () => {
          if (this.destroyed) return;
          this.clearTimeoutTimer();
          this.callbacks.onStatusChange?.('connected', `Đã vào phòng ${cleanCode}`);
          conn.send({ type: 'HELLO', playerId, name, avatarId } satisfies NetMessage);
          this.startPingLoop();
          resolve();
        });

        conn.on('data', (raw) => {
          const msg = raw as NetMessage;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'WELCOME') {
            this.callbacks.onWelcome?.(msg.playerId, msg.view);
          } else if (msg.type === 'STATE_SYNC') {
            this.callbacks.onStateSync?.(msg.view, msg.events);
          } else if (msg.type === 'PONG') {
            const ms = Math.max(1, Math.round(Date.now() - msg.ts));
            this.callbacks.onPingUpdate?.(ms);
          } else if (msg.type === 'ERROR') {
            this.callbacks.onError?.(msg.message);
          } else if (msg.type === 'ROOM_CLOSED') {
            this.callbacks.onRoomClosed?.();
          }
        });

        conn.on('close', () => {
          if (this.destroyed) return;
          this.stopPingLoop();
          this.callbacks.onStatusChange?.('error', 'Mất kết nối với chủ phòng.');
          this.callbacks.onPingUpdate?.(null);
        });

        conn.on('error', () => {
          if (this.destroyed) return;
          this.callbacks.onStatusChange?.('error', 'Không thể duy trì kết nối tới chủ phòng.');
        });
      });

      peer.on('error', (err) => {
        if (this.destroyed) return;
        this.clearTimeoutTimer();
        const type = (err as { type?: string })?.type;
        const msg =
          type === 'peer-unavailable'
            ? `Không tìm thấy phòng ${cleanCode}. Hãy kiểm tra lại mã phòng!`
            : 'Không thể kết nối mạng P2P. Bạn có thể thử lại hoặc chơi Offline với Bot AI.';
        this.callbacks.onStatusChange?.('error', msg);
        this.callbacks.onError?.(msg);
        reject(new Error(msg));
      });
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

  private startPingLoop(): void {
    this.stopPingLoop();
    const sendPing = () => {
      if (this.hostConn && this.hostConn.open) {
        this.hostConn.send({ type: 'PING', ts: Date.now() } satisfies NetMessage);
      }
    };
    sendPing();
    this.pingTimer = window.setInterval(sendPing, 3000);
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

  public destroy(): void {
    this.destroyed = true;
    this.stopPingLoop();
    this.clearTimeoutTimer();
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
  }
}
