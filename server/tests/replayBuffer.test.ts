import { describe, expect, it } from 'vitest';
import type { BallEvent, WsBallMessage } from '@krikbuzz/shared';
import { SocketSessionBuffer } from '../src/realtime/replayBuffer.js';

function makeBallMessage(seq: number): WsBallMessage {
  const ball: BallEvent = {
    id: `ball_${seq}`,
    matchId: 'demo',
    inningsNumber: 1,
    seq,
    overNumber: Math.floor((seq - 1) / 6),
    ballNumber: ((seq - 1) % 6) + 1,
    batterId: 'a1',
    batterName: 'R. Sharma',
    nonStrikerId: 'a2',
    nonStrikerName: 'I. Verma',
    bowlerId: 'b3',
    bowlerName: 'J. Hazlewood',
    runsScored: 1,
    extras: 0,
    extraType: 'none',
    totalRuns: 1,
    isLegalDelivery: true,
    isWicket: false,
    wicketType: 'none',
    createdAt: new Date().toISOString(),
  };

  return {
    type: 'ball',
    seq,
    matchId: 'demo',
    ball,
  };
}

describe('SocketSessionBuffer (Replay & Live Handoff)', () => {
  it('buffers live events during replay and emits them in ascending order without duplicates', () => {
    const emitted: number[] = [];
    const buffer = new SocketSessionBuffer(2, (msg) => emitted.push(msg.seq));

    // Live events arrive during async DB replay (including overlapping seq 4)
    buffer.enqueueLive(makeBallMessage(4));
    buffer.enqueueLive(makeBallMessage(5));

    // Replay completes with seq 3 and 4
    const count = buffer.completeReplay([makeBallMessage(4), makeBallMessage(3)]);

    expect(count).toBe(3); // 3, 4, 5
    expect(emitted).toEqual([3, 4, 5]);
    expect(buffer.isReplaying()).toBe(false);
    expect(buffer.getLastSentSeq()).toBe(5);

    // Subsequent duplicate and new live event
    buffer.enqueueLive(makeBallMessage(5));
    buffer.enqueueLive(makeBallMessage(6));
    expect(emitted).toEqual([3, 4, 5, 6]);
  });

  it('ignores replayed balls at or below initial since sequence', () => {
    const emitted: number[] = [];
    const buffer = new SocketSessionBuffer(10, (msg) => emitted.push(msg.seq));

    const count = buffer.completeReplay([makeBallMessage(9), makeBallMessage(10), makeBallMessage(11)]);
    expect(count).toBe(1);
    expect(emitted).toEqual([11]);
  });
});
