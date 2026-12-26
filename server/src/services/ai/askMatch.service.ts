import type {
  AskMatchResponse,
  BallEvent,
  InningsScorecard,
  InningsSummaryReport,
  MatchDetail,
} from '@krikbuzz/shared';
import { getMatchBallsSince, getMatchById } from '../match.service.js';
import { getLlmProvider } from './llmProvider.js';

export const INSUFFICIENT_DATA_REFUSAL =
  "I don't have enough match data to answer that accurately.";

type QuestionIntent =
  | 'top_scorer'
  | 'current_batters'
  | 'total_runs'
  | 'wickets'
  | 'run_rate'
  | 'overs'
  | 'most_wickets'
  | 'previous_over'
  | 'boundaries'
  | 'partnership'
  | 'match_status'
  | 'unknown';

export function classifyMatchQuestion(question: string): QuestionIntent {
  const q = question.toLowerCase();

  if (/\b(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*run)\b/.test(q)) {
    return 'top_scorer';
  }
  if (/\b(currently\s*batting|who\s*is\s*batting|batters?\s*at\s*the\s*crease|on\s*strike)\b/.test(q)) {
    return 'current_batters';
  }
  if (/\b(partnership|current\s*stand)\b/.test(q)) {
    return 'partnership';
  }
  if (/\b(previous\s*over|last\s*over)\b/.test(q)) {
    return 'previous_over';
  }
  if (/\b(boundar|fours|sixes)\b/.test(q)) {
    return 'boundaries';
  }
  if (/\b(most\s*wickets|top\s*bowler|leading\s*wicket)\b/.test(q)) {
    return 'most_wickets';
  }
  if (/\b(run\s*rate|crr|rrr|required\s*rate)\b/.test(q)) {
    return 'run_rate';
  }
  if (/\b(overs?\s*completed|how\s*many\s*overs|current\s*over)\b/.test(q)) {
    return 'overs';
  }
  if (/\b(wickets?\s*fallen|how\s*many\s*wickets|wickets?\s*lost)\b/.test(q)) {
    return 'wickets';
  }
  if (/\b(how\s*many\s*runs|total\s*runs|current\s*score|score)\b/.test(q)) {
    return 'total_runs';
  }
  if (/\b(who\s*won|result|status|who\s*is\s*playing|teams|venue)\b/.test(q)) {
    return 'match_status';
  }

  return 'unknown';
}

function computeCurrentPartnership(balls: BallEvent[], inningsNumber: number): {
  runs: number;
  balls: number;
} {
  const inningsBalls = balls
    .filter((b) => b.inningsNumber === inningsNumber)
    .sort((a, b) => a.seq - b.seq);

  let lastWicketIdx = -1;
  for (let i = inningsBalls.length - 1; i >= 0; i--) {
    if (inningsBalls[i].isWicket) {
      lastWicketIdx = i;
      break;
    }
  }

  const standBalls = inningsBalls.slice(lastWicketIdx + 1);
  return {
    runs: standBalls.reduce((sum, b) => sum + b.totalRuns, 0),
    balls: standBalls.filter((b) => b.isLegalDelivery).length,
  };
}

