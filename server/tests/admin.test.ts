import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    match: {
      findUnique: vi.fn().mockResolvedValue({ id: 'demo' }),
    },
    ball: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    prediction: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    innings: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    matchUpdate: vi.fn(),
  },
}));

vi.mock('../src/lib/prisma.js', () => ({ prisma: mockPrisma }));

import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

const app = createApp();

function tokenWithRole(role: 'fan' | 'admin') {
  return jwt.sign(
    { sub: `user_${role}`, email: `${role}@example.com`, role, name: role.toUpperCase() },
    env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

describe('Phase 5 Admin Role Enforcement & Controls', () => {
  it('blocks unauthenticated and fan users from POST /api/matches/:id/simulate', async () => {
    const unauth = await request(app)
      .post('/api/matches/demo/simulate')
      .send({ action: 'stop' });
    expect(unauth.status).toBe(401);

    const fanRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${tokenWithRole('fan')}`)
      .send({ action: 'stop' });
    expect(fanRes.status).toBe(403);
    expect(fanRes.body.error.code).toBe('FORBIDDEN');
  });

  it('allows admin users to control simulation and inspect admin overview', async () => {
    const adminToken = tokenWithRole('admin');

    const simRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'stop' });
    expect(simRes.status).toBe(200);
    expect(simRes.body.ok).toBe(true);
    expect(simRes.body.simulator.isRunning).toBe(false);

    const overviewRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.health.status).toBe('ok');
    expect(overviewRes.body.ai).toBeDefined();
    expect(overviewRes.body.realtime).toBeDefined();
  });
});
