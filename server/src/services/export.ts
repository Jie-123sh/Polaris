import JSZip from 'jszip';

// 提纲/检索结果在库里存的是 Markdown。导出时先拆成块，再分别渲染成 md、txt、docx、pdf，
// 保证四种格式标题层级和要点一致。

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

// 与《AI 提示词模板 · 图解提纲.md》五色对应：蓝=术语、绿=要点、红=易错、紫=数字、橙=考点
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
  return text
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/[*_`~]{1,2}/g, '')
    .trim();
}

export function markdownToBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^###\s+(.+)$/))) blocks.push({ kind: 'h3', text: cleanInline(m[1]) });
    else if ((m = line.match(/^##\s+(.+)$/))) blocks.push({ kind: 'h2', text: cleanInline(m[1]) });
    else if ((m = line.match(/^#\s+(.+)$/))) blocks.push({ kind: 'h1', text: cleanInline(m[1]) });
    else if ((m = line.match(/^>\s?(.*)$/))) blocks.push({ kind: 'quote', text: cleanInline(m[1]) });
    else if ((m = line.match(/^\s*[-+*]\s+(.+)$/))) blocks.push({ kind: 'bullet', text: cleanInline(m[1]) });
    else blocks.push({ kind: 'p', text: cleanInline(line) });
  }
  return blocks;
}

/** 纯文本：退掉所有 Markdown 标记，列表保留短横线，层级靠缩进区分 */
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

// ---------- Word (.docx)：标准 OOXML，用 JSZip 打包 ----------

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function paragraphXml(b: Block): string {
  const text = escapeXml(b.kind === 'bullet' ? `• ${b.text}` : b.text);
  if (b.kind === 'h1') {
    return `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  }
  if (b.kind === 'h2') {
    return `<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  }
  if (b.kind === 'h3') {
    return `<w:p><w:pPr><w:pStyle w:val="Heading3"/></w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  }
  if (b.kind === 'quote') {
    return `<w:p><w:pPr><w:ind w:left="360"/></w:pPr><w:r><w:rPr><w:color w:val="555555"/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  }
  if (b.kind === 'bullet') {
    const { tag, rest } = splitPointTag(b.text);
    if (tag) {
      const color = POINT_TAG_COLORS[tag];
      return (
        `<w:p><w:pPr><w:ind w:left="360"/></w:pPr>` +
        `<w:r><w:rPr><w:b/><w:color w:val="${color}"/></w:rPr><w:t xml:space="preserve">【${tag}】 </w:t></w:r>` +
        `<w:r><w:t xml:space="preserve">${escapeXml(rest)}</w:t></w:r></w:p>`
      );
    }
    return `<w:p><w:pPr><w:ind w:left="360"/></w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  }
  return `<w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
}

export async function renderDocx(markdown: string): Promise<Buffer> {
  const blocks = markdownToBlocks(markdown);
  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${blocks.map(paragraphXml).join('')}` +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>' +
    '</w:sectPr></w:body></w:document>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr>' +
    '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="宋体"/><w:sz w:val="22"/>' +
    '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepNext/><w:spacing w:before="120" w:after="200"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="120"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="2F5BEA"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="23"/></w:rPr></w:style>' +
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

// ---------- PDF：内置 STSong-Light（UniGB-UCS2-H，Adobe-GB1）+ ToUnicode ----------
// 不嵌外部字体文件，中文靠阅读器的中文字体渲染；ToUnicode 保证复制/抽文拿到原字符。

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 56;

function charWidth(ch: string, size: number): number {
  const code = ch.codePointAt(0) ?? 32;
  if (code === 32) return size * 0.28;
  if (code < 0x7f) return size * 0.52;
  return size; // CJK、全角标点按全角算
}

function toPdfHex(text: string): string {
  let hex = '';
  for (const ch of Array.from(text)) {
    const code = ch.codePointAt(0) ?? 32;
    if (code > 0xffff) {
      hex += '0020'; // emoji 等辅助平面字符退成空格，避免半 surrogate 污染 CMap
    } else {
      hex += code.toString(16).padStart(4, '0').toUpperCase();
    }
  }
  return hex;
}

