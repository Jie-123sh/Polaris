import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { analyzeImage } from '../services/ai/vision';

export const solveRouter = Router();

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

// POST /api/solve —— 上传题目照片，返回题干 / 分步讲解 / 答案 / 知识点
solveRouter.post(
  '/',
  requireAuth,
  upload.single('file'),
  wrap(async (req, res) => {
    if (!req.file) throw new ApiError(400, 'NO_FILE', '没有收到图片');
    const result = await analyzeImage(req.file.buffer, req.file.mimetype);
    res.json(result);
  }),
);
