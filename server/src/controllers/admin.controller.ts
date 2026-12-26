import type { NextFunction, Request, Response } from 'express';
import type { AdminSimulateInput } from '@krikbuzz/shared';
import { getRecentErrors } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { broadcastMatchReset, getRealtimeServer } from '../realtime/hub.js';
import { getAiStatus } from '../services/ai/llmProvider.js';
import { DEMO_MATCH_ID, ensureDemoMatch, resetDemoMatch } from '../services/match.service.js';
import {
  getSimulatorStatus,
  runSimulatorTick,
  startDemoSimulator,
  stopDemoSimulator,
} from '../services/simulator.service.js';

function getMatchId(req: Request): string {
  return Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
}

export async function simulateMatchHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = getMatchId(req);
    const { action } = req.body as AdminSimulateInput;

    if (matchId === DEMO_MATCH_ID) {
      await ensureDemoMatch();
    }

    switch (action) {
      case 'start':
        await startDemoSimulator();
        break;
      case 'stop':
        stopDemoSimulator();
        break;
      case 'step':
        await runSimulatorTick();
        break;
      case 'reset':
        await resetDemoMatch();
        await broadcastMatchReset(matchId);
        break;
    }

    res.status(200).json({
      ok: true,
      matchId,
      action,
      simulator: getSimulatorStatus(),
    });
  } catch (error) {
    next(error);
  }
}

export async function adminOverviewHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    let database: 'connected' | 'disconnected' = 'disconnected';
    try {
      await prisma.$queryRaw`SELECT 1`;
      database = 'connected';
    } catch {
      database = 'disconnected';
    }

    const realtimeStats = getRealtimeServer()?.getStats() ?? {
      connectedClients: 0,
      activeMatchRooms: 0,
      busMode: 'memory' as const,
    };

    res.status(200).json({
      health: {
        status: 'ok',
        database,
        uptimeSeconds: Math.floor(process.uptime()),
      },
      simulator: getSimulatorStatus(),
      realtime: realtimeStats,
      ai: getAiStatus(),
      recentErrors: getRecentErrors(),
    });
  } catch (error) {
    next(error);
  }
}
