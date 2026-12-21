import { Router } from 'express';
import { loginSchema, signupSchema } from '@krikbuzz/shared';
import { loginHandler, meHandler, signupHandler } from '../controllers/auth.controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const authRouter = Router();

authRouter.post('/signup', validateBody(signupSchema), signupHandler);
authRouter.post('/login', validateBody(loginSchema), loginHandler);
authRouter.get('/me', authenticate, meHandler);
authRouter.get('/admin-check', authenticate, requireRole('admin'), (_req, res) => {
  res.status(200).json({ ok: true, message: 'Admin access verified' });
});
