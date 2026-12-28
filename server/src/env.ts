import 'dotenv/config';

function read(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`缺少环境变量 ${name}，请参考 .env.example 配置`);
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: read('JWT_SECRET', 'dev-only-secret-change-me'),
  ai: {
    baseUrl: process.env.AI_BASE_URL ?? '',
    apiKey: process.env.AI_API_KEY ?? '',
    model: process.env.AI_MODEL ?? 'deepseek-chat',
    // 拍照读图模型：只在显式配置 AI_VISION_MODEL 时启用，不回落到文本模型（deepseek-chat 等不支持读图）
    visionModel: process.env.AI_VISION_MODEL?.trim() ?? '',
    // 视觉模型可独立配供应商（如智谱 glm-4v-flash），不填则复用上方 AI_BASE_URL / AI_API_KEY
    visionBaseUrl: process.env.AI_VISION_BASE_URL?.trim() || process.env.AI_BASE_URL || '',
    visionApiKey: process.env.AI_VISION_API_KEY?.trim() || process.env.AI_API_KEY || '',
    enabled: Boolean(process.env.AI_API_KEY && process.env.AI_BASE_URL),
  },
};

if (process.env.NODE_ENV !== 'production' && env.jwtSecret === 'dev-only-secret-change-me') {
  console.warn('[env] 正在使用默认 JWT_SECRET，仅限本地开发');
}
if (!env.ai.enabled) {
  console.warn('[env] 未配置 AI_API_KEY，出题将使用降级生成器（规则切句，质量有限）');
}
