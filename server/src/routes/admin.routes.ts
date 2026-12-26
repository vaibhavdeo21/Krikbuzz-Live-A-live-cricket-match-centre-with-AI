import { Router } from 'express';
import { adminOverviewHandler } from '../controllers/admin.controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';

export const adminRouter = Router();

adminRouter.get('/overview', authenticate, requireRole('admin'), adminOverviewHandler);
