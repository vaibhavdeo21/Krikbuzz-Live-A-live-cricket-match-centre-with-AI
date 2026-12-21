import type { NextFunction, Request, Response } from 'express';
import type { LoginInput, SignupInput } from '@krikbuzz/shared';
import { UnauthorizedError } from '../lib/errors.js';
import * as authService from '../services/auth.service.js';

export async function signupHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await authService.signup(req.body as SignupInput);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function loginHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await authService.login(req.body as LoginInput);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function meHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }
    const user = await authService.getUserById(req.user.sub);
    if (!user) {
      throw new UnauthorizedError('User account no longer exists');
    }
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
}
