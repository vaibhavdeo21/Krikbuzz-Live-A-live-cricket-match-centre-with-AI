import { AskMatchPanel } from '@/components/ai/AskMatchPanel';
import { InningsSummaryCard } from '@/components/ai/InningsSummaryCard';

export function AskMatchPage() {
  return (
    <div className="space-y-6">
      <AskMatchPanel matchId="demo" />
      <InningsSummaryCard matchId="demo" />
    </div>
  );
}
