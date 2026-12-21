import { Router } from 'express';
import {
  getMatchBallsHandler,
  getMatchHandler,
  listMatchesHandler,
} from '../controllers/match.controller.js';

export const matchRouter = Router();

matchRouter.get('/', listMatchesHandler);
matchRouter.get('/:id', getMatchHandler);
matchRouter.get('/:id/balls', getMatchBallsHandler);
