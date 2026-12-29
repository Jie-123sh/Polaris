import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { parseLocale } from '../services/ai/locale';
import { translateDeckInPlace } from '../services/deckL10n';
import { localizeDeckTitles } from '../services/titleL10n';

export const wrongItemsRouter = Router();
wrongItemsRouter.use(requireAuth);

// 查询串里的布尔值只有 "true" 才算真：z.coerce.boolean() 会把 "false" 转成 true
const querySchema = z.object({
  deckId: z.string().min(1).optional(),
  includeResolved: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

// GET /api/wrong-items —— 错题本
wrongItemsRouter.get(
  '/',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const { deckId, includeResolved } = querySchema.parse(req.query);

    const items = await prisma.wrongItem.findMany({
      where: {
        userId,
        resolved: includeResolved ? undefined : false,
        card: deckId ? { deckId } : undefined,
      },
      orderBy: [{ lastWrongAt: 'desc' }],
      include: {
        card: {
          include: { deck: { select: { id: true, title: true, language: true, titleEn: true, titleZh: true } } },
        },
      },
    });
    // 错题所属卡组如果语言和界面不一致，先在原地转换整组（每张卡+解析一起翻），再返回英文内容
    const locale = parseLocale(req.query.locale);
    const decksToLocalize = new Map<string, { id: string; language: string }>();
    for (const item of items) {
      if (item.card.deck.language !== locale) decksToLocalize.set(item.card.deck.id, item.card.deck);
    }
    for (const deck of decksToLocalize.values()) {
      await translateDeckInPlace(deck.id, userId, locale).catch(() => undefined);
    }
    const localized = decksToLocalize.size > 0
      ? await prisma.wrongItem.findMany({
          where: {
            userId,
            resolved: includeResolved ? undefined : false,
            card: deckId ? { deckId } : undefined,
          },
          orderBy: [{ lastWrongAt: 'desc' }],
          include: {
            card: {
              include: { deck: { select: { id: true, title: true, language: true, titleEn: true, titleZh: true } } },
            },
          },
        })
      : items;
    const deckTitleMap = await localizeDeckTitles(localized.map((i) => i.card.deck), locale);

    res.json({
      total: localized.length,
      items: localized.map((item) => ({
        id: item.id,
        wrongCount: item.wrongCount,
        lastWrongAt: item.lastWrongAt,
        resolved: item.resolved,
        card: {
          id: item.card.id,
          type: item.card.type,
          prompt: item.card.prompt,
          options: item.card.options ? (JSON.parse(item.card.options) as string[]) : [],
          answer: item.card.answer,
          explanation: item.card.explanation ?? '',
        },
        deck: { id: item.card.deck.id, title: deckTitleMap.get(item.card.deck.id) ?? item.card.deck.title, language: item.card.deck.language },
      })),
    });
  }),
);

// POST /api/wrong-items/resolve-all —— 一键清空未掌握的错题
wrongItemsRouter.post(
  '/resolve-all',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const result = await prisma.wrongItem.updateMany({
      where: { userId, resolved: false },
      data: { resolved: true },
    });
    res.json({ resolved: result.count });
  }),
);

// POST /api/wrong-items/:id/resolve —— 手动标记已掌握
wrongItemsRouter.post(
  '/:id/resolve',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const result = await prisma.wrongItem.updateMany({
      where: { id: req.params.id, userId },
      data: { resolved: true },
    });
    if (result.count === 0) throw new ApiError(404, 'WRONG_ITEM_NOT_FOUND', '错题记录不存在');
    res.status(204).send();
  }),
);
