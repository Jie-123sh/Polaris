import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { detectDocKind, readDocText } from '../src/services/doc/read';

/** 现场拼一个最小 docx / pptx，只为验证抽文规则，不引入二进制样本文件 */
async function makeDocx(paragraphs: string[]): Promise<Buffer> {
  const xml = `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="x"><w:body>${paragraphs
    .map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`)
    .join('')}</w:body></w:document>`;
  const zip = new JSZip();
  zip.file('word/document.xml', xml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function makePptx(slides: string[][]): Promise<Buffer> {
  const zip = new JSZip();
  slides.forEach((paras, i) => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:a="a"><p:cSld><p:spTree><p:sp><p:txBody>${paras
      .map((t) => `<a:p><a:r><a:t>${t}</a:t></a:r></a:p>`)
      .join('')}</p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;
    zip.file(`ppt/slides/slide${i + 1}.xml`, xml);
  });
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('detectDocKind', () => {
  it('按扩展名认出三种格式', () => {
    expect(detectDocKind('讲义.pdf', 'application/octet-stream')).toBe('pdf');
    expect(detectDocKind('笔记.DOCX', '')).toBe('docx');
    expect(detectDocKind('slides.pptx', '')).toBe('pptx');
  });

  it('扩展名不可靠时退回 mime', () => {
    expect(detectDocKind('blob', 'application/pdf')).toBe('pdf');
  });

  it('旧版 doc/ppt 单独标出来，交给上层给提示', () => {
    expect(detectDocKind('老笔记.doc', 'application/msword')).toBe('doc');
    expect(detectDocKind('老课件.ppt', '')).toBe('ppt');
  });

  it('图片不是文档', () => {
    expect(detectDocKind('page.jpg', 'image/jpeg')).toBeNull();
  });
});

describe('readDocText', () => {
  it('docx 按段落换行，不残留标签', async () => {
    const buf = await makeDocx(['React 状态管理', 'useState 返回一个值和一个更新函数。']);
    const text = await readDocText(buf, 'docx');
    expect(text).toBe('React 状态管理\nuseState 返回一个值和一个更新函数。');
    expect(text).not.toContain('<w:');
  });

  it('pptx 按页码顺序拼，不受文件系统顺序影响', async () => {
    const buf = await makePptx([['第一页标题'], ['第二页标题']]);
    const text = await readDocText(buf, 'pptx');
    expect(text.indexOf('第一页')).toBeLessThan(text.indexOf('第二页'));
  });

  it('压缩空白：段落之间最多一个空行', async () => {
    const buf = await makeDocx(['标题', '', '', '', '正文']);
    const text = await readDocText(buf, 'docx');
    expect(text).toBe('标题\n\n正文');
  });

  it('文件坏了抛 422 而不是让进程报 500', async () => {
    const buf = Buffer.from('这不是 zip');
    await expect(readDocText(buf, 'docx')).rejects.toMatchObject({ status: 422, code: 'DOC_UNREADABLE' });
  });

  it('改后缀名的 PDF 抛 422 而不是让进程报 500', async () => {
    const buf = Buffer.from('not a pdf');
    await expect(readDocText(buf, 'pdf')).rejects.toMatchObject({ status: 422, code: 'DOC_UNREADABLE' });
  });
});
