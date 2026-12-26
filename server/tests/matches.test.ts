import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { state, mockPrisma } = vi.hoisted(() => {
  const state = {
    match: {
      id: 'demo',
      title: 'Mumbai Mavericks vs Bengaluru Blazers',
      venue: 'Wankhede Stadium, Mumbai',
      format: 'T20',
      oversLimit: 2,
      status: 'live' as 'live' | 'completed',
      currentInnings: 1,
      resultText: null as string | null,
      teamAId: 'team_a',
      teamBId: 'team_b',
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    teamA: {
      id: 'team_a',
      name: 'Mumbai Mavericks',
      shortName: 'MM',
      primaryColor: '#0284c7',
      players: [
        { id: 'a1', name: 'Rohan Sharma', shortName: 'R. Sharma', role: 'batter', battingOrder: 1, teamId: 'team_a' },
        { id: 'a2', name: 'Ishan Verma', shortName: 'I. Verma', role: 'wicket_keeper', battingOrder: 2, teamId: 'team_a' },
        { id: 'a3', name: 'Jasprit Rao', shortName: 'J. Rao', role: 'bowler', battingOrder: 3, teamId: 'team_a' },
      ],
    },
    teamB: {
      id: 'team_b',
      name: 'Bengaluru Blazers',
      shortName: 'BB',
      primaryColor: '#dc2626',
      players: [
        { id: 'b1', name: 'Virat Kohli', shortName: 'V. Kohli', role: 'batter', battingOrder: 1, teamId: 'team_b' },
        { id: 'b2', name: 'Phil Salt', shortName: 'P. Salt', role: 'wicket_keeper', battingOrder: 2, teamId: 'team_b' },
        { id: 'b3', name: 'Josh Hazlewood', shortName: 'J. Hazlewood', role: 'bowler', battingOrder: 3, teamId: 'team_b' },
      ],
    },
    innings: [
      {
        id: 'inn_1',
        matchId: 'demo',
        inningsNumber: 1,
        battingTeamId: 'team_a',
        bowlingTeamId: 'team_b',
        status: 'in_progress' as 'pending' | 'in_progress' | 'completed',
        target: null as number | null,
      },
      {
        id: 'inn_2',
        matchId: 'demo',
        inningsNumber: 2,
        battingTeamId: 'team_b',
        bowlingTeamId: 'team_a',
        status: 'pending' as 'pending' | 'in_progress' | 'completed',
        target: null as number | null,
      },
    ],
    balls: [] as Array<Record<string, unknown>>,
  };

  function findPlayer(id: string) {
    return [...state.teamA.players, ...state.teamB.players].find((p) => p.id === id) ?? null;
  }

  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
    match: {
      findMany: vi.fn(async () => [
        {
          ...state.match,
          teamA: state.teamA,
          teamB: state.teamB,
          innings: state.innings,
          balls: state.balls,
        },
      ]),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id !== 'demo') return null;
        return {
          ...state.match,
          teamA: state.teamA,
          teamB: state.teamB,
          innings: state.innings,
          balls: state.balls,
        };
      }),
      update: vi.fn(async ({ data }: { data: Partial<typeof state.match> }) => {
        Object.assign(state.match, data, { updatedAt: new Date() });
        return state.match;
      }),
    },
    innings: {
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const target = state.innings.find((i) => i.id === where.id);
        if (target) Object.assign(target, data);
        return target;
      }),
      updateMany: vi.fn(async ({ where, data }: { where: { inningsNumber: number }; data: Record<string, unknown> }) => {
        for (const inn of state.innings) {
          if (inn.inningsNumber === where.inningsNumber) Object.assign(inn, data);
        }
        return { count: 1 };
      }),
    },
    ball: {
      findMany: vi.fn(
        async ({ where }: { where: { matchId: string; inningsNumber?: number; seq?: { gt: number } } }) => {
          return state.balls
            .filter((b) => b.matchId === where.matchId)
            .filter((b) => (where.inningsNumber ? b.inningsNumber === where.inningsNumber : true))
            .filter((b) => (where.seq?.gt !== undefined ? (b.seq as number) > where.seq.gt : true))
            .sort((a, b) => (a.seq as number) - (b.seq as number));
        }
      ),
      findFirst: vi.fn(async () => {
        if (state.balls.length === 0) return null;
        return [...state.balls].sort((a, b) => (b.seq as number) - (a.seq as number))[0];
      }),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return state.balls.find((b) => b.id === where.id) ?? null;
      }),
      updateMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const seq = data.seq as number;
        if (state.balls.some((b) => b.matchId === data.matchId && b.seq === seq)) {
          throw new Error('Unique constraint failed on (match_id, seq)');
        }
        const ball = {
          id: `ball_${seq}`,
          ...data,
          commentary: null,
          createdAt: new Date(),
          batter: findPlayer(data.batterId as string),
          nonStriker: findPlayer(data.nonStrikerId as string),
          bowler: findPlayer(data.bowlerId as string),
          dismissedPlayer: data.dismissedPlayerId ? findPlayer(data.dismissedPlayerId as string) : null,
        };
        state.balls.push(ball);
        return ball;
      }),
      deleteMany: vi.fn(async () => {
        const count = state.balls.length;
        state.balls = [];
        return { count };
      }),
    },
    prediction: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
  };

  return { state, mockPrisma };
});

