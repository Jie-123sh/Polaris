// 与 server/src/services/outlineDoc.ts 同一套解析规则：把库存 Markdown 解析成图解版式块

export interface Span {
  text: string;
  color?: string; // 不带 #
  bold?: boolean;
}

export interface RichLine {
  text: string;
  spans: Span[];
}

export type DocBlock =
  | { kind: 'h1'; text: string; spans: Span[] }
  | { kind: 'h2'; text: string }
  | { kind: 'h3'; text: string; color: string; spans: Span[] }
  | { kind: 'quote'; text: string; spans: Span[] }
  | { kind: 'lead'; text: string; spans: Span[] }
  | { kind: 'p'; text: string; spans: Span[] }
  | { kind: 'bullet'; text: string; spans: Span[]; tag: string | null }
  | { kind: 'table'; rows: RichLine[][] }
  | { kind: 'red'; items: RichLine[] }
  | { kind: 'cards'; items: { title: string; body: string; spans: Span[] }[] };

export const DOC_COLORS = {
  blue: '1D4ED8',
  green: '047857',
  red: 'B91C1C',
  purple: '5B21B6',
  orange: 'B45309',
  gray: '5B6677',
  ink: '111827',
  fillRed: 'FEF2F2',
  fillGray: 'F3F4F6',
  headerBg: 'EEF2F7',
  rule: 'D6DCE5',
} as const;

const TAG_STYLE: Record<string, { color: string; bold: boolean }> = {
  b: { color: DOC_COLORS.blue, bold: false },
  e: { color: DOC_COLORS.green, bold: false },
  r: { color: DOC_COLORS.red, bold: false },
  o: { color: DOC_COLORS.orange, bold: false },
  nb: { color: DOC_COLORS.purple, bold: false },
  n: { color: DOC_COLORS.ink, bold: true },
  g: { color: DOC_COLORS.gray, bold: false },
};

const HEAD_COLORS: Record<string, string> = {
  蓝: DOC_COLORS.blue,
  绿: DOC_COLORS.green,
  橙: DOC_COLORS.orange,
  红: DOC_COLORS.red,
};

const LEGACY_TAGS = /^\[(术语|要点|易错|数字|考点)\]\s*/;

