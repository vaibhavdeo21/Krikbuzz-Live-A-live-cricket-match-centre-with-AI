import type { DeliveryOutcomeInput } from '../engine/scoring.js';
import { logger } from '../lib/logger.js';
import {
  broadcastBall,
  broadcastLeaderboardUpdate,
  broadcastMatchReset,
} from '../realtime/hub.js';
import { enqueueBallCommentary } from './ai/commentary.service.js';
import {
  DEMO_MATCH_ID,
  ensureDemoMatch,
  getMatchById,
  recordDelivery,
  resetDemoMatch,
} from './match.service.js';
import { getLeaderboard, settleOverPredictions } from './prediction.service.js';

const DEFAULT_TICK_MS = 2500;

let timer: NodeJS.Timeout | null = null;
let isTicking = false;
let isRunning = false;

export function generateRealisticDelivery(randomFn: () => number = Math.random): DeliveryOutcomeInput {
  const roll = randomFn();

  if (roll < 0.28) return { batRuns: 0, extraType: 'none' }; // dot ball
  if (roll < 0.58) return { batRuns: 1, extraType: 'none' }; // single
  if (roll < 0.71) return { batRuns: 2, extraType: 'none' }; // double
  if (roll < 0.74) return { batRuns: 3, extraType: 'none' }; // triple
  if (roll < 0.84) return { batRuns: 4, extraType: 'none' }; // four
  if (roll < 0.90) return { batRuns: 6, extraType: 'none' }; // six
  if (roll < 0.93) return { batRuns: 0, extraRuns: 0, extraType: 'wide' }; // wide
  if (roll < 0.95) return { batRuns: 1, extraType: 'no_ball' }; // no-ball + 1
  if (roll < 0.965) return { batRuns: 0, extraRuns: 1, extraType: 'leg_bye' }; // leg bye
  if (roll < 0.975) return { batRuns: 0, extraRuns: 1, extraType: 'bye' }; // bye

  const wicketTypes = ['bowled', 'caught', 'lbw', 'run_out', 'stumped'] as const;
  const wicketType = wicketTypes[Math.floor(randomFn() * wicketTypes.length)];
  return {
    batRuns: 0,
    extraType: 'none',
    wicketType,
    dismissedRole: 'striker',
  };
}

export async function runSimulatorTick(): Promise<void> {
  if (isTicking) return;
  isTicking = true;

  try {
    await ensureDemoMatch();
    const match = await getMatchById(DEMO_MATCH_ID);

    if (match.status === 'completed') {
      logger.info('Demo match completed; resetting for continuous loop');
      await resetDemoMatch();
      await broadcastMatchReset(DEMO_MATCH_ID);
      return;
    }

    const outcome = generateRealisticDelivery();
    const { ball, matchCompleted, settledOver } = await recordDelivery(DEMO_MATCH_ID, outcome);
    await broadcastBall(ball);
    enqueueBallCommentary(ball);

    if (settledOver) {
      const settledCount = await settleOverPredictions(
        DEMO_MATCH_ID,
        settledOver.inningsNumber,
        settledOver.overNumber
      );
      if (settledCount > 0) {
        const leaderboard = await getLeaderboard(DEMO_MATCH_ID);
        await broadcastLeaderboardUpdate(DEMO_MATCH_ID, leaderboard);
      }
    }

    logger.debug('Simulator persisted ball', {
      matchId: DEMO_MATCH_ID,
      seq: ball.seq,
      innings: ball.inningsNumber,
      over: `${ball.overNumber}.${ball.ballNumber}`,
      runs: ball.totalRuns,
      wicket: ball.isWicket,
    });

    if (matchCompleted) {
      logger.info('Demo match finished; will loop on next tick');
    }
  } catch (error) {
    logger.error('Simulator tick failed', {
      error: error instanceof Error ? error.message : String(error),
    });
  } finally {
    isTicking = false;
  }
}

export async function startDemoSimulator(intervalMs = DEFAULT_TICK_MS): Promise<void> {
  if (isRunning) return;
  isRunning = true;

  try {
    await ensureDemoMatch();
  } catch (error) {
    logger.error('Failed to ensure demo match on simulator start', {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  timer = setInterval(() => {
    void runSimulatorTick();
  }, intervalMs);

  logger.info(`Demo match simulator started (interval: ${intervalMs}ms)`);
}

export function stopDemoSimulator(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  isRunning = false;
  logger.info('Demo match simulator stopped');
}

export function getSimulatorStatus() {
  return { isRunning, isTicking };
}
