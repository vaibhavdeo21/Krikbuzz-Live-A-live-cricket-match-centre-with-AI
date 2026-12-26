import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { state, mockPrisma } = vi.hoisted(() => {
  const teamA = {
    id: 'team_a',
    name: 'Mumbai Mavericks',
    shortName: 'MM',
    primaryColor: '#0284c7',
    players: [
      { id: 'a1', name: 'Rohan Sharma', shortName: 'R. Sharma', role: 'batter', battingOrder: 1, teamId: 'team_a' },
      { id: 'a2', name: 'Ishan Verma', shortName: 'I. Verma', role: 'wicket_keeper', battingOrder: 2, teamId: 'team_a' },
    ],
  };
  const teamB = {
    id: 'team_b',
    name: 'Bengaluru Blazers',
    shortName: 'BB',
    primaryColor: '#dc2626',
    players: [
      { id: 'b3', name: 'Josh Hazlewood', shortName: 'J. Hazlewood', role: 'bowler', battingOrder: 1, teamId: 'team_b' },
    ],
  };

  const state = {
    balls: [
      {
        id: 'ball_1',
        matchId: 'demo',
        inningsId: 'inn_1',
        inningsNumber: 1,
        seq: 1,
        overNumber: 0,
        ballNumber: 1,
        batterId: 'a1',
        nonStrikerId: 'a2',
        bowlerId: 'b3',
        runsScored: 6,
        extras: 0,
        extraType: 'none',
        totalRuns: 6,
        isLegalDelivery: true,
        isWicket: false,
        wicketType: 'none',
        dismissedPlayerId: null,
        commentary: null as string | null,
        createdAt: new Date(),
        batter: teamA.players[0],
        nonStriker: teamA.players[1],
        bowler: teamB.players[0],
        dismissedPlayer: null,
      },
      {
        id: 'ball_2',
        matchId: 'demo',
        inningsId: 'inn_1',
        inningsNumber: 1,
        seq: 2,
        overNumber: 0,
        ballNumber: 2,
        batterId: 'a1',
        nonStrikerId: 'a2',
        bowlerId: 'b3',
        runsScored: 0,
        extras: 0,
        extraType: 'none',
        totalRuns: 0,
        isLegalDelivery: true,
        isWicket: true,
        wicketType: 'bowled',
        dismissedPlayerId: 'a1',
        commentary: null as string | null,
        createdAt: new Date(),
        batter: teamA.players[0],
        nonStriker: teamA.players[1],
        bowler: teamB.players[0],
        dismissedPlayer: teamA.players[0],
      },
    ],
  };

  const matchRecord = {
    id: 'demo',
    title: 'Mumbai Mavericks vs Bengaluru Blazers',
    venue: 'Wankhede Stadium, Mumbai',
    format: 'T20',
    oversLimit: 20,
    status: 'live' as const,
    currentInnings: 1,
    resultText: null,
    teamAId: 'team_a',
    teamBId: 'team_b',
    createdAt: new Date(),
    updatedAt: new Date(),
    teamA,
    teamB,
    innings: [
      {
        id: 'inn_1',
        matchId: 'demo',
        inningsNumber: 1,
        battingTeamId: 'team_a',
        bowlingTeamId: 'team_b',
        status: 'in_progress' as const,
        target: null,
      },
    ],
  };

  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    match: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (where.id !== 'demo') return null;
        return { ...matchRecord, balls: state.balls };
      }),
    },
    ball: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return state.balls.find((b) => b.id === where.id) ?? null;
      }),
      findMany: vi.fn(async ({ where }: { where: { matchId: string; seq?: { gt: number } } }) => {
        if (where.matchId !== 'demo') return [];
        return state.balls.filter((b) => (where.seq?.gt !== undefined ? b.seq > where.seq.gt : true));
      }),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string; commentary: null };
          data: { commentary: string };
        }) => {
          const b = state.balls.find((x) => x.id === where.id && x.commentary === null);
          if (!b) return { count: 0 };
          b.commentary = data.commentary;
          return { count: 1 };
        }
      ),
    },
  };

  return { state, mockPrisma };
});

vi.mock('../src/lib/prisma.js', () => ({ prisma: mockPrisma }));

import { createApp } from '../src/app.js';
import { INSUFFICIENT_DATA_REFUSAL } from '../src/services/ai/askMatch.service.js';
import { generateAndPersistBallCommentary } from '../src/services/ai/commentary.service.js';

const app = createApp();

describe('Phase 5 AI Commentary, Grounded Ask the Match & Innings Summary', () => {
  beforeEach(() => {
    state.balls[0].commentary = null;
    state.balls[1].commentary = null;
  });

  it('generates and persists ball commentary once without duplicating', async () => {
    const ballEvent = {
      id: 'ball_1',
      matchId: 'demo',
      inningsNumber: 1,
      seq: 1,
      overNumber: 0,
      ballNumber: 1,
      batterId: 'a1',
      batterName: 'R. Sharma',
      nonStrikerId: 'a2',
      nonStrikerName: 'I. Verma',
      bowlerId: 'b3',
      bowlerName: 'J. Hazlewood',
      runsScored: 6,
      extras: 0,
      extraType: 'none' as const,
      totalRuns: 6,
      isLegalDelivery: true,
      isWicket: false,
      wicketType: 'none' as const,
      createdAt: new Date().toISOString(),
    };

    const first = await generateAndPersistBallCommentary(ballEvent);
    expect(first).toContain('SIX');
    expect(state.balls[0].commentary).toBe(first);

    // Calling again should return existing commentary without calling updateMany again
    const second = await generateAndPersistBallCommentary(ballEvent);
    expect(second).toBe(first);
  });

  it('answers factual match questions from persisted database stats', async () => {
    const topScorer = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' });
    expect(topScorer.status).toBe(200);
    expect(topScorer.body.grounded).toBe(true);
    expect(topScorer.body.answer).toContain('R. Sharma');
    expect(topScorer.body.answer).toContain('6 runs');

    const wickets = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who took the most wickets?' });
    expect(wickets.status).toBe(200);
    expect(wickets.body.answer).toContain('J. Hazlewood');
    expect(wickets.body.answer).toContain('1/6');

    const boundaries = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'How many boundaries have been hit?' });
    expect(boundaries.status).toBe(200);
    expect(boundaries.body.answer).toContain('1 sixes');
  });

  it('refuses questions that cannot be answered from match data', async () => {
    const res = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the weather forecast and ticket price?' });

    expect(res.status).toBe(200);
    expect(res.body.answer).toBe(INSUFFICIENT_DATA_REFUSAL);
  });

  it('generates innings summary from stored match deliveries', async () => {
    const res = await request(app).get('/api/matches/demo/summary');
    expect(res.status).toBe(200);
    expect(res.body.summaries).toHaveLength(1);
    expect(res.body.summaries[0].totalRuns).toBe(6);
    expect(res.body.summaries[0].wickets).toBe(1);
    expect(res.body.summaries[0].highlights).toHaveLength(3);
  });
});
