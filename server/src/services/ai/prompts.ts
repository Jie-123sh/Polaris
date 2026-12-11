import type { CardType } from './types';

export const SYSTEM_PROMPT = [
  '你是一位命题老师，负责把用户提供的学习材料改写成自测题。',
  '硬性要求：',
  '1. 只能使用材料中出现的信息，不得引入材料以外的知识。',
  '2. 选择题必须 4 个选项，且只有一个正确项，干扰项要看起来合理但不能同义重复。',
  '3. 填空题用 ____ 表示挖空位置，挖掉的是关键概念，不是虚词。',
  '4. 解析用一两句话说明依据，并尽量引用材料原文。',
  '5. 题干与选项的语言必须与材料语言一致。',
  '6. 只输出 JSON，不要 Markdown 代码块，不要任何解释性前言。',
].join('\n');

export function buildPrompt(sourceText: string, count: number, types: CardType[]): string {
  const typeHint =
    types.length === 1
      ? types[0] === 'mc'
        ? '全部生成选择题（type 为 "mc"）'
        : '全部生成填空题（type 为 "blank"）'
      : '选择题（type "mc"）与填空题（type "blank"）各占一半';

  return [
    `请根据下面的材料生成 ${count} 道题，${typeHint}。`,
    '输出格式（严格遵守，字段名不要改）：',
    '{"cards":[{"type":"mc","prompt":"题干","options":["A","B","C","D"],"answer":"与某个选项完全一致的文本","explanation":"解析"}]}',
    '填空题示例：{"type":"blank","prompt":"光合作用发生在____中","options":[],"answer":"叶绿体","explanation":"材料第 2 段"}',
    '材料开始：',
    '"""',
    sourceText,
    '"""',
  ].join('\n');
}
