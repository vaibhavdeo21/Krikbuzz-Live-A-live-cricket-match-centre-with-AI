import { z } from 'zod';

export const askMatchSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Please enter a question about the match')
    .max(300, 'Question must be at most 300 characters'),
});

export type AskMatchInput = z.infer<typeof askMatchSchema>;

export interface AskMatchResponse {
  answer: string;
  grounded: boolean;
  provider: 'gemini' | 'deterministic';
}

export interface InningsSummaryReport {
  inningsNumber: number;
  battingTeamName: string;
  totalRuns: number;
  wickets: number;
  overs: string;
  highlights: string[];
  topBatter: string | null;
  topBowler: string | null;
  turningPoints: string[];
}

export const adminSimulateSchema = z.object({
  action: z.enum(['start', 'stop', 'step', 'reset']),
});

export type AdminSimulateInput = z.infer<typeof adminSimulateSchema>;

export interface AdminOverviewResponse {
  health: {
    status: string;
    database: 'connected' | 'disconnected';
    uptimeSeconds: number;
  };
  simulator: {
    isRunning: boolean;
    isTicking: boolean;
  };
  realtime: {
    connectedClients: number;
    activeMatchRooms: number;
    busMode: 'redis' | 'memory';
  };
  ai: {
    provider: 'gemini' | 'deterministic';
    apiKeyConfigured: boolean;
  };
  recentErrors: Array<{ timestamp: string; message: string }>;
}
