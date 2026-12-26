import http from 'node:http';
import type { BallEvent, WsBallMessage, WsReplayCompleteMessage } from '@krikbuzz/shared';
import jwt from 'jsonwebtoken';
import { io as createClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { ballsStore, mockPrisma } = vi.hoisted(() => {
  const ballsStore: Array<Record<string, unknown>> = [];
  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    match: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id !== 'demo') return null;
        return { id: 'demo' };
      }),
    },
    ball: {
      findMany: vi.fn(async ({ where }: { where: { matchId: string; seq?: { gt: number } } }) => {
        return ballsStore
          .filter((b) => b.matchId === where.matchId)
          .filter((b) => (where.seq?.gt !== undefined ? (b.seq as number) > where.seq.gt : true))
          .sort((a, b) => (a.seq as number) - (b.seq as number));
      }),
    },
  };
  return { ballsStore, mockPrisma };
});

vi.mock('../src/lib/prisma.js', () => ({ prisma: mockPrisma }));

import { env } from '../src/config/env.js';
import { InMemoryBus } from '../src/realtime/pubsub.js';
import { RealtimeServer } from '../src/realtime/socketServer.js';

function makeBallEvent(seq: number): BallEvent {
  return {
    id: `ball_${seq}`,
    matchId: 'demo',
    inningsNumber: 1,
    seq,
    overNumber: Math.floor((seq - 1) / 6),
    ballNumber: ((seq - 1) % 6) + 1,
    batterId: 'a1',
    batterName: 'R. Sharma',
    nonStrikerId: 'a2',
    nonStrikerName: 'I. Verma',
    bowlerId: 'b3',
    bowlerName: 'J. Hazlewood',
    runsScored: seq % 2 === 0 ? 4 : 1,
    extras: 0,
    extraType: 'none',
    totalRuns: seq % 2 === 0 ? 4 : 1,
    isLegalDelivery: true,
    isWicket: false,
    wicketType: 'none',
    createdAt: new Date().toISOString(),
  };
}

function pushDbBall(seq: number): BallEvent {
  const b = makeBallEvent(seq);
  ballsStore.push({
    ...b,
    createdAt: new Date(b.createdAt),
    batter: { shortName: b.batterName },
    nonStriker: { shortName: b.nonStrikerName },
    bowler: { shortName: b.bowlerName },
    dismissedPlayer: null,
  });
  return b;
}

async function startTestServer(bus?: InMemoryBus) {
  const httpServer = http.createServer();
  const realtime = await RealtimeServer.create(httpServer, { bus });
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const addr = httpServer.address() as { port: number };
  return {
    url: `http://127.0.0.1:${addr.port}`,
    httpServer,
    realtime,
  };
}

async function connectClient(
  url: string,
  opts: { matchId?: string; since?: number; token?: string } = {}
): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const client = createClient(url, {
      path: '/ws',
      transports: ['websocket'],
      reconnection: false,
      query: {
        matchId: opts.matchId ?? 'demo',
        since: String(opts.since ?? 0),
      },
      auth: opts.token ? { token: opts.token } : undefined,
    });

    client.once('connect', () => resolve(client));
    client.once('connect_error', (err) => reject(err));
  });
}

