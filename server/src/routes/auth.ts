import { randomBytes, randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth, signToken } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';

export const authRouter = Router();

const GUEST_EMAIL_SUFFIX = '@guest.polaris.local';

type UserRow = {
  id: string;
  account: string | null;
  email: string;
  nickname: string;
  createdAt: Date;
  reviewPreset: string;
  reviewTypes: string;
  dailyMinutes: number;
  reviewMindmapRecall: boolean;
  reviewCompareMask: boolean;
  reviewCheatsheetMask: boolean;
  reviewPodcastPause: boolean;
  preferredLanguage: string;
  uiPrefs: string;
};

/** 生成未占用的 8 位数字账号（1 亿个号段内随机，首 digit 不为 0） */
async function allocateAccount(): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const candidate = String(randomInt(10_000_000, 100_000_000));
    const taken = await prisma.user.findFirst({ where: { account: candidate }, select: { id: true } });
    if (!taken) return candidate;
  }
  throw new ApiError(500, 'ACCOUNT_ALLOCATE_FAILED', '账号分配繁忙，请稍后再试');
}

/** 老用户或并发场景下保证拿到一个已持久化的数字账号 */
async function ensureAccount(user: UserRow): Promise<UserRow> {
  if (user.account) return user;
  for (let attempt = 0; attempt < 10; attempt++) {
    const account = await allocateAccount();
    try {
      return await prisma.user.update({ where: { id: user.id }, data: { account } });
    } catch (err) {
      if ((err as { code?: string }).code !== 'P2002') throw err;
    }
  }
  return (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })) as UserRow;
}

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('邮箱格式不正确'),
  password: z.string().min(8, '密码至少 8 位').max(64, '密码太长'),
  nickname: z.string().trim().min(1).max(24).optional(),
});

// 登录支持数字账号（account / identifier）以及兼容旧邮箱（email）
const loginSchema = z
  .object({
    account: z.string().trim().max(64).optional(),
    identifier: z.string().trim().max(64).optional(),
    email: z.string().trim().toLowerCase().max(64).optional(),
    password: z.string().min(8, '密码至少 8 位').max(64, '密码太长'),
  })
  .refine((v) => Boolean(v.account || v.identifier || v.email), { message: '请输入账号', path: ['account'] });

authRouter.post(
  '/register',
  wrap(async (req, res) => {
    const input = registerSchema.parse(req.body);

    const exists = await prisma.user.findUnique({ where: { email: input.email } });
    if (exists) throw new ApiError(409, 'EMAIL_TAKEN', '该邮箱已注册，请直接登录');

    const passwordHash = await bcrypt.hash(input.password, 10);
    const nickname = input.nickname ?? input.email.split('@')[0] ?? '同学';
    let user: UserRow | null = null;
    for (let attempt = 0; attempt < 10 && !user; attempt++) {
      const account = await allocateAccount();
      try {
        user = await prisma.user.create({
          data: { account, email: input.email, passwordHash, nickname },
        });
      } catch (err) {
        if ((err as { code?: string }).code !== 'P2002') throw err;
        const target = String((err as { meta?: { target?: unknown } }).meta?.target ?? '');
        if (target.includes('email')) throw new ApiError(409, 'EMAIL_TAKEN', '该邮箱已注册，请直接登录');
        // account 撞号则下一轮重抽
      }
    }
    if (!user) throw new ApiError(500, 'ACCOUNT_ALLOCATE_FAILED', '账号分配失败，请重试');

    res.status(201).json({ token: signToken(user.id), user: publicUser(user) });
  }),
);

authRouter.post(
  '/login',
  wrap(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const raw = (input.account ?? input.identifier ?? input.email ?? '').trim();
    const lowered = raw.toLowerCase();

    // 纯数字按数字账号查；含 @ 或查不到数字账号时按邮箱兜底兼容旧账号
    let user = lowered.includes('@')
      ? await prisma.user.findUnique({ where: { email: lowered } })
      : raw
        ? await prisma.user.findUnique({ where: { account: raw } })
        : null;
    if (!user && !lowered.includes('@') && raw) {
      user = await prisma.user.findUnique({ where: { email: lowered } });
    }
    // 账号不存在和密码错误返回同一句，避免暴露账号是否存在
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', '账号或密码不正确');
    }

    const ready = await ensureAccount(user);
    res.json({ token: signToken(ready.id), user: publicUser(ready) });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  wrap(async (req, res) => {
    const found = await prisma.user.findUnique({ where: { id: currentUserId(req) } });
    if (!found) throw new ApiError(401, 'USER_NOT_FOUND', '账号不存在');
    const user = await ensureAccount(found);
    res.json({ user: publicUser(user) });
  }),
);

