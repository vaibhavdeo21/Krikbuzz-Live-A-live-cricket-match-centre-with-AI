import type {
  CreatePredictionInput,
  LeaderboardEntry,
  PredictionBucket,
  PredictionRecord,
} from '@krikbuzz/shared';
import { BadRequestError, ConflictError, NotFoundError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

const BUCKET_ORDER: Record<PredictionBucket, number> = {
  '0-5': 0,
  '6-10': 1,
  '11+': 2,
};

export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(
  predicted: PredictionBucket,
  actualRuns: number
): { actualBucket: PredictionBucket; points: number } {
  const actualBucket = getBucketForRuns(actualRuns);
  const diff = Math.abs(BUCKET_ORDER[predicted] - BUCKET_ORDER[actualBucket]);

  if (diff === 0) return { actualBucket, points: 10 };
  if (diff === 1) return { actualBucket, points: 3 };
  return { actualBucket, points: 0 };
}

function mapPrediction(row: {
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
}): PredictionRecord {
  return {
    id: row.id,
    matchId: row.matchId,
    userId: row.userId,
    inningsNumber: row.inningsNumber,
    overNumber: row.overNumber,
    bucket: row.bucket as PredictionBucket,
    status: row.status,
    actualRuns: row.actualRuns,
    actualBucket: row.actualBucket as PredictionBucket | null,
    pointsAwarded: row.pointsAwarded,
    createdAt: row.createdAt.toISOString(),
    settledAt: row.settledAt ? row.settledAt.toISOString() : null,
  };
}

export async function submitPrediction(
  matchId: string,
  userId: string,
  input: CreatePredictionInput
): Promise<PredictionRecord> {
  return prisma.$transaction(async (tx) => {
    const match = await tx.match.findUnique({
      where: { id: matchId },
      include: { innings: true },
    });

    if (!match) {
      throw new NotFoundError(`Match "${matchId}" not found`);
    }
    if (match.status === 'completed') {
      throw new ConflictError('Match is already completed; predictions are closed');
    }
    if (input.over > match.oversLimit) {
      throw new BadRequestError(`Over must be between 1 and ${match.oversLimit}`);
    }

    const targetInnings = match.innings.find((i) => i.inningsNumber === input.innings);
    if (!targetInnings) {
      throw new BadRequestError(`Innings ${input.innings} does not exist for this match`);
    }
    if (targetInnings.status === 'completed') {
      throw new ConflictError(`Innings ${input.innings} is already completed`);
    }

    const legalBallsCount = await tx.ball.count({
      where: {
        matchId,
        inningsNumber: input.innings,
        isLegalDelivery: true,
      },
    });

    // Over N (1-indexed) starts as soon as legalBallsCount > (N - 1) * 6
    const overStartThreshold = (input.over - 1) * 6;
    if (legalBallsCount > overStartThreshold) {
      throw new ConflictError(
        `Predictions for Innings ${input.innings}, Over ${input.over} are locked because the over has already started`
      );
    }

    const existing = await tx.prediction.findUnique({
      where: {
        matchId_userId_inningsNumber_overNumber: {
          matchId,
          userId,
          inningsNumber: input.innings,
          overNumber: input.over,
        },
      },
    });

    if (existing) {
      throw new ConflictError(
        `You have already submitted a prediction for Innings ${input.innings}, Over ${input.over}`
      );
    }

    const created = await tx.prediction.create({
      data: {
        matchId,
        userId,
        inningsNumber: input.innings,
        overNumber: input.over,
        bucket: input.bucket,
        status: 'pending',
      },
    });

    return mapPrediction(created);
  });
}

export async function settleOverPredictions(
  matchId: string,
  inningsNumber: number,
  overNumber1Indexed: number
): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const pendingPredictions = await tx.prediction.findMany({
      where: {
        matchId,
        inningsNumber,
        overNumber: overNumber1Indexed,
        status: 'pending',
      },
    });

    if (pendingPredictions.length === 0) return 0;

    // Balls store 0-indexed overNumber (over 1 -> 0)
    const ballsInOver = await tx.ball.findMany({
      where: {
        matchId,
        inningsNumber,
        overNumber: overNumber1Indexed - 1,
      },
      select: { totalRuns: true },
    });

    const actualRuns = ballsInOver.reduce((sum, b) => sum + b.totalRuns, 0);
    const settledAt = new Date();
    let settledCount = 0;

    for (const pred of pendingPredictions) {
      const { actualBucket, points } = calculatePredictionPoints(
        pred.bucket as PredictionBucket,
        actualRuns
      );

      const updated = await tx.prediction.updateMany({
        where: {
          id: pred.id,
          status: 'pending',
        },
        data: {
          status: 'settled',
          actualRuns,
          actualBucket,
          pointsAwarded: points,
          settledAt,
        },
      });
      settledCount += updated.count;
    }

    return settledCount;
  });
}

export async function getUserPredictions(
  matchId: string,
  userId: string
): Promise<PredictionRecord[]> {
  const rows = await prisma.prediction.findMany({
    where: { matchId, userId },
    orderBy: [{ inningsNumber: 'asc' }, { overNumber: 'asc' }],
  });
  return rows.map(mapPrediction);
}

export async function getLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  const predictions = await prisma.prediction.findMany({
    where: { matchId },
    include: {
      user: {
        select: { id: true, name: true },
      },
    },
  });

  const byUser = new Map<
    string,
    {
      userId: string;
      name: string;
      totalPoints: number;
      correctPredictions: number;
      participationCount: number;
    }
  >();

  for (const pred of predictions) {
    let entry = byUser.get(pred.userId);
    if (!entry) {
      entry = {
        userId: pred.userId,
        name: pred.user.name,
        totalPoints: 0,
        correctPredictions: 0,
        participationCount: 0,
      };
      byUser.set(pred.userId, entry);
    }

    entry.participationCount += 1;
    if (pred.status === 'settled') {
      entry.totalPoints += pred.pointsAwarded;
      if (pred.pointsAwarded === 10) {
        entry.correctPredictions += 1;
      }
    }
  }

  const sorted = Array.from(byUser.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.correctPredictions !== a.correctPredictions) {
      return b.correctPredictions - a.correctPredictions;
    }
    if (a.participationCount !== b.participationCount) {
      return a.participationCount - b.participationCount;
    }
    const nameCmp = a.name.localeCompare(b.name);
    if (nameCmp !== 0) return nameCmp;
    return a.userId.localeCompare(b.userId);
  });

  return sorted.map((entry, idx) => ({
    rank: idx + 1,
    ...entry,
  }));
}
