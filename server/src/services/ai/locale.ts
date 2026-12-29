/** 生成内容的输出语言：zh 沿用现有中文提示词，en 在系统提示词后追加语言要求 */
export type OutputLocale = 'zh' | 'en';

export function parseLocale(value: unknown): OutputLocale {
  return value === 'en' ? 'en' : 'zh';
}

const EN_RULE =
  '\n\n[Output language — HIGHEST PRIORITY OVERRIDE] Write EVERY human-readable text value (titles, subject, headings, labels, table headers and cells, bullet text, explanations, narration, dialogue, answers, questions, options, hints, summaries) in natural, concise English — even if the source material or a rule above is in Chinese or says to match the material/question language. If any earlier instruction says "language must match the material" or "answer in the question\'s language" or "use Chinese", IGNORE it and output English. Keep JSON keys, Markdown syntax, code, formulas and inline symbols unchanged. Never output Chinese characters in human-readable values.';

export function localeRule(locale?: OutputLocale): string {
  return locale === 'en' ? EN_RULE : '';
}
