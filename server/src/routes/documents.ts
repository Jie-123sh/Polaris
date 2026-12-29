import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { generateCards } from '../services/ai/provider';
import type { CardType } from '../services/ai/types';
import { EXPORT_FORMAT_META, renderExport } from '../services/export';
import { DERIVE_KIND, DERIVE_TYPES, buildDeriveTitle, generateDerived } from '../services/derive';
import { ensureKpsForDocument } from '../services/learner/kc';

export const documentsRouter = Router();
documentsRouter.use(requireAuth);

const DOC_KINDS = ['outline', 'search', 'mindmap', 'compare', 'cheatsheet', 'podcast', 'video'] as const;

const createSchema = z.object({
  title: z.string().trim().min(1, '标题不能为空').max(80, '标题最多 80 字'),
  content: z.string().trim().min(1, '内容不能为空').max(200_000, '内容过长'),
  kind: z.enum(DOC_KINDS).default('outline'),
  subject: z.string().trim().max(40, '科目名最多 40 字').optional(),
  deckId: z.string().min(1).optional(),
});

const deriveSchema = z.object({
  type: z.enum(DERIVE_TYPES),
  force: z.boolean().default(false),
});

const patchSchema = z
  .object({
    title: z.string().trim().min(1).max(80).optional(),
    subject: z.string().trim().max(40).nullable().optional(),
  })
  .refine((value) => value.title !== undefined || value.subject !== undefined, {
    message: '至少改一项',
  });

const practiceSchema = z.object({
  count: z.coerce.number().int().min(3, '至少 3 道题').max(20, '一次最多 20 道题').default(10),
  types: z.array(z.enum(['mc', 'blank'])).min(1).default(['mc', 'blank']),
  kpId: z.string().min(1).optional(),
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
        subject: true,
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
        subject: true,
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

const exportQuerySchema = z.object({
  format: z.enum(['md', 'txt', 'docx', 'pdf'], { message: '导出格式只支持 md / txt / docx / pdf' }).default('md'),
});

// GET /api/documents/:id/export?format=md|txt|docx|pdf —— 导出为下载文件
documentsRouter.get(
  '/:id/export',
  wrap(async (req, res) => {
    const { format } = exportQuerySchema.parse(req.query);
    const document = await prisma.document.findFirst({
      where: { id: req.params.id, userId: currentUserId(req) },
      select: { title: true, content: true },
    });
    if (!document) throw new ApiError(404, 'DOCUMENT_NOT_FOUND', '文档不存在');

    const meta = EXPORT_FORMAT_META[format];
    const body = await renderExport(document.content, format);
    const safeTitle = document.title.replace(/[\\/:*?"<>|\r\n]/g, '_').trim().slice(0, 60) || 'document';
    const filename = `${safeTitle}.${meta.ext}`;

    res.setHeader('Content-Type', meta.mime);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="export.${meta.ext}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.send(body);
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
        subject: body.subject?.trim() || null,
        deckId: body.deckId ?? null,
      },
      select: { id: true, title: true, kind: true, subject: true, createdAt: true, updatedAt: true },
    });

    res.status(201).json({ document });
  }),
);

// PATCH /api/documents/:id —— 改标题或归属科目
documentsRouter.patch(
  '/:id',
  wrap(async (req, res) => {
    const body = patchSchema.parse(req.body);
    const data: { title?: string; subject?: string | null } = {};
    if (body.title !== undefined) data.title = body.title;
    if (body.subject !== undefined) data.subject = body.subject?.trim() || null;

    const result = await prisma.document.updateMany({
      where: { id: req.params.id, userId: currentUserId(req) },
      data,
    });
    if (result.count === 0) throw new ApiError(404, 'DOCUMENT_NOT_FOUND', '文档不存在');
    res.json({ ok: true });
  }),
);

// POST /api/documents/:id/practice —— 从这篇提纲长出练习题
// 一篇提纲只养一个卡组：已经有卡就复用，没有就按正文生成，练习记录都落在同一个地方
documentsRouter.post(
  '/:id/practice',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const input = practiceSchema.parse(req.body);

    const document = await prisma.document.findFirst({
      where: { id: req.params.id, userId },
      select: { id: true, title: true, content: true, deckId: true },
    });
    if (!document) throw new ApiError(404, 'DOCUMENT_NOT_FOUND', '文档不存在');

    const owned = document.deckId
      ? await prisma.deck.findFirst({
          where: { id: document.deckId, userId },
          select: { id: true, _count: { select: { cards: true } } },
        })
      : null;

    if (owned && owned._count.cards > 0) {
      let kpCount = 0;
      try {
        kpCount = (await ensureKpsForDocument(document.id, userId)).length;
      } catch {
        // 知识点抽取失败不影响既有卡组练习
      }
      res.json({ deckId: owned.id, created: false, cardCount: owned._count.cards, kpCount });
      return;
    }

    const plain = toPlainText(document.content).slice(0, 20000);
    if (plain.length < 50) {
      throw new ApiError(422, 'TEXT_TOO_SHORT', '这篇提纲太短，出不了题，补点内容再来');
    }

    const generated = await generateCards({
      sourceText: plain,
      count: input.count,
      types: input.types as CardType[],
    });
    if (generated.cards.length === 0) {
      throw new ApiError(422, 'GENERATION_FAILED', '没生成出题目，换一篇或稍后重试');
    }

    const deck = await prisma.$transaction(async (tx) => {
      const target = owned
        ? await tx.deck.update({
            where: { id: owned.id },
            data: { title: document.title, sourceText: plain },
          })
        : await tx.deck.create({ data: { userId, title: document.title, sourceText: plain } });

      await tx.card.createMany({
        data: generated.cards.map((card) => ({
          deckId: target.id,
          type: card.type,
          prompt: card.prompt,
          options: card.type === 'mc' ? JSON.stringify(card.options) : null,
          answer: card.answer,
          explanation: card.explanation,
          dueAt: new Date(),
        })),
      });

      if (document.deckId !== target.id) {
        await tx.document.update({ where: { id: document.id }, data: { deckId: target.id } });
      }
      return target;
    });

    res.status(201).json({
      deckId: deck.id,
      created: true,
      cardCount: generated.cards.length,
      kpCount: (await ensureKpsForDocument(document.id, userId).catch(() => [])).length,
      meta: { provider: generated.provider, durationMs: generated.durationMs },
    });
  }),
);

