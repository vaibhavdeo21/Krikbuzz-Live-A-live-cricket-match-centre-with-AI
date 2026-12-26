import type { BallEvent } from './match.js';
import type { ChatMessageRecord, LeaderboardEntry } from './social.js';

export interface WsBallMessage {
  type: 'ball';
  seq: number;
  matchId: string;
  ball: BallEvent;
}

export interface WsMatchResetMessage {
  type: 'match_reset';
  matchId: string;
}

export interface WsReplayCompleteMessage {
  type: 'replay_complete';
  matchId: string;
  latestSeq: number;
  replayedCount: number;
}

export interface WsChatMessage {
  type: 'chat_message';
  matchId: string;
  message: ChatMessageRecord;
}

export interface WsLeaderboardUpdateMessage {
  type: 'leaderboard_update';
  matchId: string;
  leaderboard: LeaderboardEntry[];
}

export interface WsBallCommentaryMessage {
  type: 'ball_commentary';
  matchId: string;
  seq: number;
  commentary: string;
}

export type WsServerMessage =
  | WsBallMessage
  | WsMatchResetMessage
  | WsReplayCompleteMessage
  | WsChatMessage
  | WsLeaderboardUpdateMessage
  | WsBallCommentaryMessage;

export type SocketConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';
