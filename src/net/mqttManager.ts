import mqtt, { MqttClient } from 'mqtt';
import { GameAction, GameEvent, SanitizedGameView } from '../engine/types';

export interface MqttBrokerConfig {
  id: number;
  name: string;
  url: string;
}

export const MQTT_BROKERS: MqttBrokerConfig[] = [
  { id: 0, name: 'HiveMQ', url: 'wss://broker.hivemq.com:8884/mqtt' },
  { id: 1, name: 'EMQX', url: 'wss://broker.emqx.io:8084/mqtt' },
  { id: 2, name: 'Mosquitto', url: 'wss://test.mosquitto.org:8081' },
];

export const MQTT_TOPIC_PREFIX = 'uno-oktan08-v1';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No 0/O/1/I
const CLIENT_SECRET_KEY = 'uno_arena_client_secret_v1';

const CONNECT_TIMEOUT_MS = 12000;
const RECONNECT_PERIOD_MS = 1500;
const KEEPALIVE_SEC = 20;
const HOST_BROKER_TRY_MS = 6000;
const CLIENT_PROBE_TRY_MS = 3500;
const DIRECTORY_HEARTBEAT_MS = 20000;
const DIRECTORY_STALE_MS = 60000;
const DIRECTORY_PRUNE_INTERVAL_MS = 5000;
const PING_INTERVAL_MS = 5000;
const MAX_SEEN_MSG_IDS = 120;

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';
export type LeaveReason = 'manual' | 'tab_close' | 'disconnect';

export interface DirectoryRoomEntry {
  roomCode: string;
  roomName: string;
  hostName: string;
  hostAvatar: number;
  modeLabel: string;
  playerCount: number;
  maxPlayers: number;
  status: 'lobby' | 'playing';
  brokerIdx: number;
  updatedAt: number;
}

export interface RoomMetaPayload {
  hostId: string;
  roomName: string;
  status: 'lobby' | 'playing';
  createdAt: number;
  brokerIdx: number;
}

export interface HostMetaInput {
  roomName: string;
  hostName: string;
  hostAvatar: number;
  modeLabel: string;
  playerCount: number;
  maxPlayers: number;
  status: 'lobby' | 'playing';
  isPublic: boolean;
}

export type ToHostMessageType =
  | 'HELLO'
  | 'ACTION'
  | 'PING'
  | 'SYNC_REQUEST'
  | 'LEAVE'
  | 'DISCONNECT_LWT';

export interface ToHostEnvelope {
  msgId: string;
  fromId: string;
  clientSecret: string;
  type: ToHostMessageType;
  payload?: unknown;
  ts: number;
}

export type PrivateServerMessage =
  | { type: 'WELCOME'; playerId: string; roomName: string; view: SanitizedGameView; ts: number }
  | { type: 'STATE_SYNC'; view: SanitizedGameView; events?: GameEvent[]; ts: number }
  | { type: 'PONG'; pingTs: number; ts: number }
  | { type: 'ERROR'; message: string; view?: SanitizedGameView; ts: number };

export type SharedRoomEvent =
  | { type: 'GAME_EVENTS'; events: GameEvent[]; side: 'light' | 'dark'; lastPlayedBy: string | null; ts: number }
  | { type: 'PLAYER_LEFT'; playerId: string; playerName: string; reason: LeaveReason; ts: number }
  | { type: 'PLAYER_DISCONNECTED'; playerId: string; playerName: string; ts: number }
  | { type: 'PLAYER_RECONNECTED'; playerId: string; playerName: string; ts: number }
  | { type: 'HOST_LEFT'; hostName: string; reason: 'manual' | 'disconnect'; ts: number }
  | { type: 'ROOM_STATE_NOTICE'; message: string; tone?: 'info' | 'warn' | 'danger' | 'success'; ts: number };

export interface MqttRoomCallbacks {
  onStatusChange?: (status: ConnectionStatus, detail?: string) => void;
  onBrokerChange?: (broker: MqttBrokerConfig) => void;
  onPingUpdate?: (ms: number | null) => void;
  onClientJoin?: (playerId: string, name: string, avatarId: number, clientSecret: string) => void;
  onClientReconnect?: (playerId: string, clientSecret: string) => void;
  onClientLeave?: (playerId: string, reason: LeaveReason, isLwt: boolean) => void;
  onClientAction?: (playerId: string, action: GameAction) => void;
  onClientSyncRequest?: (playerId: string) => void;
  onWelcome?: (playerId: string, roomName: string, view: SanitizedGameView) => void;
  onStateSync?: (view: SanitizedGameView, events: GameEvent[]) => void;
  onSharedRoomEvent?: (ev: SharedRoomEvent) => void;
  onHostLeft?: (hostName: string, reason: 'manual' | 'disconnect') => void;
  onError?: (msg: string) => void;
}

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function randomHex(length: number): string {
  const bytes = new Uint8Array(Math.ceil(length / 2));
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, length);
}

export function makeMqttClientId(): string {
  return `uno-${randomHex(12)}`;
}

