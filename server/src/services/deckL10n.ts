import { prisma } from '../db';
import { env } from '../env';
import { ApiError } from '../middleware/error';

type Target = 'zh' | 'en';

interface DeckCardRow {
  id: string;
  type: string;
  prompt: string;
  options: string | null;
  answer: string;
  explanation: string | null;
  altPrompt: string | null;
  altOptions: string | null;
  altAnswer: string | null;
  altExplanation: string | null;
}

function parseOptions(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

async function callTranslateModel(system: string, user: string, maxTokens = 4000): Promise<string> {
  if (!env.ai.enabled) throw new Error('AI disabled');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 75_000);
  try {
    const resp = await fetch(`${env.ai.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.ai.apiKey}` },
      body: JSON.stringify({
        model: env.ai.model,
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: controller.signal,
    });
    if (!resp.ok) throw new Error(`AI ${resp.status}`);
    const payload = (await resp.json()) as { choices?: { message?: { content?: string } }[] };
    const content = payload.choices?.[0]?.message?.content ?? '';
    const start = content.indexOf('{');
    const end = content.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('empty AI response');
    return content.slice(start, end + 1);
  } finally {
    clearTimeout(timer);
  }
}

function freshDeck(deckId: string, userId: string) {
  return prisma.deck.findFirst({
    where: { id: deckId, userId },
    include: { cards: { orderBy: { createdAt: 'asc' } } },
  });
}

/**
 * 卡组原地语言转换：标题、题干、选项、答案、解析整组翻译，并把原语言版本缓存到 alt* 字段；
 * 再次转回时直接交换缓存，不再调用 AI，也不新建重复卡组。
 */
export async function translateDeckInPlace(deckId: string, userId: string, target: Target) {
  const deck = await freshDeck(deckId, userId);
  if (!deck) return null;
  if (deck.language === target) return { deck, changed: false };

  const cards = deck.cards as unknown as DeckCardRow[];
  const canSwapBack =
    deck.altLanguage === target &&
    deck.altTitle !== null &&
    cards.every((c) => c.altPrompt !== null && c.altAnswer !== null);

  if (canSwapBack) {
    await prisma.$transaction([
      prisma.deck.update({
        where: { id: deck.id },
        data: {
          title: deck.altTitle ?? deck.title,
          language: target,
          altLanguage: deck.language,
          altTitle: deck.title,
        },
      }),
      ...cards.map((c) =>
        prisma.card.update({
          where: { id: c.id },
          data: {
            prompt: c.altPrompt ?? c.prompt,
            options: c.altOptions,
            answer: c.altAnswer ?? c.answer,
            explanation: c.altExplanation,
            altPrompt: c.prompt,
            altOptions: c.options,
            altAnswer: c.answer,
            altExplanation: c.explanation,
          },
        }),
      ),
    ]);
    const swapped = await freshDeck(deckId, userId);
    return swapped ? { deck: swapped, changed: true } : null;
  }

  let raw: string;
  try {
    const targetName = target === 'en' ? 'natural, concise English' : '自然简洁的简体中文';
    const system = [
      `You are translating a study quiz deck (title + questions) into ${targetName}.`,
      'Translate every human-readable value: title, prompt, options, answer, explanation.',
      'Keep code identifiers, technical terms in common use, formulas and numbers unchanged; write all sentences in the target language.',
      'For multiple-choice cards, translated options must stay in the same order, and answer must EXACTLY equal one of the translated options (the correct one).',
      'Keep the same number of cards and option counts; preserve the JSON structure and card IDs.',
      'Return ONLY JSON: {"title":"...","cards":[{"id":"...","prompt":"...","options":["..."],"answer":"...","explanation":"..."}]}',
    ].join('\n');
    const user = JSON.stringify({
      title: deck.title,
      cards: cards.map((c) => ({
        id: c.id,
        type: c.type,
        prompt: c.prompt,
        options: parseOptions(c.options),
        answer: c.answer,
        explanation: c.explanation ?? '',
      })),
    });
    raw = await callTranslateModel(system, user, 4000);
  } catch (err) {
    console.warn('[deckL10n] 翻译失败:', err instanceof Error ? err.message : err);
    throw new ApiError(503, 'TRANSLATE_FAILED', '翻译服务暂时不可用，请稍后再试');
  }

  const parsed = JSON.parse(raw) as { title?: unknown; cards?: unknown };
  const transList = Array.isArray(parsed.cards) ? (parsed.cards as Record<string, unknown>[]) : [];
  if (transList.length === 0) {
    throw new ApiError(503, 'TRANSLATE_FAILED', '翻译服务暂时不可用，请稍后再试');
  }
  const byId = new Map<string, Record<string, unknown>>();
  for (const item of transList) if (typeof item.id === 'string') byId.set(item.id, item);

  const updates = cards.map((card, index) => {
    const tr = byId.get(card.id) ?? transList[index] ?? {};
    const prompt = typeof tr.prompt === 'string' && tr.prompt.trim() ? tr.prompt.trim() : card.prompt;
    const explanation =
      typeof tr.explanation === 'string' && tr.explanation.trim()
        ? tr.explanation.trim()
        : card.explanation;
    let options: string | null = null;
    let answer = typeof tr.answer === 'string' && tr.answer.trim() ? tr.answer.trim() : card.answer;
    if (card.type === 'mc') {
      const origOptions = parseOptions(card.options);
      const translatedOptions = Array.isArray(tr.options)
        ? (tr.options as unknown[]).filter((o): o is string => typeof o === 'string' && o.trim().length > 0).map((o) => o.trim())
        : [];
      if (translatedOptions.length === origOptions.length && translatedOptions.length >= 2) {
        options = JSON.stringify(translatedOptions);
        const correctIdx = origOptions.indexOf(card.answer);
        if (correctIdx >= 0) answer = translatedOptions[correctIdx]!;
        else if (!translatedOptions.includes(answer)) answer = translatedOptions[0]!;
      } else {
        // AI 没按数量返回选项时，保持原选项避免破坏答题判分
        options = card.options;
        answer = card.answer;
      }
    }
    return {
      where: { id: card.id },
      data: {
        prompt,
        options,
        answer,
        explanation,
        altPrompt: card.prompt,
        altOptions: card.options,
        altAnswer: card.answer,
        altExplanation: card.explanation,
      },
    };
  });

  const newTitle =
    typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 120) : deck.title;
  await prisma.$transaction([
    prisma.deck.update({
      where: { id: deck.id },
      data: {
        title: newTitle,
        language: target,
        altLanguage: deck.language,
        altTitle: deck.title,
      },
    }),
    ...updates.map((u) => prisma.card.update(u)),
  ]);
  const updated = await freshDeck(deckId, userId);
  return updated ? { deck: updated, changed: true } : null;
}