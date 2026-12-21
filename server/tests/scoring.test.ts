import { describe, expect, it } from 'vitest';
import type { BallEvent, PlayerSummary, TeamSummary } from '@krikbuzz/shared';
import { deriveInningsScorecard } from '../src/engine/scorecard.js';
import {
  calculateDeliveryTotals,
  calculateRequiredRunRate,
  calculateRunRate,
  computeDeliveryPosition,
  formatOvers,
  isInningsComplete,
  isLegalExtra,
  shouldRotateStrike,
} from '../src/engine/scoring.js';

const teamA: TeamSummary = {
  id: 'team_a',
  name: 'Mumbai Mavericks',
  shortName: 'MM',
  primaryColor: '#0284c7',
};

const teamB: TeamSummary = {
  id: 'team_b',
  name: 'Bengaluru Blazers',
  shortName: 'BB',
  primaryColor: '#dc2626',
};

const battingSquad: PlayerSummary[] = [
  { id: 'bat_1', name: 'Rohan Sharma', shortName: 'R. Sharma', role: 'batter', teamId: 'team_a' },
  { id: 'bat_2', name: 'Ishan Verma', shortName: 'I. Verma', role: 'wicket_keeper', teamId: 'team_a' },
  { id: 'bat_3', name: 'Surya Kumar', shortName: 'S. Kumar', role: 'batter', teamId: 'team_a' },
];

const bowlingSquad: PlayerSummary[] = [
  { id: 'bowl_1', name: 'Josh Hazlewood', shortName: 'J. Hazlewood', role: 'bowler', teamId: 'team_b' },
];

