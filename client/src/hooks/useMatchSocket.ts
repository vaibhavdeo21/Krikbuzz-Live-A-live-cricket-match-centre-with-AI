import { useEffect, useRef, useState } from 'react';
import type {
  BallEvent,
  ChatMessageRecord,
  LeaderboardEntry,
  SocketConnectionStatus,
  WsBallCommentaryMessage,
  WsBallMessage,
  WsChatMessage,
  WsLeaderboardUpdateMessage,
  WsMatchResetMessage,
  WsReplayCompleteMessage,
} from '@krikbuzz/shared';
import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '@/store/auth.store';

export class SequenceTracker {
  private lastSeq: number;

  constructor(initialSeq = 0) {
    this.lastSeq = Math.max(0, initialSeq);
  }

  public getLastSeq(): number {
    return this.lastSeq;
  }

  public canProcess(seq: number): boolean {
    return seq > this.lastSeq;
  }

  public markProcessed(seq: number): void {
    if (seq > this.lastSeq) {
      this.lastSeq = seq;
    }
  }

  public reset(): void {
    this.lastSeq = 0;
  }
}

interface UseMatchSocketOptions {
  matchId: string;
  initialSeq?: number;
  onBall: (ball: BallEvent) => void;
  onMatchReset?: () => void;
  onChatMessage?: (message: ChatMessageRecord) => void;
  onLeaderboardUpdate?: (leaderboard: LeaderboardEntry[]) => void;
  onBallCommentary?: (payload: { seq: number; commentary: string }) => void;
}

export function useMatchSocket({
  matchId,
  initialSeq = 0,
  onBall,
  onMatchReset,
  onChatMessage,
  onLeaderboardUpdate,
  onBallCommentary,
}: UseMatchSocketOptions) {
  const token = useAuthStore((s) => s.token);
  const trackerRef = useRef(new SequenceTracker(initialSeq));
  const onBallRef = useRef(onBall);
  const onMatchResetRef = useRef(onMatchReset);
  const onChatRef = useRef(onChatMessage);
  const onLeaderboardRef = useRef(onLeaderboardUpdate);
  const onCommentaryRef = useRef(onBallCommentary);
  onBallRef.current = onBall;
  onMatchResetRef.current = onMatchReset;
  onChatRef.current = onChatMessage;
  onLeaderboardRef.current = onLeaderboardUpdate;
  onCommentaryRef.current = onBallCommentary;

  const [status, setStatus] = useState<SocketConnectionStatus>('connecting');
  const [lastSeq, setLastSeq] = useState<number>(initialSeq);
  const [replayedCount, setReplayedCount] = useState<number>(0);

  useEffect(() => {
    if (initialSeq > trackerRef.current.getLastSeq()) {
      trackerRef.current.markProcessed(initialSeq);
      setLastSeq(initialSeq);
    }
  }, [initialSeq]);

  useEffect(() => {
    const wsUrl = import.meta.env.VITE_API_URL || undefined;
    setStatus('connecting');

    const socket: Socket = io(wsUrl, {
      path: '/ws',
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 16000,
      randomizationFactor: 0.3,
      query: {
        matchId,
        since: String(trackerRef.current.getLastSeq()),
      },
      auth: token ? { token } : undefined,
    });

    const heartbeatTimer = window.setInterval(() => {
      if (socket.connected) {
        socket.emit('heartbeat');
      }
    }, 15000);

    socket.on('connect', () => {
      setStatus('connected');
    });

    socket.io.on('reconnect_attempt', () => {
      setStatus('reconnecting');
      socket.io.opts.query = {
        matchId,
        since: String(trackerRef.current.getLastSeq()),
      };
    });

    socket.on('disconnect', () => {
      setStatus('reconnecting');
    });

    socket.on('connect_error', () => {
      setStatus('error');
    });

    socket.on('ball', (msg: WsBallMessage) => {
      if (!msg || msg.type !== 'ball' || msg.matchId !== matchId) return;
      if (!trackerRef.current.canProcess(msg.seq)) return;

      onBallRef.current(msg.ball);
      trackerRef.current.markProcessed(msg.seq);
      setLastSeq(msg.seq);
    });

    socket.on('replay_complete', (msg: WsReplayCompleteMessage) => {
      if (!msg || msg.matchId !== matchId) return;
      setReplayedCount(msg.replayedCount);
      if (msg.latestSeq > trackerRef.current.getLastSeq()) {
        trackerRef.current.markProcessed(msg.latestSeq);
        setLastSeq(msg.latestSeq);
      }
    });

    socket.on('match_reset', (msg: WsMatchResetMessage) => {
      if (!msg || msg.matchId !== matchId) return;
      trackerRef.current.reset();
      setLastSeq(0);
      setReplayedCount(0);
      onMatchResetRef.current?.();
    });

    socket.on('chat_message', (msg: WsChatMessage) => {
      if (!msg || msg.type !== 'chat_message' || msg.matchId !== matchId) return;
      onChatRef.current?.(msg.message);
    });

    socket.on('leaderboard_update', (msg: WsLeaderboardUpdateMessage) => {
      if (!msg || msg.type !== 'leaderboard_update' || msg.matchId !== matchId) return;
      onLeaderboardRef.current?.(msg.leaderboard);
    });

    socket.on('ball_commentary', (msg: WsBallCommentaryMessage) => {
      if (!msg || msg.type !== 'ball_commentary' || msg.matchId !== matchId) return;
      onCommentaryRef.current?.({ seq: msg.seq, commentary: msg.commentary });
    });

    return () => {
      window.clearInterval(heartbeatTimer);
      socket.disconnect();
    };
  }, [matchId, token]);

  return {
    status,
    lastSeq,
    replayedCount,
  };
}
