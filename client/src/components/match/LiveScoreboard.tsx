import type { BallEvent, InningsScorecard, MatchDetail } from '@krikbuzz/shared';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent } from '@/components/ui/Card';
import { cn } from '@/lib/utils';

export function formatBallBadge(ball: BallEvent): { label: string; className: string } {
  if (ball.isWicket) {
    return { label: 'W', className: 'bg-rose-600 text-white border-rose-500' };
  }
  if (ball.extraType === 'wide') {
    return {
      label: ball.extras > 1 ? `${ball.extras}Wd` : 'Wd',
      className: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    };
  }
  if (ball.extraType === 'no_ball') {
    return {
      label: ball.runsScored > 0 ? `${ball.runsScored}+NB` : 'NB',
      className: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    };
  }
  if (ball.extraType === 'bye') {
    return {
      label: `${ball.extras}B`,
      className: 'bg-slate-700 text-slate-200 border-slate-600',
    };
  }
  if (ball.extraType === 'leg_bye') {
    return {
      label: `${ball.extras}LB`,
      className: 'bg-slate-700 text-slate-200 border-slate-600',
    };
  }
  if (ball.runsScored === 6) {
    return { label: '6', className: 'bg-live-500 text-navy-950 font-bold border-live-400' };
  }
  if (ball.runsScored === 4) {
    return { label: '4', className: 'bg-pitch-600 text-white font-bold border-pitch-500' };
  }
  if (ball.runsScored === 0) {
    return { label: '•', className: 'bg-navy-800 text-slate-400 border-slate-700' };
  }
  return {
    label: String(ball.runsScored),
    className: 'bg-navy-800 text-slate-100 border-slate-700',
  };
}

export function LiveScoreboard({
  match,
  activeInnings,
}: {
  match: MatchDetail;
  activeInnings: InningsScorecard;
}) {
  const striker = activeInnings.batting.find((b) => b.playerId === activeInnings.strikerId);
  const nonStriker = activeInnings.batting.find((b) => b.playerId === activeInnings.nonStrikerId);
  const bowler = activeInnings.bowling.find((b) => b.playerId === activeInnings.currentBowlerId);

  return (
    <Card className="border-pitch-700/50 bg-gradient-to-br from-navy-900 via-navy-900 to-pitch-900/30">
      <CardContent className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              {match.format} · {match.venue}
            </p>
            <h1 className="mt-1 text-xl font-bold text-white sm:text-2xl">{match.title}</h1>
          </div>
          {match.status === 'live' ? (
            <Badge variant="live">
              <span className="h-2 w-2 animate-pulse rounded-full bg-live-400" />
              LIVE · INNINGS {match.currentInnings}
            </Badge>
          ) : (
            <Badge variant="outline">{match.status.toUpperCase()}</Badge>
          )}
        </div>

        {/* Main Score Row */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800/80 bg-navy-950/60 p-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-md text-xs font-bold text-white"
                style={{ backgroundColor: activeInnings.battingTeam.primaryColor }}
              >
                {activeInnings.battingTeam.shortName}
              </span>
              <span className="text-base font-semibold text-slate-200">
                {activeInnings.battingTeam.name}
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-3 font-mono tabular-nums">
              <span className="text-4xl font-extrabold tracking-tight text-white">
                {activeInnings.totalRuns}/{activeInnings.wickets}
              </span>
              <span className="text-lg text-slate-400">({activeInnings.overs} ov)</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-sm font-mono tabular-nums">
            <div>
              <p className="text-xs font-sans text-slate-400">CRR</p>
              <p className="text-lg font-semibold text-live-400">
                {activeInnings.runRate.toFixed(2)}
              </p>
            </div>
            {activeInnings.target != null && (
              <>
                <div>
                  <p className="text-xs font-sans text-slate-400">Target</p>
                  <p className="text-lg font-semibold text-white">{activeInnings.target}</p>
                </div>
                {activeInnings.requiredRunRate != null && (
                  <div>
                    <p className="text-xs font-sans text-slate-400">RRR</p>
                    <p className="text-lg font-semibold text-amber-300">
                      {activeInnings.requiredRunRate.toFixed(2)}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Current Batters & Bowler */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-800/80 bg-navy-950/40 p-3 text-xs space-y-1.5">
            <p className="font-semibold uppercase tracking-wider text-slate-500">Batters</p>
            {striker ? (
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-white">
                  {striker.playerName} <span className="text-live-400">*</span>
                </span>
                <span className="font-mono tabular-nums text-slate-200">
                  {striker.runs} ({striker.balls})
                </span>
              </div>
            ) : (
              <p className="text-slate-500">Waiting for opening delivery...</p>
            )}
            {nonStriker && (
              <div className="flex items-center justify-between text-sm text-slate-400">
                <span>{nonStriker.playerName}</span>
                <span className="font-mono tabular-nums">
                  {nonStriker.runs} ({nonStriker.balls})
                </span>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-navy-950/40 p-3 text-xs space-y-1.5">
            <p className="font-semibold uppercase tracking-wider text-slate-500">Bowler</p>
            {bowler ? (
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-white">{bowler.playerName}</span>
                <span className="font-mono tabular-nums text-slate-200">
                  {bowler.wickets}-{bowler.runsConceded} ({bowler.overs})
                </span>
              </div>
            ) : (
              <p className="text-slate-500">Waiting for bowler...</p>
            )}
            <div className="flex items-center gap-1.5 pt-1 overflow-x-auto">
              <span className="text-slate-500 mr-1">This over:</span>
              {activeInnings.currentOverBalls.length === 0 ? (
                <span className="text-slate-500">—</span>
              ) : (
                activeInnings.currentOverBalls.map((ball) => {
                  const badge = formatBallBadge(ball);
                  return (
                    <span
                      key={ball.id}
                      className={cn(
                        'inline-flex h-6 min-w-6 items-center justify-center rounded-full border px-1.5 font-mono text-[11px]',
                        badge.className
                      )}
                    >
                      {badge.label}
                    </span>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
