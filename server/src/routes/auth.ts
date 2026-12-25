import { randomBytes } from 'node:crypto';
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

const GUEST_EMAIL_SUFFIX = '@guest.polaris.local';

// POST /api/auth/guest —— 游客模式：现建一个一次性账号发 token，退出时由客户端调注销接口清掉
authRouter.post(
  '/guest',
  wrap(async (_req, res) => {
    const suffix = String(randomBytes(2).readUInt16BE(0) % 10000).padStart(4, '0');
    const user = await prisma.user.create({
      data: {
        email: `guest-${randomBytes(4).toString('hex')}${GUEST_EMAIL_SUFFIX}`,
        // 游客不知道密码也登不回来，随机占位即可
        passwordHash: await bcrypt.hash(randomBytes(24).toString('hex'), 10),
        nickname: `游客${suffix}`,
      },
    });
    res.status(201).json({ token: signToken(user.id), user: publicUser(user) });
  }),
);

function publicUser(user: { id: string; email: string; nickname: string; createdAt: Date }) {
  return {
    id: user.id,
    email: user.email,
    nickname: user.nickname,
    createdAt: user.createdAt,
    guest: user.email.endsWith(GUEST_EMAIL_SUFFIX),
  };
}

const profileSchema = z.object({
  nickname: z.string().trim().min(1, '昵称不能为空').max(24, '昵称最多 24 个字'),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, '请输入当前密码'),
  newPassword: z.string().min(8, '新密码至少 8 位').max(64, '密码太长'),
});

// PATCH /api/auth/profile —— 改昵称
authRouter.patch(
  '/profile',
  requireAuth,
  wrap(async (req, res) => {
    const { nickname } = profileSchema.parse(req.body);
    const user = await prisma.user.update({
      where: { id: currentUserId(req) },
      data: { nickname },
    });
    res.json({ user: publicUser(user) });
  }),
);

// POST /api/auth/password —— 改密码，必须先验旧密码
authRouter.post(
  '/password',
  requireAuth,
  wrap(async (req, res) => {
    const input = passwordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: currentUserId(req) } });
    if (!user) throw new ApiError(401, 'USER_NOT_FOUND', '账号不存在');

    if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
      throw new ApiError(400, 'WRONG_PASSWORD', '当前密码不正确');
    }
    if (input.currentPassword === input.newPassword) {
      throw new ApiError(400, 'SAME_PASSWORD', '新密码不能和当前密码相同');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(input.newPassword, 10) },
    });
    res.status(204).send();
  }),
);

// DELETE /api/auth/account —— 注销账号，关联数据按外键级联删除
authRouter.delete(
  '/account',
  requireAuth,
  wrap(async (req, res) => {
    const result = await prisma.user.deleteMany({ where: { id: currentUserId(req) } });
    if (result.count === 0) throw new ApiError(404, 'USER_NOT_FOUND', '账号不存在');
    res.status(204).send();
  }),
);
