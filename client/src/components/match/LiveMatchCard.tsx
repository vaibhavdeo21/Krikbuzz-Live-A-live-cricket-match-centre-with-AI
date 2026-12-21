import type { MatchSummary } from '@krikbuzz/shared';
import { MapPin, Radio } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent } from '@/components/ui/Card';

export function LiveMatchCard({ match }: { match: MatchSummary }) {
  const inn1 = match.innings.find((i) => i.inningsNumber === 1);
  const inn2 = match.innings.find((i) => i.inningsNumber === 2);

  const teamAInnings = inn1?.battingTeamId === match.teamA.id ? inn1 : inn2;
  const teamBInnings = inn1?.battingTeamId === match.teamB.id ? inn1 : inn2;

  return (
    <Link to={`/matches/${match.id}`} className="block group">
      <Card className="transition-colors group-hover:border-pitch-500/60">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="font-semibold text-slate-200">{match.format}</span>
              <span>·</span>
              <span className="flex items-center gap-1 truncate">
                <MapPin className="h-3 w-3 shrink-0" />
                {match.venue}
              </span>
            </div>
            {match.status === 'live' ? (
              <Badge variant="live">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-live-400" />
                LIVE
              </Badge>
            ) : (
              <Badge variant="outline">{match.status.toUpperCase()}</Badge>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-md text-xs font-bold text-white"
                  style={{ backgroundColor: match.teamA.primaryColor }}
                >
                  {match.teamA.shortName}
                </span>
                <span className="font-semibold text-white">{match.teamA.name}</span>
              </div>
              <div className="font-mono text-sm tabular-nums text-white">
                {teamAInnings ? (
                  <>
                    <span className="font-bold">
                      {teamAInnings.totalRuns}/{teamAInnings.wickets}
                    </span>{' '}
                    <span className="text-xs text-slate-400">({teamAInnings.overs})</span>
                  </>
                ) : (
                  <span className="text-xs text-slate-500">Yet to bat</span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-md text-xs font-bold text-white"
                  style={{ backgroundColor: match.teamB.primaryColor }}
                >
                  {match.teamB.shortName}
                </span>
                <span className="font-semibold text-white">{match.teamB.name}</span>
              </div>
              <div className="font-mono text-sm tabular-nums text-white">
                {teamBInnings && (teamBInnings.overs !== '0.0' || match.currentInnings === 2) ? (
                  <>
                    <span className="font-bold">
                      {teamBInnings.totalRuns}/{teamBInnings.wickets}
                    </span>{' '}
                    <span className="text-xs text-slate-400">({teamBInnings.overs})</span>
                  </>
                ) : (
                  <span className="text-xs text-slate-500">Yet to bat</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs">
            <span className="text-slate-400">
              {match.resultText || `Innings ${match.currentInnings} in progress`}
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-live-400 group-hover:underline">
              <Radio className="h-3.5 w-3.5" />
              Match Centre
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