// POST /api/auth/guest —— 游客模式：现建一个一次性账号发 token，退出时由客户端调注销接口清掉
authRouter.post(
  '/guest',
  wrap(async (_req, res) => {
    const suffix = String(randomBytes(2).readUInt16BE(0) % 10000).padStart(4, '0');
    const account = await allocateAccount();
    const user = await prisma.user.create({
      data: {
        account,
        email: `guest-${randomBytes(4).toString('hex')}${GUEST_EMAIL_SUFFIX}`,
        // 游客不知道密码也登不回来，随机占位即可
        passwordHash: await bcrypt.hash(randomBytes(24).toString('hex'), 10),
        nickname: `游客${suffix}`,
      },
    });
    res.status(201).json({ token: signToken(user.id), user: publicUser(user) });
  }),
);

function parseReviewTypes(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function parseUiPrefs(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function publicUser(user: UserRow) {
  return {
    id: user.id,
    account: user.account,
    email: user.email,
    nickname: user.nickname,
    createdAt: user.createdAt,
    guest: user.email.endsWith(GUEST_EMAIL_SUFFIX),
    reviewPreset: user.reviewPreset,
    reviewTypes: parseReviewTypes(user.reviewTypes),
    dailyMinutes: user.dailyMinutes,
    reviewMindmapRecall: user.reviewMindmapRecall,
    reviewCompareMask: user.reviewCompareMask,
    reviewCheatsheetMask: user.reviewCheatsheetMask,
    reviewPodcastPause: user.reviewPodcastPause,
    preferredLanguage: user.preferredLanguage,
    uiPrefs: parseUiPrefs(user.uiPrefs),
  };
}

const reviewTypeEnum = z.enum(['quiz', 'mindmap', 'podcast', 'compare', 'cheatsheet', 'feynman']);

const profileSchema = z.object({
  nickname: z.string().trim().min(1, '昵称不能为空').max(24, '昵称最多 24 个字').optional(),
  reviewPreset: z.enum(['balanced', 'light', 'intensive']).optional(),
  reviewTypes: z.array(reviewTypeEnum).max(6).optional(),
  dailyMinutes: z.coerce.number().int().min(15, '每天最少 15 分钟').max(180, '每天最多 180 分钟').optional(),
  reviewMindmapRecall: z.boolean().optional(),
  reviewCompareMask: z.boolean().optional(),
  reviewCheatsheetMask: z.boolean().optional(),
  reviewPodcastPause: z.boolean().optional(),
  preferredLanguage: z.enum(['zh', 'en']).optional(),
  uiPrefs: z.record(z.string(), z.unknown()).optional(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, '请输入当前密码'),
  newPassword: z.string().min(8, '新密码至少 8 位').max(64, '密码太长'),
});

// PATCH /api/auth/profile —— 改昵称或复习偏好（支持部分字段更新，跨设备同步）
authRouter.patch(
  '/profile',
  requireAuth,
  wrap(async (req, res) => {
    const input = profileSchema.parse(req.body);
    const data: Record<string, unknown> = {};
    if (input.nickname !== undefined) data.nickname = input.nickname;
    if (input.reviewPreset !== undefined) data.reviewPreset = input.reviewPreset;
    if (input.reviewTypes !== undefined) data.reviewTypes = JSON.stringify([...new Set(input.reviewTypes)]);
    if (input.dailyMinutes !== undefined) data.dailyMinutes = input.dailyMinutes;
    if (input.reviewMindmapRecall !== undefined) data.reviewMindmapRecall = input.reviewMindmapRecall;
    if (input.reviewCompareMask !== undefined) data.reviewCompareMask = input.reviewCompareMask;
    if (input.reviewCheatsheetMask !== undefined) data.reviewCheatsheetMask = input.reviewCheatsheetMask;
    if (input.reviewPodcastPause !== undefined) data.reviewPodcastPause = input.reviewPodcastPause;
    if (input.preferredLanguage !== undefined) data.preferredLanguage = input.preferredLanguage;
    if (input.uiPrefs !== undefined) {
      const serialized = JSON.stringify(input.uiPrefs);
      if (serialized.length > 50_000) throw new ApiError(400, 'UI_PREFS_TOO_LARGE', '外观设置数据过大');
      data.uiPrefs = serialized;
    }

    const userId = currentUserId(req);
    const user = Object.keys(data).length
      ? await prisma.user.update({ where: { id: userId }, data })
      : await prisma.user.findUniqueOrThrow({ where: { id: userId } });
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
    const userId = currentUserId(req);
    // StudyPlan 只存 userId、没有指向 User 的外键，删账号时不会自动级联，需手动清掉
    await prisma.studyPlan.deleteMany({ where: { userId } });
    const result = await prisma.user.deleteMany({ where: { id: userId } });
    if (result.count === 0) throw new ApiError(404, 'USER_NOT_FOUND', '账号不存在');
    res.status(204).send();
  }),
);
