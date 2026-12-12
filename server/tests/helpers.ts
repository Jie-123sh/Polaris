import fs from 'node:fs';

const DB_FILE = 'prisma/test.db';

/**
 * 准备独立测试库：从 dev.db 复制一份（只为拿到已迁移的表结构），
 * 测试里注册的账号与写进来的数据全部落在 test.db，不碰演示数据。
 * 复制后校验文件存在，防止意外写进 dev.db。
 */
export function ensureTestDb(): void {
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${DB_FILE}${suffix}`;
    if (fs.existsSync(file)) fs.rmSync(file);
  }
  fs.copyFileSync('prisma/dev.db', DB_FILE);
  if (!fs.existsSync(DB_FILE)) {
    throw new Error('test.db 未生成，停止测试以防污染演示库');
  }
}

export async function registerUser(base: string, email: string, nickname = '测试同学'): Promise<string> {
  const res = await fetch(`${base}/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'password123', nickname }),
  });
  if (res.status !== 201) throw new Error(`注册失败: ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { token: string };
  return data.token;
}
