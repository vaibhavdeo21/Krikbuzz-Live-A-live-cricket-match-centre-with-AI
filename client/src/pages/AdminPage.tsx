import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Play, RefreshCw, RotateCcw, Shield, Sparkles, Square, StepForward, Wifi } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { adminApi, matchApi } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function AdminPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const overviewQuery = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => adminApi.getOverview(),
    refetchInterval: 3000,
  });

  const demoQuery = useQuery({
    queryKey: ['match', 'demo'],
    queryFn: () => matchApi.getById('demo'),
    refetchInterval: 3000,
  });

  const simMutation = useMutation({
    mutationFn: (action: 'start' | 'stop' | 'step' | 'reset') =>
      adminApi.simulate('demo', action),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      void queryClient.invalidateQueries({ queryKey: ['match', 'demo'] });
    },
  });

  const overview = overviewQuery.data;

  return (
    <div className="space-y-6">
      <Card className="border-amber-500/30">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Shield className="h-5 w-5 text-amber-400" />
              <CardTitle>Admin Console</CardTitle>
            </div>
            <Badge variant="admin">ADMIN ONLY · {user?.email}</Badge>
          </div>
          <CardDescription>
            Live simulator controls, connected WebSocket telemetry, AI status, and recent errors
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2.5">
          <Button
            size="sm"
            disabled={simMutation.isPending || overview?.simulator.isRunning}
            onClick={() => simMutation.mutate('start')}
          >
            <Play className="h-3.5 w-3.5" />
            Start Simulator
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={simMutation.isPending || !overview?.simulator.isRunning}
            onClick={() => simMutation.mutate('stop')}
          >
            <Square className="h-3.5 w-3.5" />
            Stop Simulator
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={simMutation.isPending}
            onClick={() => simMutation.mutate('step')}
          >
            <StepForward className="h-3.5 w-3.5" />
            Step 1 Ball
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={simMutation.isPending}
            onClick={() => simMutation.mutate('reset')}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Match
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void overviewQuery.refetch()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </CardContent>
      </Card>

      {/* Telemetry Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>System &amp; DB</CardDescription>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-live-400" />
              {overview ? overview.health.database : 'Checking...'}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-xs text-slate-400">
            Uptime: {overview?.health.uptimeSeconds ?? 0}s
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Demo Simulator</CardDescription>
            <CardTitle className="text-base">
              {overview?.simulator.isRunning ? 'Running (2.5s)' : 'Stopped'}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-xs text-slate-400">
            Latest Seq: #{demoQuery.data?.match.latestSeq ?? 0}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>WebSocket Clients</CardDescription>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wifi className="h-4 w-4 text-pitch-500" />
              {overview?.realtime.connectedClients ?? 0} connected
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-xs text-slate-400">
            Bus: {overview?.realtime.busMode ?? 'memory'} · Rooms:{' '}
            {overview?.realtime.activeMatchRooms ?? 0}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>AI Provider</CardDescription>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-amber-400" />
              {overview?.ai.provider ?? 'deterministic'}
            </CardTitle>
          </CardHeader>
          <CardContent className="font-mono text-xs text-slate-400">
            API Key: {overview?.ai.apiKeyConfigured ? 'Configured' : 'Fallback mode'}
          </CardContent>
        </Card>
      </div>

      {/* Recent Deliveries & Errors */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Recent Demo Deliveries</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {demoQuery.data?.match.recentBalls.slice(0, 6).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-lg bg-navy-950/60 px-3 py-2 font-mono"
              >
                <span className="text-slate-300">
                  #{b.seq} · {b.overNumber}.{b.ballNumber} · {b.bowlerName} → {b.batterName}
                </span>
                <span className="text-live-400">
                  {b.isWicket ? 'W' : `${b.totalRuns} run(s)`}
                </span>
              </div>
            )) ?? <p className="text-slate-500">No deliveries yet.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Recent Server Errors</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {!overview?.recentErrors.length ? (
              <p className="text-slate-500">No recent errors recorded.</p>
            ) : (
              overview.recentErrors.slice(0, 6).map((err, i) => (
                <div key={i} className="rounded-lg bg-rose-500/10 p-2.5 font-mono text-rose-300">
                  {err.message}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
