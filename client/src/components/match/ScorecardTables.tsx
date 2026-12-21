import { useState } from 'react';
import type { InningsScorecard } from '@krikbuzz/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { cn } from '@/lib/utils';

export function ScorecardTables({
  inningsList,
  defaultInningsNumber,
}: {
  inningsList: InningsScorecard[];
  defaultInningsNumber: number;
}) {
  const [selectedInnings, setSelectedInnings] = useState<number>(defaultInningsNumber);
  const innings =
    inningsList.find((i) => i.inningsNumber === selectedInnings) ?? inningsList[0];

  if (!innings) {
    return null;
  }

  return (
    <div className="space-y-4">
      {/* Innings Switcher */}
      <div className="flex flex-wrap gap-2">
        {inningsList.map((inn) => (
          <button
            key={inn.inningsNumber}
            type="button"
            onClick={() => setSelectedInnings(inn.inningsNumber)}
            className={cn(
              'rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors',
              inn.inningsNumber === innings.inningsNumber
                ? 'border-pitch-500 bg-pitch-500/15 text-live-400'
                : 'border-slate-800 bg-navy-900 text-slate-400 hover:text-slate-200'
            )}
          >
            {inn.battingTeam.shortName} · {inn.totalRuns}/{inn.wickets} ({inn.overs})
          </button>
        ))}
      </div>

      {/* Batting Scorecard */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {innings.battingTeam.name} Batting
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-y border-slate-800 bg-navy-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Batter</th>
                <th className="px-4 py-2.5">Dismissal</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">B</th>
                <th className="px-3 py-2.5 text-right">4s</th>
                <th className="px-3 py-2.5 text-right">6s</th>
                <th className="px-4 py-2.5 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {innings.batting.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                    No deliveries faced in this innings yet.
                  </td>
                </tr>
              ) : (
                innings.batting.map((row) => (
                  <tr key={row.playerId} className="hover:bg-navy-850/40">
                    <td className="px-4 py-2.5 font-medium text-white whitespace-nowrap">
                      {row.playerName}
                      {row.isOnStrike && <span className="ml-1 text-live-400">*</span>}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-400 whitespace-nowrap">
                      {row.dismissalText}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-white">
                      {row.runs}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {row.balls}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {row.fours}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {row.sixes}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {row.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-navy-950/40 px-4 py-3 text-xs text-slate-400">
            <span>
              Extras: <strong className="text-slate-200">{innings.extras.total}</strong> (wd{' '}
              {innings.extras.wides}, nb {innings.extras.noBalls}, b {innings.extras.byes}, lb{' '}
              {innings.extras.legByes})
            </span>
            <span className="font-mono text-slate-200">
              Total: <strong>{innings.totalRuns}/{innings.wickets}</strong> ({innings.overs} ov, RR{' '}
              {innings.runRate.toFixed(2)})
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Bowling Scorecard */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {innings.bowlingTeam.name} Bowling
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-y border-slate-800 bg-navy-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Bowler</th>
                <th className="px-3 py-2.5 text-right">O</th>
                <th className="px-3 py-2.5 text-right">M</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">W</th>
                <th className="px-3 py-2.5 text-right">WD</th>
                <th className="px-3 py-2.5 text-right">NB</th>
                <th className="px-4 py-2.5 text-right">ECON</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {innings.bowling.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                    No overs bowled in this innings yet.
                  </td>
                </tr>
              ) : (
                innings.bowling.map((row) => (
                  <tr key={row.playerId} className="hover:bg-navy-850/40">
                    <td className="px-4 py-2.5 font-medium text-white whitespace-nowrap">
                      {row.playerName}
                      {row.isCurrentBowler && (
                        <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-live-400" />
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                      {row.overs}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {row.maidens}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {row.runsConceded}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-live-400">
                      {row.wickets}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-400">
                      {row.wides}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-400">
                      {row.noBalls}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {row.economy.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
