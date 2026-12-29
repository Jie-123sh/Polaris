import { z } from 'zod';
import { env } from '../env';
import { localeRule, type OutputLocale } from './ai/locale';

// 一篇提纲衍生出的五类学习材料：思维导图 / 易混对比表 / 一页速记单（含术语表）/ 音频播客文字稿 / 讲解视频分镜稿
// 统一存 Document 表，靠 kind 区分；音视频在客户端用系统语音（expo-speech）播放，零额外 TTS 费用

export const DERIVE_TYPES = ['mindmap', 'compare', 'cheatsheet', 'podcast', 'video'] as const;
export type DeriveType = (typeof DERIVE_TYPES)[number];

export const DERIVE_KIND: Record<DeriveType, string> = {
  mindmap: 'mindmap',
  compare: 'compare',
  cheatsheet: 'cheatsheet',
  podcast: 'podcast',
  video: 'video',
};

export const DERIVE_LABEL: Record<DeriveType, string> = {
  mindmap: '思维导图',
  compare: '对比表',
  cheatsheet: '速记单',
  podcast: '播客',
  video: '讲解视频',
};

const SUFFIX: Record<DeriveType, string> = {
  mindmap: '思维导图',
  compare: '易混对比表',
  cheatsheet: '速记单',
  podcast: '音频播客',
  video: '讲解概览',
};

const ANY_SUFFIX_RE = /\s*·\s*(思维导图|易混对比表|对比表|速记单|音频播客|播客|讲解概览|讲解视频)\s*$/;

/** 衍生文档统一命名：去掉旧后缀再拼新后缀，幂等不叠字 */
export function buildDeriveTitle(sourceTitle: string, type: DeriveType): string {
  const base = sourceTitle.replace(ANY_SUFFIX_RE, '').trim().slice(0, 50) || '学习材料';
  return `${base} · ${SUFFIX[type]}`;
}

function stripFence(raw: string): string {
  let text = raw.trim();
  const fence = text.match(/^```(?:markdown|md|json)?\s*\n([\s\S]*?)\n```$/i);
  if (fence?.[1]) text = fence[1].trim();
  return text;
}

function extractJson(text: string): string {
  const clean = stripFence(text);
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  return start >= 0 && end > start ? clean.slice(start, end + 1) : clean;
}