function computeDeterministicAnswer(
  intent: QuestionIntent,
  match: MatchDetail,
  activeInnings: InningsScorecard,
  allBalls: BallEvent[]
): string | null {
  const allBatters = match.inningsDetails.flatMap((i) =>
    i.batting.map((b) => ({ ...b, team: i.battingTeam.shortName }))
  );
  const allBowlers = match.inningsDetails.flatMap((i) =>
    i.bowling.map((b) => ({ ...b, team: i.bowlingTeam.shortName }))
  );

  switch (intent) {
    case 'top_scorer': {
      if (allBatters.length === 0) return null;
      const top = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
      return `${top.playerName} (${top.team}) is the top scorer with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes).`;
    }
    case 'current_batters': {
      const striker = activeInnings.batting.find((b) => b.playerId === activeInnings.strikerId);
      const nonStriker = activeInnings.batting.find(
        (b) => b.playerId === activeInnings.nonStrikerId
      );
      if (!striker && !nonStriker) return null;
      const parts: string[] = [];
      if (striker) parts.push(`${striker.playerName}* (${striker.runs} off ${striker.balls})`);
      if (nonStriker) {
        parts.push(`${nonStriker.playerName} (${nonStriker.runs} off ${nonStriker.balls})`);
      }
      return `Currently batting for ${activeInnings.battingTeam.name}: ${parts.join(' and ')}.`;
    }
    case 'total_runs': {
      return `${activeInnings.battingTeam.name} are ${activeInnings.totalRuns}/${activeInnings.wickets} in ${activeInnings.overs} overs (Innings ${activeInnings.inningsNumber}).`;
    }
    case 'wickets': {
      return `${activeInnings.wickets} wicket${activeInnings.wickets === 1 ? ' has' : 's have'} fallen in Innings ${activeInnings.inningsNumber} (${activeInnings.battingTeam.name} ${activeInnings.totalRuns}/${activeInnings.wickets}).`;
    }
    case 'run_rate': {
      const base = `The current run rate for ${activeInnings.battingTeam.name} is ${activeInnings.runRate.toFixed(2)} runs per over.`;
      if (activeInnings.target != null && activeInnings.requiredRunRate != null) {
        return `${base} Required run rate to chase ${activeInnings.target} is ${activeInnings.requiredRunRate.toFixed(2)}.`;
      }
      return base;
    }
    case 'overs': {
      return `${activeInnings.overs} overs have been completed in Innings ${activeInnings.inningsNumber} (${activeInnings.legalBalls} legal deliveries).`;
    }
    case 'most_wickets': {
      const wicketTakers = allBowlers.filter((b) => b.wickets > 0);
      if (wicketTakers.length === 0) return null;
      const top = [...wicketTakers].sort(
        (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
      )[0];
      return `${top.playerName} (${top.team}) has taken the most wickets with ${top.wickets}/${top.runsConceded} in ${top.overs} overs.`;
    }
    case 'previous_over': {
      const inningsBalls = allBalls.filter((b) => b.inningsNumber === activeInnings.inningsNumber);
      if (inningsBalls.length === 0) return null;
      const latestOver = inningsBalls[inningsBalls.length - 1].overNumber;
      const targetOver = latestOver > 0 && activeInnings.legalBalls % 6 !== 0 ? latestOver - 1 : latestOver;
      const overBalls = inningsBalls.filter((b) => b.overNumber === targetOver);
      if (overBalls.length === 0) return null;
      const runs = overBalls.reduce((s, b) => s + b.totalRuns, 0);
      const wickets = overBalls.filter((b) => b.isWicket).length;
      return `In over ${targetOver + 1}, ${overBalls[0].bowlerName} conceded ${runs} run${runs === 1 ? '' : 's'} and took ${wickets} wicket${wickets === 1 ? '' : 's'}.`;
    }
    case 'boundaries': {
      const fours = allBatters.reduce((s, b) => s + b.fours, 0);
      const sixes = allBatters.reduce((s, b) => s + b.sixes, 0);
      return `${fours + sixes} boundaries have been hit in the match so far (${fours} fours and ${sixes} sixes).`;
    }
    case 'partnership': {
      const inningsBalls = allBalls.filter((b) => b.inningsNumber === activeInnings.inningsNumber);
      if (inningsBalls.length === 0) return null;
      const p = computeCurrentPartnership(allBalls, activeInnings.inningsNumber);
      return `The current partnership is ${p.runs} run${p.runs === 1 ? '' : 's'} off ${p.balls} legal ball${p.balls === 1 ? '' : 's'}.`;
    }
    case 'match_status': {
      return `${match.title} at ${match.venue} (${match.format}). Status: ${match.status}. ${match.resultText || `Innings ${match.currentInnings}: ${activeInnings.battingTeam.shortName} ${activeInnings.totalRuns}/${activeInnings.wickets} (${activeInnings.overs} ov).`}`;
    }
    case 'unknown':
    default:
      return null;
  }
}

export async function askTheMatch(
  matchId: string,
  question: string
): Promise<AskMatchResponse> {
  const [match, { balls }] = await Promise.all([
    getMatchById(matchId),
    getMatchBallsSince(matchId, 0),
  ]);

  const activeInnings =
    match.inningsDetails.find((i) => i.inningsNumber === match.currentInnings) ??
    match.inningsDetails[0];

  if (!activeInnings) {
    return { answer: INSUFFICIENT_DATA_REFUSAL, grounded: true, provider: 'deterministic' };
  }

  const intent = classifyMatchQuestion(question);
  const factualAnswer = computeDeterministicAnswer(intent, match, activeInnings, balls);

  if (!factualAnswer) {
    return {
      answer: INSUFFICIENT_DATA_REFUSAL,
      grounded: true,
      provider: 'deterministic',
    };
  }

  const llm = getLlmProvider();
  if (llm.name === 'gemini') {
    const prompt = [
      'You are Krikbuzz Live Match AI. Answer the user question using ONLY the verified match facts below.',
      'Do NOT invent any numbers, names, or events. Keep the answer concise (1-2 sentences).',
      `Verified fact: ${factualAnswer}`,
      `Question: ${question}`,
    ].join('\n');

    const polished = await llm.generateText(prompt, { maxTokens: 120, temperature: 0.1 });
    if (polished && !polished.toLowerCase().includes("i don't have enough")) {
      return { answer: polished, grounded: true, provider: 'gemini' };
    }
  }

  return {
    answer: factualAnswer,
    grounded: true,
    provider: 'deterministic',
  };
}

export async function generateInningsSummaries(
  matchId: string
): Promise<InningsSummaryReport[]> {
  const [match, { balls }] = await Promise.all([
    getMatchById(matchId),
    getMatchBallsSince(matchId, 0),
  ]);

  return match.inningsDetails
    .filter((inn) => inn.legalBalls > 0 || inn.status !== 'pending')
    .map((inn) => {
      const innBalls = balls.filter((b) => b.inningsNumber === inn.inningsNumber);
      const topBatterRow = [...inn.batting].sort((a, b) => b.runs - a.runs)[0];
      const topBowlerRow = [...inn.bowling].sort(
        (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
      )[0];

      const fours = inn.batting.reduce((s, b) => s + b.fours, 0);
      const sixes = inn.batting.reduce((s, b) => s + b.sixes, 0);
      const wicketBalls = innBalls.filter((b) => b.isWicket);

      const highlights: string[] = [
        `${inn.battingTeam.name} posted ${inn.totalRuns}/${inn.wickets} in ${inn.overs} overs at ${inn.runRate.toFixed(2)} RPO.`,
        `Boundary count: ${fours} fours and ${sixes} sixes.`,
        `Extras conceded: ${inn.extras.total} (wd ${inn.extras.wides}, nb ${inn.extras.noBalls}).`,
      ];

      const turningPoints =
        wicketBalls.length > 0
          ? wicketBalls.slice(0, 3).map(
              (w) =>
                `Over ${w.overNumber}.${w.ballNumber}: ${w.bowlerName} dismissed ${w.dismissedPlayerName ?? w.batterName} (${w.wicketType.replace('_', ' ')}).`
            )
          : ['No wickets have fallen yet in this innings.'];

      return {
        inningsNumber: inn.inningsNumber,
        battingTeamName: inn.battingTeam.name,
        totalRuns: inn.totalRuns,
        wickets: inn.wickets,
        overs: inn.overs,
        highlights,
        topBatter: topBatterRow
          ? `${topBatterRow.playerName}: ${topBatterRow.runs} (${topBatterRow.balls}b)`
          : null,
        topBowler: topBowlerRow
          ? `${topBowlerRow.playerName}: ${topBowlerRow.wickets}/${topBowlerRow.runsConceded} (${topBowlerRow.overs} ov)`
          : null,
        turningPoints,
      };
    });
}
