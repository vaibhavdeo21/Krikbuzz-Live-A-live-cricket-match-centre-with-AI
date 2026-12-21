import { useQuery } from '@tanstack/react-query';
import { Activity, CheckCircle2, Lock, Radio, ShieldCheck, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function HomePage() {
  const user = useAuthStore((s) => s.user);

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: () => authApi.health(),
    retry: 1,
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
                KRIKBUZZ LIVE · PHASE 1 ACTIVE
              </Badge>
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Real-Time Cricket Match Centre
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
                Built for sub-second ball-by-ball telemetry, over predictions, moderated fan chat,
                and database-grounded AI match intelligence.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {user ? (
                <Link to="/profile">
                  <Button>View Account</Button>
                </Link>
              ) : (
                <>
                  <Link to="/signup">
                    <Button>Create Fan Account</Button>
                  </Link>
                  <Link to="/login">
                    <Button variant="outline">Sign in</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Status Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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

        <Card className="sm:col-span-2 lg:col-span-1">
          <CardHeader className="pb-3">
            <CardDescription>Upcoming Modules</CardDescription>
            <CardTitle className="flex items-center gap-2 text-base">
              <Zap className="h-4 w-4 text-amber-400" />
              Phase 2–5 Roadmap
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-400">
            <p className="flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-slate-500" />
              Ball simulator, WebSocket replay, over predictions, fan chat, and Ask the Match AI.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
