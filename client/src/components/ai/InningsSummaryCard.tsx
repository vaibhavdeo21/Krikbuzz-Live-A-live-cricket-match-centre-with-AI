import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { aiApi } from '@/lib/api';

export function InningsSummaryCard({ matchId }: { matchId: string }) {
  const summaryQuery = useQuery({
    queryKey: ['summary', matchId],
    queryFn: () => aiApi.getSummary(matchId),
    refetchInterval: 10_000,
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4 text-pitch-500" />
          Innings Highlights &amp; Summary
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {summaryQuery.isLoading ? (
          <p className="text-sm text-slate-400">Generating innings summary...</p>
        ) : !summaryQuery.data?.summaries.length ? (
          <p className="text-sm text-slate-500">
            Innings highlights will appear once deliveries are recorded.
          </p>
        ) : (
          summaryQuery.data.summaries.map((inn) => (
            <div
              key={inn.inningsNumber}
              className="rounded-xl border border-slate-800/80 bg-navy-950/60 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-white">
                  Innings {inn.inningsNumber}: {inn.battingTeamName}
                </h4>
                <span className="font-mono text-sm font-bold text-live-400">
                  {inn.totalRuns}/{inn.wickets} ({inn.overs})
                </span>
              </div>

              <ul className="list-disc space-y-1 pl-5 text-xs text-slate-300">
                {inn.highlights.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>

              <div className="grid gap-2 pt-1 text-xs sm:grid-cols-2">
                <div className="rounded-lg bg-navy-900/90 p-2.5">
                  <p className="text-slate-500">Top Batter</p>
                  <p className="mt-0.5 font-medium text-white">{inn.topBatter ?? '—'}</p>
                </div>
                <div className="rounded-lg bg-navy-900/90 p-2.5">
                  <p className="text-slate-500">Top Bowler</p>
                  <p className="mt-0.5 font-medium text-white">{inn.topBowler ?? '—'}</p>
                </div>
              </div>

              <div className="text-xs text-slate-400">
                <span className="font-semibold text-slate-300">Turning Points: </span>
                {inn.turningPoints.join(' ')}
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
