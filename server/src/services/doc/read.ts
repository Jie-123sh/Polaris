import path from 'node:path';
import { pathToFileURL } from 'node:url';
import JSZip from 'jszip';
import { ApiError } from '../../middleware/error';

/**
 * 文档抽文：PDF 与 Office（docx/pptx）走的都是本地解析，不花模型钱、也不受视觉模型抽风影响。
 * 老式 .doc / .ppt 是二进制格式，解析器解不动，直接告诉用户另存为新格式。
 */
export type DocKind = 'pdf' | 'docx' | 'pptx';
export type LegacyKind = 'doc' | 'ppt';

const KIND_BY_EXT: Record<string, DocKind | LegacyKind> = {
  '.pdf': 'pdf',
  '.docx': 'docx',
  '.pptx': 'pptx',
  '.doc': 'doc',
  '.ppt': 'ppt',
};

export function detectDocKind(filename: string, mime: string): DocKind | LegacyKind | null {
  const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  if (KIND_BY_EXT[ext]) return KIND_BY_EXT[ext];
  if (mime === 'application/pdf') return 'pdf';
  if (mime.includes('wordprocessingml')) return 'docx';
  if (mime.includes('presentationml')) return 'pptx';
  return null;
}

/** 返回抽出来的纯文本；抽不出东西返回空串，由调用方决定报错文案 */
export async function readDocText(buffer: Buffer, kind: DocKind): Promise<string> {
  try {
    const raw = kind === 'pdf' ? await readPdf(buffer) : await readOoxml(buffer, kind);
    return tidy(raw);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // docx/pptx 本质是 zip，文件坏了或后缀名对不上时 JSZip 会直接抛
    const what = kind === 'pdf' ? 'PDF' : kind === 'docx' ? 'Word 文件' : 'PPT 文件';
    throw new ApiError(422, 'DOC_UNREADABLE', `这个 ${what} 打不开，可能已损坏或后缀名不对。换个文件，或直接把内容贴成文字`);
  }
}

async function readPdf(buffer: Buffer): Promise<string> {
  // pdfjs 只发 ESM。用真实 URL 走原生 import，绕开 tsx/tsc 对 require 的转换
  const entry = require.resolve('pdfjs-dist/legacy/build/pdf.mjs');
  const cmaps = `${path.join(path.dirname(entry), '..', '..', 'cmaps')}${path.sep}`;
  const importEsm = new Function('specifier', 'return import(specifier)') as (
    specifier: string,
  ) => Promise<typeof import('pdfjs-dist/legacy/build/pdf.mjs')>;
  const pdfjs = await importEsm(pathToFileURL(entry).href);

  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
  try {
    doc = await pdfjs.getDocument({
      data: new Uint8Array(buffer),
      // 中文 PDF 常有内置字体子集，不给 cMap 会抽出一堆空白
      cMapUrl: cmaps,
      cMapPacked: true,
      useSystemFonts: true,
      isEvalSupported: false,
    }).promise;
  } catch (error) {
    const name = (error as Error).name;
    if (name === 'PasswordException') {
      throw new ApiError(422, 'PDF_LOCKED', '这份 PDF 设了打开密码，先去掉密码再导入');
    }
    throw new ApiError(422, 'PDF_UNREADABLE', '这份 PDF 打不开，可能已损坏或不是标准 PDF。换个文件或直接贴文字');
  }

  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const line = content.items
      .map((item) => ('str' in item ? `${item.str}${item.hasEOL ? '\n' : ''}` : ''))
      .join('');
    pages.push(line);
    page.cleanup();
  }
  await doc.destroy();
  return pages.join('\n');
}

async function readOoxml(buffer: Buffer, kind: Exclude<DocKind, 'pdf'>): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const part = kind === 'docx' ? 'word/document.xml' : null;
  if (part) {
    const xml = await zip.file(part)?.async('string');
    return xml ? docxXmlToText(xml) : '';
  }

  // pptx 一页一个 slideN.xml，按页码顺序拼，否则抽出来顺序是乱的
  const slides = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => slideNo(a) - slideNo(b));
  const parts: string[] = [];
  for (const name of slides) {
    const xml = await zip.file(name)?.async('string');
    if (xml) parts.push(pptxXmlToText(xml));
  }
  return parts.join('\n');
}

function slideNo(name: string): number {
  return Number(name.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
}

/** docx：段落 <w:p> 之间换行，<w:tab> 转空格，正文都在 <w:t> 里 */
function docxXmlToText(xml: string): string {
  return xml
    .replace(/<w:tab\/>/g, ' ')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:br\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/** pptx：一张幻灯片一行标题 + 各文本框换行 */
function pptxXmlToText(xml: string): string {
  return xml
    .replace(/<\/a:p>/g, '\n')
    .replace(/<a:tab\/>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function tidy(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
