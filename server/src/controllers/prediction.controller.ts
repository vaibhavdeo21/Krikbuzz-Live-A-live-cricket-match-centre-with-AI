import type { NextFunction, Request, Response } from 'express';
import type { CreatePredictionInput } from '@krikbuzz/shared';
import { UnauthorizedError } from '../lib/errors.js';
import * as predictionService from '../services/prediction.service.js';

function getMatchId(req: Request): string {
  return Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
}

export async function createPredictionHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError('Authentication required');
    const prediction = await predictionService.submitPrediction(
      getMatchId(req),
      req.user.sub,
      req.body as CreatePredictionInput
    );
    res.status(201).json({ prediction });
  } catch (error) {
    next(error);
  }
}

export async function getUserPredictionsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError('Authentication required');
    const predictions = await predictionService.getUserPredictions(getMatchId(req), req.user.sub);
    res.status(200).json({ predictions });
  } catch (error) {
    next(error);
  }
}

export async function getLeaderboardHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const leaderboard = await predictionService.getLeaderboard(getMatchId(req));
    res.status(200).json({ leaderboard });
  } catch (error) {
    next(error);
  }
}
