import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { store, mockPrisma } = vi.hoisted(() => {
  const store = {
    match: {
      id: 'demo',
      oversLimit: 20,
      status: 'live' as 'live' | 'completed',
      innings: [
        { inningsNumber: 1, status: 'in_progress' as 'in_progress' | 'completed' },
        { inningsNumber: 2, status: 'pending' as 'pending' | 'in_progress' | 'completed' },
      ],
    },
    balls: [] as Array<{
      matchId: string;
      inningsNumber: number;
      overNumber: number;
      totalRuns: number;
      isLegalDelivery: boolean;
    }>,
    users: new Map<string, { id: string; name: string }>([
      ['u1', { id: 'u1', name: 'Alice' }],
      ['u2', { id: 'u2', name: 'Bob' }],
      ['u3', { id: 'u3', name: 'Charlie' }],
    ]),
    predictions: [] as Array<{
      id: string;
      matchId: string;
      userId: string;
      inningsNumber: number;
      overNumber: number;
      bucket: string;
      status: 'pending' | 'settled';
      actualRuns: number | null;
      actualBucket: string | null;
      pointsAwarded: number;
      createdAt: Date;
      settledAt: Date | null;
    }>,
    seq: 1,
  };

  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
    match: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id !== 'demo') return null;
        return store.match;
      }),
    },
    ball: {
      count: vi.fn(
        async ({
          where,
        }: {
          where: { matchId: string; inningsNumber: number; isLegalDelivery: boolean };
        }) =>
          store.balls.filter(
            (b) =>
              b.matchId === where.matchId &&
              b.inningsNumber === where.inningsNumber &&
              b.isLegalDelivery === where.isLegalDelivery
          ).length
      ),
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: { matchId: string; inningsNumber: number; overNumber: number };
        }) =>
          store.balls.filter(
            (b) =>
              b.matchId === where.matchId &&
              b.inningsNumber === where.inningsNumber &&
              b.overNumber === where.overNumber
          )
      ),
    },
    prediction: {
      findUnique: vi.fn(
        async ({
          where,
        }: {
          where: {
            matchId_userId_inningsNumber_overNumber: {
              matchId: string;
              userId: string;
              inningsNumber: number;
              overNumber: number;
            };
          };
        }) => {
          const k = where.matchId_userId_inningsNumber_overNumber;
          return (
            store.predictions.find(
              (p) =>
                p.matchId === k.matchId &&
                p.userId === k.userId &&
                p.inningsNumber === k.inningsNumber &&
                p.overNumber === k.overNumber
            ) ?? null
          );
        }
      ),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const created = {
          id: `pred_${store.seq++}`,
          matchId: data.matchId as string,
          userId: data.userId as string,
          inningsNumber: data.inningsNumber as number,
          overNumber: data.overNumber as number,
          bucket: data.bucket as string,
          status: 'pending' as const,
          actualRuns: null,
          actualBucket: null,
          pointsAwarded: 0,
          createdAt: new Date(),
          settledAt: null,
        };
        store.predictions.push(created);
        return created;
      }),
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: {
            matchId: string;
            userId?: string;
            inningsNumber?: number;
            overNumber?: number;
            status?: string;
          };
        }) =>
          store.predictions
            .filter((p) => p.matchId === where.matchId)
            .filter((p) => (where.userId ? p.userId === where.userId : true))
            .filter((p) => (where.inningsNumber ? p.inningsNumber === where.inningsNumber : true))
            .filter((p) => (where.overNumber ? p.overNumber === where.overNumber : true))
            .filter((p) => (where.status ? p.status === where.status : true))
            .map((p) => ({
              ...p,
              user: store.users.get(p.userId) ?? { id: p.userId, name: 'Unknown' },
            }))
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string; status: string };
          data: Record<string, unknown>;
        }) => {
          const target = store.predictions.find(
            (p) => p.id === where.id && p.status === where.status
          );
          if (!target) return { count: 0 };
          Object.assign(target, data);
          return { count: 1 };
        }
      ),
    },
  };

  return { store, mockPrisma };
});

vi.mock('../src/lib/prisma.js', () => ({ prisma: mockPrisma }));

import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import {
  calculatePredictionPoints,
  settleOverPredictions,
} from '../src/services/prediction.service.js';

const app = createApp();

function tokenFor(userId: string, name: string) {
  return jwt.sign({ sub: userId, email: `${userId}@example.com`, role: 'fan', name }, env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

describe('Phase 4 Predictions & Leaderboard', () => {
  beforeEach(() => {
    store.balls = [];
    store.predictions = [];
    store.match.status = 'live';
    store.seq = 1;
  });

  it('scores exact (10), adjacent (3), and non-adjacent (0) buckets accurately', () => {
    expect(calculatePredictionPoints('6-10', 8)).toEqual({ actualBucket: '6-10', points: 10 });
    expect(calculatePredictionPoints('0-5', 7)).toEqual({ actualBucket: '6-10', points: 3 });
    expect(calculatePredictionPoints('11+', 9)).toEqual({ actualBucket: '6-10', points: 3 });
    expect(calculatePredictionPoints('0-5', 14)).toEqual({ actualBucket: '11+', points: 0 });
  });

  it('requires authentication and enforces one prediction per fan per over', async () => {
    const unauth = await request(app)
      .post('/api/matches/demo/predictions')
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(unauth.status).toBe(401);

    const token = tokenFor('u1', 'Alice');
    const first = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(first.status).toBe(201);

    const dup = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '11+' });
    expect(dup.status).toBe(409);
  });

  it('locks predictions once the over has started', async () => {
    // Bowl 1 legal ball in Over 1 (overNumber 0) -> Over 1 is now locked!
    store.balls.push({
      matchId: 'demo',
      inningsNumber: 1,
      overNumber: 0,
      totalRuns: 4,
      isLegalDelivery: true,
    });

    const token = tokenFor('u1', 'Alice');
    const lockedRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(lockedRes.status).toBe(409);

    // Over 2 has not started yet -> allowed
    const openRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(openRes.status).toBe(201);
  });

  it('settles over predictions once without duplicate scoring and ranks leaderboard deterministically', async () => {
    const t1 = tokenFor('u1', 'Alice');
    const t2 = tokenFor('u2', 'Bob');
    const t3 = tokenFor('u3', 'Charlie');

    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${t1}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${t2}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${t3}`)
      .send({ innings: 1, over: 1, bucket: '11+' });

    // Over 1 (0-indexed overNumber 0) scores 12 runs -> '11+'
    store.balls.push(
      { matchId: 'demo', inningsNumber: 1, overNumber: 0, totalRuns: 6, isLegalDelivery: true },
      { matchId: 'demo', inningsNumber: 1, overNumber: 0, totalRuns: 6, isLegalDelivery: true }
    );

    const settledFirst = await settleOverPredictions('demo', 1, 1);
    const settledSecond = await settleOverPredictions('demo', 1, 1);
    expect(settledFirst).toBe(3);
    expect(settledSecond).toBe(0); // prevents duplicate scoring

    const lbRes = await request(app).get('/api/matches/demo/leaderboard');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard).toEqual([
      { rank: 1, userId: 'u3', name: 'Charlie', totalPoints: 10, correctPredictions: 1, participationCount: 1 },
      { rank: 2, userId: 'u1', name: 'Alice', totalPoints: 3, correctPredictions: 0, participationCount: 1 },
      { rank: 3, userId: 'u2', name: 'Bob', totalPoints: 0, correctPredictions: 0, participationCount: 1 },
    ]);
  });
});
