import JSZip from 'jszip';
import {
  type DocBlock,
  type RichLine,
  type Span,
  DOC_COLORS,
  cardColumns,
  parseDocBlocks,
  richBlocksToPlainText,
  stripInline,
  tableColWeights,
} from './outlineDoc';

// 导出支持 md / txt / docx / pdf：图解提纲的表格、底色块、卡片、行内五色在 Word 与 PDF 中原生绘制，
// 文字保持矢量与可选中检索。

export type ExportFormat = 'md' | 'txt' | 'docx' | 'pdf';

export const EXPORT_FORMAT_META: Record<ExportFormat, { ext: string; mime: string }> = {
  md: { ext: 'md', mime: 'text/markdown; charset=utf-8' },
  txt: { ext: 'txt', mime: 'text/plain; charset=utf-8' },
  docx: {
    ext: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  pdf: { ext: 'pdf', mime: 'application/pdf' },
};

interface Block {
  kind: 'h1' | 'h2' | 'h3' | 'quote' | 'bullet' | 'p';
  text: string;
}

// 旧版 [标签] 要点仍兼容渲染；新版走成对行内色标
export const POINT_TAG_COLORS: Record<string, string> = {
  术语: '1D4ED8',
  要点: '047857',
  易错: 'B91C1C',
  数字: '5B21B6',
  考点: 'B45309',
};

export function splitPointTag(text: string): { tag: string | null; rest: string } {
  const m = text.match(/^\[(术语|要点|易错|数字|考点)\]\s*/);
  if (!m) return { tag: null, rest: text };
  return { tag: m[1]!, rest: text.slice(m[0].length) };
}

function cleanInline(text: string): string {
  return stripInline(
    text
      .replace(/\[(.*?)\]\(.*?\)/g, '$1')
      .replace(/[*_~]{1,2}/g, ''),
  );
}

export function markdownToBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^###\s+(.+)$/))) blocks.push({ kind: 'h3', text: cleanInline(m[1]!) });
    else if ((m = line.match(/^##\s+(.+)$/))) blocks.push({ kind: 'h2', text: cleanInline(m[1]!) });
    else if ((m = line.match(/^#\s+(.+)$/))) blocks.push({ kind: 'h1', text: cleanInline(m[1]!) });
    else if ((m = line.match(/^>\s?(.*)$/))) blocks.push({ kind: 'quote', text: cleanInline(m[1]!) });
    else if ((m = line.match(/^\s*[-+*]\s+(.+)$/))) blocks.push({ kind: 'bullet', text: cleanInline(m[1]!) });
    else blocks.push({ kind: 'p', text: cleanInline(line) });
  }
  return blocks;
}

export function toPlainTextFromBlocks(blocks: Block[]): string {
  return (
    blocks
      .map((b) => {
        if (b.kind === 'h1') return b.text;
        if (b.kind === 'h2') return b.text;
        if (b.kind === 'h3') return `  ${b.text}`;
        if (b.kind === 'bullet') return `- ${b.text}`;
        return b.text;
      })
      .join('\n') + '\n'
  );
}

// ---------- Word (.docx)：原生 OOXML 表格、底纹、色条与行内彩色 run ----------

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// A4 版心：左右边距 2.1 cm（模板 Word 装配规格）
const DOCX_CONTENT_W = 9524; // 16.8 cm ≈ 9524 twips

function runsXml(spans: Span[], sz = 20, baseColor: string = DOC_COLORS.ink, baseBold = false): string {
  return spans
    .map((s) => {
      const rpr =
        `<w:rPr>${s.bold || baseBold ? '<w:b/>' : ''}` +
        `<w:color w:val="${s.color ?? baseColor}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr>`;
      return `<w:r>${rpr}<w:t xml:space="preserve">${escapeXml(s.text)}</w:t></w:r>`;
    })
    .join('');
}

interface ParaOpts {
  before?: number;
  after?: number;
  line?: number;
  indentLeft?: number;
  leftBorder?: { color: string; sz: number };
  bottomBorder?: boolean;
  keepNext?: boolean;
}

function paraXml(runs: string, opts: ParaOpts = {}): string {
  const bdr =
    opts.leftBorder || opts.bottomBorder
      ? `<w:pBdr>${
          opts.bottomBorder ? `<w:bottom w:val="single" w:sz="4" w:space="4" w:color="${DOC_COLORS.rule}"/>` : ''
        }${
          opts.leftBorder
            ? `<w:left w:val="single" w:sz="${opts.leftBorder.sz}" w:space="8" w:color="${opts.leftBorder.color}"/>`
            : ''
        }</w:pBdr>`
      : '';
  const ppr =
    `<w:pPr>${opts.keepNext ? '<w:keepNext/>' : ''}` +
    `<w:spacing w:before="${opts.before ?? 0}" w:after="${opts.after ?? 80}" w:line="${opts.line ?? 300}" w:lineRule="auto"/>` +
    (opts.indentLeft ? `<w:ind w:left="${opts.indentLeft}"/>` : '') +
    `${bdr}</w:pPr>`;
  return `<w:p>${ppr}${runs}</w:p>`;
}

interface DocxCell {
  width: number;
  fill?: string;
  leftBar?: { color: string; sz: number };
  paras: string;
}

function tableXml(
  widths: number[],
  rows: { cells: DocxCell[]; header?: boolean }[],
  border: 'rule' | 'white' | 'none' = 'rule',
  cellPad = { top: 70, bottom: 70, left: 100, right: 100 },
): string {
  const totalW = widths.reduce((a, b) => a + b, 0);
  const borderXml =
    border === 'none'
      ? '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>'
      : border === 'white'
        ? `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
            .map((k) => `<w:${k} w:val="single" w:sz="18" w:space="0" w:color="FFFFFF"/>`)
            .join('')}</w:tblBorders>`
        : `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
            .map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="${DOC_COLORS.rule}"/>`)
            .join('')}</w:tblBorders>`;

  const trXml = rows
    .map(
      (r) =>
        `<w:tr><w:trPr>${r.header ? '<w:tblHeader/>' : ''}<w:cantSplit/></w:trPr>` +
        r.cells
          .map((c) => {
            const tcBorders = c.leftBar
              ? `<w:tcBorders><w:left w:val="single" w:sz="${c.leftBar.sz}" w:space="0" w:color="${c.leftBar.color}"/></w:tcBorders>`
              : '';
            const tcPr =
              `<w:tcPr><w:tcW w:w="${c.width}" w:type="dxa"/>` +
              (c.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.fill}"/>` : '') +
              tcBorders +
              `<w:tcMar><w:top w:w="${cellPad.top}" w:type="dxa"/><w:left w:w="${cellPad.left}" w:type="dxa"/>` +
              `<w:bottom w:w="${cellPad.bottom}" w:type="dxa"/><w:right w:w="${cellPad.right}" w:type="dxa"/></w:tcMar>` +
              `<w:vAlign w:val="top"/></w:tcPr>`;
            return `<w:tc>${tcPr}${c.paras || '<w:p/>'}</w:tc>`;
          })
          .join('') +
        `</w:tr>`,
    )
    .join('');

  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${totalW}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${borderXml}</w:tblPr>` +
    `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${trXml}</w:tbl>`
  );
}

// 相邻表格之间必须隔一个小段落，否则 Word 会把两张表并成一张
const TABLE_GAP =
  '<w:p><w:pPr><w:spacing w:before="0" w:after="80" w:line="100" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:sz w:val="6"/></w:rPr></w:p>';

function richParas(lines: RichLine[], sz: number, gapAfter = 50, baseBold = false): string {
  return lines
    .map((l, i) =>
      paraXml(runsXml(l.spans, sz, DOC_COLORS.ink, baseBold), {
        after: i === lines.length - 1 ? 0 : gapAfter,
        line: 288,
      }),
    )
    .join('');
}

export async function renderDocx(markdown: string): Promise<Buffer> {
  const blocks = parseDocBlocks(markdown);
  const parts: string[] = [];

  for (const b of blocks) {
    switch (b.kind) {
      case 'h1':
        parts.push(
          paraXml(runsXml(b.spans, 40, DOC_COLORS.ink, true), {
            before: 40,
            after: 160,
            leftBorder: { color: DOC_COLORS.blue, sz: 28 },
            keepNext: true,
          }),
        );
        break;
      case 'quote':
        parts.push(
          paraXml(runsXml(b.spans, 18, DOC_COLORS.gray), { after: 40, line: 264, indentLeft: 200 }),
        );
        break;
      case 'h2':
        parts.push(
          paraXml(runsXml(b.text ? [{ text: b.text, bold: true }] : [], 28, DOC_COLORS.ink, true), {
            before: 240,
            after: 120,
            leftBorder: { color: DOC_COLORS.blue, sz: 20 },
            bottomBorder: true,
            keepNext: true,
          }),
        );
        break;
      case 'lead': {
        parts.push(
          tableXml(
            [DOCX_CONTENT_W],
            [
              {
                cells: [
                  {
                    width: DOCX_CONTENT_W,
                    fill: DOC_COLORS.fillGray,
                    leftBar: { color: DOC_COLORS.orange, sz: 24 },
                    paras: richParas([{ text: b.text, spans: b.spans }], 20, 0),
                  },
                ],
              },
            ],
            'none',
          ),
          TABLE_GAP,
        );
        break;
      }
      case 'h3':
        parts.push(
          paraXml(runsXml(b.spans, 24, DOC_COLORS.ink, true), {
            before: 150,
            after: 60,
            leftBorder: { color: b.color, sz: 20 },
            keepNext: true,
          }),
        );
        break;
      case 'p':
        parts.push(paraXml(runsXml(b.spans, 20), { after: 70, line: 300 }));
        break;
      case 'bullet': {
        const dotRun = runsXml([{ text: '• ', color: DOC_COLORS.blue, bold: true }], 20);
        const tagRun = b.tag
          ? runsXml([{ text: `【${b.tag}】 `, color: POINT_TAG_COLORS[b.tag] ?? DOC_COLORS.blue, bold: true }], 20)
          : '';
        parts.push(
          paraXml(`${dotRun}${tagRun}${runsXml(b.spans, 20)}`, {
            after: 60,
            line: 292,
            indentLeft: 240,
          }),
        );
        break;
      }
      case 'table': {
        const weights = tableColWeights(b.rows);
        const cols = weights.length;
        const widths = weights.map((w) => Math.round(w * DOCX_CONTENT_W));
        widths[widths.length - 1] = DOCX_CONTENT_W - widths.slice(0, -1).reduce((a, v) => a + v, 0);
        const rows = b.rows.map((row, r) => ({
          header: r === 0,
          cells: Array.from({ length: cols }, (_, c) => {
            const cell = row[c] ?? { text: '—', spans: [{ text: '—' }] };
            return {
              width: widths[c]!,
              fill: r === 0 ? DOC_COLORS.headerBg : undefined,
              paras: richParas([cell], 19, 0, r === 0),
            };
          }),
        }));
        parts.push(tableXml(widths, rows, 'rule'), TABLE_GAP);
        break;
      }
      case 'red':
        parts.push(
          tableXml(
            [DOCX_CONTENT_W],
            [
              {
                cells: [
                  {
                    width: DOCX_CONTENT_W,
                    fill: DOC_COLORS.fillRed,
                    paras: richParas(b.items, 20, 60),
                  },
                ],
              },
            ],
            'none',
          ),
          TABLE_GAP,
        );
        break;
      case 'cards': {
        const cols = cardColumns(b.items.length);
        const widths = Array.from({ length: cols }, () => Math.floor(DOCX_CONTENT_W / cols));
        widths[widths.length - 1] = DOCX_CONTENT_W - widths.slice(0, -1).reduce((a, v) => a + v, 0);
        const rows: { cells: DocxCell[] }[] = [];
        for (let i = 0; i < b.items.length; i += cols) {
          const group = b.items.slice(i, i + cols);
          const cells: DocxCell[] = group.map((card) => ({
            width: widths[0]!,
            fill: DOC_COLORS.fillGray,
            paras:
              (card.title
                ? paraXml(runsXml([{ text: card.title, color: DOC_COLORS.blue, bold: true }], 20), {
                    after: 50,
                    line: 264,
                    keepNext: true,
                  })
                : '') + richParas([{ text: card.body, spans: card.spans }], 19, 0),
          }));
          while (cells.length < cols) cells.push({ width: widths[0]!, paras: '' });
          rows.push({ cells });
        }
        parts.push(tableXml(widths, rows, 'white', { top: 110, bottom: 110, left: 130, right: 130 }), TABLE_GAP);
        break;
      }
    }
  }

  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${parts.join('')}` +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="1134" w:right="1191" w:bottom="1077" w:left="1191" w:header="720" w:footer="720" w:gutter="0"/>' +
    '</w:sectPr></w:body></w:document>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr>' +
    `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei"/><w:sz w:val="20"/><w:color w:val="${DOC_COLORS.ink}"/>` +
    '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepNext/><w:spacing w:before="120" w:after="200"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="120"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="2F5BEA"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>' +
    '</w:styles>';

  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '</Types>',
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>',
  );
  zip.file(
    'word/_rels/document.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>',
  );
  zip.file('word/styles.xml', stylesXml);
  zip.file('word/document.xml', documentXml);

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

