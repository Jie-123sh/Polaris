import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { analyzeImage, analyzeText, type SolveMode } from '../services/ai/vision';
import { parseLocale } from '../services/ai/locale';

export const solveRouter = Router();

const modeSchema = z.enum(['auto', 'question', 'notes']).default('auto');

const textSchema = z.object({
  text: z.string().trim().min(4, '题干太短，多写几个字').max(8000, '文字过长，一次最多 8000 字'),
  mode: modeSchema,
  locale: z.enum(['zh', 'en']).optional(),
});

// 图片只在内存里过一遍，不写盘也不入库：只保留识别出的文字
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

// POST /api/solve —— 上传照片，按内容类型返回提示/分步答案或笔记要点与自测卡
solveRouter.post(
  '/',
  requireAuth,
  upload.single('file'),
  wrap(async (req, res) => {
    if (!req.file) throw new ApiError(400, 'NO_FILE', '没有收到图片');
    const mode: SolveMode = modeSchema.parse(req.body?.mode ?? 'auto');
    const result = await analyzeImage(req.file.buffer, req.file.mimetype, mode, parseLocale(req.body?.locale));
    res.json(result);
  }),
);

// POST /api/solve/text —— 对改过的题干、OCR 文字或多题里选中的题目直接讲解（不用重复传图）
solveRouter.post(
  '/text',
  requireAuth,
  wrap(async (req, res) => {
    const input = textSchema.parse(req.body);
    const result = await analyzeText(input.text, input.mode, parseLocale(input.locale));
    res.json(result);
  }),
);
