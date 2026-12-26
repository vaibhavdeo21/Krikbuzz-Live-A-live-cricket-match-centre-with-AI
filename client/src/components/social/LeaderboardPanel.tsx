import { useQuery } from '@tanstack/react-query';
import type { LeaderboardEntry } from '@krikbuzz/shared';
import { Award, Trophy } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { socialApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth.store';

export function LeaderboardPanel({
  matchId,
  liveLeaderboard,
}: {
  matchId: string;
  liveLeaderboard?: LeaderboardEntry[] | null;
}) {
  const user = useAuthStore((s) => s.user);

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard', matchId],
    queryFn: () => socialApi.getLeaderboard(matchId),
  });

  const entries = liveLeaderboard ?? leaderboardQuery.data?.leaderboard ?? [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Trophy className="h-4 w-4 text-amber-400" />
          Match Leaderboard
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0 overflow-x-auto">
        {leaderboardQuery.isLoading && entries.length === 0 ? (
          <div className="p-6 text-sm text-slate-400">Loading leaderboard...</div>
        ) : entries.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No predictions scored yet. Submit an over prediction to appear on the leaderboard.
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-y border-slate-800 bg-navy-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Rank</th>
                <th className="px-4 py-2.5">Player</th>
                <th className="px-3 py-2.5 text-right">Correct</th>
                <th className="px-3 py-2.5 text-right">Played</th>
                <th className="px-4 py-2.5 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {entries.map((entry) => {
                const isMe = user?.id === entry.userId;
                return (
                  <tr
                    key={entry.userId}
                    className={cn(
                      'hover:bg-navy-850/40',
                      isMe && 'bg-pitch-900/20'
                    )}
                  >
                    <td className="px-4 py-2.5 font-mono font-bold tabular-nums">
                      {entry.rank <= 3 ? (
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <Award className="h-3.5 w-3.5" />#{entry.rank}
                        </span>
                      ) : (
                        <span className="text-slate-400">#{entry.rank}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-white">
                      {entry.name}
                      {isMe && (
                        <Badge variant="live" className="ml-2 text-[10px]">
                          You
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {entry.correctPredictions}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-400">
                      {entry.participationCount}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-live-400">
                      {entry.totalPoints}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