function cleanLineText(s: string): string {
  return s
    .replace(/\*\*|__|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateText(s: string, max: number): string {
  const t = cleanLineText(s);
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

// ---------------- 1. 思维导图 ----------------

/** 清洗 AI 返回的导图 Markdown：去掉寒暄和代码围栏，统一为 # 根 + ## 分支 + 最多两层缩进列表，单节点 ≤ 26 字 */
export function cleanMindmapMarkdown(raw: string, rootTitle: string): string {
  const lines = stripFence(raw).split(/\r?\n/);
  const out: string[] = [];
  let depthBase: number | null = null;
  for (const line of lines) {
    if (!line.trim() || /^\|.*\|/.test(line) || /^```/.test(line.trim())) continue;
    const head = line.match(/^(#{1,6})\s+(.+)$/);
    if (head) {
      const text = truncateText(head[2]!, 28);
      if (head[1]!.length === 1) {
        if (!out.length) out.push(`# ${text}`);
        continue;
      }
      if (!out.length) out.push(`# ${truncateText(rootTitle, 28)}`);
      out.push(`## ${text}`);
      continue;
    }
    const item = line.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(.+)$/);
    if (item) {
      if (!out.length) out.push(`# ${truncateText(rootTitle, 28)}`);
      const spaces = item[1]!.replace(/\t/g, '  ').length;
      const level = Math.floor(spaces / 2);
      if (level === 0) depthBase = 0;
      else if (depthBase === null && out.every((l) => l.startsWith('#'))) depthBase = level;
      const norm = level - (depthBase ?? 0);
      const prefix = norm <= 0 ? '- ' : norm === 1 ? '  - ' : '    - ';
      out.push(`${prefix}${truncateText(item[2]!, 26)}`);
    }
  }
  // 根节点下直接挂列表也合法；控制分支规模在 6~12 个一级子项内
  const bullets = out.filter((l) => l.startsWith('- '));
  if (bullets.length < 2) throw new Error('导图大纲分支不足');
  return out.slice(0, 90).join('\n');
}

/** 本地兜底：直接从源提纲 Markdown 的标题和列表抽取导图大纲 */
export function fallbackMindmap(rootTitle: string, sourceMarkdown: string): string {
  const base = sourceTitleClean(rootTitle);
  const out: string[] = [`# ${truncateText(base, 28)}`];
  let topCount = 0;
  let currentBranchCount = 0;
  for (const line of sourceMarkdown.split(/\r?\n/)) {
    if (topCount >= 10) break;
    const head = line.match(/^#{2,4}\s+(.+)$/);
    if (head) {
      out.push(`## ${truncateText(head[1]!, 26)}`);
      topCount += 1;
      currentBranchCount = 0;
      continue;
    }
    const item = line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.+)$/) ?? line.match(/^>\s*\[?([^\]]{2,10})\]?\s*[:：]\s*(.+)$/);
    if (item) {
      const text = item[2] ? `${item[1]}：${item[2]}` : item[1]!;
      if (currentBranchCount >= 6) continue;
      out.push(`- ${truncateText(text, 26)}`);
      currentBranchCount += 1;
    }
  }
  if (topCount === 0) {
    const sentences = sourceMarkdown
      .replace(/[#>*|`]/g, ' ')
      .split(/(?<=[。！？；])\s*/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 6)
      .slice(0, 8);
    for (const s of sentences) out.push(`- ${truncateText(s, 26)}`);
  }
  return out.join('\n');
}

function sourceTitleClean(title: string): string {
  return title.replace(ANY_SUFFIX_RE, '').trim() || '主题';
}

// ---------------- 2. 易混对比表 ----------------

const COMPARE_HEADER = '| 概念 / 对比项 | 核心定义与机制 | 关键区别与适用场景 | 一句话记忆 |';
const COMPARE_HEADER_EN = '| Concept / Item | Core Definition & Mechanism | Key Difference & When to Use | One-line Memory Hook |';
const COMPARE_SEP = '| --- | --- | --- | --- |';

/** 把任意 Markdown 表格规整为固定 4 列对比表，并保留表格后面的坑点要点 */
export function normalizeCompareMarkdown(raw: string, title = '易混对比表', locale: OutputLocale = 'zh'): string {
  const clean = stripFence(raw);
  const lines = clean.split(/\r?\n/);
  const tableRows: string[][] = [];
  const tailBullets: string[] = [];
  let inTable = false;
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('|') && t.endsWith('|')) {
      const cells = t
        .slice(1, -1)
        .split('|')
        .map((c) => cleanLineText(c).replace(/\|/g, '/'))
        .filter((_, i, arr) => !(arr.length === 1 && arr[0] === ''));
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue; // 分隔行跳过
      if (cells.length >= 2) tableRows.push(cells);
      inTable = true;
      continue;
    }
    if (/^#{2,3}\s+/.test(t) && /坑|易错|注意/.test(t)) {
      inTable = false;
      continue;
    }
    const b = t.match(/^(?:[-*+]|\d+[.)])\s+(.+)$/);
    if (b) {
      tailBullets.push(`- ${b[1]!.replace(/\*\*/g, '').trim().slice(0, 120)}`);
      inTable = false;
    } else if (inTable && !t) {
      inTable = false;
    }
  }

  // 第一行若是表头（含“概念/对比/名称”等字样且不含定义数据）则替换为标准表头
  let dataRows = tableRows;
  if (tableRows.length > 0 && /概念|对比|名称|术语|项目|concept|compar|item|term/i.test(tableRows[0]!.join('')) && tableRows.length >= 2) {
    dataRows = tableRows.slice(1);
  }
  if (dataRows.length < 2) throw new Error('对比表有效行不足');

  const body = dataRows.slice(0, 10).map((cells) => {
    const cols = Array.from({ length: 4 }, (_, i) => (cells[i] || '—').replace(/\n/g, ' ').slice(0, 90));
    return `| ${cols.map((c) => c || '—').join(' | ')} |`;
  });

  const out = locale === 'en'
    ? [`# ${sourceTitleClean(title)} · Comparison Table`, '', COMPARE_HEADER_EN, COMPARE_SEP, ...body]
    : [`# ${sourceTitleClean(title)} · 易混对比表`, '', COMPARE_HEADER, COMPARE_SEP, ...body];
  if (tailBullets.length) {
    out.push('', locale === 'en' ? '## Common Pitfalls' : '## 最容易踩的坑', ...tailBullets.slice(0, 4));
  }
  return out.join('\n');
}

