import type { BallEvent, ChatMessageRecord, LeaderboardEntry } from '@krikbuzz/shared';
import type { RealtimeServer } from './socketServer.js';

let activeRealtimeServer: RealtimeServer | null = null;

export function setRealtimeServer(server: RealtimeServer | null): void {
  activeRealtimeServer = server;
}

export function getRealtimeServer(): RealtimeServer | null {
  return activeRealtimeServer;
}

export async function broadcastBall(ball: BallEvent): Promise<void> {
  if (!activeRealtimeServer) return;
  await activeRealtimeServer.publishBall(ball);
}

export async function broadcastMatchReset(matchId: string): Promise<void> {
  if (!activeRealtimeServer) return;
  await activeRealtimeServer.publishMatchReset(matchId);
}

export async function broadcastChatMessage(message: ChatMessageRecord): Promise<void> {
  if (!activeRealtimeServer) return;
  await activeRealtimeServer.publishChatMessage(message);
}

export async function broadcastLeaderboardUpdate(
  matchId: string,
  leaderboard: LeaderboardEntry[]
): Promise<void> {
  if (!activeRealtimeServer) return;
  await activeRealtimeServer.publishLeaderboardUpdate(matchId, leaderboard);
}

export async function broadcastBallCommentary(
  matchId: string,
  seq: number,
  commentary: string
): Promise<void> {
  if (!activeRealtimeServer) return;
  await activeRealtimeServer.publishBallCommentary(matchId, seq, commentary);
}