export function getOrCreateClientSecret(): string {
  if (typeof window === 'undefined') return randomHex(12);
  try {
    const existing = window.sessionStorage.getItem(CLIENT_SECRET_KEY);
    if (existing && /^[a-f0-9]{12}$/.test(existing)) return existing;
    const created = randomHex(12);
    window.sessionStorage.setItem(CLIENT_SECRET_KEY, created);
    return created;
  } catch {
    return randomHex(12);
  }
}

export function buildInviteLink(roomCode: string, brokerIdx: number): string {
  if (typeof window === 'undefined' || !roomCode) return '';
  const safeBroker = Number.isFinite(brokerIdx) ? Math.max(0, Math.min(MQTT_BROKERS.length - 1, Math.round(brokerIdx))) : 0;
  return `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomCode.toUpperCase())}&b=${safeBroker}`;
}

export function directoryTopic(roomCode: string): string {
  return `${MQTT_TOPIC_PREFIX}/directory/${roomCode.toUpperCase()}`;
}

export function directoryWildcardTopic(): string {
  return `${MQTT_TOPIC_PREFIX}/directory/+`;
}

export function metaTopic(roomCode: string): string {
  return `${MQTT_TOPIC_PREFIX}/${roomCode.toUpperCase()}/meta`;
}

export function toHostTopic(roomCode: string): string {
  return `${MQTT_TOPIC_PREFIX}/${roomCode.toUpperCase()}/to-host`;
}

export function privateViewTopic(roomCode: string, clientId: string, clientSecret: string): string {
  return `${MQTT_TOPIC_PREFIX}/${roomCode.toUpperCase()}/view/${clientId}/${clientSecret}`;
}

export function eventsTopic(roomCode: string): string {
  return `${MQTT_TOPIC_PREFIX}/${roomCode.toUpperCase()}/events`;
}

function safeParseJson<T>(raw: string): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function sanitizeEventsForPublic(events: GameEvent[]): GameEvent[] {
  return events.map((ev) => {
    if (ev.type === 'CARDS_DRAWN' && ev.cards) {
      const { cards: _hidden, ...rest } = ev;
      return rest;
    }
    return ev;
  });
}

function isValidDirectoryEntry(entry: unknown): entry is DirectoryRoomEntry {
  if (!entry || typeof entry !== 'object') return false;
  const e = entry as Partial<DirectoryRoomEntry>;
  return (
    typeof e.roomCode === 'string' &&
    e.roomCode.length >= 4 &&
    typeof e.roomName === 'string' &&
    typeof e.hostName === 'string' &&
    typeof e.playerCount === 'number' &&
    typeof e.maxPlayers === 'number' &&
    (e.status === 'lobby' || e.status === 'playing') &&
    typeof e.brokerIdx === 'number' &&
    typeof e.updatedAt === 'number'
  );
}

/**
 * Lightweight Lobby Directory Watcher.
 * Connects to Broker 0 (HiveMQ) and Broker 1 (EMQX) in parallel so open rooms are discovered
 * even when a Host falls back to the secondary broker. Automatically prunes rooms stale > 60s.
 */
export class MqttDirectoryWatcher {
  private clients: MqttClient[] = [];
  private roomsByCode = new Map<string, DirectoryRoomEntry>();
  private pruneTimer: number | null = null;
  private destroyed = false;
  private onUpdate: (rooms: DirectoryRoomEntry[]) => void;

  constructor(onUpdate: (rooms: DirectoryRoomEntry[]) => void) {
    this.onUpdate = onUpdate;
    this.start();
  }

  private start(): void {
    const targetBrokers = MQTT_BROKERS.slice(0, 2); // HiveMQ (0) & EMQX (1)
    for (const broker of targetBrokers) {
      this.connectBroker(broker);
    }
    this.pruneTimer = window.setInterval(() => {
      this.pruneStaleAndEmit();
    }, DIRECTORY_PRUNE_INTERVAL_MS);
  }

  private connectBroker(broker: MqttBrokerConfig): void {
    if (this.destroyed) return;
    let client: MqttClient;
    try {
      client = mqtt.connect(broker.url, {
        clientId: makeMqttClientId(),
        clean: true,
        connectTimeout: CONNECT_TIMEOUT_MS,
        reconnectPeriod: RECONNECT_PERIOD_MS,
        keepalive: KEEPALIVE_SEC,
        protocolVersion: 4,
      });
    } catch {
      return;
    }

    this.clients.push(client);

    client.on('connect', () => {
      if (this.destroyed) {
        client.end(true);
        return;
      }
      client.subscribe(directoryWildcardTopic(), { qos: 1 }, () => {
        // subscribed
      });
    });

    client.on('message', (topic, payload) => {
      if (this.destroyed) return;
      const prefix = `${MQTT_TOPIC_PREFIX}/directory/`;
      if (!topic.startsWith(prefix)) return;
      const code = topic.slice(prefix.length).trim().toUpperCase();
      if (!code || code.includes('/')) return;

      const text = payload.toString('utf8').trim();
      if (!text) {
        if (this.roomsByCode.delete(code)) {
          this.emit();
        }
        return;
      }

      const parsed = safeParseJson<unknown>(text);
      if (!isValidDirectoryEntry(parsed)) return;

      const now = Date.now();
      if (now - parsed.updatedAt > DIRECTORY_STALE_MS) {
        if (this.roomsByCode.delete(parsed.roomCode.toUpperCase())) {
          this.emit();
        }
        return;
      }

      const key = parsed.roomCode.toUpperCase();
      const prev = this.roomsByCode.get(key);
      if (!prev || parsed.updatedAt >= prev.updatedAt) {
        this.roomsByCode.set(key, { ...parsed, roomCode: key });
        this.emit();
      }
    });

    client.on('error', () => {
      // Public broker transient error — ignore silently in directory watcher
    });
  }

