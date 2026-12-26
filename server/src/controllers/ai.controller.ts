import type { NextFunction, Request, Response } from 'express';
import type { AskMatchInput } from '@krikbuzz/shared';
import * as askMatchService from '../services/ai/askMatch.service.js';

function getMatchId(req: Request): string {
  return Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
}

export async function askMatchHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { question } = req.body as AskMatchInput;
    const result = await askMatchService.askTheMatch(getMatchId(req), question);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function inningsSummaryHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const summaries = await askMatchService.generateInningsSummaries(getMatchId(req));
    res.status(200).json({ summaries });
  } catch (error) {
    next(error);
  }
}
