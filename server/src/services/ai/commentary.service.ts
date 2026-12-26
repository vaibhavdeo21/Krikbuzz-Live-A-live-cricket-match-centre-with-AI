import type { BallEvent } from '@krikbuzz/shared';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { broadcastBallCommentary } from '../../realtime/hub.js';
import { getLlmProvider } from './llmProvider.js';

const inFlightBalls = new Set<string>();

export function buildFallbackBallCommentary(ball: BallEvent): string {
  const overLabel = `${ball.overNumber}.${ball.ballNumber}`;
  const duel = `${ball.bowlerName} to ${ball.batterName}`;

  if (ball.isWicket) {
    const dismissed = ball.dismissedPlayerName ?? ball.batterName;
    return `${overLabel}: WICKET! ${duel} — ${dismissed} is out (${ball.wicketType.replace('_', ' ')}).`;
  }
  if (ball.extraType === 'wide') {
    return `${overLabel}: ${duel} — Wide ball down the leg/off channel (+${ball.extras}).`;
  }
  if (ball.extraType === 'no_ball') {
    return `${overLabel}: ${duel} — No-ball! ${ball.runsScored} run(s) off the bat plus 1 extra.`;
  }
  if (ball.extraType === 'bye') {
    return `${overLabel}: ${duel} — ${ball.extras} bye(s) sneak past the keeper.`;
  }
  if (ball.extraType === 'leg_bye') {
    return `${overLabel}: ${duel} — ${ball.extras} leg-bye(s) off the pads.`;
  }
  if (ball.runsScored === 6) {
    return `${overLabel}: ${duel} — SIX! Launched cleanly over the boundary ropes!`;
  }
  if (ball.runsScored === 4) {
    return `${overLabel}: ${duel} — FOUR! Pierces the gap and races to the fence.`;
  }
  if (ball.runsScored === 0) {
    return `${overLabel}: ${duel} — Dot ball, watchful defense with no run taken.`;
  }
  return `${overLabel}: ${duel} — Worked away for ${ball.runsScored} run${ball.runsScored === 1 ? '' : 's'}.`;
}

export async function generateAndPersistBallCommentary(ball: BallEvent): Promise<string | null> {
  if (ball.commentary || inFlightBalls.has(ball.id)) {
    return ball.commentary ?? null;
  }

  inFlightBalls.add(ball.id);
  try {
    const existing = await prisma.ball.findUnique({
      where: { id: ball.id },
      select: { commentary: true },
    });

    if (existing?.commentary) {
      return existing.commentary;
    }

    const llm = getLlmProvider();
    let commentary: string | null = null;

    if (llm.name === 'gemini') {
      const prompt = [
        'Write ONE concise, exciting cricket commentary sentence for this single delivery.',
        'Use ONLY the supplied ball facts. Do NOT invent player career stats or other match events.',
        JSON.stringify({
          innings: ball.inningsNumber,
          over: `${ball.overNumber}.${ball.ballNumber}`,
          batter: ball.batterName,
          bowler: ball.bowlerName,
          runsScored: ball.runsScored,
          extras: ball.extras,
          extraType: ball.extraType,
          isWicket: ball.isWicket,
          wicketType: ball.wicketType,
        }),
      ].join('\n');
      commentary = await llm.generateText(prompt, { maxTokens: 70, temperature: 0.3 });
    }

    const finalCommentary = commentary ?? buildFallbackBallCommentary(ball);

    const updated = await prisma.ball.updateMany({
      where: { id: ball.id, commentary: null },
      data: { commentary: finalCommentary },
    });

    if (updated.count > 0) {
      await broadcastBallCommentary(ball.matchId, ball.seq, finalCommentary);
    }

    return finalCommentary;
  } catch (error) {
    logger.error('Async ball commentary generation failed', {
      ballId: ball.id,
      seq: ball.seq,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  } finally {
    inFlightBalls.delete(ball.id);
  }
}

export function enqueueBallCommentary(ball: BallEvent): void {
  // Fire-and-forget so live ball broadcasting is never blocked by AI latency
  setImmediate(() => {
    void generateAndPersistBallCommentary(ball);
  });
}
