import { z } from 'zod';

export type PredictionBucket = '0-5' | '6-10' | '11+';
export type PredictionStatus = 'pending' | 'settled';

export const predictionBucketSchema = z.enum(['0-5', '6-10', '11+']);

export const createPredictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(50),
  bucket: predictionBucketSchema,
});

export type CreatePredictionInput = z.infer<typeof createPredictionSchema>;

export interface PredictionRecord {
  id: string;
  matchId: string;
  userId: string;
  inningsNumber: number;
  overNumber: number; // 1-indexed over number
  bucket: PredictionBucket;
  status: PredictionStatus;
  actualRuns?: number | null;
  actualBucket?: PredictionBucket | null;
  pointsAwarded: number;
  createdAt: string;
  settledAt?: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  totalPoints: number;
  correctPredictions: number;
  participationCount: number;
}

export const createChatMessageSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(500, 'Message must be at most 500 characters'),
});

export type CreateChatMessageInput = z.infer<typeof createChatMessageSchema>;

export interface ChatMessageRecord {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userRole: 'fan' | 'admin';
  text: string;
  createdAt: string;
}