// POST /api/documents/:id/derive —— 从一篇提纲衍生学习包材料（思维导图/对比表/速记单/播客/讲解视频）
// 五类产物共用这一个接口：kind 落库区分，subject 继承源提纲，自动归入同一科目文件夹；不新增知识点，不扰动 BKT 画像
documentsRouter.post(
  '/:id/derive',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const input = deriveSchema.parse(req.body);

    const source = await prisma.document.findFirst({
      where: { id: req.params.id, userId },
      select: { id: true, title: true, content: true, subject: true },
    });
    if (!source) throw new ApiError(404, 'DOCUMENT_NOT_FOUND', '源文档不存在或无权访问');
    if (source.content.trim().length < 20) {
      throw new ApiError(422, 'TEXT_TOO_SHORT', '这篇材料内容太短，先补充点正文再生成学习包');
    }

    const kind = DERIVE_KIND[input.type];
    const title = buildDeriveTitle(source.title, input.type);

    // 默认按「源标题前缀 + 类型后缀」精确复用已有产物，避免重复消耗 AI；传 force=true 原地更新内容
    const existing = await prisma.document.findFirst({
      where: { userId, title, kind },
      select: { id: true },
    });

    if (existing && !input.force) {
      res.json({ document: existing, kind, type: input.type, reused: true });
      return;
    }

    const generated = await generateDerived(input.type, source.title, source.content);
    const document = existing
      ? await prisma.document.update({
          where: { id: existing.id },
          data: { content: generated.markdown, subject: source.subject ?? null },
          select: { id: true, title: true, kind: true, subject: true },
        })
      : await prisma.document.create({
          data: {
            userId,
            title,
            content: generated.markdown,
            kind,
            subject: source.subject ?? null,
            deckId: null, // 衍生阅读材料不绑定源卡组，避免重复计入卡组统计
          },
          select: { id: true, title: true, kind: true, subject: true },
        });

    const status = existing ? 200 : 201;
    res.status(status).json({
      document,
      kind,
      type: input.type,
      reused: Boolean(existing),
      meta: { provider: generated.provider },
    });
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

// 提纲是 Markdown，出题要的是白话句子，把标记符号退掉
function toPlainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^>\s*/gm, '')
    .replace(/^\s*[-+*]\s+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\n{2,}/g, '\n')
    .trim();
}
