-- 记录被跳过未判分的题数，用于复习计划优先补测（不改 BKT 概率）
ALTER TABLE "KpMastery" ADD COLUMN "skippedCount" INTEGER NOT NULL DEFAULT 0;