function wrapText(text: string, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let cur = '';
  let width = 0;
  for (const ch of Array.from(text)) {
    const w = charWidth(ch, size);
    if (cur && width + w > maxWidth) {
      lines.push(cur);
      cur = '';
      width = 0;
    }
    cur += ch;
    width += w;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

export function renderPdf(markdown: string): Buffer {
  const blocks = markdownToBlocks(markdown);
  const ops: string[] = [];

  // 先排好全部行，按高度分页；每个元素是 [pageIndex] -> 绘制指令数组
  const pages: string[][] = [[]];
  let pageIndex = 0;
  let y = PAGE_H - MARGIN;
  const usedCodes = new Set<number>();

  const noteCodes = (s: string) => {
    for (const ch of s) {
      const c = ch.codePointAt(0) ?? 32;
      if (c <= 0xffff) usedCodes.add(c);
    }
  };

  const newPage = () => {
    pages.push([]);
    pageIndex += 1;
    y = PAGE_H - MARGIN;
  };

  const gaps = { h1: 10, h2: 12, h3: 8, quote: 4, bullet: 3, p: 4 };

  blocks.forEach((b, idx) => {
    const isH1 = b.kind === 'h1';
    const size = isH1 ? 18 : b.kind === 'h2' ? 14 : b.kind === 'h3' ? 12 : b.kind === 'quote' ? 10.5 : 11;
    const lineH = size * 1.55;
    const indent = b.kind === 'quote' || b.kind === 'bullet' ? 12 : 0;
    const gray = b.kind === 'quote' ? 0.35 : 0;
    const tagInfo = b.kind === 'bullet' ? splitPointTag(b.text) : { tag: null, rest: b.text };
    const tagLabel = tagInfo.tag ? `【${tagInfo.tag}】` : '';
    const hangW = tagLabel ? tagLabel.length * size + 4 : 0;
    const content = tagInfo.tag ? tagInfo.rest : b.kind === 'bullet' ? `- ${b.text}` : b.text;
    const wrapped = wrapText(content, size, PAGE_W - MARGIN * 2 - indent - hangW);

    const gapBefore = idx === 0 ? 0 : (gaps[b.kind] ?? 4);
    if (y - gapBefore - lineH * wrapped.length < MARGIN) {
      newPage();
    } else {
      y -= gapBefore;
    }

    wrapped.forEach((line, lineIdx) => {
      if (y - lineH < MARGIN) newPage();
      y -= lineH;
      const baseline = y + (lineH - size) / 2 + 2;
      const hex = toPdfHex(line);
      noteCodes(line);
      if (lineIdx === 0 && tagInfo.tag && tagLabel) {
        const colorHex = POINT_TAG_COLORS[tagInfo.tag]!;
        const r = parseInt(colorHex.slice(0, 2), 16) / 255;
        const g = parseInt(colorHex.slice(2, 4), 16) / 255;
        const bl = parseInt(colorHex.slice(4, 6), 16) / 255;
        const tagHex = toPdfHex(tagLabel);
        noteCodes(tagLabel);
        pages[pageIndex].push(
          `BT ${r.toFixed(3)} ${g.toFixed(3)} ${bl.toFixed(3)} rg /F1 ${size} Tf 1 0 0 1 ${(MARGIN + indent).toFixed(1)} ${baseline.toFixed(1)} Tm <${tagHex}> Tj ET`,
        );
      }
      pages[pageIndex].push(
        `BT ${gray.toFixed(2)} g /F1 ${size} Tf 1 0 0 1 ${(MARGIN + indent + hangW).toFixed(1)} ${baseline.toFixed(1)} Tm <${hex}> Tj ET`,
      );
    });
  });

  // 固定分配对象号：1 Catalog, 2 Pages, 3 FontDescriptor, 4 CIDFont, 5 Type0, 6 ToUnicode，
  // 之后每页两个对象（page, content）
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
    objs[pageObjIds[i]] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 5 0 R >> >> /Contents ${contentObjIds[i]} 0 R >>`;
    objs[contentObjIds[i]] = `STREAM:${lines.join('\n')}`;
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
    const entry = id === 6 ? `STREAM:${cmap}` : objs[id];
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
    xrefLines.push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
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
      // 带 BOM，Windows 记事本直接双击不乱码
      return Buffer.concat([Buffer.from('﻿', 'utf-8'), Buffer.from(toPlainTextFromBlocks(markdownToBlocks(markdown)), 'utf-8')]);
    case 'docx':
      return renderDocx(markdown);
    case 'pdf':
      return renderPdf(markdown);
  }
}
