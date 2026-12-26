import type { NextFunction, Request, Response } from 'express';
import type { CreateChatMessageInput } from '@krikbuzz/shared';
import { UnauthorizedError } from '../lib/errors.js';
import { broadcastChatMessage } from '../realtime/hub.js';
import * as chatService from '../services/chat.service.js';

function getMatchId(req: Request): string {
  return Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
}

export async function listChatHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const messages = await chatService.listChatMessages(getMatchId(req));
    res.status(200).json({ messages });
  } catch (error) {
    next(error);
  }
}

export async function postChatHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError('Authentication required');
    const { text } = req.body as CreateChatMessageInput;
    const message = await chatService.postChatMessage(getMatchId(req), req.user.sub, text);
    await broadcastChatMessage(message);
    res.status(201).json({ message });
  } catch (error) {
    next(error);
  }
}
