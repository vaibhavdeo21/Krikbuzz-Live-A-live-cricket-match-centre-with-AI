import type {
  BallEvent,
  BallsResponse,
  InningsScorecard,
  MatchDetail,
  MatchSummary,
  PlayerSummary,
  TeamSummary,
} from '@krikbuzz/shared';
import type { Prisma } from '@prisma/client';
import { deriveInningsScorecard } from '../engine/scorecard.js';
import {
  calculateDeliveryTotals,
  computeDeliveryPosition,
  isInningsComplete,
  type DeliveryOutcomeInput,
} from '../engine/scoring.js';
import { NotFoundError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

export const DEMO_MATCH_ID = 'demo';

const TEAM_A_PLAYERS: Array<{ name: string; shortName: string; role: 'batter' | 'bowler' | 'all_rounder' | 'wicket_keeper' }> = [
  { name: 'Rohan Sharma', shortName: 'R. Sharma', role: 'batter' },
  { name: 'Ishan Verma', shortName: 'I. Verma', role: 'wicket_keeper' },
  { name: 'Surya Kumar', shortName: 'S. Kumar', role: 'batter' },
  { name: 'Tilak Nair', shortName: 'T. Nair', role: 'batter' },
  { name: 'Hardik Patel', shortName: 'H. Patel', role: 'all_rounder' },
  { name: 'Tim David', shortName: 'T. David', role: 'all_rounder' },
  { name: 'Krunal Joshi', shortName: 'K. Joshi', role: 'all_rounder' },
  { name: 'Deepak Chahar', shortName: 'D. Chahar', role: 'bowler' },
  { name: 'Jasprit Rao', shortName: 'J. Rao', role: 'bowler' },
  { name: 'Trent Silva', shortName: 'T. Silva', role: 'bowler' },
  { name: 'Varun Iyer', shortName: 'V. Iyer', role: 'bowler' },
];

const TEAM_B_PLAYERS: Array<{ name: string; shortName: string; role: 'batter' | 'bowler' | 'all_rounder' | 'wicket_keeper' }> = [
  { name: 'Virat Kohli', shortName: 'V. Kohli', role: 'batter' },
  { name: 'Phil Salt', shortName: 'P. Salt', role: 'wicket_keeper' },
  { name: 'Rajat Patidar', shortName: 'R. Patidar', role: 'batter' },
  { name: 'Liam Livingstone', shortName: 'L. Livingstone', role: 'all_rounder' },
  { name: 'Jitesh Mehta', shortName: 'J. Mehta', role: 'batter' },
  { name: 'Tim Seifert', shortName: 'T. Seifert', role: 'all_rounder' },
  { name: 'Axar Desai', shortName: 'A. Desai', role: 'all_rounder' },
  { name: 'Bhuvneshwar Gill', shortName: 'B. Gill', role: 'bowler' },
  { name: 'Josh Hazlewood', shortName: 'J. Hazlewood', role: 'bowler' },
  { name: 'Yash Dayal', shortName: 'Y. Dayal', role: 'bowler' },
  { name: 'Suyash Khan', shortName: 'S. Khan', role: 'bowler' },
];

type BallWithPlayers = Prisma.BallGetPayload<{
  include: {
    batter: true;
    nonStriker: true;
    bowler: true;
    dismissedPlayer: true;
  };
}>;

function mapBall(ball: BallWithPlayers): BallEvent {
  return {
    id: ball.id,
    matchId: ball.matchId,
    inningsNumber: ball.inningsNumber,
    seq: ball.seq,
    overNumber: ball.overNumber,
    ballNumber: ball.ballNumber,
    batterId: ball.batterId,
    batterName: ball.batter.shortName,
    nonStrikerId: ball.nonStrikerId,
    nonStrikerName: ball.nonStriker.shortName,
    bowlerId: ball.bowlerId,
    bowlerName: ball.bowler.shortName,
    runsScored: ball.runsScored,
    extras: ball.extras,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    isLegalDelivery: ball.isLegalDelivery,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    dismissedPlayerId: ball.dismissedPlayerId,
    dismissedPlayerName: ball.dismissedPlayer?.shortName ?? null,
    commentary: ball.commentary,
    createdAt: ball.createdAt.toISOString(),
  };
}

function mapTeam(team: { id: string; name: string; shortName: string; primaryColor: string }): TeamSummary {
  return {
    id: team.id,
    name: team.name,
    shortName: team.shortName,
    primaryColor: team.primaryColor,
  };
}

function mapPlayer(player: {
  id: string;
  name: string;
  shortName: string;
  role: 'batter' | 'bowler' | 'all_rounder' | 'wicket_keeper';
  teamId: string;
}): PlayerSummary {
  return {
    id: player.id,
    name: player.name,
    shortName: player.shortName,
    role: player.role,
    teamId: player.teamId,
  };
}

export async function ensureDemoMatch(): Promise<void> {
  const existing = await prisma.match.findUnique({ where: { id: DEMO_MATCH_ID } });
  if (existing) return;

  await prisma.$transaction(async (tx) => {
    const doubleCheck = await tx.match.findUnique({ where: { id: DEMO_MATCH_ID } });
    if (doubleCheck) return;

    const teamA = await tx.team.create({
      data: {
        name: 'Mumbai Mavericks',
        shortName: 'MM',
        primaryColor: '#0284c7',
        players: {
          create: TEAM_A_PLAYERS.map((p, idx) => ({
            name: p.name,
            shortName: p.shortName,
            role: p.role,
            battingOrder: idx + 1,
          })),
        },
      },
    });

    const teamB = await tx.team.create({
      data: {
        name: 'Bengaluru Blazers',
        shortName: 'BB',
        primaryColor: '#dc2626',
        players: {
          create: TEAM_B_PLAYERS.map((p, idx) => ({
            name: p.name,
            shortName: p.shortName,
            role: p.role,
            battingOrder: idx + 1,
          })),
        },
      },
    });

    await tx.match.create({
      data: {
        id: DEMO_MATCH_ID,
        title: 'Mumbai Mavericks vs Bengaluru Blazers',
        venue: 'Wankhede Stadium, Mumbai',
        format: 'T20',
        oversLimit: 20,
        status: 'live',
        currentInnings: 1,
        teamAId: teamA.id,
        teamBId: teamB.id,
        innings: {
          create: [
            {
              inningsNumber: 1,
              battingTeamId: teamA.id,
              bowlingTeamId: teamB.id,
              status: 'in_progress',
            },
            {
              inningsNumber: 2,
              battingTeamId: teamB.id,
              bowlingTeamId: teamA.id,
              status: 'pending',
            },
          ],
        },
      },
    });
  });
}

export async function resetDemoMatch(): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.ball.deleteMany({ where: { matchId: DEMO_MATCH_ID } });
    await tx.prediction.deleteMany({ where: { matchId: DEMO_MATCH_ID } });
    await tx.innings.updateMany({
      where: { matchId: DEMO_MATCH_ID, inningsNumber: 1 },
      data: { status: 'in_progress', target: null },
    });
    await tx.innings.updateMany({
      where: { matchId: DEMO_MATCH_ID, inningsNumber: 2 },
      data: { status: 'pending', target: null },
    });
    await tx.match.update({
      where: { id: DEMO_MATCH_ID },
      data: {
        status: 'live',
        currentInnings: 1,
        resultText: null,
      },
    });
  });
}

