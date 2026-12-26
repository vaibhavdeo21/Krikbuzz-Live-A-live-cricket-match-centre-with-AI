import type { BallEvent } from '@krikbuzz/shared';
import { formatBallBadge } from '@/components/match/LiveScoreboard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { cn } from '@/lib/utils';

function describeBall(ball: BallEvent): string {
  if (ball.commentary) return ball.commentary;

  const base = `${ball.bowlerName} to ${ball.batterName}`;
  if (ball.isWicket) {
    return `${base} — OUT (${ball.wicketType.replace('_', ' ')})! ${ball.dismissedPlayerName ?? ball.batterName} departs.`;
  }
  if (ball.extraType === 'wide') return `${base} — Wide ball (+${ball.extras}).`;
  if (ball.extraType === 'no_ball') {
    return `${base} — No-ball! ${ball.runsScored} run(s) off the bat (+1 NB).`;
  }
  if (ball.extraType === 'bye') return `${base} — ${ball.extras} bye(s).`;
  if (ball.extraType === 'leg_bye') return `${base} — ${ball.extras} leg-bye(s).`;
  if (ball.runsScored === 6) return `${base} — SIX! Massive hit over the ropes.`;
  if (ball.runsScored === 4) return `${base} — FOUR! Timed cleanly to the boundary.`;
  if (ball.runsScored === 0) return `${base} — Dot ball, solid defense.`;
  return `${base} — ${ball.runsScored} run${ball.runsScored === 1 ? '' : 's'}.`;
}

export function BallByBallFeed({
  balls,
  highlightedSeq,
}: {
  balls: BallEvent[];
  highlightedSeq?: number | null;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Ball-by-Ball Commentary</CardTitle>
      </CardHeader>
      <CardContent className="divide-y divide-slate-800/70 p-0">
        {balls.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-slate-500">
            Waiting for the first delivery...
          </div>
        ) : (
          balls.map((ball) => {
            const badge = formatBallBadge(ball);
            const isHighlighted = highlightedSeq != null && ball.seq === highlightedSeq;
            return (
              <div
                key={ball.id}
                className={cn(
                  'flex items-start gap-3.5 px-4 py-3.5 sm:px-6 transition-colors hover:bg-navy-850/40',
                  isHighlighted && 'bg-pitch-900/25 border-l-2 border-l-live-400'
                )}
              >
                <div className="flex shrink-0 items-center gap-2 pt-0.5">
                  <span className="w-10 font-mono text-xs font-semibold tabular-nums text-slate-400">
                    {ball.overNumber}.{ball.ballNumber}
                  </span>
                  <span
                    className={cn(
                      'inline-flex h-7 min-w-7 items-center justify-center rounded-full border px-1.5 font-mono text-xs',
                      badge.className
                    )}
                  >
                    {badge.label}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-200">{describeBall(ball)}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    Innings {ball.inningsNumber} · Seq #{ball.seq}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