  public refresh(): void {
    if (this.destroyed) return;
    this.pruneStaleAndEmit();
    // Re-subscribe to pull fresh retained directory entries immediately
    for (const client of this.clients) {
      if (client.connected) {
        client.unsubscribe(directoryWildcardTopic(), () => {
          if (!this.destroyed && client.connected) {
            client.subscribe(directoryWildcardTopic(), { qos: 1 });
          }
        });
      }
    }
  }

  private pruneStaleAndEmit(): void {
    const now = Date.now();
    let changed = false;
    for (const [code, room] of this.roomsByCode.entries()) {
      if (now - room.updatedAt > DIRECTORY_STALE_MS) {
        this.roomsByCode.delete(code);
        changed = true;
      }
    }
    if (changed) this.emit();
  }

  private emit(): void {
    const now = Date.now();
    const list = Array.from(this.roomsByCode.values())
      .filter((r) => now - r.updatedAt <= DIRECTORY_STALE_MS)
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'lobby' ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
    this.onUpdate(list);
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.pruneTimer !== null) {
      window.clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    for (const c of this.clients) {
      try {
        c.removeAllListeners();
        c.on('error', () => {});
        c.end(true);
      } catch {
        // ignore
      }
    }
    this.clients = [];
    this.roomsByCode.clear();
  }
}

/**
 * Dedicated per-room MQTT over WebSockets (WSS TLS) manager.
 * Host-authoritative with MQTT LWT (will), private secret view topics,
 * directory heartbeat, QoS 1 deduplication, and seamless 4G reconnect.
 */
export class MqttRoomManager {
  private role: 'idle' | 'host' | 'client' = 'idle';
  private client: MqttClient | null = null;
  private broker: MqttBrokerConfig = MQTT_BROKERS[0];
  private roomCode = '';
  private myId = '';
  private mySecret = getOrCreateClientSecret();
  private hostName = '';
  private hostCreatedAt = 0;
  private hostMeta: HostMetaInput | null = null;
  private callbacks: MqttRoomCallbacks;

  private clientSecrets = new Map<string, string>(); // playerId -> clientSecret (host side)
  private seenMsgIds: string[] = [];
  private seenMsgIdSet = new Set<string>();

  private dirHeartbeatTimer: number | null = null;
  private pingTimer: number | null = null;
  private destroyed = false;
  private leaving = false;
  private hasConnectedOnce = false;
  private visibilityListener: (() => void) | null = null;
  private pageHideListener: (() => void) | null = null;

  constructor(callbacks: MqttRoomCallbacks) {
    this.callbacks = callbacks;
  }

  public getRole(): 'idle' | 'host' | 'client' {
    return this.role;
  }