export function fallbackCompare(sourceMarkdown: string, rootTitle: string): string {
  // 若源提纲自带表格，直接抽取前两列并补齐四列
  const rawLines = sourceMarkdown.split(/\r?\n/);
  const rows: string[] = [];
  for (const l of rawLines) {
    const t = l.trim();
    if (t.startsWith('|') && t.endsWith('|')) {
      const cells = t.slice(1, -1).split('|').map((c) => cleanLineText(c));
      if (cells.some((c) => /^:?-{2,}:?$/.test(c))) continue;
      if (cells.length >= 2) rows.push(`| ${cells[0]} | ${cells[1]} | ${cells[2] || '结合例题辨析'} | ${truncateText(cells[0] ?? '', 10)} |`);
    }
  }
  if (rows.length < 2) {
    const items = rawLines
      .map((l) => l.match(/^\s*(?:[-*+]|\d+[.)])\s+(.+)$/)?.[1])
      .filter((x): x is string => Boolean(x))
      .slice(0, 6);
    items.forEach((it, i) => {
      const parts = it.split(/[：:]/);
      const k = parts.length > 1 ? parts[0]! : `要点 ${i + 1}`;
      const v = parts.length > 1 ? parts.slice(1).join('：') : it;
      rows.push(`| ${truncateText(k, 16)} | ${truncateText(v, 40)} | 注意适用条件与边界 | ${truncateText(k, 10)} |`);
    });
  }
  return [
    `# ${sourceTitleClean(rootTitle)} · 易混对比表`,
    '',
    COMPARE_HEADER,
    COMPARE_SEP,
    ...rows.slice(0, 8),
    '',
    '## 最容易踩的坑',
    '- 先分清各概念的触发条件，再比较结果差异',
    '- 背定义时结合一句话记忆，避免只记名词',
  ].join('\n');
}

// ---------------- 3. 一页速记单 ----------------