describe('Phase 3 Realtime WebSockets, Replay & Multi-Instance', () => {
  const cleanupFns: Array<() => Promise<void>> = [];

  beforeEach(() => {
    ballsStore.length = 0;
  });

  afterEach(async () => {
    while (cleanupFns.length > 0) {
      const fn = cleanupFns.pop()!;
      await fn();
    }
  });

  it('rejects invalid JWT tokens on /ws handshake and accepts valid tokens', async () => {
    const srv = await startTestServer();
    cleanupFns.push(async () => {
      await srv.realtime.close();
      srv.httpServer.close();
    });

    await expect(connectClient(srv.url, { token: 'invalid.jwt.token' })).rejects.toThrow();

    const validToken = jwt.sign(
      { sub: 'u1', email: 'fan@example.com', role: 'fan', name: 'Fan' },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const client = await connectClient(srv.url, { token: validToken });
    cleanupFns.push(async () => {
      client.disconnect();
    });
    expect(client.connected).toBe(true);
  });

  it('replays missed balls in ascending order before delivering live balls without duplicates', async () => {
    pushDbBall(1);
    pushDbBall(2);
    pushDbBall(3);
    pushDbBall(4);

    const srv = await startTestServer();
    cleanupFns.push(async () => {
      await srv.realtime.close();
      srv.httpServer.close();
    });

    const receivedSeqs: number[] = [];
    const client = createClient(srv.url, {
      path: '/ws',
      transports: ['websocket'],
      reconnection: false,
      query: { matchId: 'demo', since: '1' },
    });
    cleanupFns.push(async () => {
      client.disconnect();
    });

    client.on('ball', (msg: WsBallMessage) => {
      expect(msg.type).toBe('ball');
      receivedSeqs.push(msg.seq);
    });

    await new Promise<void>((resolve) => {
      client.once('replay_complete', (info: WsReplayCompleteMessage) => {
        expect(info.latestSeq).toBe(4);
        expect(info.replayedCount).toBe(3);
        resolve();
      });
    });

    expect(receivedSeqs).toEqual([2, 3, 4]);

    // Broadcast live ball 5 (and duplicate 4)
    const livePromise = new Promise<void>((resolve) => {
      client.on('ball', (msg: WsBallMessage) => {
        if (msg.seq === 5) resolve();
      });
    });

    await srv.realtime.publishBall(makeBallEvent(4)); // duplicate should be discarded
    await srv.realtime.publishBall(makeBallEvent(5));
    await livePromise;

    expect(receivedSeqs).toEqual([2, 3, 4, 5]);
  });

  it('delivers a ball to 50 concurrent WebSocket clients within 1 second', async () => {
    const srv = await startTestServer();
    cleanupFns.push(async () => {
      await srv.realtime.close();
      srv.httpServer.close();
    });

    const clients = await Promise.all(
      Array.from({ length: 50 }, () => connectClient(srv.url, { matchId: 'demo', since: 0 }))
    );
    cleanupFns.push(async () => {
      for (const c of clients) c.disconnect();
    });

    const start = Date.now();
    const deliveryPromises = clients.map(
      (c) =>
        new Promise<WsBallMessage>((resolve) => {
          c.once('ball', (msg: WsBallMessage) => resolve(msg));
        })
    );

    await srv.realtime.publishBall(makeBallEvent(1));
    const messages = await Promise.all(deliveryPromises);
    const elapsedMs = Date.now() - start;

    expect(messages).toHaveLength(50);
    expect(messages.every((m) => m.type === 'ball' && m.seq === 1)).toBe(true);
    expect(elapsedMs).toBeLessThan(1000);
  });

  it('distributes ball events across multiple backend instances via shared bus', async () => {
    const sharedBus = new InMemoryBus();
    const srvA = await startTestServer(sharedBus);
    const srvB = await startTestServer(sharedBus);
    cleanupFns.push(async () => {
      await srvA.realtime.close();
      await srvB.realtime.close();
      srvA.httpServer.close();
      srvB.httpServer.close();
      await sharedBus.close();
    });

    const clientOnB = await connectClient(srvB.url, { matchId: 'demo', since: 0 });
    cleanupFns.push(async () => {
      clientOnB.disconnect();
    });

    const received = new Promise<WsBallMessage>((resolve) => {
      clientOnB.once('ball', (msg: WsBallMessage) => resolve(msg));
    });

    // Publish from Instance A -> must arrive on Client connected to Instance B
    await srvA.realtime.publishBall(makeBallEvent(99));
    const msg = await received;

    expect(msg.type).toBe('ball');
    expect(msg.seq).toBe(99);
  });
});