  public getBroker(): MqttBrokerConfig {
    return this.broker;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  private setStatus(status: ConnectionStatus, detail?: string): void {
    this.callbacks.onStatusChange?.(status, detail);
  }

  private recordMsgId(msgId: string): boolean {
    if (!msgId) return true;
    if (this.seenMsgIdSet.has(msgId)) return false;
    this.seenMsgIdSet.add(msgId);
    this.seenMsgIds.push(msgId);
    if (this.seenMsgIds.length > MAX_SEEN_MSG_IDS) {
      const oldest = this.seenMsgIds.shift();
      if (oldest) this.seenMsgIdSet.delete(oldest);
    }
    return true;
  }

  private attachBrowserLifecycleListeners(): void {
    this.detachBrowserLifecycleListeners();

    this.visibilityListener = () => {
      if (this.destroyed || this.leaving) return;
      if (document.visibilityState !== 'visible') return;
      if (!this.client) return;
      if (!this.client.connected) {
        this.setStatus('reconnecting', `Đang kết nối lại (${this.broker.name})...`);
        try {
          this.client.reconnect();
        } catch {
          // ignore
        }
      } else if (this.role === 'client') {
        this.sendToHost('SYNC_REQUEST');
      }
    };

    this.pageHideListener = () => {
      if (this.destroyed || this.leaving || !this.client || !this.client.connected) return;
      if (this.role === 'client') {
        this.publishJson(
          toHostTopic(this.roomCode),
          {
            msgId: `lh_${randomHex(8)}`,
            fromId: this.myId,
            clientSecret: this.mySecret,
            type: 'LEAVE',
            payload: { reason: 'tab_close' },
            ts: Date.now(),
          } satisfies ToHostEnvelope,
          { qos: 1, retain: false }
        );
      } else if (this.role === 'host') {
        const hostEvt: SharedRoomEvent = {
          type: 'HOST_LEFT',
          hostName: this.hostName,
          reason: 'disconnect',
          ts: Date.now(),
        };
        this.publishJson(eventsTopic(this.roomCode), hostEvt, { qos: 1, retain: false });
        try {
          this.client.publish(directoryTopic(this.roomCode), '', { qos: 1, retain: true });
          this.client.publish(metaTopic(this.roomCode), '', { qos: 1, retain: true });
        } catch {
          // ignore
        }
      }
    };

    document.addEventListener('visibilitychange', this.visibilityListener);
    window.addEventListener('pagehide', this.pageHideListener);
    window.addEventListener('beforeunload', this.pageHideListener);
  }

  private detachBrowserLifecycleListeners(): void {
    if (this.visibilityListener) {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
    if (this.pageHideListener) {
      window.removeEventListener('pagehide', this.pageHideListener);
      window.removeEventListener('beforeunload', this.pageHideListener);
      this.pageHideListener = null;
    }
  }

  private publishJson(
    topic: string,
    data: unknown,
    opts: { qos?: 0 | 1 | 2; retain?: boolean } = { qos: 1, retain: false },
    cb?: () => void
  ): void {
    if (!this.client || this.destroyed) {
      cb?.();
      return;
    }
    try {
      this.client.publish(
        topic,
        JSON.stringify(data),
        { qos: opts.qos ?? 1, retain: Boolean(opts.retain) },
        () => cb?.()
      );
    } catch {
      cb?.();
    }
  }

  private connectWithTimeout(
    broker: MqttBrokerConfig,
    will: { topic: string; payload: Buffer | string; qos: 0 | 1 | 2; retain: boolean },
    timeoutMs: number
  ): Promise<MqttClient> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const client = mqtt.connect(broker.url, {
        clientId: makeMqttClientId(),
        clean: true,
        connectTimeout: CONNECT_TIMEOUT_MS,
        reconnectPeriod: RECONNECT_PERIOD_MS,
        keepalive: KEEPALIVE_SEC,
        protocolVersion: 4,
        will: {
          topic: will.topic,
          payload: typeof will.payload === 'string' ? will.payload : will.payload,
          qos: will.qos,
          retain: will.retain,
        },
      });

      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          client.removeAllListeners();
          client.on('error', () => {});
          client.end(true);
        } catch {
          // ignore
        }
        reject(new Error(`Timeout connecting to ${broker.name}`));
      }, timeoutMs);

      client.once('connect', () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(client);
      });

      client.once('error', (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        try {
          client.removeAllListeners();
          client.on('error', () => {});
          client.end(true);
        } catch {
          // ignore
        }
        reject(err);
      });
    });
  }

  public async hostRoom(roomCode: string, hostId: string, metaInput: HostMetaInput): Promise<{ roomCode: string; brokerIdx: number }> {
    this.role = 'host';
    this.roomCode = roomCode.toUpperCase();
    this.myId = hostId;
    this.hostName = metaInput.hostName;
    this.hostMeta = { ...metaInput };
    this.hostCreatedAt = Date.now();
    this.hasConnectedOnce = false;

    const lwtPayload: SharedRoomEvent = {
      type: 'HOST_LEFT',
      hostName: this.hostName,
      reason: 'disconnect',
      ts: Date.now(),
    };

    let connectedClient: MqttClient | null = null;
    let chosenBroker: MqttBrokerConfig | null = null;

    for (const broker of MQTT_BROKERS) {
      if (this.destroyed) throw new Error('Destroyed');
      this.setStatus('connecting', `Đang mở phòng trên ${broker.name}...`);
      try {
        connectedClient = await this.connectWithTimeout(
          broker,
          {
            topic: eventsTopic(this.roomCode),
            payload: JSON.stringify(lwtPayload),
            qos: 1,
            retain: false,
          },
          HOST_BROKER_TRY_MS
        );
        chosenBroker = broker;
        break;
      } catch {
        // Fallback to next broker automatically
      }
    }

    if (!connectedClient || !chosenBroker) {
      const msg = 'Không thể kết nối máy chủ MQTT nào. Kiểm tra mạng Wi-Fi / 4G rồi thử lại.';
      this.setStatus('error', msg);
      throw new Error(msg);
    }

    this.client = connectedClient;
    this.broker = chosenBroker;
    this.hasConnectedOnce = true;
    this.callbacks.onBrokerChange?.(chosenBroker);

    this.client.on('reconnect', () => {
      if (this.destroyed || this.leaving) return;
      this.setStatus('reconnecting', `Đang kết nối lại (${this.broker.name})...`);
    });

    this.client.on('offline', () => {
      if (this.destroyed || this.leaving) return;
      this.setStatus('reconnecting', `Mất sóng tạm thời (${this.broker.name})...`);
    });

    this.client.on('connect', () => {
      if (this.destroyed || this.leaving) return;
      this.setStatus('connected', `Online · ${this.broker.name}`);
      this.client?.subscribe(toHostTopic(this.roomCode), { qos: 1 });
      this.publishHostMeta();
      this.publishDirectoryEntry();
    });

    this.client.on('message', (topic, payload) => {
      if (this.destroyed || this.leaving) return;
      if (topic !== toHostTopic(this.roomCode)) return;
      this.handleIncomingHostMessage(payload.toString('utf8'));
    });

    this.client.on('error', () => {
      // Transient public broker error handled by reconnect
    });

    this.client.subscribe(toHostTopic(this.roomCode), { qos: 1 });
    this.publishHostMeta();
    this.publishDirectoryEntry();
    this.startDirectoryHeartbeat();
    this.attachBrowserLifecycleListeners();
    this.setStatus('connected', `Online · ${this.broker.name}`);

    return { roomCode: this.roomCode, brokerIdx: chosenBroker.id };
  }

  private handleIncomingHostMessage(raw: string): void {
    const env = safeParseJson<ToHostEnvelope>(raw);
    if (!env || typeof env.fromId !== 'string' || typeof env.type !== 'string') return;
    if (env.fromId === this.myId) return; // Ignore self
    if (!this.recordMsgId(env.msgId)) return; // QoS 1 dedup

    const secret = typeof env.clientSecret === 'string' ? env.clientSecret : '';

    if (env.type === 'HELLO') {
      const p = (env.payload ?? {}) as { name?: string; avatarId?: number };
      const knownSecret = this.clientSecrets.get(env.fromId);
      if (knownSecret && knownSecret !== secret) {
        this.sendPrivateToClient(env.fromId, secret, {
          type: 'ERROR',
          message: 'Phiên người chơi bị trùng trong phòng. Vui lòng mở tab mới để tham gia.',
          ts: Date.now(),
        });
        return;
      }
      if (secret) {
        this.clientSecrets.set(env.fromId, secret);
      }
      if (knownSecret && knownSecret === secret) {
        this.callbacks.onClientReconnect?.(env.fromId, secret);
      }
      this.callbacks.onClientJoin?.(
        env.fromId,
        typeof p.name === 'string' ? p.name : 'Khách',
        typeof p.avatarId === 'number' ? p.avatarId : 0,
        secret
      );
      return;
    }

    // Require matching secret for all subsequent player messages (anti-spoofing!)
    const expectedSecret = this.clientSecrets.get(env.fromId);
    if (!expectedSecret || expectedSecret !== secret) return;

    if (env.type === 'PING') {
      this.sendPrivateToClient(env.fromId, expectedSecret, {
        type: 'PONG',
        pingTs: env.ts,
        ts: Date.now(),
      });
      return;
    }

    if (env.type === 'SYNC_REQUEST') {
      this.callbacks.onClientReconnect?.(env.fromId, expectedSecret);
      this.callbacks.onClientSyncRequest?.(env.fromId);
      return;
    }

    if (env.type === 'ACTION') {
      const action = env.payload as GameAction | undefined;
      if (!action || typeof action !== 'object') return;
      if ('playerId' in action && action.playerId !== env.fromId) return; // Anti-impersonation
      this.callbacks.onClientAction?.(env.fromId, action);
      return;
    }

    if (env.type === 'LEAVE') {
      const p = (env.payload ?? {}) as { reason?: LeaveReason };
      const reason: LeaveReason = p.reason === 'tab_close' ? 'tab_close' : 'manual';
      this.callbacks.onClientLeave?.(env.fromId, reason, false);
      return;
    }

    if (env.type === 'DISCONNECT_LWT') {
      this.callbacks.onClientLeave?.(env.fromId, 'disconnect', true);
    }
  }

  public updateHostMeta(meta: Partial<HostMetaInput>): void {
    if (this.role !== 'host' || !this.hostMeta) return;
    this.hostMeta = { ...this.hostMeta, ...meta };
    this.publishHostMeta();
    this.publishDirectoryEntry();
  }

  private publishHostMeta(): void {
    if (this.role !== 'host' || !this.hostMeta || !this.client || this.destroyed || this.leaving) return;
    const payload: RoomMetaPayload = {
      hostId: this.myId,
      roomName: this.hostMeta.roomName,
      status: this.hostMeta.status,
      createdAt: this.hostCreatedAt,
      brokerIdx: this.broker.id,
    };
    this.publishJson(metaTopic(this.roomCode), payload, { qos: 1, retain: true });
  }

  private publishDirectoryEntry(): void {
    if (this.role !== 'host' || !this.hostMeta || !this.client || this.destroyed || this.leaving) return;
    if (!this.hostMeta.isPublic) {
      try {
        this.client.publish(directoryTopic(this.roomCode), '', { qos: 1, retain: true });
      } catch {
        // ignore
      }
      return;
    }
    const entry: DirectoryRoomEntry = {
      roomCode: this.roomCode,
      roomName: this.hostMeta.roomName,
      hostName: this.hostMeta.hostName,
      hostAvatar: this.hostMeta.hostAvatar,
      modeLabel: this.hostMeta.modeLabel,
      playerCount: this.hostMeta.playerCount,
      maxPlayers: this.hostMeta.maxPlayers,
      status: this.hostMeta.status,
      brokerIdx: this.broker.id,
      updatedAt: Date.now(),
    };
    this.publishJson(directoryTopic(this.roomCode), entry, { qos: 1, retain: true });
  }

  private startDirectoryHeartbeat(): void {
    if (this.dirHeartbeatTimer !== null) {
      window.clearInterval(this.dirHeartbeatTimer);
    }
    this.dirHeartbeatTimer = window.setInterval(() => {
      this.publishDirectoryEntry();
    }, DIRECTORY_HEARTBEAT_MS);
  }

  public removeKnownClient(playerId: string): void {
    this.clientSecrets.delete(playerId);
  }

  private sendPrivateToClient(clientId: string, clientSecret: string, msg: PrivateServerMessage): void {
    if (this.role !== 'host' || !this.client || this.destroyed) return;
    this.publishJson(privateViewTopic(this.roomCode, clientId, clientSecret), msg, { qos: 1, retain: false });
  }

  public sendWelcome(playerId: string, view: SanitizedGameView): void {
    const secret = this.clientSecrets.get(playerId);
    if (!secret) return;
    this.sendPrivateToClient(playerId, secret, {
      type: 'WELCOME',
      playerId,
      roomName: this.hostMeta?.roomName || `Phòng ${this.roomCode}`,
      view,
      ts: Date.now(),
    });
  }

  public sendErrorToClient(playerId: string, message: string): void {
    const secret = this.clientSecrets.get(playerId);
    if (!secret) return;
    this.sendPrivateToClient(playerId, secret, {
      type: 'ERROR',
      message,
      ts: Date.now(),
    });
  }

  public sendErrorAndSync(playerId: string, message: string, view: SanitizedGameView): void {
    const secret = this.clientSecrets.get(playerId);
    if (!secret) return;
    this.sendPrivateToClient(playerId, secret, {
      type: 'ERROR',
      message,
      view,
      ts: Date.now(),
    });
  }

  public broadcastSanitized(
    getViewForPlayer: (playerId: string) => SanitizedGameView,
    events: GameEvent[],
    side: 'light' | 'dark',
    lastPlayedBy: string | null
  ): void {
    if (this.role !== 'host' || !this.client || this.destroyed) return;

    // 1. Send private sanitized view (+ full events containing own drawn cards) to each client's secret topic
    for (const [pid, secret] of this.clientSecrets.entries()) {
      const personalView = getViewForPlayer(pid);
      const personalEvents = events.map((ev) => {
        if (ev.type === 'CARDS_DRAWN' && ev.cards && ev.playerId !== pid) {
          const { cards: _hidden, ...rest } = ev;
          return rest;
        }
        return ev;
      });
      this.sendPrivateToClient(pid, secret, {
        type: 'STATE_SYNC',
        view: personalView,
        events: personalEvents,
        ts: Date.now(),
      });
    }

    // 2. Also publish sanitized shared game events (strictly no secret drawn card identities) on /events
    const safePublic = sanitizeEventsForPublic(events);
    if (safePublic.length > 0) {
      this.publishSharedEvent({
        type: 'GAME_EVENTS',
        events: safePublic,
        side,
        lastPlayedBy,
        ts: Date.now(),
      });
    }
  }

  public publishSharedEvent(ev: SharedRoomEvent): void {
    if (!this.client || this.destroyed) return;
    this.publishJson(eventsTopic(this.roomCode), ev, { qos: 1, retain: false });
  }

  /**
   * Probe a single broker for the room's retained meta topic.
   */
  private probeBrokerForRoom(
    broker: MqttBrokerConfig,
    roomCode: string,
    playerId: string
  ): Promise<{ client: MqttClient; meta: RoomMetaPayload } | null> {
    return new Promise((resolve) => {
      let settled = false;
      let client: MqttClient | null = null;
      const finish = (result: { client: MqttClient; meta: RoomMetaPayload } | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (!result && client) {
          try {
            client.removeAllListeners();
            client.on('error', () => {});
            client.end(true);
          } catch {
            // ignore
          }
        }
        resolve(result);
      };

      const lwtEnvelope: ToHostEnvelope = {
        msgId: `lwt_${randomHex(8)}`,
        fromId: playerId,
        clientSecret: this.mySecret,
        type: 'DISCONNECT_LWT',
        ts: Date.now(),
      };

      try {
        client = mqtt.connect(broker.url, {
          clientId: makeMqttClientId(),
          clean: true,
          connectTimeout: CLIENT_PROBE_TRY_MS,
          reconnectPeriod: 0, // Do not retry during probe
          keepalive: KEEPALIVE_SEC,
          protocolVersion: 4,
          will: {
            topic: toHostTopic(roomCode),
            payload: JSON.stringify(lwtEnvelope),
            qos: 1,
            retain: false,
          },
        });
      } catch {
        finish(null);
        return;
      }

      const timer = window.setTimeout(() => finish(null), CLIENT_PROBE_TRY_MS);
      const targetMetaTopic = metaTopic(roomCode);

      client.once('connect', () => {
        if (settled || !client) return;
        client.subscribe(targetMetaTopic, { qos: 1 });
      });

      client.on('message', (topic, payload) => {
        if (settled || topic !== targetMetaTopic || !client) return;
        const text = payload.toString('utf8').trim();
        if (!text) {
          finish(null);
          return;
        }
        const meta = safeParseJson<RoomMetaPayload>(text);
        if (meta && typeof meta.hostId === 'string') {
          finish({ client, meta });
        } else {
          finish(null);
        }
      });

      client.once('error', () => finish(null));
    });
  }

  public async joinRoom(
    roomCode: string,
    playerId: string,
    name: string,
    avatarId: number,
    preferredBrokerIdx?: number | null
  ): Promise<{ roomCode: string; brokerIdx: number }> {
    this.role = 'client';
    this.roomCode = roomCode.toUpperCase();
    this.myId = playerId;
    this.hasConnectedOnce = false;

    const hasPreferred =
      typeof preferredBrokerIdx === 'number' &&
      Number.isFinite(preferredBrokerIdx) &&
      preferredBrokerIdx >= 0 &&
      preferredBrokerIdx < MQTT_BROKERS.length;

    const candidates = hasPreferred
      ? [MQTT_BROKERS[preferredBrokerIdx]]
      : MQTT_BROKERS;

    let found: { broker: MqttBrokerConfig; client: MqttClient; meta: RoomMetaPayload } | null = null;

    if (hasPreferred) {
      const target = candidates[0];
      this.setStatus('connecting', `Đang vào phòng ${this.roomCode} (${target.name})...`);
      const lwtEnvelope: ToHostEnvelope = {
        msgId: `lwt_${randomHex(8)}`,
        fromId: playerId,
        clientSecret: this.mySecret,
        type: 'DISCONNECT_LWT',
        ts: Date.now(),
      };
      try {
        const directClient = await this.connectWithTimeout(
          target,
          {
            topic: toHostTopic(this.roomCode),
            payload: JSON.stringify(lwtEnvelope),
            qos: 1,
            retain: false,
          },
          CONNECT_TIMEOUT_MS
        );
        // Check meta briefly to confirm room still exists on that broker
        const metaCheck = await new Promise<RoomMetaPayload | null>((resolve) => {
          let done = false;
          const finish = (m: RoomMetaPayload | null) => {
            if (done) return;
            done = true;
            window.clearTimeout(t);
            directClient.removeListener('message', onMsg);
            resolve(m);
          };
          const t = window.setTimeout(() => finish(null), 3200);
          const onMsg = (topic: string, payload: Buffer) => {
            if (topic !== metaTopic(this.roomCode)) return;
            const parsed = safeParseJson<RoomMetaPayload>(payload.toString('utf8').trim());
            finish(parsed && typeof parsed.hostId === 'string' ? parsed : null);
          };
          directClient.on('message', onMsg);
          directClient.subscribe(metaTopic(this.roomCode), { qos: 1 });
        });
        if (metaCheck) {
          found = { broker: target, client: directClient, meta: metaCheck };
        } else {
          try {
            directClient.removeAllListeners();
            directClient.on('error', () => {});
            directClient.end(true);
          } catch {
            // ignore
          }
        }
      } catch {
        // Fall through to error
      }
    } else {
      for (const broker of candidates) {
        if (this.destroyed) throw new Error('Destroyed');
        this.setStatus('connecting', `Đang dò phòng ${this.roomCode} trên ${broker.name}...`);
        const probe = await this.probeBrokerForRoom(broker, this.roomCode, playerId);
        if (probe) {
          found = { broker, client: probe.client, meta: probe.meta };
          break;
        }
      }
    }

    if (!found) {
      const msg = `Không tìm thấy phòng ${this.roomCode}. Kiểm tra mã phòng hoặc xem chủ phòng đã đóng chưa.`;
      this.setStatus('error', msg);
      throw new Error(msg);
    }

    this.client = found.client;
    this.broker = found.broker;
    this.hasConnectedOnce = true;
    this.callbacks.onBrokerChange?.(found.broker);

    // Enable auto-reconnect on the established room connection for 4G resilience
    this.client.options.reconnectPeriod = RECONNECT_PERIOD_MS;

    const myPrivateTopic = privateViewTopic(this.roomCode, this.myId, this.mySecret);
    const sharedTopic = eventsTopic(this.roomCode);

    this.client.on('reconnect', () => {
      if (this.destroyed || this.leaving) return;
      this.setStatus('reconnecting', `Đang kết nối lại (${this.broker.name})...`);
    });

    this.client.on('offline', () => {
      if (this.destroyed || this.leaving) return;
      this.setStatus('reconnecting', `Mất sóng tạm thời (${this.broker.name})...`);
    });

    this.client.on('connect', () => {
      if (this.destroyed || this.leaving || !this.client) return;
      this.setStatus('connected', `Online · ${this.broker.name}`);
      this.client.subscribe([myPrivateTopic, sharedTopic], { qos: 1 }, () => {
        if (this.hasConnectedOnce) {
          this.sendToHost('SYNC_REQUEST');
        }
      });
    });

    this.client.on('message', (topic, payload) => {
      if (this.destroyed || this.leaving) return;
      const text = payload.toString('utf8');
      if (topic === myPrivateTopic) {
        this.handlePrivateServerMessage(text);
      } else if (topic === sharedTopic) {
        this.handleSharedEventMessage(text);
      }
    });

    this.client.on('error', () => {
      // Handled by reconnect
    });

    // Subscribe private view + shared events, then announce HELLO!
    await new Promise<void>((resolve) => {
      this.client?.subscribe([myPrivateTopic, sharedTopic], { qos: 1 }, () => resolve());
      window.setTimeout(resolve, 1500);
    });

    this.sendToHost('HELLO', { name, avatarId });
    this.startPingLoop();
    this.attachBrowserLifecycleListeners();
    this.setStatus('connected', `Online · ${this.broker.name}`);

    return { roomCode: this.roomCode, brokerIdx: found.broker.id };
  }

  private handlePrivateServerMessage(raw: string): void {
    const msg = safeParseJson<PrivateServerMessage>(raw);
    if (!msg) return;
    switch (msg.type) {
      case 'WELCOME':
        this.callbacks.onWelcome?.(msg.playerId, msg.roomName, msg.view);
        break;
      case 'STATE_SYNC':
        this.callbacks.onStateSync?.(msg.view, msg.events ?? []);
        break;
      case 'PONG': {
        const rtt = Math.max(1, Date.now() - msg.pingTs);
        this.callbacks.onPingUpdate?.(rtt);
        break;
      }
      case 'ERROR':
        this.callbacks.onError?.(msg.message);
        if (msg.view) {
          this.callbacks.onStateSync?.(msg.view, []);
        }
        break;
    }
  }

  private handleSharedEventMessage(raw: string): void {
    const ev = safeParseJson<SharedRoomEvent>(raw);
    if (!ev || typeof ev.type !== 'string') return;
    if (ev.type === 'HOST_LEFT') {
      this.callbacks.onHostLeft?.(ev.hostName || 'Chủ phòng', ev.reason || 'manual');
      return;
    }
    this.callbacks.onSharedRoomEvent?.(ev);
  }

  private startPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
    }
    this.pingTimer = window.setInterval(() => {
      if (this.destroyed || this.leaving || !this.client || !this.client.connected) return;
      this.sendToHost('PING');
    }, PING_INTERVAL_MS);
  }

  public sendToHost(type: ToHostMessageType, payload?: unknown, cb?: () => void): void {
    if (this.role !== 'client' || !this.client || this.destroyed) {
      cb?.();
      return;
    }
    const env: ToHostEnvelope = {
      msgId: `${this.myId.slice(0, 4)}_${Date.now().toString(36)}_${randomHex(6)}`,
      fromId: this.myId,
      clientSecret: this.mySecret,
      type,
      payload,
      ts: Date.now(),
    };
    this.publishJson(toHostTopic(this.roomCode), env, { qos: 1, retain: false }, cb);
  }

  public sendActionToHost(action: GameAction): void {
    this.sendToHost('ACTION', action);
  }

  /**
   * Graceful intentional leave:
   * - Client sends LEAVE (qos 1), waits for ack or ~180ms, then closes MQTT connection.
   * - Host broadcasts HOST_LEFT (qos 1), clears retained meta & directory topics, waits ~200ms, then closes.
   */
  public async leaveGracefully(): Promise<void> {
    if (this.destroyed || this.leaving) return;
    this.leaving = true;
    this.stopTimers();
    this.detachBrowserLifecycleListeners();

    const c = this.client;
    if (!c) {
      this.destroy();
      return;
    }

    if (this.role === 'client') {
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        const t = window.setTimeout(finish, 200);
        this.sendToHost('LEAVE', { reason: 'manual' }, () => {
          window.clearTimeout(t);
          window.setTimeout(finish, 40);
        });
      });
    } else if (this.role === 'host') {
      await new Promise<void>((resolve) => {
        let pending = 3;
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        const tick = () => {
          pending -= 1;
          if (pending <= 0) {
            window.clearTimeout(t);
            window.setTimeout(finish, 60);
          }
        };
        const t = window.setTimeout(finish, 260);
        const hostEvt: SharedRoomEvent = {
          type: 'HOST_LEFT',
          hostName: this.hostName,
          reason: 'manual',
          ts: Date.now(),
        };
        try {
          c.publish(eventsTopic(this.roomCode), JSON.stringify(hostEvt), { qos: 1, retain: false }, tick);
          c.publish(directoryTopic(this.roomCode), '', { qos: 1, retain: true }, tick);
          c.publish(metaTopic(this.roomCode), '', { qos: 1, retain: true }, tick);
        } catch {
          finish();
        }
      });
    }

    this.destroy();
  }

  private stopTimers(): void {
    if (this.dirHeartbeatTimer !== null) {
      window.clearInterval(this.dirHeartbeatTimer);
      this.dirHeartbeatTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.leaving = true;
    this.stopTimers();
    this.detachBrowserLifecycleListeners();
    if (this.client) {
      try {
        this.client.removeAllListeners();
        this.client.on('error', () => {});
        this.client.end(true);
      } catch {
        // ignore
      }
      this.client = null;
    }
    this.clientSecrets.clear();
    this.role = 'idle';
  }
}
