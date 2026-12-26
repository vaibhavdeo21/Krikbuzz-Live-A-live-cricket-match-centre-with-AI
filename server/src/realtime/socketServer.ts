import type { Server as HttpServer } from 'node:http';
import type {
  BallEvent,
  ChatMessageRecord,
  LeaderboardEntry,
  WsBallCommentaryMessage,
  WsBallMessage,
  WsChatMessage,
  WsLeaderboardUpdateMessage,
  WsMatchResetMessage,
  WsReplayCompleteMessage,
} from '@krikbuzz/shared';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { verifyToken, type JwtPayload } from '../services/auth.service.js';
import { getMatchBallsSince } from '../services/match.service.js';
import { createRealtimeBus, type RealtimeBus } from './pubsub.js';
import { SocketSessionBuffer } from './replayBuffer.js';

const BALL_CHANNEL = 'krikbuzz:balls';
const MATCH_RESET_CHANNEL = 'krikbuzz:match_reset';
const CHAT_CHANNEL = 'krikbuzz:chat';
const LEADERBOARD_CHANNEL = 'krikbuzz:leaderboard';
const COMMENTARY_CHANNEL = 'krikbuzz:commentary';

export interface RealtimeServerOptions {
  bus?: RealtimeBus;
  redisUrl?: string;
}

export class RealtimeServer {
  public readonly io: SocketIOServer;
  private readonly bus: RealtimeBus;
  private readonly ownsBus: boolean;
  private readonly matchBuffers = new Map<string, Map<string, SocketSessionBuffer>>();

  private constructor(io: SocketIOServer, bus: RealtimeBus, ownsBus: boolean) {
    this.io = io;
    this.bus = bus;
    this.ownsBus = ownsBus;
  }

  public static async create(
    httpServer: HttpServer,
    options: RealtimeServerOptions = {}
  ): Promise<RealtimeServer> {
    const bus = options.bus ?? (await createRealtimeBus(options.redisUrl));
    const ownsBus = !options.bus;

    const io = new SocketIOServer(httpServer, {
      path: '/ws',
      cors: {
        origin: env.CLIENT_URL,
        credentials: true,
      },
      pingInterval: 15000,
      pingTimeout: 10000,
    });

    const instance = new RealtimeServer(io, bus, ownsBus);
    await instance.setup();
    return instance;
  }

