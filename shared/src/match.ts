export type MatchStatus = 'scheduled' | 'live' | 'completed';
export type InningsStatus = 'pending' | 'in_progress' | 'completed';
export type ExtraType = 'none' | 'wide' | 'no_ball' | 'bye' | 'leg_bye';
export type WicketType = 'none' | 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped';

export interface TeamSummary {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
}

export interface PlayerSummary {
  id: string;
  name: string;
  shortName: string;
  role: 'batter' | 'bowler' | 'all_rounder' | 'wicket_keeper';
  teamId: string;
}

export interface BallEvent {
  id: string;
  matchId: string;
  inningsNumber: number;
  seq: number;
  overNumber: number;
  ballNumber: number; // 1..6 for legal balls in the over, or current ball slot for extras
  batterId: string;
  batterName: string;
  nonStrikerId: string;
  nonStrikerName: string;
  bowlerId: string;
  bowlerName: string;
  runsScored: number; // runs off the bat (or bye/leg_bye runs)
  extras: number;
  extraType: ExtraType;
  totalRuns: number;
  isLegalDelivery: boolean;
  isWicket: boolean;
  wicketType: WicketType;
  dismissedPlayerId?: string | null;
  dismissedPlayerName?: string | null;
  commentary?: string | null;
  createdAt: string;
}

export interface BattingStatRow {
  playerId: string;
  playerName: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissalText: string;
  isOnStrike?: boolean;
}

export interface BowlingStatRow {
  playerId: string;
  playerName: string;
  overs: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
  isCurrentBowler?: boolean;
}

export interface InningsScorecard {
  inningsNumber: number;
  battingTeam: TeamSummary;
  bowlingTeam: TeamSummary;
  status: InningsStatus;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
  target?: number | null;
  requiredRunRate?: number | null;
  strikerId?: string | null;
  nonStrikerId?: string | null;
  currentBowlerId?: string | null;
  batting: BattingStatRow[];
  bowling: BowlingStatRow[];
  currentOverBalls: BallEvent[];
}

export interface MatchSummary {
  id: string;
  title: string;
  venue: string;
  format: string;
  oversLimit: number;
  status: MatchStatus;
  currentInnings: number;
  resultText?: string | null;
  teamA: TeamSummary;
  teamB: TeamSummary;
  innings: Array<{
    inningsNumber: number;
    battingTeamId: string;
    totalRuns: number;
    wickets: number;
    overs: string;
    runRate: number;
  }>;
  updatedAt: string;
}

export interface MatchDetail extends MatchSummary {
  inningsDetails: InningsScorecard[];
  recentBalls: BallEvent[];
  latestSeq: number;
}

export interface BallsResponse {
  balls: BallEvent[];
}
