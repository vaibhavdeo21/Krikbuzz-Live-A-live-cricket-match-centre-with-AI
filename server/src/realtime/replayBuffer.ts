import type { WsBallMessage } from '@krikbuzz/shared';

export class SocketSessionBuffer {
  private phase: 'replaying' | 'live' = 'replaying';
  private lastSentSeq: number;
  private buffer: WsBallMessage[] = [];
  private readonly emitFn: (msg: WsBallMessage) => void;

  constructor(initialSince: number, emitFn: (msg: WsBallMessage) => void) {
    this.lastSentSeq = Math.max(0, initialSince);
    this.emitFn = emitFn;
  }

  public getLastSentSeq(): number {
    return this.lastSentSeq;
  }

  public isReplaying(): boolean {
    return this.phase === 'replaying';
  }

  public enqueueLive(message: WsBallMessage): void {
    if (this.phase === 'replaying') {
      this.buffer.push(message);
      return;
    }

    if (message.seq > this.lastSentSeq) {
      this.lastSentSeq = message.seq;
      this.emitFn(message);
    }
  }

  public completeReplay(replayedMessages: WsBallMessage[]): number {
    const sortedReplay = [...replayedMessages].sort((a, b) => a.seq - b.seq);
    let replayedCount = 0;

    for (const msg of sortedReplay) {
      if (msg.seq > this.lastSentSeq) {
        this.lastSentSeq = msg.seq;
        this.emitFn(msg);
        replayedCount += 1;
      }
    }

    const sortedBuffered = [...this.buffer].sort((a, b) => a.seq - b.seq);
    for (const msg of sortedBuffered) {
      if (msg.seq > this.lastSentSeq) {
        this.lastSentSeq = msg.seq;
        this.emitFn(msg);
        replayedCount += 1;
      }
    }

    this.buffer = [];
    this.phase = 'live';
    return replayedCount;
  }
}
