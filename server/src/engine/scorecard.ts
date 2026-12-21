import type {
  BallEvent,
  BattingStatRow,
  BowlingStatRow,
  InningsScorecard,
  InningsStatus,
  PlayerSummary,
  TeamSummary,
  WicketType,
} from '@krikbuzz/shared';
import {
  calculateRequiredRunRate,
  calculateRunRate,
  formatOvers,
  shouldRotateStrike,
} from './scoring.js';

interface DeriveScorecardParams {
  inningsNumber: number;
  status: InningsStatus;
  target?: number | null;
  battingTeam: TeamSummary;
  bowlingTeam: TeamSummary;
  battingSquad: PlayerSummary[];
  bowlingSquad: PlayerSummary[];
  balls: BallEvent[];
  oversLimit: number;
}

function formatDismissal(wicketType: WicketType, bowlerName: string): string {
  switch (wicketType) {
    case 'bowled':
      return `b ${bowlerName}`;
    case 'caught':
      return `c field b ${bowlerName}`;
    case 'lbw':
      return `lbw b ${bowlerName}`;
    case 'stumped':
      return `st wk b ${bowlerName}`;
    case 'run_out':
      return 'run out';
    default:
      return 'out';
  }
}

export function deriveInningsScorecard(params: DeriveScorecardParams): InningsScorecard {
  const sortedBalls = [...params.balls].sort((a, b) => a.seq - b.seq);

  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  let wides = 0;
  let noBalls = 0;
  let byes = 0;
  let legByes = 0;

  const battingMap = new Map<string, BattingStatRow>();
  const bowlingMap = new Map<
    string,
    {
      playerId: string;
      playerName: string;
      legalBalls: number;
      runsConceded: number;
      wickets: number;
      wides: number;
      noBalls: number;
      overRuns: Map<number, { runs: number; legalBalls: number }>;
    }
  >();

  const ensureBatter = (id: string, name: string) => {
    let row = battingMap.get(id);
    if (!row) {
      row = {
        playerId: id,
        playerName: name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissalText: 'not out',
      };
      battingMap.set(id, row);
    }
    return row;
  };

  const ensureBowler = (id: string, name: string) => {
    let row = bowlingMap.get(id);
    if (!row) {
      row = {
        playerId: id,
        playerName: name,
        legalBalls: 0,
        runsConceded: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        overRuns: new Map(),
      };
      bowlingMap.set(id, row);
    }
    return row;
  };

  for (const ball of sortedBalls) {
    totalRuns += ball.totalRuns;
    if (ball.isLegalDelivery) legalBalls += 1;
    if (ball.isWicket) wickets += 1;

    if (ball.extraType === 'wide') wides += ball.extras;
    if (ball.extraType === 'no_ball') noBalls += ball.extras;
    if (ball.extraType === 'bye') byes += ball.extras;
    if (ball.extraType === 'leg_bye') legByes += ball.extras;

    const striker = ensureBatter(ball.batterId, ball.batterName);
    ensureBatter(ball.nonStrikerId, ball.nonStrikerName);

    // Wides do not count as balls faced by the batter
    if (ball.extraType !== 'wide') {
      striker.balls += 1;
    }
    striker.runs += ball.runsScored;
    if (ball.runsScored === 4) striker.fours += 1;
    if (ball.runsScored === 6) striker.sixes += 1;

    const bowler = ensureBowler(ball.bowlerId, ball.bowlerName);
    if (ball.isLegalDelivery) bowler.legalBalls += 1;
    if (ball.extraType === 'wide') bowler.wides += 1;
    if (ball.extraType === 'no_ball') bowler.noBalls += 1;

    // Byes & leg-byes are not charged to the bowler
    const bowlerConceded =
      ball.extraType === 'bye' || ball.extraType === 'leg_bye' ? 0 : ball.totalRuns;
    bowler.runsConceded += bowlerConceded;

    const overStat = bowler.overRuns.get(ball.overNumber) ?? { runs: 0, legalBalls: 0 };
    overStat.runs += bowlerConceded;
    if (ball.isLegalDelivery) overStat.legalBalls += 1;
    bowler.overRuns.set(ball.overNumber, overStat);

    if (ball.isWicket) {
      const dismissedId = ball.dismissedPlayerId || ball.batterId;
      const dismissedRow = battingMap.get(dismissedId);
      if (dismissedRow) {
        dismissedRow.isOut = true;
        dismissedRow.dismissalText = formatDismissal(ball.wicketType, ball.bowlerName);
      }
      if (ball.wicketType !== 'run_out') {
        bowler.wickets += 1;
      }
    }
  }

  // Determine current active striker, non-striker, and bowler
  let strikerId: string | null = params.battingSquad[0]?.id ?? null;
  let nonStrikerId: string | null = params.battingSquad[1]?.id ?? null;
  let currentBowlerId: string | null = params.bowlingSquad[0]?.id ?? null;

  if (sortedBalls.length > 0) {
    const lastBall = sortedBalls[sortedBalls.length - 1];
    currentBowlerId = lastBall.bowlerId;

    const isEndOfOver = lastBall.isLegalDelivery && legalBalls % 6 === 0;
    let nextStriker = lastBall.batterId;
    let nextNonStriker = lastBall.nonStrikerId;

    if (lastBall.isWicket) {
      const dismissedId = lastBall.dismissedPlayerId || lastBall.batterId;
      const survivorId =
        dismissedId === lastBall.batterId ? lastBall.nonStrikerId : lastBall.batterId;
      const nextBatter = params.battingSquad.find(
        (p) => !battingMap.has(p.id) || (p.id !== survivorId && !battingMap.get(p.id)?.isOut)
      );
      if (nextBatter && wickets < 10) {
        if (dismissedId === lastBall.batterId) {
          nextStriker = nextBatter.id;
          nextNonStriker = survivorId;
        } else {
          nextStriker = survivorId;
          nextNonStriker = nextBatter.id;
        }
      }
    }

    if (
      shouldRotateStrike(
        lastBall.extraType,
        lastBall.runsScored,
        lastBall.extras,
        isEndOfOver
      )
    ) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
    }

    strikerId = nextStriker;
    nonStrikerId = nextNonStriker;
  }

  const batting: BattingStatRow[] = Array.from(battingMap.values()).map((row) => ({
    ...row,
    strikeRate: row.balls > 0 ? Number(((row.runs / row.balls) * 100).toFixed(2)) : 0,
    isOnStrike: row.playerId === strikerId && !row.isOut,
  }));

  const bowling: BowlingStatRow[] = Array.from(bowlingMap.values()).map((row) => {
    let maidens = 0;
    for (const over of row.overRuns.values()) {
      if (over.legalBalls === 6 && over.runs === 0) {
        maidens += 1;
      }
    }
    return {
      playerId: row.playerId,
      playerName: row.playerName,
      overs: formatOvers(row.legalBalls),
      maidens,
      runsConceded: row.runsConceded,
      wickets: row.wickets,
      economy:
        row.legalBalls > 0 ? Number(((row.runsConceded * 6) / row.legalBalls).toFixed(2)) : 0,
      wides: row.wides,
      noBalls: row.noBalls,
      isCurrentBowler: row.playerId === currentBowlerId,
    };
  });

  const latestOverNumber =
    sortedBalls.length > 0 ? sortedBalls[sortedBalls.length - 1].overNumber : 0;
  const currentOverBalls = sortedBalls.filter((b) => b.overNumber === latestOverNumber);

  const extrasTotal = wides + noBalls + byes + legByes;

  return {
    inningsNumber: params.inningsNumber,
    battingTeam: params.battingTeam,
    bowlingTeam: params.bowlingTeam,
    status: params.status,
    totalRuns,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(totalRuns, legalBalls),
    extras: {
      total: extrasTotal,
      wides,
      noBalls,
      byes,
      legByes,
    },
    target: params.target ?? null,
    requiredRunRate: calculateRequiredRunRate(
      params.target,
      totalRuns,
      legalBalls,
      params.oversLimit
    ),
    strikerId,
    nonStrikerId,
    currentBowlerId,
    batting,
    bowling,
    currentOverBalls,
  };
}
