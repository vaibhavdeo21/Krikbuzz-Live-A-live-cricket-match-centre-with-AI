import { EventEmitter } from 'node:events';
import { Redis } from 'ioredis';
import { logger } from '../lib/logger.js';

export type BusMessageHandler = (channel: string, payload: string) => void;

export interface RealtimeBus {
  readonly mode: 'redis' | 'memory';
  publish(channel: string, payload: string): Promise<void>;
  subscribe(channel: string, handler: BusMessageHandler): Promise<void>;
  close(): Promise<void>;
}

export class InMemoryBus implements RealtimeBus {
  public readonly mode = 'memory' as const;
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  async publish(channel: string, payload: string): Promise<void> {
    this.emitter.emit(channel, payload);
  }

  async subscribe(channel: string, handler: BusMessageHandler): Promise<void> {
    this.emitter.on(channel, (payload: string) => handler(channel, payload));
  }

  async close(): Promise<void> {
    this.emitter.removeAllListeners();
  }
}

export class RedisPubSubBus implements RealtimeBus {
  public readonly mode = 'redis' as const;
  private readonly pub: Redis;
  private readonly sub: Redis;
  private readonly handlers = new Map<string, Set<BusMessageHandler>>();

  constructor(redisUrl: string) {
    this.pub = new Redis(redisUrl, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
      retryStrategy: (times: number) => (times > 3 ? null : Math.min(times * 200, 1000)),
    });
    this.sub = new Redis(redisUrl, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
      retryStrategy: (times: number) => (times > 3 ? null : Math.min(times * 200, 1000)),
    });

    this.sub.on('message', (channel: string, payload: string) => {
      const channelHandlers = this.handlers.get(channel);
      if (!channelHandlers) return;
      for (const handler of channelHandlers) {
        handler(channel, payload);
      }
    });
  }

  async connect(): Promise<void> {
    await Promise.all([this.pub.connect(), this.sub.connect()]);
  }

  async publish(channel: string, payload: string): Promise<void> {
    await this.pub.publish(channel, payload);
  }

  async subscribe(channel: string, handler: BusMessageHandler): Promise<void> {
    let set = this.handlers.get(channel);
    const isNewChannel = !set;
    if (!set) {
      set = new Set();
      this.handlers.set(channel, set);
    }
    set.add(handler);
    if (isNewChannel) {
      await this.sub.subscribe(channel);
    }
  }

  async close(): Promise<void> {
    this.handlers.clear();
    await Promise.allSettled([this.pub.quit(), this.sub.quit()]);
  }
}

export async function createRealtimeBus(redisUrl?: string): Promise<RealtimeBus> {
  if (!redisUrl) {
    return new InMemoryBus();
  }

  const redisBus = new RedisPubSubBus(redisUrl);
  try {
    await redisBus.connect();
    logger.info('Connected to Redis Pub/Sub bus');
    return redisBus;
  } catch (error) {
    logger.warn('Redis unavailable; falling back to in-memory realtime bus', {
      error: error instanceof Error ? error.message : String(error),
    });
    await redisBus.close().catch(() => undefined);
    return new InMemoryBus();
  }
}
