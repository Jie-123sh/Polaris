import { api } from './api';

interface ShareableCard {
  prompt: string;
  type: string;
  options?: string[];
  answer?: string;
  explanation?: string;
}

/** 参考答案分隔标记：详情页默认折叠其后内容防剧透，列表预览截断到它之前 */
export const SPOILER_MARKER = '\n---参考答案---\n';

export function splitSpoilerBody(body: string): { main: string; spoiler: string | null } {
  const idx = body.indexOf(SPOILER_MARKER);
  if (idx === -1) return { main: body, spoiler: null };
  return {
    main: body.slice(0, idx).trimEnd(),
    spoiler: body.slice(idx + SPOILER_MARKER.length).trim(),
  };
}

export function buildCardShareDraft(card: ShareableCard, source?: string): { title: string; body: string } {
  const clean = card.prompt.replace(/\s+/g, ' ').trim();
  const prefix = '【题目讨论】';
  const room = 80 - prefix.length - 1;
  const snippet = clean.length > room ? `${clean.slice(0, room - 1)}…` : clean || '这道复习题';
  const title = `${prefix}${snippet}`;

  const lines: string[] = [card.type === 'mc' ? '题型：选择题' : '题型：填空题'];
  if (source) lines.push(`来自：${source}`);
  lines.push('', '题目：', clean.slice(0, 1200));

  if (card.type === 'mc' && card.options && card.options.length > 0) {
    lines.push('', '选项：');
    card.options.slice(0, 8).forEach((opt, idx) => {
      lines.push(`${String.fromCharCode(65 + idx)}. ${opt}`);
    });
  }

  lines.push('', '欢迎先在评论区讨论思路～参考答案已折叠在下方，看完再对答案。');

  const spoilerLines: string[] = [];
  if (card.answer) {
    spoilerLines.push(`参考答案：${card.answer.slice(0, 500)}`);
  }
  if (card.explanation) {
    spoilerLines.push(`解析：${card.explanation.slice(0, 1200)}`);
  }
  const spoilerPart = spoilerLines.length > 0 ? spoilerLines.join('\n') : '（这道题没有附带参考答案，欢迎大家在评论区给出思路）';

  return {
    title,
    body: `${lines.join('\n')}${SPOILER_MARKER}${spoilerPart}`.slice(0, 3900),
  };
}

/** 一键把复习题分享到社区问答：题干公开、答案默认折叠 */
export async function shareCardToCommunity(card: ShareableCard, source?: string): Promise<string> {
  const draft = buildCardShareDraft(card, source);
  const res = await api.post<{ question: { id: string } }>('/community/questions', draft);
  return res.question.id;
}
