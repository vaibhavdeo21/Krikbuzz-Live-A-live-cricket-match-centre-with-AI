import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { BallByBallFeed } from '@/components/match/BallByBallFeed';
import { LiveScoreboard } from '@/components/match/LiveScoreboard';
import { ScorecardTables } from '@/components/match/ScorecardTables';
import { Button } from '@/components/ui/Button';
import { matchApi } from '@/lib/api';
import { cn } from '@/lib/utils';

type Tab = 'commentary' | 'scorecard';

export function MatchCentrePage() {
  const { id = 'demo' } = useParams<{ id: string }>();
  const [activeTab, setActiveTab] = useState<Tab>('commentary');

  const matchQuery = useQuery({
    queryKey: ['match', id],
    queryFn: () => matchApi.getById(id),
    refetchInterval: 2500,
  });

  if (matchQuery.isLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-pitch-500 border-t-transparent" />
      </div>
    );
  }

  if (matchQuery.isError || !matchQuery.data) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
        <p className="text-sm text-rose-300">Unable to load match "{id}".</p>
        <Link to="/" className="mt-4 inline-block">
          <Button variant="outline" size="sm">
            Back to Match Centre
          </Button>
        </Link>
      </div>
    );
  }

  const { match } = matchQuery.data;
  const activeInnings =
    match.inningsDetails.find((i) => i.inningsNumber === match.currentInnings) ??
    match.inningsDetails[0];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Matches
        </Link>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void matchQuery.refetch()}
          disabled={matchQuery.isFetching}
        >
          <RefreshCw className={cn('h-3.5 w-3.5', matchQuery.isFetching && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      {activeInnings && <LiveScoreboard match={match} activeInnings={activeInnings} />}

      {/* View Tabs */}
      <div className="flex gap-2 border-b border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('commentary')}
          className={cn(
            'rounded-lg px-4 py-2 text-sm font-medium transition-colors',
            activeTab === 'commentary'
              ? 'bg-pitch-500/15 text-live-400'
              : 'text-slate-400 hover:text-white'
          )}
        >
          Ball-by-Ball
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('scorecard')}
          className={cn(
            'rounded-lg px-4 py-2 text-sm font-medium transition-colors',
            activeTab === 'scorecard'
              ? 'bg-pitch-500/15 text-live-400'
              : 'text-slate-400 hover:text-white'
          )}
        >
          Full Scorecard
        </button>
      </div>

      {activeTab === 'commentary' ? (
        <BallByBallFeed balls={match.recentBalls} />
      ) : (
        <ScorecardTables
          inningsList={match.inningsDetails}
          defaultInningsNumber={match.currentInnings}
        />
      )}
    </div>
  );
}
