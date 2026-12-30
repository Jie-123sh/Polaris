// 提纲朗读：把图解提纲 / Markdown 转成适合 TTS 朗读的纯文本，再按语义切成小段
// 按“段”朗读的好处：暂停后可以从当前段继续，倍速切换只需重播当前段，长提纲不会一次卡住

import { stripInline } from './outlineDoc';

/** 去掉 Markdown 语法与图解提纲标签，保留可以读出来的文字 */
export function markdownToSpeechText(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const out: string[] = [];
  let inFence = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (/^```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (/^:::/.test(line)) continue;

    if (/^#{1,6}\s+/.test(line)) {
      out.push(stripInline(line.replace(/^#{1,6}\s+/, '')));
      continue;
    }
    if (/^[-*+]\s+/.test(line)) {
      out.push(stripInline(line.replace(/^[-*+]\s+/, '')));
      continue;
    }
    if (/^\d+[.)]\s+/.test(line)) {
      out.push(stripInline(line.replace(/^\d+[.)]\s+/, '')));
      continue;
    }
    if (line.startsWith('|')) {
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      if (cells.length === 0) continue;
      if (cells.every((c) => /^:?-{3,}:?$/.test(c.replace(/\s/g, '')))) continue;
      out.push(stripInline(cells.join('，')));
      continue;
    }
    out.push(stripInline(line));
  }

  return out
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function hardSplit(text: string, maxLen: number): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > maxLen) {
    const slice = rest.slice(0, maxLen);
    let cut = Math.max(
      slice.lastIndexOf('，'),
      slice.lastIndexOf('、'),
      slice.lastIndexOf(','),
      slice.lastIndexOf(' '),
      slice.lastIndexOf('：'),
      slice.lastIndexOf(':')
    );
    if (cut < Math.floor(maxLen * 0.5)) cut = maxLen - 1;
    parts.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/** 按段落与句末标点切分，合并成不超过 maxLen 的朗读段 */
export function splitForSpeech(text: string, maxLen = 220): string[] {
  const clean = text.replace(/[ \t]+/g, ' ').trim();
  if (!clean) return [];

  const sentences: string[] = [];
  for (const para of clean.split(/\n+/)) {
    const p = para.trim();
    if (!p) continue;
    const matched = p.match(/[^。！？!?；;.!?]+[。！？!?；;.!?]*/g);
    if (matched) sentences.push(...matched.map((s) => s.trim()).filter(Boolean));
    else sentences.push(p);
  }

  const chunks: string[] = [];
  let buf = '';
  const flush = () => {
    if (buf.trim()) chunks.push(buf.trim());
    buf = '';
  };

  for (const sentence of sentences) {
    const pieces = sentence.length > maxLen ? hardSplit(sentence, maxLen) : [sentence];
    for (const piece of pieces) {
      if (piece.length > maxLen) {
        flush();
        chunks.push(...hardSplit(piece, maxLen));
        continue;
      }
      if (buf && buf.length + piece.length + 1 > maxLen) flush();
      buf = buf ? `${buf} ${piece}` : piece;
    }
  }
  flush();
  return chunks;
}