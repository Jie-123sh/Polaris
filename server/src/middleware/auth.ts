import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../env';
import { ApiError } from './error';

export interface TokenPayload {
  sub: string;
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.jwtSecret, { expiresIn: '7d' });
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    next(new ApiError(401, 'UNAUTHORIZED', '缺少登录凭证'));
    return;
  }
  try {
    const payload = jwt.verify(token, env.jwtSecret) as TokenPayload;
    if (!payload.sub) throw new Error('payload 缺少 sub');
    req.userId = payload.sub;
    next();
  } catch {
    next(new ApiError(401, 'INVALID_TOKEN', '登录状态已失效，请重新登录'));
  }
}

/** requireAuth 之后调用，取不到就说明中间件挂错了 */
export function currentUserId(req: Request): string {
  if (!req.userId) throw new ApiError(401, 'UNAUTHORIZED', '缺少登录凭证');
  return req.userId;
}