// ---------- PDF：矢量表格线、底纹矩形与逐 span 着色文字（内置 STSong-Light + ToUnicode） ----------

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 50;
const CONTENT_W = PAGE_W - MARGIN * 2;

function charWidth(ch: string, size: number): number {
  const code = ch.codePointAt(0) ?? 32;
  if (code === 32) return size * 0.28;
  if (code < 0x7f) return size * 0.52;
  return size;
}

function spanWidth(spans: Span[], size: number): number {
  let w = 0;
  for (const s of spans) for (const ch of Array.from(s.text)) w += charWidth(ch, size);
  return w;
}

function toPdfHex(text: string): string {
  let hex = '';
  for (const ch of Array.from(text)) {
    const code = ch.codePointAt(0) ?? 32;
    hex += code > 0xffff ? '0020' : code.toString(16).padStart(4, '0').toUpperCase();
  }
  return hex;
}

function rgbCmd(hexColor: string, op = 'rg'): string {
  const r = parseInt(hexColor.slice(0, 2), 16) / 255;
  const g = parseInt(hexColor.slice(2, 4), 16) / 255;
  const b = parseInt(hexColor.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} ${op}`;
}

/** 保留颜色属性的折行：逐字累计宽度断行，再把相邻同色同字重合并回 span */
function wrapSpans(spans: Span[], size: number, maxWidth: number): Span[][] {
  const chars: { ch: string; color?: string; bold?: boolean }[] = [];
  for (const s of spans) {
    for (const ch of Array.from(s.text)) {
      const c: { ch: string; color?: string; bold?: boolean } = { ch };
      if (s.color) c.color = s.color;
      if (s.bold) c.bold = true;
      chars.push(c);
    }
  }

  const lines: { ch: string; color?: string; bold?: boolean }[][] = [];
  let cur: { ch: string; color?: string; bold?: boolean }[] = [];
  let width = 0;
  for (const c of chars) {
    const w = charWidth(c.ch, size);
    if (cur.length && width + w > maxWidth) {
      if (c.ch === ' ' && !cur.length) continue;
      lines.push(cur);
      cur = [];
      width = 0;
      if (c.ch === ' ') continue;
    }
    cur.push(c);
    width += w;
  }
  if (cur.length) lines.push(cur);
  if (!lines.length) return [[]];

  return lines.map((line) => {
    const out: Span[] = [];
    for (const c of line) {
      const prev = out[out.length - 1];
      if (prev && prev.color === c.color && prev.bold === c.bold) prev.text += c.ch;
      else {
        const s: Span = { text: c.ch };
        if (c.color) s.color = c.color;
        if (c.bold) s.bold = true;
        out.push(s);
      }
    }
    return out;
  });
}

export function renderPdf(markdown: string): Buffer {
  const blocks = parseDocBlocks(markdown);
  const pages: string[][] = [[]];
  let pageIndex = 0;
  let y = PAGE_H - MARGIN; // 当前剩余区域顶部的 PDF 坐标（从底部往上算）
  const usedCodes = new Set<number>();

  const noteCodes = (s: string) => {
    for (const ch of Array.from(s)) {
      const c = ch.codePointAt(0) ?? 32;
      if (c <= 0xffff) usedCodes.add(c);
    }
  };

  const newPage = () => {
    pages.push([]);
    pageIndex += 1;
    y = PAGE_H - MARGIN;
  };

  const ensureSpace = (h: number) => {
    if (y - h < MARGIN && y < PAGE_H - MARGIN - 1) newPage();
  };

  const rectFill = (x: number, topPdfY: number, w: number, h: number, colorHex: string) => {
    pages[pageIndex]!.push(
      `q ${rgbCmd(colorHex)} ${x.toFixed(2)} ${(topPdfY - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`,
    );
  };

  const rectStroke = (x: number, topPdfY: number, w: number, h: number, colorHex: string, lineW = 0.5) => {
    pages[pageIndex]!.push(
      `q ${rgbCmd(colorHex, 'RG')} ${lineW} w ${x.toFixed(2)} ${(topPdfY - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S Q`,
    );
  };

  const drawSpanLine = (
    spans: Span[],
    x: number,
    baselinePdfY: number,
    size: number,
    baseColor: string = DOC_COLORS.ink,
    baseBold = false,
  ) => {
    let cx = x;
    for (const s of spans) {
      if (!s.text) continue;
      const hexText = toPdfHex(s.text);
      noteCodes(s.text);
      const bold = s.bold || baseBold;
      const color = rgbCmd(s.color ?? baseColor);
      pages[pageIndex]!.push(
        `q ${bold ? '0.32 w 2 Tr ' : '0 Tr '}${color} /F1 ${size} Tf 1 0 0 1 ${cx.toFixed(2)} ${baselinePdfY.toFixed(2)} Tm <${hexText}> Tj ET Q`,
      );
      cx += spanWidth([s], size);
    }
  };

  /** 画一段带行距的多行富文本，自动跨页续排；返回消耗高度 */
  const drawFlowLines = (
    lines: Span[][],
    x: number,
    size: number,
    lineH: number,
    baseColor: string = DOC_COLORS.ink,
    baseBold = false,
  ) => {
    for (const line of lines) {
      if (y - lineH < MARGIN) newPage();
      const baseline = y - (lineH - size) / 2 - size * 0.8;
      drawSpanLine(line, x, baseline, size, baseColor, baseBold);
      y -= lineH;
    }
  };

  /** 带底纹（可选左色条）的盒子，过高时按页分片画背景，绝不溢出 */
  const drawShadedBox = (lines: Span[][], fillHex: string, barHex?: string, sz = 10, lineH = 15.5) => {
    const padX = 10;
    const padY = 8;
    const barW = barHex ? 4 : 0;
    const textX = MARGIN + padX + barW;
    const innerW = CONTENT_W - 2 * padX - barW;
    const wrapped: Span[][] = [];
    for (const l of lines) wrapped.push(...wrapSpans(l, sz, innerW));
    const usableLines = Math.max(1, Math.floor((PAGE_H - MARGIN * 2 - 2 * padY) / lineH));

    for (let i = 0; i < wrapped.length || i === 0; i += usableLines) {
      const chunk = wrapped.slice(i, i + usableLines);
      const boxH = Math.max(1, chunk.length) * lineH + 2 * padY;
      ensureSpace(boxH + 8);
      rectFill(MARGIN, y, CONTENT_W, boxH, fillHex);
      if (barHex) rectFill(MARGIN, y, barW, boxH, barHex);
      let cy = y - padY;
      for (const line of chunk) {
        const baseline = cy - (lineH - sz) / 2 - sz * 0.8;
        drawSpanLine(line, textX, baseline, sz);
        cy -= lineH;
      }
      y -= boxH + 8;
      if (i + usableLines < wrapped.length && wrapped.length > usableLines) {
        // 分片之间换到新页避免跨页空缝
        if (y - (usableLines * lineH + 2 * padY) < MARGIN) newPage();
      }
    }
  };

  for (const b of blocks) {
    switch (b.kind) {
      case 'h1': {
        const size = 19;
        const lineH = 27;
        const lines = wrapSpans(b.spans, size, CONTENT_W - 16);
        ensureSpace(lines.length * lineH + 14);
        rectFill(MARGIN, y, 4.5, lines.length * lineH - 2, DOC_COLORS.blue);
        drawFlowLines(lines, MARGIN + 14, size, lineH, DOC_COLORS.ink, true);
        y -= 8;
        break;
      }
      case 'h2': {
        const size = 13.5;
        const lineH = 21;
        const lines = wrapSpans([{ text: b.text, bold: true }], size, CONTENT_W - 14);
        ensureSpace(lines.length * lineH + 28);
        rectFill(MARGIN, y, 3.5, Math.min(20, lines.length * lineH - 1), DOC_COLORS.blue);
        drawFlowLines(lines, MARGIN + 12, size, lineH, DOC_COLORS.ink, true);
        y -= 3;
        rectFill(MARGIN, y, CONTENT_W, 0.6, DOC_COLORS.rule);
        y -= 10;
        break;
      }
      case 'quote': {
        drawFlowLines(wrapSpans(b.spans, 9, CONTENT_W - 10), MARGIN, 9, 13.5, DOC_COLORS.gray);
        y -= 5;
        break;
      }
      case 'lead':
        drawShadedBox([b.spans], DOC_COLORS.fillGray, DOC_COLORS.orange, 10, 15.5);
        break;
      case 'h3': {
        const size = 12;
        const lineH = 18;
        const lines = wrapSpans(b.spans, size, CONTENT_W - 12);
        ensureSpace(lines.length * lineH + 28);
        rectFill(MARGIN, y, 3, Math.min(16, lines.length * lineH - 1), b.color);
        drawFlowLines(lines, MARGIN + 11, size, lineH, DOC_COLORS.ink, true);
        y -= 5;
        break;
      }
      case 'p':
        drawFlowLines(wrapSpans(b.spans, 10.5, CONTENT_W), MARGIN, 10.5, 16.5);
        y -= 5;
        break;
      case 'bullet': {
        const size = 10.5;
        const lineH = 16.5;
        const tagLabel = b.tag ? `【${b.tag}】` : '';
        const tagW = tagLabel ? tagLabel.length * size + 5 : 0;
        const textX = MARGIN + 12 + tagW;
        const lines = wrapSpans(b.spans, size, CONTENT_W - 12 - tagW);
        if (y - lineH < MARGIN) newPage();
        rectFill(MARGIN + 2, y - lineH * 0.6, 3, 3, DOC_COLORS.blue);
        lines.forEach((line, idx) => {
          if (y - lineH < MARGIN) newPage();
          const baseline = y - (lineH - size) / 2 - size * 0.8;
          if (idx === 0 && tagLabel) {
            drawSpanLine([{ text: tagLabel, color: POINT_TAG_COLORS[b.tag!] ?? DOC_COLORS.blue, bold: true }], MARGIN + 12, baseline, size);
          }
          drawSpanLine(line, textX, baseline, size);
          y -= lineH;
        });
        y -= 3;
        break;
      }
      case 'table': {
        const weights = tableColWeights(b.rows);
        const colW = weights.map((w) => w * CONTENT_W);
        colW[colW.length - 1] = CONTENT_W - colW.slice(0, -1).reduce((a, v) => a + v, 0);
        const colX: number[] = [];
        let accX = MARGIN;
        for (const w of colW) {
          colX.push(accX);
          accX += w;
        }
        const sz = 9.5;
        const lineH = 14;
        const padX = 5;
        const padY = 5;

        const layoutRow = (row: RichLine[]) => {
          const cells = colW.map((_, c) => wrapSpans((row[c] ?? { spans: [] }).spans, sz, colW[c]! - 2 * padX));
          const maxLines = Math.max(1, ...cells.map((l) => l.length));
          return { cells, h: maxLines * lineH + 2 * padY };
        };

        const drawRow = (row: RichLine[], isHeader: boolean) => {
          const { cells, h } = layoutRow(row);
          if (isHeader) rectFill(MARGIN, y, CONTENT_W, h, DOC_COLORS.headerBg);
          rectFill(MARGIN, y, CONTENT_W, 0.6, DOC_COLORS.rule);
          rectFill(MARGIN, y - h, CONTENT_W, 0.6, DOC_COLORS.rule);
          for (const x of [...colX, MARGIN + CONTENT_W]) rectFill(x - 0.3, y, 0.6, h, DOC_COLORS.rule);

          cells.forEach((cellLines, c) => {
            let cy = y - padY;
            for (const line of cellLines) {
              const baseline = cy - (lineH - sz) / 2 - sz * 0.8;
              drawSpanLine(line, colX[c]! + padX, baseline, sz, DOC_COLORS.ink, isHeader);
              cy -= lineH;
            }
          });
          y -= h;
        };

        b.rows.forEach((row, r) => {
          if (r === 0) {
            ensureSpace(layoutRow(row).h + 10);
            drawRow(row, true);
            return;
          }
          const rowH = layoutRow(row).h;
          if (y - rowH < MARGIN) {
            newPage();
            if (b.rows[0]) drawRow(b.rows[0], true); // 跨页重画表头
          }
          drawRow(row, false);
        });
        y -= 9;
        break;
      }
      case 'cards': {
        const cols = cardColumns(b.items.length);
        const gap = 8;
        const cardW = (CONTENT_W - (cols - 1) * gap) / cols;
        const pad = 8;
        const tSize = 10;
        const tLineH = 14;
        const bSize = 9.5;
        const bLineH = 14.5;

        const layoutCard = (card: (typeof b.items)[number]) => {
          const titleLines = card.title
            ? wrapSpans([{ text: card.title, color: DOC_COLORS.blue, bold: true }], tSize, cardW - 2 * pad)
            : [];
          const bodyLines = wrapSpans(card.spans, bSize, cardW - 2 * pad);
          const h =
            2 * pad + titleLines.length * tLineH + (titleLines.length && bodyLines.length ? 3 : 0) + bodyLines.length * bLineH;
          return { titleLines, bodyLines, h };
        };

        for (let i = 0; i < b.items.length; i += cols) {
          const group = b.items.slice(i, i + cols);
          const laid = group.map(layoutCard);
          const rowH = Math.max(...laid.map((c) => c.h));
          ensureSpace(rowH + 10);

          laid.forEach((card, c) => {
            const x = MARGIN + c * (cardW + gap);
            rectFill(x, y, cardW, rowH, DOC_COLORS.fillGray);
            rectStroke(x, y, cardW, rowH, DOC_COLORS.rule, 0.5);
            let cy = y - pad;
            for (const line of card.titleLines) {
              const baseline = cy - (tLineH - tSize) / 2 - tSize * 0.8;
              drawSpanLine(line, x + pad, baseline, tSize, DOC_COLORS.blue, true);
              cy -= tLineH;
            }
            cy -= card.titleLines.length && card.bodyLines.length ? 3 : 0;
            for (const line of card.bodyLines) {
              const baseline = cy - (bLineH - bSize) / 2 - bSize * 0.8;
              drawSpanLine(line, x + pad, baseline, bSize);
              cy -= bLineH;
            }
          });
          y -= rowH + 8;
        }
        break;
      }
    }
  }

  return buildPdfBytes(pages, usedCodes);
}

function buildPdfBytes(pages: string[][], usedCodes: Set<number>): Buffer {
  const pageObjIds = pages.map((_, i) => 7 + i * 2);
  const contentObjIds = pages.map((_, i) => 8 + i * 2);
  const totalObjs = 6 + pages.length * 2;

  const objs: string[] = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = `<< /Type /Pages /Count ${pages.length} /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] >>`;
  objs[3] =
    '<< /Type /FontDescriptor /FontName /STSong-Light /Flags 4 /FontBBox [-25 -254 1000 880] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 880 /StemV 93 >>';
  objs[4] =
    '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 5 >> /FontDescriptor 3 0 R /DW 1000 >>';
  objs[5] =
    '<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [4 0 R] /ToUnicode 6 0 R >>';

  const sortedCodes = Array.from(usedCodes).sort((a, b) => a - b);
  const bfLines: string[] = [];
  for (let i = 0; i < sortedCodes.length; i += 100) {
    const batch = sortedCodes.slice(i, i + 100);
    const body = batch
      .map((c) => `<${c.toString(16).padStart(4, '0').toUpperCase()}> <${c.toString(16).padStart(4, '0').toUpperCase()}>`)
      .join('\n');
    bfLines.push(`${batch.length} beginbfchar\n${body}\nendbfchar`);
  }
  const cmap =
    '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n' +
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n' +
    '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n' +
    '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n' +
    (bfLines.length ? bfLines.join('\n') + '\n' : '') +
    'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';

  pages.forEach((lines, i) => {
    objs[pageObjIds[i]!] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 5 0 R >> >> /Contents ${contentObjIds[i]} 0 R >>`;
    objs[contentObjIds[i]!] = `STREAM:${lines.join('\n')}`;
  });

  const header = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const chunks: Buffer[] = [Buffer.from(header, 'latin1')];
  let offset = Buffer.byteLength(header, 'latin1');
  const offsets: number[] = [];

  const push = (buf: Buffer) => {
    chunks.push(buf);
    offset += buf.length;
  };

  for (let id = 1; id <= totalObjs; id += 1) {
    offsets[id] = offset;
    const entry = id === 6 ? `STREAM:${cmap}` : objs[id]!;
    if (entry.startsWith('STREAM:')) {
      const data = Buffer.from(entry.slice(7), 'ascii');
      push(Buffer.from(`${id} 0 obj\n<< /Length ${data.length} >>\nstream\n`, 'ascii'));
      push(data);
      push(Buffer.from('\nendstream\nendobj\n', 'ascii'));
    } else {
      push(Buffer.from(`${id} 0 obj\n${entry}\nendobj\n`, 'ascii'));
    }
  }

  const xrefOffset = offset;
  const xrefLines = [`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`];
  for (let id = 1; id <= totalObjs; id += 1) {
    xrefLines.push(`${String(offsets[id]!).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  push(Buffer.from(xrefLines.join('') + trailer, 'ascii'));

  return Buffer.concat(chunks);
}

// md / docx / pdf 正文首行本来就有标题，不再额外套一层标题，避免重复
export async function renderExport(markdown: string, format: ExportFormat): Promise<Buffer> {
  switch (format) {
    case 'md':
      return Buffer.from(markdown.endsWith('\n') ? markdown : `${markdown}\n`, 'utf-8');
    case 'txt':
      return Buffer.concat([
        Buffer.from('﻿', 'utf-8'),
        Buffer.from(richBlocksToPlainText(parseDocBlocks(markdown)), 'utf-8'),
      ]);
    case 'docx':
      return renderDocx(markdown);
    case 'pdf':
      return renderPdf(markdown);
  }
}
