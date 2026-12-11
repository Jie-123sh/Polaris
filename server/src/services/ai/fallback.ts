import type { CardType, DraftCard, GenerateInput } from './types';

// 没有 AI key 时的兜底：切句 → 挑关键词 → 挖空或造选择题
// 质量明显低于大模型，但保证「全流程能跑通」，演示和自动测试都靠它

export function fallbackGenerate(input: GenerateInput): DraftCard[] {
  const sentences = splitSentences(input.sourceText);
  if (sentences.length === 0) return [];

  const wordPool = buildWordPool(sentences);
  const types: CardType[] = input.types.length > 0 ? input.types : ['mc', 'blank'];
  const cards: DraftCard[] = [];

  const usable = sentences.slice(0, input.count);
  for (let i = 0; i < usable.length; i += 1) {
    const sentence = usable[i];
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

// 英文句号只在后面跟空格或直接到行尾时才算断句，否则会把 React.memo 这类标识符切断
function splitSentences(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[。！？；;])\s*|(?<=[.!?])\s+/))
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 12 && s.length <= 300);
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'these', 'those', 'from', 'into',
  'are', 'was', 'were', 'has', 'have', 'had', 'not', 'but', 'you', 'can', 'will',
  'when', 'what', 'which', 'they', 'their', 'there', 'then', 'than', 'also',
]);

function pickKeyword(sentence: string): string | null {
  const english = collectMatches(sentence, /[A-Za-z][A-Za-z0-9'-]{3,}/g).filter(
    (w) => !STOPWORDS.has(w.toLowerCase()),
  );
  // 句首词挖空会让题干以 ____ 开头，优先取句中靠后的词
  const notFirst = english.filter((w) => sentence.indexOf(w) > 0);
  const pool = notFirst.length > 0 ? notFirst : english;
  if (pool.length > 0) return [...pool].sort((a, b) => b.length - a.length)[0] ?? null;

  const chinese = collectMatches(sentence, /[\u4e00-\u9fa5]{2,4}/g).filter(
    // 挖掉「的目录是」这类虚词组合，答案要是能叫出名字的词
    (w) => sentence.indexOf(w) > 0 && !/的|是|可以|表示|因为|如果|他们|我们/.test(w),
  );
  if (chinese.length > 0) return [...chinese].sort((a, b) => b.length - a.length)[0] ?? null;
  return null;
}

function collectMatches(sentence: string, pattern: RegExp): string[] {
  return Array.from(sentence.matchAll(pattern), (m) => m[0]);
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
