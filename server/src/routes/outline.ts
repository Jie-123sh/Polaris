import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { generateOutline } from '../services/ai/outline';
import { parseLocale } from '../services/ai/locale';
import { outlineToMarkdown } from '../services/outlineDoc';
import { type ExtractResult, extractDocumentText } from '../services/ai/vision';
import { type DocKind, detectDocKind, readDocText } from '../services/doc/read';

export const outlineRouter = Router();
outlineRouter.use(requireAuth);

// 图片和文档都只在内存里过一遍，只留下抽出来的文字
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const isImage = file.mimetype.startsWith('image/');
    if (!isImage && !detectDocKind(file.originalname, file.mimetype)) {
      cb(new ApiError(400, 'UNSUPPORTED_FILE', '支持图片、PDF、Word（docx）和 PPT（pptx）'));
      return;
    }
    cb(null, true);
  },
});

// POST /api/outline/extract —— 讲义只把字抽出来；图片走视觉模型，PDF/Office 本地解析
outlineRouter.post(
  '/extract',
  upload.single('file'),
  wrap(async (req, res) => {
    if (!req.file) throw new ApiError(400, 'NO_FILE', '没有收到文件');

    const kind = detectDocKind(req.file.originalname, req.file.mimetype);

    if (kind === 'doc' || kind === 'ppt') {
      const target = kind === 'doc' ? 'Word（.docx）' : 'PowerPoint（.pptx）';
      throw new ApiError(400, 'LEGACY_OFFICE', `旧版 .${kind} 是二进制格式，读不出文字。用 ${target} 另存后再导入`);
    }

    if (kind) {
      const text = await readDocText(req.file.buffer, kind);
      if (text.length < 10) throw new ApiError(422, 'DOC_EMPTY', explainEmpty(kind));
      const result: ExtractResult = { text, provider: 'document', kind };
      res.json(result);
      return;
    }

    const result = await extractDocumentText(req.file.buffer, req.file.mimetype);
    res.json(result);
  }),
);

function explainEmpty(kind: DocKind): string {
  if (kind === 'pdf') {
    return '这份 PDF 里没有可复制的文字（多半是扫描件）。改成拍照导入，或直接把内容贴成文字';
  }
  return '文件里没找到正文，可能是空的、或者内容全在图片里。把内容贴成文字也可以';
}

// 提纲是库里的一等公民，不再必须依附卡组：
// 贴一段材料能直接归纳，也可以拿已有卡组的原文重做一遍
const bodySchema = z
  .object({
    text: z.string().trim().min(50, '文本至少 50 个字符').optional(),
    title: z.string().trim().max(60).optional(),
    fileName: z.string().trim().max(200).optional(),
    deckId: z.string().min(1).optional(),
    locale: z.enum(['zh', 'en']).optional(),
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

    const locale = parseLocale(input.locale);
    const outline = await generateOutline(sourceTitle, sourceText, input.fileName, locale);
    res.json({ ...outline, markdown: outlineToMarkdown(outline.title, outline.sections) });
  }),
);
