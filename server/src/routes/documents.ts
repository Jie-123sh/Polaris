import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';

export const documentsRouter = Router();
documentsRouter.use(requireAuth);

const createSchema = z.object({
  title: z.string().trim().min(1, '标题不能为空').max(80, '标题最多 80 字'),
  content: z.string().trim().min(1, '内容不能为空').max(200_000, '内容过长'),
  kind: z.enum(['outline', 'search']).default('outline'),
  deckId: z.string().min(1).optional(),
});

// GET /api/documents —— 我的文档列表，只带预览不正文
documentsRouter.get(
  '/',
  wrap(async (req, res) => {
    const documents = await prisma.document.findMany({
      where: { userId: currentUserId(req) },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      select: {
        id: true,
        title: true,
        kind: true,
        content: true,
        createdAt: true,
        updatedAt: true,
        deck: { select: { id: true, title: true } },
      },
    });

    res.json({
      documents: documents.map(({ content, ...rest }) => ({
        ...rest,
        preview: content
          .replace(/^#\s+.*$/m, '') // 标题已经在列表里显示了，预览里去掉免得重复
          .replace(/[#>*`-]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 80),
        charCount: content.length,
      })),
    });
  }),
);

// GET /api/documents/:id —— 详情，带正文
documentsRouter.get(
  '/:id',
  wrap(async (req, res) => {
    const document = await prisma.document.findFirst({
      where: { id: req.params.id, userId: currentUserId(req) },
      select: {
        id: true,
        title: true,
        kind: true,
        content: true,
        createdAt: true,
        updatedAt: true,
        deck: { select: { id: true, title: true } },
      },
    });
    if (!document) throw new ApiError(404, 'DOCUMENT_NOT_FOUND', '文档不存在');
    res.json({ document });
  }),
);

// POST /api/documents —— 保存提纲或检索结果
documentsRouter.post(
  '/',
  wrap(async (req, res) => {
    const body = createSchema.parse(req.body);
    const userId = currentUserId(req);

    // 卡组可以不带，但带了就必须是自己的，否则等于绕过权限
    if (body.deckId) {
      const deck = await prisma.deck.findFirst({ where: { id: body.deckId, userId }, select: { id: true } });
      if (!deck) throw new ApiError(404, 'DECK_NOT_FOUND', '卡组不存在或无权访问');
    }

    const document = await prisma.document.create({
      data: {
        userId,
        title: body.title,
        content: body.content,
        kind: body.kind,
        deckId: body.deckId ?? null,
      },
      select: { id: true, title: true, kind: true, createdAt: true, updatedAt: true },
    });

    res.status(201).json({ document });
  }),
);

// PATCH /api/documents/:id —— 只允许改标题
documentsRouter.patch(
  '/:id',
  wrap(async (req, res) => {
    const { title } = z.object({ title: z.string().trim().min(1).max(80) }).parse(req.body);
    const result = await prisma.document.updateMany({
      where: { id: req.params.id, userId: currentUserId(req) },
      data: { title },
    });
    if (result.count === 0) throw new ApiError(404, 'DOCUMENT_NOT_FOUND', '文档不存在');
    res.json({ ok: true });
  }),
);

// DELETE /api/documents/:id
documentsRouter.delete(
  '/:id',
  wrap(async (req, res) => {
    const result = await prisma.document.deleteMany({
      where: { id: req.params.id, userId: currentUserId(req) },
    });
    if (result.count === 0) throw new ApiError(404, 'DOCUMENT_NOT_FOUND', '文档不存在');
    res.status(204).end();
  }),
);
