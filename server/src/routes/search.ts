import { Router } from 'express';
import { z } from 'zod';
import { currentUserId, requireAuth } from '../middleware/auth';
import { wrap } from '../middleware/error';
import { searchMaterials } from '../services/ai/search';
import { parseLocale } from '../services/ai/locale';

export const searchRouter = Router();
searchRouter.use(requireAuth);

const bodySchema = z.object({
  query: z.string().trim().min(2, '至少输入 2 个字').max(200, '问题太长了，控制在 200 字内'),
  scope: z.enum(['auto', 'materials']).optional().default('auto'),
  locale: z.enum(['zh', 'en']).optional(),
});

// POST /api/search —— 检索库内提纲与卡组；scope=auto 时无命中也会直接问 AI
searchRouter.post(
  '/',
  wrap(async (req, res) => {
    const { query, scope, locale } = bodySchema.parse(req.body);
    const result = await searchMaterials(currentUserId(req), query, scope, parseLocale(locale));
    res.json(result);
  }),
);
