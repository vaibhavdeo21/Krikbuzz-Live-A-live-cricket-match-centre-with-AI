import { useQuery } from '@tanstack/react-query';
import { Activity, CheckCircle2, Lock, Radio, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LiveMatchCard } from '@/components/match/LiveMatchCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { authApi, matchApi } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function HomePage() {
  const user = useAuthStore((s) => s.user);

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: () => authApi.health(),
    retry: 1,
  });

  const matchesQuery = useQuery({
    queryKey: ['matches'],
    queryFn: () => matchApi.list(),
    refetchInterval: 2500,
  });

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <Card className="overflow-hidden border-pitch-700/50 bg-gradient-to-br from-navy-900 via-navy-900 to-pitch-900/40">
        <CardContent className="p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="space-y-3">
              <Badge variant="live">
                <span className="h-2 w-2 animate-pulse rounded-full bg-live-400" />
                KRIKBUZZ LIVE · MATCH CENTRE
              </Badge>
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Real-Time Cricket Match Centre
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
                Live ball-by-ball scoring, automated match simulator, full innings scorecards,
                and interactive fan intelligence.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link to="/matches/demo">
                <Button>
                  <Radio className="h-4 w-4" />
                  Open Live Demo Match
                </Button>
              </Link>
              {!user && (
                <Link to="/login">
                  <Button variant="outline">Sign in</Button>
                </Link>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Live Matches */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Live &amp; Featured Matches</h2>
          <span className="text-xs text-slate-400">Auto-refreshing every 2.5s</span>
        </div>

        {matchesQuery.isLoading ? (
          <Card>
            <CardContent className="p-6 text-sm text-slate-400">Loading matches...</CardContent>
          </Card>
        ) : matchesQuery.isError ? (
          <Card>
            <CardContent className="p-6 text-sm text-slate-400">
              Start the backend server and PostgreSQL to stream live matches.
            </CardContent>
          </Card>
        ) : matchesQuery.data?.matches.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-slate-400">
              No matches available right now.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {matchesQuery.data?.matches.map((match) => (
              <LiveMatchCard key={match.id} match={match} />
            ))}
          </div>
        )}
      </section>

      {/* System Status */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Backend API Health</CardDescription>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-live-400" />
              {healthQuery.isLoading
                ? 'Checking...'
                : healthQuery.isError
                  ? 'Unavailable'
                  : 'Operational'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-400">
            {healthQuery.data ? (
              <div className="space-y-1 font-mono">
                <p>Service: {healthQuery.data.service}</p>
                <p>Database: {healthQuery.data.database}</p>
              </div>
            ) : (
              <p>Connect PostgreSQL &amp; start the API server to verify live database status.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardDescription>Authentication &amp; RBAC</CardDescription>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-pitch-500" />
              {user ? `Signed in as ${user.role}` : 'Guest Session'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-400">
            {user ? (
              <p className="flex items-center gap-1.5 text-slate-300">
                <CheckCircle2 className="h-3.5 w-3.5 text-live-400" />
                Verified JWT session for {user.email}
              </p>
            ) : (
              <p className="flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-slate-500" />
                Sign in to unlock predictions, fan chat, and profile controls.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
