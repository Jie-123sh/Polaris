import type { CardType, DraftCard, GenerateInput } from './types';

// 没有 AI key 时的兜底：切句 → 挑关键词 → 挖空或造选择题
// 质量明显低于大模型，但保证「全流程能跑通」，演示和自动测试都靠它

export function fallbackGenerate(input: GenerateInput): DraftCard[] {
  const sentences = splitSentences(input.sourceText);
  if (sentences.length === 0) return [];

  const wordPool = buildWordPool(sentences);
  const types: CardType[] = input.types.length > 0 ? input.types : ['mc', 'blank'];
  const cards: DraftCard[] = [];

  for (let i = 0; i < input.count; i += 1) {
    const sentence = sentences[i % sentences.length];
    const keyword = pickKeyword(sentence) ?? wordPool[i % Math.max(wordPool.length, 1)];
    if (!sentence || !keyword) continue;

    const type = types[i % types.length];
    const masked = sentence.replace(keyword, '____');

    if (type === 'blank') {
      cards.push({
        type: 'blank',
        prompt: masked,
        options: [],
        answer: keyword,
        explanation: `原文：${trimTo(sentence, 120)}`,
      });
      continue;
    }

    const distractors = wordPool.filter((w) => w !== keyword).slice(0, 3);
    if (distractors.length < 2) {
      // 干扰项不够就退化成填空题，避免出现只有两个选项的题
      cards.push({
        type: 'blank',
        prompt: masked,
        options: [],
        answer: keyword,
        explanation: `原文：${trimTo(sentence, 120)}`,
      });
      continue;
    }
    cards.push({
      type: 'mc',
      prompt: masked,
      options: shuffle([keyword, ...distractors]),
      answer: keyword,
      explanation: `原文：${trimTo(sentence, 120)}`,
    });
  }

  return cards.filter((card) => Boolean(card.answer));
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?。！？；;])\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12 && s.length <= 300);
}

function pickKeyword(sentence: string): string | null {
  const english = sentence.match(/[A-Za-z][A-Za-z'-]{3,}/g);
  if (english && english.length > 0) {
    return [...english].sort((a, b) => b.length - a.length)[0] ?? null;
  }
  const chinese = sentence.match(/[\u4e00-\u9fa5]{2,4}/g);
  if (chinese && chinese.length > 0) {
    return [...chinese].sort((a, b) => b.length - a.length)[0] ?? null;
  }
  return null;
}

function buildWordPool(sentences: string[]): string[] {
  const words = new Set<string>();
  for (const sentence of sentences) {
    const english = sentence.match(/[A-Za-z][A-Za-z'-]{3,}/g) ?? [];
    english.forEach((w) => words.add(w));
    const chinese = sentence.match(/[\u4e00-\u9fa5]{2,4}/g) ?? [];
    chinese.forEach((w) => words.add(w));
  }
  return Array.from(words);
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

function trimTo(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}