export function normalizeCheatsheetMarkdown(raw: string, title: string, locale: OutputLocale = 'zh'): string {
  const clean = stripFence(raw);
  const withoutH1 = clean.replace(/^#\s+.*$/m, '').trim();
  const capped = withoutH1.length > 3600 ? `${withoutH1.slice(0, 3600)}\n` : withoutH1;
  if (capped.length < 80) throw new Error('速记单内容过短');
  return `# ${sourceTitleClean(title)} · ${locale === 'en' ? 'Cheat Sheet' : '一页速记单'}\n\n${capped}`;
}

export function fallbackCheatsheet(sourceMarkdown: string, rootTitle: string): string {
  const bullets = sourceMarkdown
    .split(/\r?\n/)
    .map((l) => l.match(/^\s*[-*+]\s+(.+)$/)?.[1])
    .filter((x): x is string => Boolean(x))
    .map((s) => cleanLineText(s).slice(0, 60));
  const heads = sourceMarkdown
    .split(/\r?\n/)
    .map((l) => l.match(/^#{2,3}\s+(.+)$/)?.[1])
    .filter((x): x is string => Boolean(x))
    .map((s) => cleanLineText(s));
  const terms = heads.slice(0, 8);
  return [
    `# ${sourceTitleClean(rootTitle)} · 一页速记单`,
    '',
    '## 核心结论速背',
    ...(bullets.slice(0, 5).map((b) => `- ${b}`).concat(bullets.length ? [] : ['- 先通读提纲再回看本页速记'])),
    '',
    '## 术语速查',
    '| 术语 | 一句话定义 |',
    '| --- | --- |',
    ...(terms.length ? terms.map((t) => `| ${t} | 见对应提纲章节，结合例题理解 |`) : ['| 核心概念 | 见提纲正文 |']),
    '',
    '## 易错提醒',
    '- 考前先背核心结论，再核对术语表里的易混名称',
  ].join('\n');
}

// ---------------- 4. 双人音频播客（文字稿） ----------------

export const podcastTurnSchema = z.object({
  speaker: z.enum(['host', 'expert']),
  text: z.string().min(2).max(500),
});

export const podcastSchema = z.object({
  turns: z.array(podcastTurnSchema).min(4),
});

export type PodcastTurn = z.infer<typeof podcastTurnSchema>;

export function podcastToMarkdown(rootTitle: string, turns: PodcastTurn[], locale: OutputLocale = 'zh'): string {
  const en = locale === 'en';
  const body = turns
    .filter((t) => t.text.trim())
    .slice(0, 30)
    .map((t) => {
      const who = t.speaker === 'host' ? (en ? 'Host' : '主持人') : (en ? 'Expert' : '讲师');
      return `**【${who}】** ${t.text.trim()}`;
    });
  return [
    `# ${sourceTitleClean(rootTitle)} · ${en ? 'Audio Podcast' : '音频播客'}`,
    '',
    en
      ? '> Two-host study podcast: the host asks guiding questions and the expert unpacks key points and common mistakes. Tap Play above to listen (system TTS with two voices), or export the transcript to Word / PDF.'
      : '> 双人学习播客：主持人提问引导，讲师拆解考点与易错点。点上方「播放」收听（系统语音双音色演绎），也可导出 Word / PDF 文字稿。',
    '',
    ...body,
  ].join('\n\n');
}

export function fallbackPodcast(sourceMarkdown: string, rootTitle: string): PodcastTurn[] {
  const points = sourceMarkdown
    .replace(/[#>*|`]/g, ' ')
    .split(/(?<=[。！？；])\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8)
    .slice(0, 6);
  const turns: PodcastTurn[] = [
    { speaker: 'host', text: `今天我们一起来快速过一遍「${sourceTitleClean(rootTitle)}」，准备好跟上节奏了吗？` },
    { speaker: 'expert', text: `没问题！这一章不用死背大段文字，抓住几个核心逻辑就能拿分。` },
  ];
  points.forEach((p, i) => {
    turns.push({ speaker: 'host', text: i === 0 ? '那第一个必须掌握的重点是什么？' : '明白，那接下来还有什么关键点？' });
    turns.push({ speaker: 'expert', text: p.slice(0, 120) });
  });
  turns.push({ speaker: 'host', text: '好，重点都梳理清楚了，别忘了去题库里做几道自测题巩固一下！' });
  return turns;
}

// ---------------- 5. 讲解视频概览（幻灯片 + 旁白稿） ----------------

export const slideItemSchema = z.object({
  heading: z.string().min(1).max(80),
  points: z.array(z.string()).default([]),
  narration: z.string().default(''),
});

export const videoSchema = z.object({
  slides: z.array(slideItemSchema).min(3),
});

export type SlideItem = z.infer<typeof slideItemSchema>;

export function videoToMarkdown(rootTitle: string, slides: SlideItem[], locale: OutputLocale = 'zh'): string {
  const en = locale === 'en';
  const blocks = slides.slice(0, 12).map((s, i) => {
    const pts = s.points
      .map((p) => p.replace(/\*\*/g, '').trim())
      .filter(Boolean)
      .slice(0, 4)
      .map((p) => `- ${p.slice(0, 60)}`);
    const narration = (s.narration.trim() || s.heading).slice(0, 240);
    return [`## ${i + 1}. ${cleanLineText(s.heading).slice(0, 40)}`, ...pts, en ? `> Narration: ${narration}` : `> 旁白：${narration}`].join('\n');
  });
  return [`# ${sourceTitleClean(rootTitle)} · ${en ? 'Video Overview' : '讲解视频概览'}`, '', ...blocks].join('\n\n');
}

export function fallbackVideo(sourceMarkdown: string, rootTitle: string): SlideItem[] {
  const sections: { heading: string; lines: string[] }[] = [];
  for (const line of sourceMarkdown.split(/\r?\n/)) {
    const h = line.match(/^#{2,3}\s+(.+)$/);
    if (h) {
      sections.push({ heading: cleanLineText(h[1]!), lines: [] });
    } else {
      const b = line.match(/^\s*[-*+]\s+(.+)$/);
      if (b && sections.length) sections[sections.length - 1]!.lines.push(cleanLineText(b[1]!));
    }
  }
  const picked = sections.slice(0, 6);
  if (!picked.length) {
    return [{ heading: sourceTitleClean(rootTitle), points: ['通读材料建立框架'], narration: `这节课我们来学习${sourceTitleClean(rootTitle)}，先看整体框架。` }];
  }
  return picked.map((s, i) => ({
    heading: s.heading.slice(0, 30),
    points: (s.lines.length ? s.lines : [s.heading]).slice(0, 3).map((p) => p.slice(0, 40)),
    narration: `第 ${i + 1} 页，我们来看${s.heading}。${(s.lines.join('；') || s.heading).slice(0, 90)}`,
  }));
}

// ---------------- AI 调用 ----------------

async function callModel(system: string, user: string, json: boolean, maxTokens: number): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 75_000);
    try {
      const response = await fetch(`${env.ai.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.ai.apiKey}` },
        body: JSON.stringify({
          model: env.ai.model,
          temperature: 0.4,
          max_tokens: maxTokens,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`AI 接口返回 ${response.status}`);
      const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
      const content = payload.choices?.[0]?.message?.content ?? '';
      if (!content.trim()) throw new Error('AI 返回内容为空');
      return content;
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('AI 请求失败');
}

function buildPrompt(type: DeriveType, sourceTitle: string, sourceMarkdown: string, locale: OutputLocale = 'zh'): { system: string; user: string; json: boolean; maxTokens: number } {
  if (locale === 'en') {
    const baseEn = `Source title: ${sourceTitle}\n\nSource outline (Markdown):\n${sourceMarkdown.slice(0, 18000)}`;
    switch (type) {
      case 'mindmap':
        return {
          system: 'You are a mind map outline expert. Output ONLY a plain Markdown outline with no greeting, code fence or table.',
          user: `${baseEn}\n\nThe source may be in Chinese, but you MUST write every node in English. Condense it into a mind map Markdown outline:\n- First line: \`# Central Topic\` (≤ 6 words)\n- Use \`## \` for 5–8 main branches (topic module names, ≤ 8 words each)\n- Under each branch use \`- \` for 3–5 key points, then indent two spaces with \`  - \` for keywords, max 3 levels\n- Each node ≤ 12 words; write keyword phrases only, never long sentences.`,
          json: false,
          maxTokens: 2500,
        };
      case 'compare':
        return {
          system: 'You are an exam comparison-table expert. Output ONLY Markdown body, no code fences. Write in English.',
          user: `${baseEn}\n\nFind the 4–8 most easily confused concept/mechanism/method pairs in this material and output (in English):\n1) A Markdown table with exactly 4 columns and this fixed header:\n| Concept / Item | Core Definition & Mechanism | Key Difference & When to Use | One-line Memory Hook |\nKeep each cell under 20 words, concise and accurate.\n2) After the table, write \`## Common Pitfalls\` with 3 \`- \` bullet reminders.`,
          json: false,
          maxTokens: 2500,
        };
      case 'cheatsheet':
        return {
          system: 'You are an exam cram-sheet editor. Output ONLY Markdown body in English, no code fences; total 500–750 words (one A4 page).',
          user: `${baseEn}\n\nCreate a one-page cheat sheet in English with exactly these 4 level-2 headings (do NOT output a level-1 # heading):\n## Key Takeaways\n(exactly 5 \`- \` bullets, each ≤ 18 words)\n## Glossary\n(a 2-column Markdown table with header \`| Term | One-line Definition |\`, 8–10 core terms/abbreviations)\n## Formulas & Rules\n(4–6 core formulas, parameters or process rules as a list or inline code; for non-formula subjects use mnemonics and answer templates)\n## Common Mistakes\n(3 \`- \` bullets of the easiest ways to lose marks)`,
          json: false,
          maxTokens: 2500,
        };
      case 'podcast':
        return {
          system: 'You are a two-host study podcast scriptwriter. Natural, friendly, like friends explaining exam points. Output JSON only, in English.',
          user: `${baseEn}\n\nAdapt this material into a ~2-minute two-host podcast dialogue in English, output JSON:\n{"turns":[{"speaker":"host","text":"..."},{"speaker":"expert","text":"..."}]}\nRequirements:\n- 14–18 turns; host asks questions, follows up and summarizes for listeners; expert explains plainly, gives short examples and points out common traps.\n- Each text is 22–45 words, conversational and naturally connected, no script-reading tone, no Markdown symbols.\n- Write every turn in English even if the source material is Chinese.`,
          json: true,
          maxTokens: 3500,
        };
      case 'video':
        return {
          system: 'You are a micro-lecture video director. Split the study material into logically clear slides. Output JSON only, in English.',
          user: `${baseEn}\n\nTurn the material into a 6–8 slide overview (auto-advancing micro-lecture) in English, output JSON:\n{"slides":[{"heading":"Slide title","points":["Point 1","Point 2","Point 3"],"narration":"Narration for this slide"}]}\nRequirements:\n- Slide 1 is an overview/intro, the last slide is a summary with common mistakes, middle slides cover core points in logical order.\n- Each slide has 2–3 points, each ≤ 12 words, suitable for displaying on a slide.\n- Each narration is 30–60 words of conversational explanation, vivid, not just reading the screen text, no Markdown symbols.\n- Write every field in English even if the source material is Chinese.`,
          json: true,
          maxTokens: 3500,
        };
    }
  }
  const base = `源材料标题：${sourceTitle}\n\n源提纲内容（Markdown）：\n${sourceMarkdown.slice(0, 18000)}`;
  switch (type) {
    case 'mindmap':
      return {
        system: '你是思维导图大纲整理专家。只输出纯 Markdown 大纲，不要任何寒暄、代码围栏或表格。',
        user: `${base}\n\n请把这份材料浓缩成思维导图专用 Markdown 大纲：\n- 第一行是 \`# 中心主题\`（10 字内）\n- 用 \`## \` 给出 5–8 个一级分支（考点模块名，15 字内）\n- 每个分支下用 \`- \` 列 3–5 个核心要点，再下一级缩进两空格 \`  - \` 放关键词，最多 3 层\n- 每个节点文字不超过 22 个字，只写关键词短语，绝不写长句段落。`,
        json: false,
        maxTokens: 2500,
      };
    case 'compare':
      return {
        system: '你是考试易混点对比专家。只输出 Markdown 正文，不要代码围栏。',
        user: `${base}\n\n请找出这份材料里最容易混淆的 4–8 组概念/机制/方法，输出：\n1) 一张 Markdown 表格，严格 4 列，表头固定为：\n| 概念 / 对比项 | 核心定义与机制 | 关键区别与适用场景 | 一句话记忆 |\n每格控制在 45 字内，精炼准确、不空泛。\n2) 表格后写 \`## 最容易踩的坑\`，下面列 3 条 \`- \` 要点的易错提醒。`,
        json: false,
        maxTokens: 2500,
      };
    case 'cheatsheet':
      return {
        system: '你是考前冲刺讲义编辑。只输出 Markdown 正文，不要代码围栏，总字数严格控制在 700–1000 字（一页 A4 纸内）。',
        user: `${base}\n\n请生成「一页速记单」，严格按这 4 个二级标题小节输出（不要输出一级 # 标题）：\n## 核心结论速背\n（恰好 5 条 \`- \` 要点，每条 ≤25 字）\n## 术语速查\n（一张 2 列 Markdown 表格，表头为 \`| 术语 | 一句话定义 |\`，列 8–10 个核心术语/缩写）\n## 公式与规则速查\n（4–6 条核心公式、参数或流程规则，用列表或行内代码；文科类无公式则写口诀与答题模板）\n## 易错提醒\n（3 条最容易丢分的提醒，用 \`- \` 列出）`,
        json: false,
        maxTokens: 2500,
      };
    case 'podcast':
      return {
        system: '你是双人学习播客编剧，风格自然亲切、像朋友聊天一样把考点讲明白。只输出 JSON。',
        user: `${base}\n\n请把这份材料改编成一段约 2 分钟的双人播客对话，输出 JSON：\n{"turns":[{"speaker":"host","text":"..."},{"speaker":"expert","text":"..."}]}\n要求：\n- 14–18 轮对话，host（主持人）负责提问、追问、帮听众总结；expert（讲师）负责通俗讲解、举简短例子、点出易错坑。\n- 每段 text 40–80 字，口语化、自然承接，不要念稿腔，不要 Markdown 符号。`,
        json: true,
        maxTokens: 3500,
      };
    case 'video':
      return {
        system: '你是微课短视频编导。把学习材料拆成逻辑清晰的讲解幻灯片，只输出 JSON。',
        user: `${base}\n\n请把材料整理成 6–8 页讲解概览（自动翻页微课），输出 JSON：\n{"slides":[{"heading":"页面标题","points":["要点1","要点2","要点3"],"narration":"本页讲解旁白"}]}\n要求：\n- 第 1 页是总览导入，最后 1 页是总结与易错点，中间页按逻辑顺序覆盖核心考点。\n- 每页 points 2–3 条，每条 ≤18 字，适合放在幻灯片上展示。\n- 每页 narration 为 60–100 字的口语化讲解词，生动不照念屏幕字，不含 Markdown 符号。`,
        json: true,
        maxTokens: 3500,
      };
  }
}

/** 生成一份衍生材料并格式化为存库 Markdown；AI 不可用时自动走本地兜底，保证始终有产出 */
export async function generateDerived(
  type: DeriveType,
  sourceTitle: string,
  sourceMarkdown: string,
  locale: OutputLocale = 'zh',
): Promise<{ markdown: string; provider: 'ai' | 'fallback' }> {
  if (env.ai.enabled) {
    try {
      const p = buildPrompt(type, sourceTitle, sourceMarkdown, locale);
      const raw = await callModel(p.system + localeRule(locale), p.user, p.json, p.maxTokens);
      switch (type) {
        case 'mindmap':
          return { markdown: cleanMindmapMarkdown(raw, sourceTitle), provider: 'ai' };
        case 'compare':
          return { markdown: normalizeCompareMarkdown(raw, sourceTitle, locale), provider: 'ai' };
        case 'cheatsheet':
          return { markdown: normalizeCheatsheetMarkdown(raw, sourceTitle, locale), provider: 'ai' };
        case 'podcast':
          return { markdown: podcastToMarkdown(sourceTitle, podcastSchema.parse(JSON.parse(extractJson(raw))).turns, locale), provider: 'ai' };
        case 'video':
          return { markdown: videoToMarkdown(sourceTitle, videoSchema.parse(JSON.parse(extractJson(raw))).slides, locale), provider: 'ai' };
      }
    } catch (err) {
      console.warn(`[derive] ${type} AI 生成失败，使用本地兜底:`, err instanceof Error ? err.message : err);
    }
  }

  switch (type) {
    case 'mindmap':
      return { markdown: fallbackMindmap(sourceTitle, sourceMarkdown), provider: 'fallback' };
    case 'compare':
      return { markdown: fallbackCompare(sourceMarkdown, sourceTitle), provider: 'fallback' };
    case 'cheatsheet':
      return { markdown: fallbackCheatsheet(sourceMarkdown, sourceTitle), provider: 'fallback' };
    case 'podcast':
      return { markdown: podcastToMarkdown(sourceTitle, fallbackPodcast(sourceMarkdown, sourceTitle)), provider: 'fallback' };
    case 'video':
      return { markdown: videoToMarkdown(sourceTitle, fallbackVideo(sourceMarkdown, sourceTitle)), provider: 'fallback' };
  }
}

/** 把一篇已存文档翻译成目标语言（标题 + 正文），保留 Markdown 结构；AI 不可用时返回 null */
export async function translateDocument(
  title: string,
  markdown: string,
  target: OutputLocale,
): Promise<{ title: string; markdown: string } | null> {
  if (!env.ai.enabled) return null;
  const langName = target === 'en' ? 'English' : 'Simplified Chinese';
  const system = [
    `You are a professional academic translator. Translate the given study document into ${langName}.`,
    'Preserve ALL Markdown structure exactly: headings levels, tables (same column count), lists, bold/italic, blockquotes, horizontal rules, inline tags/emoji prefixes, speaker markers and slide separators.',
    'Translate the title and every human-readable text; keep code, formulas, URLs and inline symbols unchanged. Do not add or remove content.',
    'Return ONLY a JSON object: {"title":"translated title","content":"translated markdown"}',
  ].join('\n');
  try {
    const raw = await callModel(system, JSON.stringify({ title, content: markdown.slice(0, 20000) }), true, 8000);
    const parsed = JSON.parse(extractJson(raw)) as { title?: unknown; content?: unknown };
    const newTitle = typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 120) : title;
    const newContent = typeof parsed.content === 'string' ? parsed.content.trim() : '';
    if (!newContent) return null;
    return { title: newTitle, markdown: newContent };
  } catch (err) {
    console.warn('[translate] AI 翻译失败:', err instanceof Error ? err.message : err);
    return null;
  }
}
