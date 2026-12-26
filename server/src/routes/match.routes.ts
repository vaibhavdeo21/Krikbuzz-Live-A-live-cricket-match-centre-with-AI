import { Router } from 'express';
import {
  adminSimulateSchema,
  askMatchSchema,
  createChatMessageSchema,
  createPredictionSchema,
} from '@krikbuzz/shared';
import { simulateMatchHandler } from '../controllers/admin.controller.js';
import { askMatchHandler, inningsSummaryHandler } from '../controllers/ai.controller.js';
import { listChatHandler, postChatHandler } from '../controllers/chat.controller.js';
import {
  getMatchBallsHandler,
  getMatchHandler,
  listMatchesHandler,
} from '../controllers/match.controller.js';
import {
  createPredictionHandler,
  getLeaderboardHandler,
  getUserPredictionsHandler,
} from '../controllers/prediction.controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const matchRouter = Router();

matchRouter.get('/', listMatchesHandler);
matchRouter.get('/:id', getMatchHandler);
matchRouter.get('/:id/balls', getMatchBallsHandler);

matchRouter.get('/:id/predictions', authenticate, getUserPredictionsHandler);
matchRouter.post(
  '/:id/predictions',
  authenticate,
  validateBody(createPredictionSchema),
  createPredictionHandler
);
matchRouter.get('/:id/leaderboard', getLeaderboardHandler);

matchRouter.get('/:id/chat', listChatHandler);
matchRouter.post(
  '/:id/chat',
  authenticate,
  validateBody(createChatMessageSchema),
  postChatHandler
);

matchRouter.post('/:id/ask', validateBody(askMatchSchema), askMatchHandler);
matchRouter.get('/:id/summary', inningsSummaryHandler);

matchRouter.post(
  '/:id/simulate',
  authenticate,
  requireRole('admin'),
  validateBody(adminSimulateSchema),
  simulateMatchHandler
);
