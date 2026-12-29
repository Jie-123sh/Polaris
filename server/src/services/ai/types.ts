import { z } from 'zod';

export type CardType = 'mc' | 'blank';

export const CARD_TYPES: CardType[] = ['mc', 'blank'];

/** 单张题的形状，AI 返回和降级生成器都必须满足 */
export const draftCardSchema = z.object({
  type: z.enum(['mc', 'blank']),
  prompt: z.string().min(4, '题干过短'),
  options: z.array(z.string().min(1)).default([]),
  answer: z.string().min(1, '答案不能为空'),
  explanation: z.string().default(''),
});

export type DraftCard = z.infer<typeof draftCardSchema>;

export const aiResponseSchema = z.object({
  cards: z.array(draftCardSchema).min(1),
});

export interface GenerateInput {
  sourceText: string;
  count: number;
  types: CardType[];
  locale?: 'zh' | 'en';
}

export interface GenerateResult {
  cards: DraftCard[];
  provider: 'ai' | 'fallback';
  durationMs: number;
}

/** 选择题至少要 2 个选项才算能答，其余直接丢弃 */
export function sanitizeCard(card: DraftCard): DraftCard | null {
  const answer = card.answer.trim();
  if (!answer) return null;
  if (card.type === 'mc') {
    const options = [answer, ...card.options.map((o) => o.trim()).filter(Boolean)];
    const unique = Array.from(new Set(options));
    if (unique.length < 2) return null;
    return { ...card, answer, options: unique };
  }
  return { ...card, answer, options: [] };
}
