import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth, signToken } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('邮箱格式不正确'),
  password: z.string().min(8, '密码至少 8 位').max(64, '密码太长'),
  nickname: z.string().trim().min(1).max(24).optional(),
});

const loginSchema = registerSchema.omit({ nickname: true });

authRouter.post(
  '/register',
  wrap(async (req, res) => {
    const input = registerSchema.parse(req.body);

    const exists = await prisma.user.findUnique({ where: { email: input.email } });
    if (exists) throw new ApiError(409, 'EMAIL_TAKEN', '该邮箱已注册，请直接登录');

    const user = await prisma.user.create({
      data: {
        email: input.email,
        passwordHash: await bcrypt.hash(input.password, 10),
        nickname: input.nickname ?? input.email.split('@')[0] ?? '同学',
      },
    });

    res.status(201).json({ token: signToken(user.id), user: publicUser(user) });
  }),
);

authRouter.post(
  '/login',
  wrap(async (req, res) => {
    const input = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email: input.email } });
    // 邮箱不存在和密码错误返回同一句，避免暴露账号是否存在
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', '邮箱或密码不正确');
    }

    res.json({ token: signToken(user.id), user: publicUser(user) });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  wrap(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: currentUserId(req) } });
    if (!user) throw new ApiError(401, 'USER_NOT_FOUND', '账号不存在');
    res.json({ user: publicUser(user) });
  }),
);

function publicUser(user: { id: string; email: string; nickname: string; createdAt: Date }) {
  return { id: user.id, email: user.email, nickname: user.nickname, createdAt: user.createdAt };
}