  private async setup(): Promise<void> {
    // Authentication middleware (allows verified fans/admins or guest viewers)
    this.io.use((socket, next) => {
      const authToken =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : typeof socket.handshake.query?.token === 'string'
            ? socket.handshake.query.token
            : null;

      if (!authToken) {
        socket.data.user = null;
        next();
        return;
      }

      try {
        const user: JwtPayload = verifyToken(authToken);
        socket.data.user = user;
        next();
      } catch {
        next(new Error('UNAUTHORIZED: Invalid or expired authentication token'));
      }
    });

    await this.bus.subscribe(BALL_CHANNEL, (_channel, payload) => {
      try {
        const message = JSON.parse(payload) as WsBallMessage;
        this.deliverBallToLocalSockets(message);
      } catch (error) {
        logger.error('Failed to process bus ball message', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });

    await this.bus.subscribe(MATCH_RESET_CHANNEL, (_channel, payload) => {
      try {
        const message = JSON.parse(payload) as WsMatchResetMessage;
        this.io.to(`match:${message.matchId}`).emit('match_reset', message);
      } catch (error) {
        logger.error('Failed to process bus match_reset message', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });

    await this.bus.subscribe(CHAT_CHANNEL, (_channel, payload) => {
      try {
        const message = JSON.parse(payload) as WsChatMessage;
        this.io.to(`match:${message.matchId}`).emit('chat_message', message);
      } catch (error) {
        logger.error('Failed to process bus chat_message', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });

    await this.bus.subscribe(LEADERBOARD_CHANNEL, (_channel, payload) => {
      try {
        const message = JSON.parse(payload) as WsLeaderboardUpdateMessage;
        this.io.to(`match:${message.matchId}`).emit('leaderboard_update', message);
      } catch (error) {
        logger.error('Failed to process bus leaderboard_update', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });

    await this.bus.subscribe(COMMENTARY_CHANNEL, (_channel, payload) => {
      try {
        const message = JSON.parse(payload) as WsBallCommentaryMessage;
        this.io.to(`match:${message.matchId}`).emit('ball_commentary', message);
      } catch (error) {
        logger.error('Failed to process bus ball_commentary', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });

    this.io.on('connection', (socket) => {
      void this.handleConnection(socket);
    });
  }

  private deliverBallToLocalSockets(message: WsBallMessage): void {
    const buffers = this.matchBuffers.get(message.matchId);
    if (!buffers) return;

    for (const buffer of buffers.values()) {
      buffer.enqueueLive(message);
    }
  }

  private async handleConnection(socket: Socket): Promise<void> {
    const rawMatchId = socket.handshake.query.matchId;
    const matchId =
      typeof rawMatchId === 'string' && rawMatchId.trim().length > 0
        ? rawMatchId.trim()
        : 'demo';

    const rawSince = socket.handshake.query.since;
    const parsedSince =
      typeof rawSince === 'string' && /^\d+$/.test(rawSince) ? Number(rawSince) : 0;

    const room = `match:${matchId}`;
    await socket.join(room);

    // Register buffer BEFORE querying DB to capture any live balls arriving during replay
    let roomBuffers = this.matchBuffers.get(matchId);
    if (!roomBuffers) {
      roomBuffers = new Map();
      this.matchBuffers.set(matchId, roomBuffers);
    }

    const sessionBuffer = new SocketSessionBuffer(parsedSince, (msg) => {
      socket.emit('ball', msg);
    });
    roomBuffers.set(socket.id, sessionBuffer);

    socket.on('heartbeat', (ack?: (res: { ts: number }) => void) => {
      if (typeof ack === 'function') {
        ack({ ts: Date.now() });
      }
    });

    socket.on('disconnect', (reason) => {
      roomBuffers?.delete(socket.id);
      if (roomBuffers && roomBuffers.size === 0) {
        this.matchBuffers.delete(matchId);
      }
      logger.debug('WebSocket client disconnected', {
        socketId: socket.id,
        matchId,
        reason,
      });
    });

    logger.debug('WebSocket client connected', {
      socketId: socket.id,
      matchId,
      since: parsedSince,
      userId: (socket.data.user as JwtPayload | null)?.sub ?? 'guest',
    });

    try {
      const { balls } = await getMatchBallsSince(matchId, parsedSince);
      const replayMessages: WsBallMessage[] = balls.map((ball) => ({
        type: 'ball',
        seq: ball.seq,
        matchId: ball.matchId,
        ball,
      }));

      const replayedCount = sessionBuffer.completeReplay(replayMessages);
      const completeMsg: WsReplayCompleteMessage = {
        type: 'replay_complete',
        matchId,
        latestSeq: sessionBuffer.getLastSentSeq(),
        replayedCount,
      };
      socket.emit('replay_complete', completeMsg);
    } catch (error) {
      logger.error('Failed to replay missed balls on connect', {
        socketId: socket.id,
        matchId,
        since: parsedSince,
        error: error instanceof Error ? error.message : String(error),
      });
      sessionBuffer.completeReplay([]);
    }
  }

  public async publishBall(ball: BallEvent): Promise<void> {
    const message: WsBallMessage = {
      type: 'ball',
      seq: ball.seq,
      matchId: ball.matchId,
      ball,
    };
    await this.bus.publish(BALL_CHANNEL, JSON.stringify(message));
  }

  public async publishMatchReset(matchId: string): Promise<void> {
    const message: WsMatchResetMessage = {
      type: 'match_reset',
      matchId,
    };
    await this.bus.publish(MATCH_RESET_CHANNEL, JSON.stringify(message));
  }

  public async publishChatMessage(chatMessage: ChatMessageRecord): Promise<void> {
    const message: WsChatMessage = {
      type: 'chat_message',
      matchId: chatMessage.matchId,
      message: chatMessage,
    };
    await this.bus.publish(CHAT_CHANNEL, JSON.stringify(message));
  }

  public async publishLeaderboardUpdate(
    matchId: string,
    leaderboard: LeaderboardEntry[]
  ): Promise<void> {
    const message: WsLeaderboardUpdateMessage = {
      type: 'leaderboard_update',
      matchId,
      leaderboard,
    };
    await this.bus.publish(LEADERBOARD_CHANNEL, JSON.stringify(message));
  }

  public async publishBallCommentary(
    matchId: string,
    seq: number,
    commentary: string
  ): Promise<void> {
    const message: WsBallCommentaryMessage = {
      type: 'ball_commentary',
      matchId,
      seq,
      commentary,
    };
    await this.bus.publish(COMMENTARY_CHANNEL, JSON.stringify(message));
  }

  public getStats() {
    return {
      connectedClients: this.io.engine.clientsCount,
      activeMatchRooms: this.matchBuffers.size,
      busMode: this.bus.mode,
    };
  }

  public async close(): Promise<void> {
    this.matchBuffers.clear();
    await this.io.close();
    if (this.ownsBus) {
      await this.bus.close();
    }
  }
}
