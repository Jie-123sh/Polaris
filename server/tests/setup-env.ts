// 测试专用环境：必须比 src/db.ts 先执行，否则 prisma 会连到 dev.db
// dotenv 不覆盖已存在的环境变量，所以这里设的值优先于 .env
process.env.DATABASE_URL = 'file:./test.db';
process.env.NODE_ENV = 'test';
