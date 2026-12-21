import type { NextFunction, Request, Response } from 'express';
import { BadRequestError } from '../lib/errors.js';
import * as matchService from '../services/match.service.js';

export async function listMatchesHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matches = await matchService.listMatches();
    res.status(200).json({ matches });
  } catch (error) {
    next(error);
  }
}

export async function getMatchHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const match = await matchService.getMatchById(matchId);
    res.status(200).json({ match });
  } catch (error) {
    next(error);
  }
}

export async function getMatchBallsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const matchId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const sinceParam = req.query.since;
    let sinceSeq = 0;

    if (sinceParam !== undefined) {
      const parsed = Number(sinceParam);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw new BadRequestError('Query parameter "since" must be a non-negative integer');
      }
      sinceSeq = parsed;
    }

    const result = await matchService.getMatchBallsSince(matchId, sinceSeq);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
