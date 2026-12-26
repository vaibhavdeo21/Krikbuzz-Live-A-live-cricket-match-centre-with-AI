import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ConnectionStatusBanner } from '@/components/match/ConnectionStatusBanner';
import { SequenceTracker } from '@/hooks/useMatchSocket';

describe('Phase 3 Client WebSocket Sequence & Status', () => {
  it('tracks last processed seq and rejects duplicates or out-of-order balls', () => {
    const tracker = new SequenceTracker(10);

    expect(tracker.getLastSeq()).toBe(10);
    expect(tracker.canProcess(10)).toBe(false);
    expect(tracker.canProcess(9)).toBe(false);
    expect(tracker.canProcess(11)).toBe(true);

    tracker.markProcessed(11);
    expect(tracker.getLastSeq()).toBe(11);
    expect(tracker.canProcess(11)).toBe(false);

    tracker.reset();
    expect(tracker.getLastSeq()).toBe(0);
    expect(tracker.canProcess(1)).toBe(true);
  });

  it('renders connected, reconnecting, and offline status banners', () => {
    const { rerender } = render(
      <ConnectionStatusBanner status="connected" lastSeq={42} replayedCount={3} />
    );
    expect(screen.getByText(/live stream connected/i)).toBeInTheDocument();
    expect(screen.getByText(/caught up 3 balls/i)).toBeInTheDocument();
    expect(screen.getByText(/seq #42/i)).toBeInTheDocument();

    rerender(<ConnectionStatusBanner status="reconnecting" lastSeq={42} replayedCount={0} />);
    expect(screen.getByText(/reconnecting & catching up from seq #42/i)).toBeInTheDocument();

    rerender(<ConnectionStatusBanner status="error" lastSeq={42} replayedCount={0} />);
    expect(screen.getByText(/live stream temporarily offline/i)).toBeInTheDocument();
  });
});
