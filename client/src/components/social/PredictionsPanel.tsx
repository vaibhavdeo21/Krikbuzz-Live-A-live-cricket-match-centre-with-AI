import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PredictionBucket } from '@krikbuzz/shared';
import { CheckCircle2, Lock, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { ApiClientError, socialApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth.store';

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: '0-5', label: '0–5 Runs', hint: 'Tight / wicket over' },
  { value: '6-10', label: '6–10 Runs', hint: 'Steady scoring' },
  { value: '11+', label: '11+ Runs', hint: 'Big hitting over' },
];

export function PredictionsPanel({
  matchId,
  currentInnings,
  legalBalls,
  oversLimit,
  matchCompleted,
}: {
  matchId: string;
  currentInnings: number;
  legalBalls: number;
  oversLimit: number;
  matchCompleted: boolean;
}) {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Next open over (1-indexed): if 0 legal balls bowled, Over 1 is open; otherwise next unstarted over
  const nextOpenOver = Math.min(
    oversLimit,
    legalBalls === 0 ? 1 : Math.floor(legalBalls / 6) + 2
  );
  const isOverLocked = matchCompleted || legalBalls > (nextOpenOver - 1) * 6;

  const predictionsQuery = useQuery({
    queryKey: ['predictions', matchId],
    queryFn: () => socialApi.getPredictions(matchId),
    enabled: Boolean(user),
  });

  const existingForNextOver = predictionsQuery.data?.predictions.find(
    (p) => p.inningsNumber === currentInnings && p.overNumber === nextOpenOver
  );

  const submitMutation = useMutation({
    mutationFn: (bucket: PredictionBucket) =>
      socialApi.submitPrediction(matchId, {
        innings: currentInnings,
        over: nextOpenOver,
        bucket,
      }),
    onSuccess: (res) => {
      setFeedback({
        type: 'success',
        text: `Locked in "${res.prediction.bucket}" for Innings ${res.prediction.inningsNumber}, Over ${res.prediction.overNumber}.`,
      });
      setSelectedBucket(null);
      void queryClient.invalidateQueries({ queryKey: ['predictions', matchId] });
      void queryClient.invalidateQueries({ queryKey: ['leaderboard', matchId] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Unable to submit prediction. Please try again.',
      });
    },
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Trophy className="h-4 w-4 text-live-400" />
                Predict Next Over (Innings {currentInnings} · Over {nextOpenOver})
              </CardTitle>
              <CardDescription>
                Exact match = +10 pts · Adjacent bucket = +3 pts
              </CardDescription>
            </div>
            {existingForNextOver || isOverLocked ? (
              <Badge variant="outline">
                <Lock className="h-3 w-3" />
                Locked
              </Badge>
            ) : (
              <Badge variant="live">Open</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!user ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-navy-950/60 p-4 text-sm">
              <span className="text-slate-300">
                Sign in to predict over outcomes and climb the leaderboard.
              </span>
              <Link to="/login">
                <Button size="sm">Sign in</Button>
              </Link>
            </div>
          ) : existingForNextOver ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-pitch-700/50 bg-pitch-900/20 p-4 text-sm text-live-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Your prediction for Over {nextOpenOver} is locked:{' '}
                <strong className="font-mono">{existingForNextOver.bucket}</strong>
              </span>
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {BUCKETS.map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    disabled={isOverLocked || submitMutation.isPending}
                    onClick={() => setSelectedBucket(b.value)}
                    className={cn(
                      'rounded-xl border p-3.5 text-left transition-colors',
                      selectedBucket === b.value
                        ? 'border-live-400 bg-pitch-500/15 text-white'
                        : 'border-slate-800 bg-navy-950/60 text-slate-300 hover:border-slate-700',
                      (isOverLocked || submitMutation.isPending) && 'opacity-50 cursor-not-allowed'
                    )}
                  >
                    <p className="font-mono text-sm font-bold">{b.label}</p>
                    <p className="mt-0.5 text-xs text-slate-400">{b.hint}</p>
                  </button>
                ))}
              </div>

              {feedback && (
                <p
                  role="status"
                  className={cn(
                    'text-xs',
                    feedback.type === 'success' ? 'text-live-400' : 'text-rose-400'
                  )}
                >
                  {feedback.text}
                </p>
              )}

              <Button
                disabled={!selectedBucket || isOverLocked || submitMutation.isPending}
                onClick={() => selectedBucket && submitMutation.mutate(selectedBucket)}
              >
                {submitMutation.isPending ? 'Submitting...' : `Lock Prediction for Over ${nextOpenOver}`}
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      {user && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Your Match Predictions</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {predictionsQuery.isLoading ? (
              <div className="p-6 text-sm text-slate-400">Loading predictions...</div>
            ) : !predictionsQuery.data?.predictions.length ? (
              <div className="p-6 text-sm text-slate-500">
                No predictions submitted yet for this match.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/70">
                {predictionsQuery.data.predictions.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-4 py-3 text-sm sm:px-6"
                  >
                    <div>
                      <p className="font-medium text-white">
                        Innings {p.inningsNumber} · Over {p.overNumber}
                      </p>
                      <p className="text-xs text-slate-400">
                        Picked <span className="font-mono text-slate-200">{p.bucket}</span>
                        {p.status === 'settled' && p.actualRuns != null
                          ? ` · Actual: ${p.actualRuns} runs (${p.actualBucket})`
                          : ' · Waiting for over to finish'}
                      </p>
                    </div>
                    {p.status === 'settled' ? (
                      <Badge variant={p.pointsAwarded > 0 ? 'live' : 'outline'}>
                        +{p.pointsAwarded} pts
                      </Badge>
                    ) : (
                      <Badge variant="outline">Pending</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
