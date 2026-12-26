import type { ChatMessageRecord } from '@krikbuzz/shared';
import { NotFoundError, TooManyRequestsError, UnprocessableEntityError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { moderateMessage } from './moderation.service.js';
import { chatRateLimiter } from './rateLimit.service.js';

function mapChatMessage(row: {
  id: string;
  matchId: string;
  userId: string;
  text: string;
  createdAt: Date;
  user: { name: string; role: 'fan' | 'admin' };
}): ChatMessageRecord {
  return {
    id: row.id,
    matchId: row.matchId,
    userId: row.userId,
    userName: row.user.name,
    userRole: row.user.role,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listChatMessages(
  matchId: string,
  limit = 50
): Promise<ChatMessageRecord[]> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  const rows = await prisma.chatMessage.findMany({
    where: { matchId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      user: { select: { name: true, role: true } },
    },
  });

  return rows.reverse().map(mapChatMessage);
}

export async function postChatMessage(
  matchId: string,
  userId: string,
  text: string
): Promise<ChatMessageRecord> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  const rateResult = chatRateLimiter.check(`${matchId}:${userId}`);
  if (!rateResult.allowed) {
    throw new TooManyRequestsError(
      `Rate limit exceeded (max 5 messages per 10 seconds). Try again in ${Math.ceil(rateResult.retryAfterMs / 1000)}s.`
    );
  }

  const moderation = await moderateMessage(text);
  if (!moderation.allowed) {
    throw new UnprocessableEntityError(
      moderation.reason ?? 'Message blocked by content moderation'
    );
  }

  const created = await prisma.chatMessage.create({
    data: {
      matchId,
      userId,
      text,
    },
    include: {
      user: { select: { name: true, role: true } },
    },
  });

  return mapChatMessage(created);
}