export function parseInline(raw: string): Span[] {
  const text = raw.replace(/\*\*/g, '').replace(/`/g, '');
  const re = /<(\/?)(nb|b|e|r|o|n|g)>/g;
  const spans: Span[] = [];
  let cur: { color?: string; bold?: boolean } = {};
  const stack: { color?: string; bold?: boolean }[] = [];
  let last = 0;

  const push = (piece: string) => {
    if (!piece) return;
    const prev = spans[spans.length - 1];
    if (prev && prev.color === cur.color && prev.bold === cur.bold) prev.text += piece;
    else {
      const span: Span = { text: piece };
      if (cur.color) span.color = cur.color;
      if (cur.bold) span.bold = true;
      spans.push(span);
    }
  };

  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    push(text.slice(last, m.index));
    last = re.lastIndex;
    if (m[1] === '/') {
      cur = stack.pop() ?? {};
    } else {
      stack.push({ ...cur });
      const st = TAG_STYLE[m[2]!]!;
      cur = { color: st.color };
      if (st.bold) cur.bold = true;
    }
  }
  push(text.slice(last));
  return spans.length ? spans : [{ text: '' }];
}

export function stripInline(text: string): string {
  return parseInline(text)
    .map((s) => s.text)
    .join('')
    .trim();
}

function toRichLine(raw: string): RichLine {
  return { text: stripInline(raw), spans: parseInline(raw) };
}

function splitTableRow(line: string): string[] {
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|')) t = t.slice(0, -1);
  return t.split('|').map((c) => c.trim());
}

function isTableSeparator(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c.replace(/\s/g, '')));
}

function parseCardLine(line: string): { title: string; body: string; spans: Span[] } {
  const parts = line.split(/\s*[|｜]\s*/);
  if (parts.length >= 2) {
    const title = stripInline(parts[0]!);
    const bodyRaw = parts.slice(1).join(' | ');
    return { title, body: stripInline(bodyRaw), spans: parseInline(bodyRaw) };
  }
  return { title: '', body: stripInline(line), spans: parseInline(line) };
}

export function parseDocBlocks(markdown: string): DocBlock[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: DocBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i]!;
    const line = raw.trimEnd();
    const t = line.trim();
    if (!t) {
      i += 1;
      continue;
    }

    if (t === ':::red' || t === ':::cards') {
      const kind = t === ':::red' ? 'red' : 'cards';
      const bodyLines: string[] = [];
      i += 1;
      while (i < lines.length && lines[i]!.trim() !== ':::') {
        if (lines[i]!.trim()) bodyLines.push(lines[i]!.trim());
        i += 1;
      }
      i += 1;
      if (kind === 'red') {
        blocks.push({ kind: 'red', items: bodyLines.map(toRichLine) });
      } else {
        blocks.push({ kind: 'cards', items: bodyLines.map(parseCardLine) });
      }
      continue;
    }

    if (t.startsWith('|')) {
      const rows: RichLine[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('|')) {
        const cells = splitTableRow(lines[i]!);
        if (!isTableSeparator(cells)) rows.push(cells.map(toRichLine));
        i += 1;
      }
      if (rows.length) blocks.push({ kind: 'table', rows });
      continue;
    }

    let m: RegExpMatchArray | null;
    if ((m = t.match(/^###\s+(.+)$/))) {
      let headText = m[1]!;
      let color: string = DOC_COLORS.blue;
      const cm = headText.match(/^\[(蓝|绿|橙|红)\]\s*/);
      if (cm) {
        color = HEAD_COLORS[cm[1]!]!;
        headText = headText.slice(cm[0].length);
      }
      blocks.push({ kind: 'h3', text: stripInline(headText), color, spans: parseInline(headText) });
    } else if ((m = t.match(/^##\s+(.+)$/))) {
      blocks.push({ kind: 'h2', text: stripInline(m[1]!) });
    } else if ((m = t.match(/^#\s+(.+)$/))) {
      const content = m[1]!;
      blocks.push({ kind: 'h1', text: stripInline(content), spans: parseInline(content) });
    } else if ((m = t.match(/^>\s?(.*)$/))) {
      const content = m[1]!;
      const lm = content.match(/^(?:考点提示|考点|提示)\s*[：:]\s*(.*)$/);
      const prev = blocks[blocks.length - 1];
      if (lm && (prev?.kind === 'h2' || prev?.kind === 'lead')) {
        blocks.push({ kind: 'lead', text: stripInline(lm[1]!), spans: parseInline(lm[1]!) });
      } else {
        blocks.push({ kind: 'quote', text: stripInline(content), spans: parseInline(content) });
      }
    } else if ((m = t.match(/^[-+*]\s+(.+)$/))) {
      const content = m[1]!;
      const tm = content.match(LEGACY_TAGS);
      const restRaw = tm ? content.slice(tm[0].length) : content;
      blocks.push({ kind: 'bullet', text: stripInline(restRaw), spans: parseInline(restRaw), tag: tm ? tm[1]! : null });
    } else {
      blocks.push({ kind: 'p', text: stripInline(t), spans: parseInline(t) });
    }
    i += 1;
  }

  return blocks;
}

export function tableColWeights(rows: { text: string }[][]): number[] {
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const firstHeader = rows[0]?.[0]?.text ?? '';
  if (cols === 2) return firstHeader.length <= 8 ? [0.24, 0.76] : [0.5, 0.5];
  if (cols === 3) return [0.2, 0.4, 0.4];
  if (cols === 4) return [0.16, 0.28, 0.28, 0.28];
  return Array.from({ length: cols }, () => 1 / cols);
}

export function cardColumns(count: number): number {
  if (count <= 3) return Math.max(1, count);
  if (count === 4) return 2;
  return 3;
}
