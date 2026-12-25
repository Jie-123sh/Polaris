import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { markdownToBlocks, renderExport, renderPdf, toPlainTextFromBlocks } from './export';
import { readDocText } from './doc/read';

// readDocText 里的 new Function('import()') 在 Vitest 沙箱跑不通（缺 dynamic import callback），
// 这里用 Vitest 原生 import 直接调 pdfjs 验证生成的 PDF。
async function extractPdfText(buf: Buffer): Promise<{ pages: number; text: string }> {
  const require = createRequire(import.meta.url);
  const entry = require.resolve('pdfjs-dist/legacy/build/pdf.mjs');
  const cmaps = `${path.join(path.dirname(entry), '..', '..', 'cmaps')}${path.sep}`;
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buf),
    cMapUrl: cmaps,
    cMapPacked: true,
    useSystemFonts: true,
    isEvalSupported: false,
  }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push(content.items.map((it) => ('str' in it ? it.str : '')).join(''));
  }
  const count = doc.numPages;
  await doc.destroy();
  return { pages: count, text: pages.join('\n') };
}

const SAMPLE = [
  '# CS385 移动端提纲',
  '',
  '> 生成时间：2026-12-25 14:00',
  '',
  '## 1. React Native 布局',
  '',
  '- Flexbox 默认沿主轴排列，方向由 flexDirection 决定',
  '- Yoga 引擎负责把样式映射成原生视图尺寸',
  '',
  '### 1.1 常见坑',
  '',
  '中文字符与 English 混排 & <标签> 转义测试',
].join('\n');

describe('导出渲染器', () => {
  it('Markdown 拆块：标题层级、引用、列表与普通段落分开', () => {
    const blocks = markdownToBlocks(SAMPLE);
    expect(blocks[0]).toEqual({ kind: 'h1', text: 'CS385 移动端提纲' });
    expect(blocks.map((b) => b.kind)).toEqual(['h1', 'quote', 'h2', 'bullet', 'bullet', 'h3', 'p']);
  });

  it('纯文本退掉标记，保留要点文字', () => {
    const txt = toPlainTextFromBlocks(markdownToBlocks(SAMPLE));
    expect(txt).not.toMatch(/^#/m);
    expect(txt).toContain('- Flexbox 默认沿主轴排列');
    expect(txt).toContain('中文字符与 English 混排 & <标签> 转义测试');
  });

  it('导出的 .docx 是合法 zip，项目自带 docx 解析器能读回中文与特殊符号', async () => {
    const buf = await renderExport(SAMPLE, 'docx');
    expect(buf.subarray(0, 2).toString('ascii')).toBe('PK');
    const text = await readDocText(buf, 'docx');
    expect(text).toContain('CS385 移动端提纲');
    expect(text).toContain('Yoga 引擎负责把样式映射成原生视图尺寸');
    expect(text).toContain('中文字符与 English 混排 & <标签> 转义测试');
  });

  it('导出的 .pdf 是合法 PDF，pdfjs 能按页解析并抽出中文要点', async () => {
    const buf = renderPdf(SAMPLE);
    expect(buf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buf.toString('latin1')).toContain('%%EOF');
    const { text } = await extractPdfText(buf);
    expect(text.replace(/\s+/g, '')).toContain('CS385移动端提纲');
    expect(text.replace(/\s+/g, '')).toContain('Yoga引擎负责把样式映射成原生视图尺寸');
  });

  it('长材料跨页时不丢行，页数大于 1', async () => {
    const long = `# 长提纲\n\n${Array.from({ length: 120 }, (_, i) => `- 第 ${i + 1} 条复习要点：间隔重复依赖遗忘曲线与主动回忆`).join('\n')}`;
    const buf = renderPdf(long);
    const { pages, text } = await extractPdfText(buf);
    expect(pages).toBeGreaterThan(1);
    expect(text.replace(/\s+/g, '')).toContain('第1条复习要点');
    expect(text.replace(/\s+/g, '')).toContain('第120条复习要点');
  });
});
