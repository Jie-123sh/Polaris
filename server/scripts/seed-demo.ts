/**
 * 演示数据重建脚本（A5）
 *
 * 用法（在 server/ 目录下执行）：
 *   npx tsx scripts/seed-demo.ts             把演示账号恢复成快照里的状态
 *   npx tsx scripts/seed-demo.ts --capture   从当前 dev.db 导出快照（只读，不改数据）
 *
 * 原理：演示账号 demo@mu.ie 的全部数据（提纲、卡组、题目、练习记录、错题、社区帖）
 * 整体快照到 scripts/demo-data.json；重建时先删掉这个账号（外键级联清干净），
 * 再按快照原样建回来，连 id 都保持不变，客户端已登录的 token 依然有效。
 *
 * 演示流程里数据被改坏之后，跑一遍默认命令即可回到能演示的状态。
 */
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import fs from 'node:fs';
import path from 'node:path';

const DEMO_EMAIL = 'demo@mu.ie';
const DEMO_PASSWORD = 'demo1234';
const DATA_FILE = path.resolve('scripts/demo-data.json');

const prisma = new PrismaClient();

// 快照里只留业务字段，DateTime 序列化成 ISO 字符串，重建时转回 Date
type Snapshot = {
  capturedAt: string;
  user: { id: string; email: string; nickname: string; password: string };
  decks: Array<Record<string, unknown>>;
  cards: Array<Record<string, unknown>>;
  documents: Array<Record<string, unknown>>;
  attempts: Array<Record<string, unknown>>;
  answers: Array<Record<string, unknown>>;
  wrongItems: Array<Record<string, unknown>>;
  questions: Array<Record<string, unknown>>;
  questionAnswers: Array<Record<string, unknown>>;
};

function reviveDates<T extends Record<string, unknown>>(row: T, dateFields: string[]): T {
  const result = { ...row };
  for (const field of dateFields) {
    if (result[field] !== null && result[field] !== undefined) {
      result[field] = new Date(result[field] as string);
    }
  }
  return result;
}

async function capture(): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { email: DEMO_EMAIL },
    include: {
      decks: { include: { cards: true } },
      documents: true,
      attempts: { include: { answers: true } },
      wrongItems: true,
      questions: { include: { answers: true } },
    },
  });
  if (!user) {
    throw new Error(`dev.db 里找不到 ${DEMO_EMAIL}，先在 App 里注册演示账号再导出`);
  }

  const snapshot: Snapshot = {
    capturedAt: new Date().toISOString(),
    user: { id: user.id, email: user.email, nickname: user.nickname, password: DEMO_PASSWORD },
    decks: user.decks.map(({ cards: _cards, ...deck }) => deck),
    cards: user.decks.flatMap((deck) => deck.cards),
    documents: user.documents,
    attempts: user.attempts.map(({ answers: _answers, ...attempt }) => attempt),
    answers: user.attempts.flatMap((attempt) => attempt.answers),
    wrongItems: user.wrongItems,
    questions: user.questions.map(({ answers: _answers, ...question }) => question),
    questionAnswers: user.questions.flatMap((question) => question.answers),
  };

  fs.writeFileSync(DATA_FILE, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(
    `快照已写入 scripts/demo-data.json：${snapshot.decks.length} 卡组 / ${snapshot.cards.length} 题 / ` +
      `${snapshot.documents.length} 提纲 / ${snapshot.attempts.length} 次练习 / ` +
      `${snapshot.wrongItems.length} 错题 / ${snapshot.questions.length} 帖子`,
  );
}

async function seed(): Promise<void> {
  if (!fs.existsSync(DATA_FILE)) {
    throw new Error(`找不到 ${DATA_FILE}，先跑 npx tsx scripts/seed-demo.ts --capture 导出快照`);
  }
  const snapshot = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Snapshot;

  // 删账号即级联清掉全部关联数据，避免旧演示残留和新快照打架
  // StudyPlan 只存 userId、没有指向 User 的外键，不会随删账号级联，先单独清掉旧计划
  const old = await prisma.user.findUnique({ where: { email: DEMO_EMAIL }, select: { id: true } });
  if (old) await prisma.studyPlan.deleteMany({ where: { userId: old.id } });
  const deleted = await prisma.user.deleteMany({ where: { email: DEMO_EMAIL } });
  if (deleted.count > 0) console.log('已清掉旧演示数据');

  const date6 = ['createdAt', 'updatedAt'];
  const cardDates = [...date6, 'dueAt', 'lastReviewedAt'];
  const attemptDates = [...date6, 'startedAt', 'finishedAt'];

  await prisma.user.create({
    data: {
      id: snapshot.user.id,
      email: snapshot.user.email,
      nickname: snapshot.user.nickname,
      passwordHash: await bcrypt.hash(snapshot.user.password, 10),
    },
  });

  for (const deck of snapshot.decks) {
    await prisma.deck.create({ data: reviveDates(deck, date6) as never });
  }
  for (const card of snapshot.cards) {
    await prisma.card.create({ data: reviveDates(card, cardDates) as never });
  }
  for (const document of snapshot.documents) {
    await prisma.document.create({ data: reviveDates(document, date6) as never });
  }
  for (const attempt of snapshot.attempts) {
    await prisma.attempt.create({ data: reviveDates(attempt, attemptDates) as never });
  }
  for (const answer of snapshot.answers) {
    await prisma.answer.create({ data: reviveDates(answer, date6) as never });
  }
  for (const wrongItem of snapshot.wrongItems) {
    await prisma.wrongItem.create({ data: reviveDates(wrongItem, [...date6, 'lastWrongAt']) as never });
  }
  for (const question of snapshot.questions) {
    await prisma.question.create({ data: reviveDates(question, date6) as never });
  }
  for (const reply of snapshot.questionAnswers) {
    await prisma.questionAnswer.create({ data: reviveDates(reply, date6) as never });
  }

  console.log(
    `演示数据已恢复：${snapshot.decks.length} 卡组 / ${snapshot.cards.length} 题 / ` +
      `${snapshot.documents.length} 提纲 / ${snapshot.attempts.length} 次练习 / ` +
      `${snapshot.wrongItems.length} 错题 / ${snapshot.questions.length} 帖子`,
  );
}

async function main(): Promise<void> {
  if (process.argv.includes('--capture')) {
    await capture();
  } else {
    await seed();
  }
}

main()
  .catch((error) => {
    console.error('[seed-demo]', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
