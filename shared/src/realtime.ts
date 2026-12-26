import type { BallEvent } from './match.js';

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

export type WsServerMessage = WsBallMessage | WsMatchResetMessage | WsReplayCompleteMessage;

export type SocketConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';
