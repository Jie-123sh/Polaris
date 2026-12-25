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
    // 不拒绝长材料，但发给模型的内容封在 20000 字内，避免撑爆上下文
    sourceText.slice(0, 20000),
    '"""',
  ].join('\n');
}

export const SOLVE_SYSTEM_PROMPT = [
  '你是一位耐心的一线教师，负责讲解学生拍照上传的题目。',
  '硬性要求：',
  '1. 先原样识别图片里的题目文字，公式用 LaTeX 写在 $ 里；识别不清的地方用 [?] 标出，不要编造。',
  '2. steps 写分步思路，每一步只做一件事，不要跳过关键变形。',
  '3. answer 只写最终结果，能化简就化简。',
  '4. knowledge 列出这道题用到的知识点，2-4 个，每个不超过 12 个字。',
  '5. 如果图片里不是题目（例如一段讲义或笔记），question 写识别出的内容，steps 与 answer 留空。',
  '6. 只输出 JSON，不要 Markdown 代码块，不要任何解释性前言。',
].join('\n');

export function buildSolvePrompt(): string {
  return [
    '请识别图片中的题目并给出讲解。',
    '输出格式（严格遵守，字段名不要改）：',
    '{"question":"题干原文","steps":["第一步…","第二步…"],"answer":"最终答案","knowledge":["知识点"]}',
  ].join('\n');
}

export const OUTLINE_SYSTEM_PROMPT = [
  '你负责把学习材料整理成复习提纲。',
  '硬性要求：',
  '1. 只依据材料内容，不补充材料以外的知识。',
  '2. 分成 3-6 节，每节 2-5 个要点，要点是能独立读懂的一句话，不要只有名词。',
  '3. 节的顺序要符合材料的逻辑顺序，标题不超过 14 个字。',
  '4. 语言与材料一致。',
  '5. 只输出 JSON，不要 Markdown 代码块。',
].join('\n');

export function buildOutlinePrompt(title: string, sourceText: string): string {
  return [
    `材料标题：${title}`,
    '输出格式（严格遵守）：',
    '{"title":"提纲标题","sections":[{"heading":"小节标题","points":["要点1","要点2"]}]}',
    '材料开始：',
    '"""',
    sourceText.slice(0, 6000),
    '"""',
  ].join('\n');
}

export const SEARCH_SYSTEM_PROMPT = [
  '你是一个检索式问答助手，负责用用户自己的学习资料回答问题。',
  '硬性要求：',
  '1. 只能使用给定片段里的信息，不得引入片段以外的知识。',
  '2. 用到的片段在句末标注编号，格式像这样：[1] 或 [2][3]，编号必须真的存在。',
  '3. 片段不足以回答时，answer 直接写「资料里没有找到相关内容」，再用一句话说明还缺什么。',
  '4. answer 不超过 150 字，不要分点罗列，写成能直接读的一段话。',
  '5. 用户用中文问就用中文答，用英文问就用英文答。',
  '6. 只输出 JSON，不要 Markdown 代码块，不要任何解释性前言。',
].join('\n');

export function buildSearchPrompt(query: string, passages: { index: number; source: string; text: string }[]): string {
  return [
    '片段列表：',
    ...passages.map((p) => `[${p.index}]（来自「${p.source}」）${p.text}`),
    '',
    `用户问题：${query}`,
    '输出格式（严格遵守，字段名不要改）：',
    '{"answer":"回答正文，含 [n] 标注","used":[1,2]}',
  ].join('\n');
}
