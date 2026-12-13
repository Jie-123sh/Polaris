import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { generateOutline } from '../services/ai/outline';
import { extractDocumentText } from '../services/ai/vision';

export const outlineRouter = Router();
outlineRouter.use(requireAuth);

// 图片同样只在内存里过一遍，只留下转写出来的文字
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new ApiError(400, 'NOT_AN_IMAGE', '只支持图片文件'));
      return;
    }
    cb(null, true);
  },
});

// POST /api/outline/extract —— 拍一页讲义，只把字转写出来，归纳交给 /outline
outlineRouter.post(
  '/extract',
  upload.single('file'),
  wrap(async (req, res) => {
    if (!req.file) throw new ApiError(400, 'NO_FILE', '没有收到图片');
    const result = await extractDocumentText(req.file.buffer, req.file.mimetype);
    res.json(result);
  }),
);

// 提纲是库里的一等公民，不再必须依附卡组：
// 贴一段材料能直接归纳，也可以拿已有卡组的原文重做一遍
const bodySchema = z
  .object({
    text: z.string().trim().min(50, '文本至少 50 个字符').max(20000, '文本最多 20000 字符').optional(),
    title: z.string().trim().max(60).optional(),
    deckId: z.string().min(1).optional(),
  })
  .refine((value) => Boolean(value.text) !== Boolean(value.deckId), {
    message: 'text 与 deckId 只能给一个',
  });

// POST /api/outline —— 把一段材料归纳成「章节 → 要点」
outlineRouter.post(
  '/',
  wrap(async (req, res) => {
    const input = bodySchema.parse(req.body);
    const userId = currentUserId(req);

    let sourceText = input.text ?? '';
    let sourceTitle = input.title ?? '';

    if (input.deckId) {
      const deck = await prisma.deck.findFirst({
        where: { id: input.deckId, userId },
        select: { title: true, sourceText: true },
      });
      if (!deck) throw new ApiError(404, 'DECK_NOT_FOUND', '卡组不存在或无权访问');
      sourceText = deck.sourceText;
      sourceTitle = sourceTitle || deck.title;
    }

    if (!sourceTitle) {
      const firstLine = sourceText.split('\n').find((line) => line.trim().length > 0) ?? '未命名提纲';
      sourceTitle = firstLine.replace(/^#{1,6}\s*/, '').trim().slice(0, 30) || '未命名提纲';
    }

    const outline = await generateOutline(sourceTitle, sourceText);
    res.json(outline);
  }),
);
