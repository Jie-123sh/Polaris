import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { parseLocale } from '../services/ai/locale';
import { localizeAnswersInPlace, localizeQuestionsInPlace } from '../services/communityL10n';

export const communityRouter = Router();
communityRouter.use(requireAuth);

const listQuerySchema = z.object({
  filter: z.enum(['all', 'unsolved', 'mine']).default('all'),
  q: z.string().trim().max(80).optional(),
});

const createSchema = z.object({
  title: z.string().trim().min(4, '标题至少 4 个字').max(80, '标题最多 80 个字'),
  body: z.string().trim().min(1, '正文不能为空').max(4000, '正文最多 4000 个字'),
});

const replySchema = z.object({
  body: z.string().trim().min(1, '回答不能为空').max(4000, '回答最多 4000 个字'),
});

const acceptSchema = z.object({
  answerId: z.string().min(1),
});

const authorSelect = { select: { id: true, nickname: true } } as const;

// GET /api/community/questions —— 问题列表
communityRouter.get(
  '/questions',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const { filter, q } = listQuerySchema.parse(req.query);

    const questions = await prisma.question.findMany({
      where: {
        userId: filter === 'mine' ? userId : undefined,
        resolved: filter === 'unsolved' ? false : undefined,
        ...(q
          ? { OR: [{ title: { contains: q } }, { body: { contains: q } }] }
          : {}),
      },
      orderBy: [{ resolved: 'asc' }, { createdAt: 'desc' }],
      take: 50,
      include: {
        user: authorSelect,
        _count: { select: { answers: true } },
      },
    });

    const locale = parseLocale(req.query.locale);
    const questionMap = await localizeQuestionsInPlace(questions, locale);

    res.json({
      total: questions.length,
      questions: questions.map((item) => {
        const localized = questionMap.get(item.id);
        return {
          id: item.id,
          title: localized?.title ?? item.title,
          body: localized?.body ?? item.body,
          resolved: item.resolved,
          createdAt: item.createdAt,
          author: item.user,
          answerCount: item._count.answers,
          mine: item.userId === userId,
        };
      }),
    });
  }),
);

// POST /api/community/questions —— 提问
communityRouter.post(
  '/questions',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const input = createSchema.parse(req.body);

    const question = await prisma.question.create({
      data: { userId, title: input.title, body: input.body, language: parseLocale(req.body?.locale) },
      include: { user: authorSelect, _count: { select: { answers: true } } },
    });

    res.status(201).json({
      question: {
        id: question.id,
        title: question.title,
        body: question.body,
        resolved: question.resolved,
        createdAt: question.createdAt,
        author: question.user,
        answerCount: question._count.answers,
        mine: true,
      },
    });
  }),
);

// GET /api/community/questions/:id —— 问题详情与回答
communityRouter.get(
  '/questions/:id',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const question = await prisma.question.findUnique({
      where: { id: req.params.id },
      include: {
        user: authorSelect,
        answers: {
          orderBy: [{ accepted: 'desc' }, { createdAt: 'asc' }],
          include: { user: authorSelect },
        },
      },
    });
    if (!question) throw new ApiError(404, 'QUESTION_NOT_FOUND', '问题不存在');

    const locale = parseLocale(req.query.locale);
    const qMap = await localizeQuestionsInPlace([question], locale);
    const aMap = await localizeAnswersInPlace(question.answers, locale);
    const localizedQ = qMap.get(question.id);

    res.json({
      id: question.id,
      title: localizedQ?.title ?? question.title,
      body: localizedQ?.body ?? question.body,
      resolved: question.resolved,
      createdAt: question.createdAt,
      author: question.user,
      mine: question.userId === userId,
      answers: question.answers.map((a) => ({
        id: a.id,
        body: aMap.get(a.id) ?? a.body,
        accepted: a.accepted,
        createdAt: a.createdAt,
        author: a.user,
        mine: a.userId === userId,
      })),
    });
  }),
);

// POST /api/community/questions/:id/answers —— 回答
communityRouter.post(
  '/questions/:id/answers',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const { body } = replySchema.parse(req.body);

    const question = await prisma.question.findUnique({
      where: { id: req.params.id },
      select: { id: true },
    });
    if (!question) throw new ApiError(404, 'QUESTION_NOT_FOUND', '问题不存在');

    const answer = await prisma.questionAnswer.create({
      data: { questionId: question.id, userId, body, language: parseLocale(req.body?.locale) },
      include: { user: authorSelect },
    });

    res.status(201).json({
      answer: {
        id: answer.id,
        body: answer.body,
        accepted: answer.accepted,
        createdAt: answer.createdAt,
        author: answer.user,
        mine: true,
      },
    });
  }),
);

// POST /api/community/questions/:id/accept —— 提问者采纳某条回答
communityRouter.post(
  '/questions/:id/accept',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const { answerId } = acceptSchema.parse(req.body);

    const question = await prisma.question.findUnique({
      where: { id: req.params.id },
      select: { id: true, userId: true },
    });
    if (!question) throw new ApiError(404, 'QUESTION_NOT_FOUND', '问题不存在');
    if (question.userId !== userId) {
      throw new ApiError(403, 'NOT_QUESTION_OWNER', '只有提问者可以采纳回答');
    }

    const target = await prisma.questionAnswer.findFirst({
      where: { id: answerId, questionId: question.id },
      select: { id: true },
    });
    if (!target) throw new ApiError(404, 'ANSWER_NOT_FOUND', '回答不存在');

    // 同一问题只能有一条被采纳：先全部置否，再置目标为真
    await prisma.$transaction([
      prisma.questionAnswer.updateMany({
        where: { questionId: question.id },
        data: { accepted: false },
      }),
      prisma.questionAnswer.update({ where: { id: target.id }, data: { accepted: true } }),
      prisma.question.update({ where: { id: question.id }, data: { resolved: true } }),
    ]);

    res.status(204).send();
  }),
);

// DELETE /api/community/questions/:id —— 删除自己的问题
communityRouter.delete(
  '/questions/:id',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const result = await prisma.question.deleteMany({
      where: { id: req.params.id, userId },
    });
    if (result.count === 0) {
      throw new ApiError(404, 'QUESTION_NOT_FOUND', '问题不存在或不是你发的');
    }
    res.status(204).send();
  }),
);
