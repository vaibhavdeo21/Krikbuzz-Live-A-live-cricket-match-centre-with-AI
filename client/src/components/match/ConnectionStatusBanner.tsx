import type { SocketConnectionStatus } from '@krikbuzz/shared';
import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';

interface ConnectionStatusBannerProps {
  status: SocketConnectionStatus;
  lastSeq: number;
  replayedCount: number;
}

export function ConnectionStatusBanner({
  status,
  lastSeq,
  replayedCount,
}: ConnectionStatusBannerProps) {
  if (status === 'connected') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-pitch-700/40 bg-pitch-900/20 px-3.5 py-2 text-xs">
        <div className="flex items-center gap-2 text-live-400">
          <Wifi className="h-3.5 w-3.5" />
          <span className="font-semibold">Live Stream Connected</span>
          {replayedCount > 0 && (
            <Badge variant="live" className="text-[10px]">
              Caught up {replayedCount} ball{replayedCount === 1 ? '' : 's'}
            </Badge>
          )}
        </div>
        <span className="font-mono text-slate-400">Seq #{lastSeq}</span>
      </div>
    );
  }

  if (status === 'connecting' || status === 'reconnecting') {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-300"
      >
        <div className="flex items-center gap-2">
          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          <span>
            {status === 'connecting'
              ? 'Connecting to live match stream...'
              : `Reconnecting & catching up from seq #${lastSeq}...`}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="h-3.5 w-3.5" />
        <span>
          Live stream temporarily offline. Retrying with exponential backoff (last seq #{lastSeq}).
        </span>
      </div>
    </div>
  );
}
