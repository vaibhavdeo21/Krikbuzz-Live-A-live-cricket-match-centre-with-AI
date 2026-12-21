import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '@krikbuzz/shared';

interface MockUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

const users = new Map<string, MockUser>();
let idCounter = 1;

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    user: {
      findUnique: vi.fn(async ({ where }: { where: { email?: string; id?: string } }) => {
        if (where.email) {
          for (const user of users.values()) {
            if (user.email === where.email) return user;
          }
          return null;
        }
        if (where.id) {
          return users.get(where.id) ?? null;
        }
        return null;
      }),
      create: vi.fn(
        async ({
          data,
        }: {
          data: { name: string; email: string; passwordHash: string; role: UserRole };
        }) => {
          const now = new Date();
          const user: MockUser = {
            id: `user_${idCounter++}`,
            name: data.name,
            email: data.email,
            passwordHash: data.passwordHash,
            role: data.role,
            createdAt: now,
            updatedAt: now,
          };
          users.set(user.id, user);
          return user;
        }
      ),
    },
  },
}));

import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

const app = createApp();

describe('Phase 1 API — Health, Authentication & Authorization', () => {
  beforeEach(() => {
    users.clear();
    idCounter = 1;
  });

  describe('GET /api/health', () => {
    it('returns service health status', async () => {
      const res = await request(app).get('/api/health');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.service).toBe('krikbuzz-live-server');
      expect(res.body.database).toBe('connected');
      expect(res.body.timestamp).toBeTruthy();
    });
  });

  describe('POST /api/auth/signup', () => {
    it('registers a new fan user and returns token + user', async () => {
      const res = await request(app).post('/api/auth/signup').send({
        name: 'Virat Fan',
        email: 'virat@example.com',
        password: 'Password123',
      });

      expect(res.status).toBe(201);
      expect(res.body.token).toBeTypeOf('string');
      expect(res.body.user).toMatchObject({
        name: 'Virat Fan',
        email: 'virat@example.com',
        role: 'fan',
      });
      expect(res.body.user.id).toBeTruthy();
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it('rejects duplicate email registration with 409', async () => {
      await request(app).post('/api/auth/signup').send({
        name: 'First User',
        email: 'dup@example.com',
        password: 'Password123',
      });

      const res = await request(app).post('/api/auth/signup').send({
        name: 'Second User',
        email: 'dup@example.com',
        password: 'Password123',
      });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
    });

    it('rejects invalid email format with 400', async () => {
      const res = await request(app).post('/api/auth/signup').send({
        name: 'Bad Email',
        email: 'not-an-email',
        password: 'Password123',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
      expect(res.body.error.details.email).toBeDefined();
    });

    it('rejects weak passwords with 400', async () => {
      const res = await request(app).post('/api/auth/signup').send({
        name: 'Weak Pass',
        email: 'weak@example.com',
        password: 'short',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
      expect(res.body.error.details.password).toBeDefined();
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/signup').send({
        name: 'Rohit Fan',
        email: 'rohit@example.com',
        password: 'Password123',
      });
    });

    it('authenticates valid credentials and returns JWT', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'rohit@example.com',
        password: 'Password123',
      });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeTypeOf('string');
      expect(res.body.user.email).toBe('rohit@example.com');
      expect(res.body.user.role).toBe('fan');
    });

    it('rejects invalid password with 401', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'rohit@example.com',
        password: 'WrongPassword123',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('rejects unknown email with 401', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'unknown@example.com',
        password: 'Password123',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });
  });

  describe('JWT Verification & Role Authorization', () => {
    it('verifies valid JWT on GET /api/auth/me', async () => {
      const signupRes = await request(app).post('/api/auth/signup').send({
        name: 'Dhoni Fan',
        email: 'dhoni@example.com',
        password: 'Password123',
      });

      const meRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${signupRes.body.token}`);

      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('dhoni@example.com');
    });

    it('rejects missing or expired JWT with 401', async () => {
      const missingRes = await request(app).get('/api/auth/me');
      expect(missingRes.status).toBe(401);

      const expiredToken = jwt.sign(
        { sub: 'user_1', email: 'expired@example.com', role: 'fan', name: 'Expired' },
        env.JWT_SECRET,
        { expiresIn: -10 }
      );

      const expiredRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.error.message).toContain('expired');
    });

    it('enforces fan vs admin role on GET /api/auth/admin-check', async () => {
      const fanSignup = await request(app).post('/api/auth/signup').send({
        name: 'Fan User',
        email: 'fan@example.com',
        password: 'Password123',
      });

      const fanAdminCheck = await request(app)
        .get('/api/auth/admin-check')
        .set('Authorization', `Bearer ${fanSignup.body.token}`);

      expect(fanAdminCheck.status).toBe(403);
      expect(fanAdminCheck.body.error.code).toBe('FORBIDDEN');

      const adminToken = jwt.sign(
        { sub: 'admin_1', email: 'admin@example.com', role: 'admin', name: 'Admin' },
        env.JWT_SECRET,
        { expiresIn: '1h' }
      );

      const adminCheck = await request(app)
        .get('/api/auth/admin-check')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(adminCheck.status).toBe(200);
      expect(adminCheck.body.ok).toBe(true);
    });
  });
});