vi.mock('../src/lib/prisma.js', () => ({ prisma: mockPrisma }));

import { createApp } from '../src/app.js';
import { recordDelivery } from '../src/services/match.service.js';
import { runSimulatorTick } from '../src/services/simulator.service.js';

const app = createApp();

describe('Phase 2 Match APIs, Sequence Ordering & Simulator', () => {
  beforeEach(() => {
    state.balls = [];
    state.match.status = 'live';
    state.match.currentInnings = 1;
    state.match.resultText = null;
    state.innings[0].status = 'in_progress';
    state.innings[0].target = null;
    state.innings[1].status = 'pending';
    state.innings[1].target = null;
  });

  it('lists matches via GET /api/matches', async () => {
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(res.body.matches).toHaveLength(1);
    expect(res.body.matches[0].id).toBe('demo');
  });

  it('returns 404 for unknown match on GET /api/matches/:id', async () => {
    const res = await request(app).get('/api/matches/non-existent');
    expect(res.status).toBe(404);
  });

  it('persists deliveries with monotonically increasing seq and returns balls since seq', async () => {
    await recordDelivery('demo', { batRuns: 4, extraType: 'none' });
    await recordDelivery('demo', { batRuns: 0, extraRuns: 0, extraType: 'wide' });
    await recordDelivery('demo', { batRuns: 6, extraType: 'none' });

    const allRes = await request(app).get('/api/matches/demo/balls?since=0');
    expect(allRes.status).toBe(200);
    expect(allRes.body.balls.map((b: { seq: number }) => b.seq)).toEqual([1, 2, 3]);

    const sinceRes = await request(app).get('/api/matches/demo/balls?since=1');
    expect(sinceRes.status).toBe(200);
    expect(sinceRes.body.balls.map((b: { seq: number }) => b.seq)).toEqual([2, 3]);

    const detailRes = await request(app).get('/api/matches/demo');
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.match.latestSeq).toBe(3);
    expect(detailRes.body.match.inningsDetails[0].totalRuns).toBe(11);
    expect(detailRes.body.match.inningsDetails[0].overs).toBe('0.2');
  });

  it('rejects invalid since query parameter with 400', async () => {
    const res = await request(app).get('/api/matches/demo/balls?since=-5');
    expect(res.status).toBe(400);
  });

  it('generates balls on simulator tick and loops when match completes', async () => {
    await runSimulatorTick();
    expect(state.balls).toHaveLength(1);

    state.match.status = 'completed';
    await runSimulatorTick();
    expect(state.balls).toHaveLength(0);
    expect(state.match.status).toBe('live');
  });
});
