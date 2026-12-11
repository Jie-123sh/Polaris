import { Router } from 'express';
import { z } from 'zod';
import { currentUserId, requireAuth } from '../middleware/auth';
import { wrap } from '../middleware/error';
import { searchMaterials } from '../services/ai/search';

export const searchRouter = Router();
searchRouter.use(requireAuth);

const bodySchema = z.object({
  query: z.string().trim().min(2, '至少输入 2 个字').max(200, '问题太长了，控制在 200 字内'),
});

// POST /api/search —— 在自己的卡组材料里检索，配了 AI 就给归纳后的答案
searchRouter.post(
  '/',
  wrap(async (req, res) => {
    const { query } = bodySchema.parse(req.body);
    const result = await searchMaterials(currentUserId(req), query);
    res.json(result);
  }),
);
