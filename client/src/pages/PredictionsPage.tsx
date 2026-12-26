import { useQuery } from '@tanstack/react-query';
import { LeaderboardPanel } from '@/components/social/LeaderboardPanel';
import { PredictionsPanel } from '@/components/social/PredictionsPanel';
import { matchApi } from '@/lib/api';

export function PredictionsPage() {
  const matchQuery = useQuery({
    queryKey: ['match', 'demo'],
    queryFn: () => matchApi.getById('demo'),
    refetchInterval: 5000,
  });

  if (matchQuery.isLoading) {
    return <div className="p-6 text-sm text-slate-400">Loading match predictions...</div>;
  }

  const match = matchQuery.data?.match;
  const activeInnings =
    match?.inningsDetails.find((i) => i.inningsNumber === match.currentInnings) ??
    match?.inningsDetails[0];

  if (!match || !activeInnings) {
    return (
      <div className="p-6 text-sm text-slate-400">
        Start the backend server to load live over predictions.
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <PredictionsPanel
        matchId={match.id}
        currentInnings={match.currentInnings}
        legalBalls={activeInnings.legalBalls}
        oversLimit={match.oversLimit}
        matchCompleted={match.status === 'completed'}
      />
      <LeaderboardPanel matchId={match.id} />
    </div>
  );
}