describe('Cricket Scoring Engine', () => {
  it('identifies legal vs illegal deliveries', () => {
    expect(isLegalExtra('none')).toBe(true);
    expect(isLegalExtra('bye')).toBe(true);
    expect(isLegalExtra('leg_bye')).toBe(true);
    expect(isLegalExtra('wide')).toBe(false);
    expect(isLegalExtra('no_ball')).toBe(false);
  });

  it('formats overs strictly from legal deliveries', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(11)).toBe('1.5');
    expect(formatOvers(12)).toBe('2.0');
  });

  it('computes delivery totals for normal, wide, no-ball, bye, and leg-bye', () => {
    expect(calculateDeliveryTotals({ batRuns: 4, extraType: 'none' })).toMatchObject({
      runsScored: 4,
      extras: 0,
      totalRuns: 4,
      isLegalDelivery: true,
    });

    expect(calculateDeliveryTotals({ batRuns: 0, extraRuns: 0, extraType: 'wide' })).toMatchObject({
      runsScored: 0,
      extras: 1,
      totalRuns: 1,
      isLegalDelivery: false,
    });

    expect(calculateDeliveryTotals({ batRuns: 6, extraType: 'no_ball' })).toMatchObject({
      runsScored: 6,
      extras: 1,
      totalRuns: 7,
      isLegalDelivery: false,
    });

    expect(calculateDeliveryTotals({ batRuns: 0, extraRuns: 2, extraType: 'bye' })).toMatchObject({
      runsScored: 0,
      extras: 2,
      totalRuns: 2,
      isLegalDelivery: true,
    });

    expect(calculateDeliveryTotals({ batRuns: 0, extraRuns: 1, extraType: 'leg_bye' })).toMatchObject({
      runsScored: 0,
      extras: 1,
      totalRuns: 1,
      isLegalDelivery: true,
    });
  });

  it('keeps ballNumber on the same slot for illegal deliveries and advances on legal ones', () => {
    expect(computeDeliveryPosition(0, 'wide')).toEqual({
      overNumber: 0,
      ballNumber: 1,
      isLegalDelivery: false,
    });
    expect(computeDeliveryPosition(0, 'none')).toEqual({
      overNumber: 0,
      ballNumber: 1,
      isLegalDelivery: true,
    });
    expect(computeDeliveryPosition(5, 'none')).toEqual({
      overNumber: 0,
      ballNumber: 6,
      isLegalDelivery: true,
    });
    expect(computeDeliveryPosition(6, 'none')).toEqual({
      overNumber: 1,
      ballNumber: 1,
      isLegalDelivery: true,
    });
  });

  it('rotates strike on odd runs and at end of over (but cancels out when both happen)', () => {
    expect(shouldRotateStrike('none', 1, 0, false)).toBe(true);
    expect(shouldRotateStrike('none', 2, 0, false)).toBe(false);
    expect(shouldRotateStrike('none', 0, 0, true)).toBe(true);
    expect(shouldRotateStrike('none', 1, 0, true)).toBe(false);
  });

  it('calculates run rate and required run rate accurately', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(36, 24)).toBe(9);
    expect(calculateRequiredRunRate(180, 120, 60, 20)).toBe(6);
  });

  it('detects innings completion by all-out, overs limit, or target chased', () => {
    expect(isInningsComplete({ wickets: 10, legalBalls: 50, oversLimit: 20, totalRuns: 120 })).toBe(true);
    expect(isInningsComplete({ wickets: 3, legalBalls: 120, oversLimit: 20, totalRuns: 165 })).toBe(true);
    expect(
      isInningsComplete({ wickets: 2, legalBalls: 90, oversLimit: 20, totalRuns: 150, target: 150 })
    ).toBe(true);
    expect(
      isInningsComplete({ wickets: 2, legalBalls: 90, oversLimit: 20, totalRuns: 149, target: 150 })
    ).toBe(false);
  });

  it('derives batting, bowling, extras, and wickets from stored ball events', () => {
    const balls: BallEvent[] = [
      {
        id: 'b1',
        matchId: 'demo',
        inningsNumber: 1,
        seq: 1,
        overNumber: 0,
        ballNumber: 1,
        batterId: 'bat_1',
        batterName: 'R. Sharma',
        nonStrikerId: 'bat_2',
        nonStrikerName: 'I. Verma',
        bowlerId: 'bowl_1',
        bowlerName: 'J. Hazlewood',
        runsScored: 4,
        extras: 0,
        extraType: 'none',
        totalRuns: 4,
        isLegalDelivery: true,
        isWicket: false,
        wicketType: 'none',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'b2',
        matchId: 'demo',
        inningsNumber: 1,
        seq: 2,
        overNumber: 0,
        ballNumber: 2,
        batterId: 'bat_1',
        batterName: 'R. Sharma',
        nonStrikerId: 'bat_2',
        nonStrikerName: 'I. Verma',
        bowlerId: 'bowl_1',
        bowlerName: 'J. Hazlewood',
        runsScored: 0,
        extras: 1,
        extraType: 'wide',
        totalRuns: 1,
        isLegalDelivery: false,
        isWicket: false,
        wicketType: 'none',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'b3',
        matchId: 'demo',
        inningsNumber: 1,
        seq: 3,
        overNumber: 0,
        ballNumber: 2,
        batterId: 'bat_1',
        batterName: 'R. Sharma',
        nonStrikerId: 'bat_2',
        nonStrikerName: 'I. Verma',
        bowlerId: 'bowl_1',
        bowlerName: 'J. Hazlewood',
        runsScored: 0,
        extras: 0,
        extraType: 'none',
        totalRuns: 0,
        isLegalDelivery: true,
        isWicket: true,
        wicketType: 'bowled',
        dismissedPlayerId: 'bat_1',
        dismissedPlayerName: 'R. Sharma',
        createdAt: new Date().toISOString(),
      },
    ];

    const scorecard = deriveInningsScorecard({
      inningsNumber: 1,
      status: 'in_progress',
      battingTeam: teamA,
      bowlingTeam: teamB,
      battingSquad,
      bowlingSquad,
      balls,
      oversLimit: 20,
    });

    expect(scorecard.totalRuns).toBe(5);
    expect(scorecard.wickets).toBe(1);
    expect(scorecard.legalBalls).toBe(2);
    expect(scorecard.overs).toBe('0.2');
    expect(scorecard.extras.wides).toBe(1);
    expect(scorecard.strikerId).toBe('bat_3'); // Next batter comes in on strike

    const rohan = scorecard.batting.find((b) => b.playerId === 'bat_1');
    expect(rohan).toMatchObject({
      runs: 4,
      balls: 2, // wide did not count as ball faced
      fours: 1,
      isOut: true,
      dismissalText: 'b J. Hazlewood',
    });

    const hazlewood = scorecard.bowling.find((b) => b.playerId === 'bowl_1');
    expect(hazlewood).toMatchObject({
      overs: '0.2',
      runsConceded: 5,
      wickets: 1,
      wides: 1,
    });
  });
});
