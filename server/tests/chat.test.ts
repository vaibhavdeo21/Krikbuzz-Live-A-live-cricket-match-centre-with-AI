import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { chatStore, mockPrisma } = vi.hoisted(() => {
  const chatStore: Array<{
    id: string;
    matchId: string;
    userId: string;
    text: string;
    createdAt: Date;
    user: { name: string; role: 'fan' | 'admin' };
  }> = [];
  let seq = 1;

  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    match: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        where.id === 'demo' ? { id: 'demo' } : null
      ),
    },
    chatMessage: {
      findMany: vi.fn(async ({ where }: { where: { matchId: string } }) =>
        chatStore.filter((m) => m.matchId === where.matchId).slice().reverse()
      ),
      create: vi.fn(async ({ data }: { data: { matchId: string; userId: string; text: string } }) => {
        const msg = {
          id: `msg_${seq++}`,
          matchId: data.matchId,
          userId: data.userId,
          text: data.text,
          createdAt: new Date(),
          user: { name: 'Fan User', role: 'fan' as const },
        };
        chatStore.push(msg);
        return msg;
      }),
    },
  };

  return { chatStore, mockPrisma };
});

vi.mock('../src/lib/prisma.js', () => ({ prisma: mockPrisma }));

import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { chatRateLimiter } from '../src/services/rateLimit.service.js';

const app = createApp();

function fanToken(userId = 'u1') {
  return jwt.sign({ sub: userId, email: `${userId}@example.com`, role: 'fan', name: 'Fan User' }, env.JWT_SECRET, {
    expiresIn: '1h',
  });
}

describe('Phase 4 Fan Chat, Rate Limiting & AI Moderation', () => {
  beforeEach(() => {
    chatStore.length = 0;
    chatRateLimiter.reset();
  });

  it('requires authentication for POST /api/matches/:id/chat', async () => {
    const res = await request(app).post('/api/matches/demo/chat').send({ text: 'Hello!' });
    expect(res.status).toBe(401);
  });

  it('persists and returns valid chat messages', async () => {
    const token = fanToken('u1');
    const postRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'What a fantastic cover drive!' });

    expect(postRes.status).toBe(201);
    expect(postRes.body.message.text).toBe('What a fantastic cover drive!');

    const listRes = await request(app).get('/api/matches/demo/chat');
    expect(listRes.status).toBe(200);
    expect(listRes.body.messages).toHaveLength(1);
  });

  it('blocks abusive or spam messages with HTTP 422', async () => {
    const token = fanToken('u2');
    const abusiveRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'You are such an idiot and a loser' });

    expect(abusiveRes.status).toBe(422);
    expect(abusiveRes.body.error.code).toBe('UNPROCESSABLE_ENTITY');
    expect(chatStore).toHaveLength(0);
  });

  it('enforces rate limit of max 5 messages per 10 seconds per user', async () => {
    const token = fanToken('u3');

    for (let i = 1; i <= 5; i++) {
      const res = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: `Great over ${i}!` });
      expect(res.status).toBe(201);
    }

    const sixth = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Message 6' });

    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});
