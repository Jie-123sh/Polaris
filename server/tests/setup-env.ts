// 测试专用环境：必须比 src/db.ts 先执行，否则 prisma 会连到 dev.db
// dotenv 不覆盖已存在的环境变量，所以这里设的值优先于 .env
process.env.DATABASE_URL = 'file:./test.db';
process.env.NODE_ENV = 'test';
// 去掉真 key，强制走降级生成器：测试不联网、不消耗额度，结果也不随 .env 变化
process.env.AI_API_KEY = '';
process.env.AI_BASE_URL = '';
