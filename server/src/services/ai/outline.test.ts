import { describe, expect, it } from 'vitest';
import { cleanOutlineTitle, normalizeSections, splitSourceForOutline } from './outline';

describe('图解块清洗 normalizeSections', () => {
  it('容错跳过坏 block，自动补齐兼容 points', () => {
    const sections = normalizeSections([
      {
        heading: '<b>采样定理</b>',
        lead: '抓 2fm',
        blocks: [
          { type: 'p', text: '条件 <e>fs ≥ 2fm</e>' },
          { type: 'table', rows: [['A', 'B'], ['1', '2']] },
          { type: 'unknown-type', text: '忽略我' },
          { type: 'table', rows: [] },
          { type: 'red', items: ['易错点'] },
        ],
      },
    ]);
    expect(sections[0]!.heading).toBe('采样定理');
    expect(sections[0]!.blocks!.map((b) => b.type)).toEqual(['p', 'table', 'red']);
    expect(sections[0]!.points!.length).toBeGreaterThan(0);
  });
});

describe('提纲标题清洗（自动生成标题不带分段后缀）', () => {
  it('去掉模型从分段说明带出的「（第1段）」等后缀', () => {
    expect(cleanOutlineTitle('CS380FZ 多媒体通信复习提纲（第1段）')).toBe('CS380FZ 多媒体通信复习提纲');
    expect(cleanOutlineTitle('移动应用开发 - 第2段')).toBe('移动应用开发');
    expect(cleanOutlineTitle('Outline (Part 1)')).toBe('Outline');
    expect(cleanOutlineTitle('多媒体通信')).toBe('多媒体通信');
  });
});

describe('提纲材料分段送模型（不再只送前 6000 字）', () => {
  it('5 万字以内的材料一次性整段送模型，不截断', () => {
    const text = '第'.repeat(48_000);
    const chunks = splitSourceForOutline(text);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toHaveLength(48_000);
  });

  it('超长材料按换行切多段并带少量重叠，拼接后覆盖到结尾', () => {
    const line = '这是一行包含具体参数与阈值的讲义正文，用来验证分段边界不会切在段落中间。\n';
    const text = line.repeat(5_000); // 约 18 万字
    const chunks = splitSourceForOutline(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (let i = 0; i < chunks.length; i += 1) {
      expect(chunks[i]!.length).toBeLessThanOrEqual(45_000);
      if (i < chunks.length - 1) {
        // 下一段以本段末尾 300 字开头（重叠防边界遗漏），且切点紧贴换行处
        expect(chunks[i + 1]!.startsWith(chunks[i]!.slice(-300))).toBe(true);
      }
    }
    expect(chunks[0]!).toBe(text.slice(0, chunks[0]!.length));
    expect(chunks[chunks.length - 1]).toContain(text.slice(-50));
  });
});