export async function listMatches(): Promise<MatchSummary[]> {
  const matches = await prisma.match.findMany({
    include: {
      teamA: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
      teamB: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
      innings: { orderBy: { inningsNumber: 'asc' } },
      balls: {
        orderBy: { seq: 'asc' },
        include: { batter: true, nonStriker: true, bowler: true, dismissedPlayer: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return matches.map((match) => {
    const teamA = mapTeam(match.teamA);
    const teamB = mapTeam(match.teamB);
    const teamAPlayers = match.teamA.players.map(mapPlayer);
    const teamBPlayers = match.teamB.players.map(mapPlayer);

    const inningsSummaries = match.innings.map((inn) => {
      const battingTeam = inn.battingTeamId === teamA.id ? teamA : teamB;
      const bowlingTeam = inn.bowlingTeamId === teamA.id ? teamA : teamB;
      const battingSquad = inn.battingTeamId === teamA.id ? teamAPlayers : teamBPlayers;
      const bowlingSquad = inn.bowlingTeamId === teamA.id ? teamAPlayers : teamBPlayers;
      const balls = match.balls.filter((b) => b.inningsNumber === inn.inningsNumber).map(mapBall);

      const scorecard = deriveInningsScorecard({
        inningsNumber: inn.inningsNumber,
        status: inn.status,
        target: inn.target,
        battingTeam,
        bowlingTeam,
        battingSquad,
        bowlingSquad,
        balls,
        oversLimit: match.oversLimit,
      });

      return {
        inningsNumber: scorecard.inningsNumber,
        battingTeamId: inn.battingTeamId,
        totalRuns: scorecard.totalRuns,
        wickets: scorecard.wickets,
        overs: scorecard.overs,
        runRate: scorecard.runRate,
      };
    });

    return {
      id: match.id,
      title: match.title,
      venue: match.venue,
      format: match.format,
      oversLimit: match.oversLimit,
      status: match.status,
      currentInnings: match.currentInnings,
      resultText: match.resultText,
      teamA,
      teamB,
      innings: inningsSummaries,
      updatedAt: match.updatedAt.toISOString(),
    };
  });
}

export async function getMatchById(matchId: string): Promise<MatchDetail> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      teamA: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
      teamB: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
      innings: { orderBy: { inningsNumber: 'asc' } },
      balls: {
        orderBy: { seq: 'asc' },
        include: { batter: true, nonStriker: true, bowler: true, dismissedPlayer: true },
      },
    },
  });

  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  const teamA = mapTeam(match.teamA);
  const teamB = mapTeam(match.teamB);
  const teamAPlayers = match.teamA.players.map(mapPlayer);
  const teamBPlayers = match.teamB.players.map(mapPlayer);
  const allBalls = match.balls.map(mapBall);

  const inningsDetails: InningsScorecard[] = match.innings.map((inn) => {
    const battingTeam = inn.battingTeamId === teamA.id ? teamA : teamB;
    const bowlingTeam = inn.bowlingTeamId === teamA.id ? teamA : teamB;
    const battingSquad = inn.battingTeamId === teamA.id ? teamAPlayers : teamBPlayers;
    const bowlingSquad = inn.bowlingTeamId === teamA.id ? teamAPlayers : teamBPlayers;
    const balls = allBalls.filter((b) => b.inningsNumber === inn.inningsNumber);

    return deriveInningsScorecard({
      inningsNumber: inn.inningsNumber,
      status: inn.status,
      target: inn.target,
      battingTeam,
      bowlingTeam,
      battingSquad,
      bowlingSquad,
      balls,
      oversLimit: match.oversLimit,
    });
  });

  const latestSeq = allBalls.length > 0 ? allBalls[allBalls.length - 1].seq : 0;

  return {
    id: match.id,
    title: match.title,
    venue: match.venue,
    format: match.format,
    oversLimit: match.oversLimit,
    status: match.status,
    currentInnings: match.currentInnings,
    resultText: match.resultText,
    teamA,
    teamB,
    innings: inningsDetails.map((sc) => ({
      inningsNumber: sc.inningsNumber,
      battingTeamId: sc.battingTeam.id,
      totalRuns: sc.totalRuns,
      wickets: sc.wickets,
      overs: sc.overs,
      runRate: sc.runRate,
    })),
    inningsDetails,
    recentBalls: allBalls.slice(-24).reverse(),
    latestSeq,
    updatedAt: match.updatedAt.toISOString(),
  };
}

export async function getMatchBallsSince(
  matchId: string,
  sinceSeq: number
): Promise<BallsResponse> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      seq: { gt: sinceSeq },
    },
    orderBy: { seq: 'asc' },
    include: {
      batter: true,
      nonStriker: true,
      bowler: true,
      dismissedPlayer: true,
    },
  });

  return {
    balls: balls.map(mapBall),
  };
}

