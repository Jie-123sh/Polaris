import { describe, expect, it } from 'vitest';
import {
  buildDeriveTitle,
  cleanMindmapMarkdown,
  fallbackCompare,
  fallbackMindmap,
  fallbackVideo,
  normalizeCheatsheetMarkdown,
  normalizeCompareMarkdown,
  podcastToMarkdown,
  videoToMarkdown,
} from './derive';

const SAMPLE = `# 采样定理

## 奈奎斯特采样定理
- 采样频率 fs ≥ 2fm 才能无失真恢复
- 低于奈奎斯特频率会产生混叠

## 均匀量化与编码
- 均匀量化步长 Δ 固定，信噪比随位数提升约 6dB/位
- 非均匀量化改善小信号量化信噪比

| 量化方式 | 步长特点 |
| --- | --- |
| 均匀量化 | 固定步长 |
| 非均匀量化 | 小信号步长小 |`;

describe('学习包衍生材料 derive', () => {
  it('衍生标题拼接幂等：重复对衍生文档生成不会叠后缀', () => {
    expect(buildDeriveTitle('多媒体通信', 'mindmap')).toBe('多媒体通信 · 思维导图');
    expect(buildDeriveTitle('多媒体通信 · 思维导图', 'compare')).toBe('多媒体通信 · 易混对比表');
    expect(buildDeriveTitle('多媒体通信 · 速记单', 'podcast')).toBe('多媒体通信 · 音频播客');
  });

  it('思维导图清洗：剥掉围栏和寒暄、截断长句、保留层级缩进', () => {
    const raw = '好的，以下是思维导图：\n```markdown\n# 多媒体通信\n## 采样定理\n- 奈奎斯特采样条件 fs 大于等于两倍最高频率且满足带限条件才能无失真恢复\n  - 混叠\n| a | b |\n|---|---|\n## 编码\n- 均匀量化\n- 非均匀量化\n```';
    const out = cleanMindmapMarkdown(raw, '多媒体通信');
    const lines = out.split('\n');
    expect(lines[0]).toBe('# 多媒体通信');
    expect(out).not.toContain('```');
    expect(out).not.toContain('|');
    expect(out).toContain('  - 混叠');
    expect(lines.find((l) => l.startsWith('- 奈奎斯特'))!.length).toBeLessThanOrEqual(30);
  });

  it('思维导图本地兜底：从提纲标题与要点抽出一级分支', () => {
    const md = fallbackMindmap('采样定理', SAMPLE);
    expect(md.startsWith('# 采样定理')).toBe(true);
    expect(md).toContain('## 奈奎斯特采样定理');
    expect(md).toContain('## 均匀量化与编码');
    expect(md.split('\n').filter((l) => l.startsWith('- ')).length).toBeGreaterThanOrEqual(4);
  });

  it('对比表规整：跳过原表头与分隔行，统一四列并保留坑点列表', () => {
    const raw = `| 项目 | 定义 | 区别 |\n| --- | --- | --- |\n| 均匀量化 | 固定步长 | 大信号好 |\n| 非均匀量化 | 压缩扩张 | 小信号好 |\n\n## 最容易踩的坑\n- **混叠**是因为采样率不够\n- 位数越多量化信噪比越高`;
    const md = normalizeCompareMarkdown(raw, '多媒体通信');
    const rows = md.split('\n').filter((l) => l.startsWith('|'));
    expect(rows[0]).toContain('一句话记忆');
    expect(rows.length).toBe(4); // 表头 + 分隔 + 2 行数据
    expect(rows[2]).toContain('均匀量化');
    expect(rows[2]!.split('|').length - 2).toBe(4);
    expect(md).toContain('## 最容易踩的坑');
    expect(md).toContain('- 混叠是因为采样率不够');
  });

  it('对比表兜底：无 AI 时也能产出合法四列 Markdown 表格', () => {
    const md = fallbackCompare(SAMPLE, '多媒体通信');
    const rows = md.split('\n').filter((l) => l.startsWith('|'));
    expect(rows.length).toBeGreaterThanOrEqual(4);
    expect(rows[0]).toBe('| 概念 / 对比项 | 核心定义与机制 | 关键区别与适用场景 | 一句话记忆 |');
  });

  it('速记单规范化：去掉原一级标题、补上统一标题并保留术语表格', () => {
    const md = normalizeCheatsheetMarkdown('# 旧标题\n\n## 核心结论速背\n- ' + '重点'.repeat(40), 'MySQL');
    expect(md.startsWith('# MySQL · 一页速记单')).toBe(true);
    expect(md).not.toContain('# 旧标题');
    expect(md.length).toBeLessThan(3800);
  });

  it('音频播客文字稿：主持人/讲师双角色标记清晰', () => {
    const md = podcastToMarkdown('React Hooks', [
      { speaker: 'host', text: '什么是依赖数组？' },
      { speaker: 'expert', text: '它决定副作用什么时候重新执行。' },
    ]);
    expect(md).toContain('# React Hooks · 音频播客');
    expect(md).toContain('**【主持人】** 什么是依赖数组？');
    expect(md).toContain('**【讲师】** 它决定副作用什么时候重新执行。');
  });

  it('讲解视频分镜稿：按序号二级标题分页，带要点与旁白', () => {
    const md = videoToMarkdown('MySQL', [
      { heading: '索引本质', points: ['B+树有序', '减少回表'], narration: '索引就像书的目录。' },
      { heading: '执行计划', points: ['看 type 列'], narration: '用 EXPLAIN 看扫描方式。' },
    ]);
    expect(md).toContain('## 1. 索引本质');
    expect(md).toContain('- B+树有序');
    expect(md).toContain('> 旁白：索引就像书的目录。');
    expect(md).toContain('## 2. 执行计划');
  });

  it('讲解视频兜底：按提纲二级标题拆成幻灯片页', () => {
    const slides = fallbackVideo(SAMPLE, '多媒体通信');
    expect(slides.length).toBeGreaterThanOrEqual(2);
    expect(slides[0]!.heading).toBe('奈奎斯特采样定理');
    expect(slides[0]!.points.length).toBeGreaterThanOrEqual(2);
    expect(slides[0]!.narration).toContain('奈奎斯特采样定理');
  });
});
