import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { markdownToBlocks, renderDocx, renderExport, renderPdf, toPlainTextFromBlocks } from './export';
import { outlineToMarkdown, parseDocBlocks } from './outlineDoc';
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

  it('五色语义标签在 Word 和 PDF 中按对应颜色渲染，且文字不丢失', async () => {
    const tagged = '# 标签测试\n\n## 1. 参数\n\n- [术语] 贝叶斯定理\n- [易错] 不要混淆先验与后验\n- [数字] 学习率设为 0.001\n';
    const docx = await renderExport(tagged, 'docx');
    const zipText = await readDocText(docx, 'docx');
    expect(zipText).toContain('【术语】 贝叶斯定理');
    expect(zipText).toContain('【易错】 不要混淆先验与后验');

    const pdf = renderPdf(tagged);
    const latin = pdf.toString('latin1');
    expect(latin).toContain('0.725 0.110 0.110 rg'); // 易错红 #B91C1C
    expect(latin).toContain('0.114 0.306 0.847 rg'); // 术语蓝 #1D4ED8
    const { text } = await extractPdfText(pdf);
    expect(text.replace(/\s+/g, '')).toContain('【易错】不要混淆先验与后验');
  });

  it('长材料跨页时不丢行，页数大于 1', async () => {
    const long = `# 长提纲\n\n${Array.from({ length: 120 }, (_, i) => `- 第 ${i + 1} 条复习要点：间隔重复依赖遗忘曲线与主动回忆`).join('\n')}`;
    const buf = renderPdf(long);
    const { pages, text } = await extractPdfText(buf);
    expect(pages).toBeGreaterThan(1);
    expect(text.replace(/\s+/g, '')).toContain('第1条复习要点');
    expect(text.replace(/\s+/g, '')).toContain('第120条复习要点');
  });

  const GRAPHIC_SECTIONS = [
    {
      heading: '奈奎斯特采样定理',
      lead: '题目给带宽求采样率，记住 <e>2fm</e>',
      blocks: [
        { type: 'head', text: '采样条件与频谱关系' },
        { type: 'p', text: '无失真恢复要求 <e>fs ≥ 2fm</e>，<b>fm</b> 是最高频率' },
        {
          type: 'table',
          rows: [
            ['情况', '条件', '后果'],
            ['无混叠', '<e>fs ≥ 2fm</e>', '<b>可完整重建</b>'],
            ['混叠', '<r>fs < 2fm</r>', '<r>频谱重叠</r>'],
          ],
        },
        { type: 'cards', items: ['算例 1 | <e>fm=4kHz</e> → <e>fs=8kHz</e>', '算例 2 | CD 采样率 <e>44.1kHz</e>'] },
        { type: 'red', items: ['低于奈奎斯特率必然混叠，<r>滤波也救不回来</r>'] },
      ],
    },
  ];

  it('图解版式 Markdown 往返解析：提示条、色条小标题、表格、并排卡、红底框和行内色标全部还原', () => {
    const md = outlineToMarkdown('多媒体通信考点提纲', GRAPHIC_SECTIONS);
    expect(md).not.toContain('[术语]');
    const blocks = parseDocBlocks(md);
    const kinds = blocks.map((b) => b.kind);
    expect(kinds).toContain('lead');
    expect(kinds).toContain('h3');
    expect(kinds).toContain('table');
    expect(kinds).toContain('cards');
    expect(kinds).toContain('red');

    const lead = blocks.find((b) => b.kind === 'lead');
    expect(lead && lead.kind === 'lead' ? lead.spans.some((s) => s.color === '047857' && s.text.includes('2fm')) : false).toBe(true);

    const table = blocks.find((b) => b.kind === 'table');
    expect(table && table.kind === 'table' ? table.rows.length : 0).toBe(3);
    expect(table && table.kind === 'table' ? table.rows[1]![1]!.text : '').toBe('fs ≥ 2fm');

    const p = blocks.find((b) => b.kind === 'p');
    expect(p && p.kind === 'p' ? p.spans.some((s) => s.color === '1D4ED8' && s.text === 'fm') : false).toBe(true);

    const cards = blocks.find((b) => b.kind === 'cards');
    expect(cards && cards.kind === 'cards' ? cards.items[0]!.title : '').toBe('算例 1');
  });

  it('图解提纲导出 Word：生成真 w:tbl 表格、表头/红底/灰底底纹与彩色 run，且抽文无标签残留', async () => {
    const md = outlineToMarkdown('多媒体通信考点提纲', GRAPHIC_SECTIONS);
    const docx = await renderDocx(md);
    const zip = await JSZip.loadAsync(docx);
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('w:fill="EEF2F7"');
    expect(xml).toContain('w:fill="FEF2F2"');
    expect(xml).toContain('w:fill="F3F4F6"');
    expect(xml).toContain('<w:tblHeader/>');
    expect(xml).toContain('w:color w:val="047857"');
    expect(xml).not.toContain('&lt;e&gt;');

    const text = await readDocText(docx, 'docx');
    expect(text).toContain('无失真恢复要求');
    expect(text).toContain('可完整重建');
    expect(text).toContain('滤波也救不回来');
    expect(text).toContain('44.1kHz');
  });

  it('图解提纲导出 PDF：画出底纹矩形与彩色文字指令，pdfjs 能抽出表格和卡片文字', async () => {
    const md = outlineToMarkdown('多媒体通信考点提纲', GRAPHIC_SECTIONS);
    const pdf = renderPdf(md);
    const latin = pdf.toString('latin1');
    expect(latin).toContain(' re f'); // 底色矩形
    expect(latin).toContain('0.016 0.471 0.341 rg'); // 绿色 <e> #047857
    const { text } = await extractPdfText(pdf);
    const compact = text.replace(/\s+/g, '');
    expect(compact).toContain('可完整重建');
    expect(compact).toContain('44.1kHz');
    expect(compact).not.toContain('<e>');
  });
});