export async function recordDelivery(
  matchId: string,
  outcome: DeliveryOutcomeInput
): Promise<{
  ball: BallEvent;
  matchCompleted: boolean;
  settledOver: { inningsNumber: number; overNumber: number } | null;
}> {
  return prisma.$transaction(async (tx) => {
    const match = await tx.match.findUnique({
      where: { id: matchId },
      include: {
        teamA: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
        teamB: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
        innings: { orderBy: { inningsNumber: 'asc' } },
      },
    });

    if (!match) {
      throw new NotFoundError(`Match "${matchId}" not found`);
    }

    if (match.status === 'completed') {
      throw new Error('Match is already completed');
    }

    const activeInnings = match.innings.find((i) => i.inningsNumber === match.currentInnings);
    if (!activeInnings) {
      throw new Error(`Active innings ${match.currentInnings} not found`);
    }

    const [inningsBallsRaw, lastMatchBall] = await Promise.all([
      tx.ball.findMany({
        where: { matchId, inningsNumber: activeInnings.inningsNumber },
        orderBy: { seq: 'asc' },
        include: { batter: true, nonStriker: true, bowler: true, dismissedPlayer: true },
      }),
      tx.ball.findFirst({
        where: { matchId },
        orderBy: { seq: 'desc' },
        select: { seq: true },
      }),
    ]);

    const nextSeq = (lastMatchBall?.seq ?? 0) + 1;
    const teamA = mapTeam(match.teamA);
    const teamB = mapTeam(match.teamB);
    const teamAPlayers = match.teamA.players.map(mapPlayer);
    const teamBPlayers = match.teamB.players.map(mapPlayer);

    const battingTeam = activeInnings.battingTeamId === teamA.id ? teamA : teamB;
    const bowlingTeam = activeInnings.bowlingTeamId === teamA.id ? teamA : teamB;
    const battingSquad = activeInnings.battingTeamId === teamA.id ? teamAPlayers : teamBPlayers;
    const bowlingSquad = activeInnings.bowlingTeamId === teamA.id ? teamAPlayers : teamBPlayers;

    const currentScorecard = deriveInningsScorecard({
      inningsNumber: activeInnings.inningsNumber,
      status: activeInnings.status,
      target: activeInnings.target,
      battingTeam,
      bowlingTeam,
      battingSquad,
      bowlingSquad,
      balls: inningsBallsRaw.map(mapBall),
      oversLimit: match.oversLimit,
    });

    const strikerId = currentScorecard.strikerId ?? battingSquad[0].id;
    const nonStrikerId = currentScorecard.nonStrikerId ?? battingSquad[1].id;

    const position = computeDeliveryPosition(currentScorecard.legalBalls, outcome.extraType);
    const bowlers = bowlingSquad.filter(
      (p) => p.role === 'bowler' || p.role === 'all_rounder'
    );
    const bowlingPool = bowlers.length > 0 ? bowlers : bowlingSquad;
    const bowler = bowlingPool[position.overNumber % bowlingPool.length];

    const totals = calculateDeliveryTotals(outcome);
    const dismissedPlayerId = totals.isWicket
      ? outcome.dismissedRole === 'non_striker'
        ? nonStrikerId
        : strikerId
      : null;

    const createdBall = await tx.ball.create({
      data: {
        matchId,
        inningsId: activeInnings.id,
        inningsNumber: activeInnings.inningsNumber,
        seq: nextSeq,
        overNumber: position.overNumber,
        ballNumber: position.ballNumber,
        batterId: strikerId,
        nonStrikerId,
        bowlerId: bowler.id,
        runsScored: totals.runsScored,
        extras: totals.extras,
        extraType: totals.extraType,
        totalRuns: totals.totalRuns,
        isLegalDelivery: totals.isLegalDelivery,
        isWicket: totals.isWicket,
        wicketType: totals.wicketType,
        dismissedPlayerId,
      },
      include: {
        batter: true,
        nonStriker: true,
        bowler: true,
        dismissedPlayer: true,
      },
    });

    const newTotalRuns = currentScorecard.totalRuns + totals.totalRuns;
    const newWickets = currentScorecard.wickets + (totals.isWicket ? 1 : 0);
    const newLegalBalls = currentScorecard.legalBalls + (totals.isLegalDelivery ? 1 : 0);

    const inningsCompleted = isInningsComplete({
      wickets: newWickets,
      legalBalls: newLegalBalls,
      oversLimit: match.oversLimit,
      totalRuns: newTotalRuns,
      target: activeInnings.target,
    });

    const overCompleted =
      (totals.isLegalDelivery && newLegalBalls > 0 && newLegalBalls % 6 === 0) ||
      inningsCompleted;

    const settledOver = overCompleted
      ? {
          inningsNumber: activeInnings.inningsNumber,
          overNumber: position.overNumber + 1, // 1-indexed over number
        }
      : null;

    let matchCompleted = false;

    if (inningsCompleted) {
      await tx.innings.update({
        where: { id: activeInnings.id },
        data: { status: 'completed' },
      });

      if (activeInnings.inningsNumber === 1) {
        await tx.innings.updateMany({
          where: { matchId, inningsNumber: 2 },
          data: { status: 'in_progress', target: newTotalRuns + 1 },
        });
        await tx.match.update({
          where: { id: matchId },
          data: { currentInnings: 2 },
        });
      } else {
        matchCompleted = true;
        const target = activeInnings.target ?? 0;
        let resultText = 'Match Tied';
        if (newTotalRuns >= target) {
          const wicketsLeft = Math.max(0, 10 - newWickets);
          resultText = `${battingTeam.shortName} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
        } else if (newTotalRuns < target - 1) {
          const margin = target - 1 - newTotalRuns;
          resultText = `${bowlingTeam.shortName} won by ${margin} run${margin === 1 ? '' : 's'}`;
        }

        await tx.match.update({
          where: { id: matchId },
          data: { status: 'completed', resultText },
        });
      }
    }

    return {
      ball: mapBall(createdBall),
      matchCompleted,
      settledOver,
    };
  });
}
