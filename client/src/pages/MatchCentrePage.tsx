import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { BallEvent, ChatMessageRecord, LeaderboardEntry } from '@krikbuzz/shared';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { AskMatchPanel } from '@/components/ai/AskMatchPanel';
import { InningsSummaryCard } from '@/components/ai/InningsSummaryCard';
import { BallByBallFeed } from '@/components/match/BallByBallFeed';
import { ConnectionStatusBanner } from '@/components/match/ConnectionStatusBanner';
import { LiveScoreboard } from '@/components/match/LiveScoreboard';
import { ScorecardTables } from '@/components/match/ScorecardTables';
import { FanChatPanel } from '@/components/social/FanChatPanel';
import { LeaderboardPanel } from '@/components/social/LeaderboardPanel';
import { PredictionsPanel } from '@/components/social/PredictionsPanel';
import { Button } from '@/components/ui/Button';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { matchApi } from '@/lib/api';
import { cn } from '@/lib/utils';

type Tab = 'commentary' | 'scorecard' | 'predictions' | 'chat' | 'ai';

export function MatchCentrePage() {
  const { id = 'demo' } = useParams<{ id: string }>();
  const [activeTab, setActiveTab] = useState<Tab>('commentary');
  const [liveBalls, setLiveBalls] = useState<BallEvent[]>([]);
  const [liveChat, setLiveChat] = useState<ChatMessageRecord[]>([]);
  const [liveLeaderboard, setLiveLeaderboard] = useState<LeaderboardEntry[] | null>(null);
  const [highlightedSeq, setHighlightedSeq] = useState<number | null>(null);
  const queryClient = useQueryClient();

  const matchQuery = useQuery({
    queryKey: ['match', id],
    queryFn: () => matchApi.getById(id),
    refetchInterval: (query) => (query.state.status === 'error' ? 5000 : false),
  });

  const handleIncomingBall = useCallback(
    (ball: BallEvent) => {
      setLiveBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        return [ball, ...prev].slice(0, 30);
      });
      setHighlightedSeq(ball.seq);
      void queryClient.invalidateQueries({ queryKey: ['match', id] });
    },
    [id, queryClient]
  );

  const handleMatchReset = useCallback(() => {
    setLiveBalls([]);
    setLiveLeaderboard(null);
    setHighlightedSeq(null);
    void queryClient.invalidateQueries({ queryKey: ['match', id] });
    void queryClient.invalidateQueries({ queryKey: ['predictions', id] });
    void queryClient.invalidateQueries({ queryKey: ['leaderboard', id] });
  }, [id, queryClient]);

  const handleChatMessage = useCallback((message: ChatMessageRecord) => {
    setLiveChat((prev) => {
      if (prev.some((m) => m.id === message.id)) return prev;
      return [...prev, message].slice(-100);
    });
  }, []);

  const handleLeaderboardUpdate = useCallback(
    (entries: LeaderboardEntry[]) => {
      setLiveLeaderboard(entries);
      void queryClient.invalidateQueries({ queryKey: ['predictions', id] });
    },
    [id, queryClient]
  );

  const handleBallCommentary = useCallback(
    ({ seq, commentary }: { seq: number; commentary: string }) => {
      setLiveBalls((prev) =>
        prev.map((b) => (b.seq === seq ? { ...b, commentary } : b))
      );
      void queryClient.invalidateQueries({ queryKey: ['match', id] });
    },
    [id, queryClient]
  );

  const { status, lastSeq, replayedCount } = useMatchSocket({
    matchId: id,
    initialSeq: matchQuery.data?.match.latestSeq ?? 0,
    onBall: handleIncomingBall,
    onMatchReset: handleMatchReset,
    onChatMessage: handleChatMessage,
    onLeaderboardUpdate: handleLeaderboardUpdate,
    onBallCommentary: handleBallCommentary,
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

  const mergedBallsMap = new Map<number, BallEvent>();
  for (const b of match.recentBalls) mergedBallsMap.set(b.seq, b);
  for (const b of liveBalls) mergedBallsMap.set(b.seq, b);
  const displayBalls = Array.from(mergedBallsMap.values())
    .sort((a, b) => b.seq - a.seq)
    .slice(0, 30);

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
          Sync
        </Button>
      </div>

      <ConnectionStatusBanner status={status} lastSeq={lastSeq} replayedCount={replayedCount} />

      {activeInnings && <LiveScoreboard match={match} activeInnings={activeInnings} />}

      {/* View Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-2">
        {(
          [
            { id: 'commentary', label: 'Ball-by-Ball' },
            { id: 'scorecard', label: 'Full Scorecard' },
            { id: 'predictions', label: 'Predictions & Leaderboard' },
            { id: 'chat', label: 'Fan Chat' },
            { id: 'ai', label: 'Ask AI & Summary' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'rounded-lg px-4 py-2 text-sm font-medium transition-colors',
              activeTab === tab.id
                ? 'bg-pitch-500/15 text-live-400'
                : 'text-slate-400 hover:text-white'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'commentary' && (
        <BallByBallFeed balls={displayBalls} highlightedSeq={highlightedSeq} />
      )}
      {activeTab === 'scorecard' && (
        <ScorecardTables
          inningsList={match.inningsDetails}
          defaultInningsNumber={match.currentInnings}
        />
      )}
      {activeTab === 'predictions' && activeInnings && (
        <div className="grid gap-5 lg:grid-cols-2">
          <PredictionsPanel
            matchId={match.id}
            currentInnings={match.currentInnings}
            legalBalls={activeInnings.legalBalls}
            oversLimit={match.oversLimit}
            matchCompleted={match.status === 'completed'}
          />
          <LeaderboardPanel matchId={match.id} liveLeaderboard={liveLeaderboard} />
        </div>
      )}
      {activeTab === 'chat' && (
        <FanChatPanel
          matchId={match.id}
          liveMessages={liveChat}
          onMessageSent={handleChatMessage}
        />
      )}
      {activeTab === 'ai' && (
        <div className="space-y-5">
          <AskMatchPanel matchId={match.id} />
          <InningsSummaryCard matchId={match.id} />
        </div>
      )}
    </div>
  );
}
