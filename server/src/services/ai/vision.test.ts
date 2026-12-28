import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { SOLVE_SYSTEM_PROMPT, buildSolvePrompt } from './prompts';
import { normalizeSolve, prepareLanguageCache, resolveVisionConfig } from './vision';

describe('拍照学习结果归一化', () => {
  it('笔记页不再把长原文塞进题干，且 steps/answer 强制留空、清洗不适合自动判分的卡', () => {
    const longText = '函数\n常用函数（fx）\n条件函数if\nif（【验证条件】，（真值），（假值））\nVLOOKUP 查找值，查找范围，返回值的列数，0 精确匹配';
    const res = normalizeSolve(
      {
        contentType: 'notes',
        question: longText,
        hints: ['多余提示'],
        steps: ['多余步骤'],
        answer: '多余答案',
        knowledge: ['Excel函数', '条件判断'],
        rawText: longText,
        summary: { title: 'Excel 常用函数', points: ['IF 三参数：条件、真值、假值', 'VLOOKUP 最后一参 0 精确 1 近似'] },
        suggestedCards: [
          { type: 'blank', prompt: 'IF 第一参数是____', options: [], answer: '验证条件', explanation: '来源：if 段' },
          { type: 'blank', prompt: '太长的问题____', options: [], answer: '这是一个超过四十个字的冗长答案用来验证服务端会把不适合填空自动判分的卡直接过滤掉避免误伤', explanation: '' },
          { type: 'mc', prompt: 'VLOOKUP 精确匹配填什么？', options: ['0', '1', '0'], answer: '0', explanation: '' },
          { type: 'mc', prompt: '没有有效选项的卡', options: ['', ''], answer: 'X', explanation: '' },
        ],
        candidates: [],
      },
      { provider: 'vision', startedAt: Date.now() },
    );

    expect(res.contentType).toBe('notes');
    expect(res.question).toBe('Excel 常用函数');
    expect(res.rawText).toBe(longText);
    expect(res.steps).toEqual([]);
    expect(res.answer).toBe('');
    expect(res.hints).toEqual([]);
    expect(res.summary?.points).toHaveLength(2);
    expect(res.suggestedCards).toHaveLength(2);
    expect(res.suggestedCards.find((c) => c.type === 'mc')?.options).toEqual(['0', '1']);
  });

  it('旧格式字符串 steps 自动包成带小标题对象；不足两题的多题回退为单题', () => {
    const res = normalizeSolve(
      {
        contentType: 'multi_question',
        question: '求 2+3',
        hints: ['先算加法', '核对结果', '检查符号', '第四条多余'],
        steps: ['把 2 和 3 相加', '2+3=5'],
        answer: '5',
        knowledge: [],
        rawText: '2+3',
        suggestedCards: [{ type: 'mc', prompt: '2 加 3 等于多少？', options: ['4', '6', '5'], answer: '5', explanation: '' }],
        candidates: [{ label: '题1', text: '2+3' }],
      },
      { provider: 'text', startedAt: Date.now(), fallbackText: '2+3' },
    );

    expect(res.contentType).toBe('question');
    expect(res.candidates).toEqual([]);
    expect(res.hints).toHaveLength(3);
    expect(res.steps).toEqual([
      { title: '第 1 步', detail: '把 2 和 3 相加' },
      { title: '第 2 步', detail: '2+3=5' },
    ]);
    expect(res.suggestedCards[0]?.options[0]).toBe('5');
    expect(res.suggestedCards[0]?.options).toEqual(['5', '4', '6']);
  });

  it('提示词已去掉「笔记留空答案且不拆卡」的旧规则，明确输出 hints 和短答案自测卡', () => {
    expect(SOLVE_SYSTEM_PROMPT).not.toContain('steps 与 answer 留空');
    expect(SOLVE_SYSTEM_PROMPT).toContain('suggestedCards');
    expect(SOLVE_SYSTEM_PROMPT).toContain('hints');
    expect(buildSolvePrompt('notes')).toContain('contentType 必须取 notes');
  });
});

describe('视觉模型配置与 OCR 语言包缓存', () => {
  const baseAi = { enabled: true, baseUrl: 'https://api.deepseek.com/v1', apiKey: 'text-key', visionModel: '', visionBaseUrl: 'https://api.deepseek.com/v1', visionApiKey: 'text-key' };

  it('未显式配置 AI_VISION_MODEL 时不拿文本模型读图，直接返回 null 走本地 OCR', () => {
    expect(resolveVisionConfig(baseAi)).toBeNull();
    expect(resolveVisionConfig({ ...baseAi, enabled: false, visionModel: 'glm-4v-flash' })).toBeNull();
  });

  it('显式配置 AI_VISION_MODEL 后优先使用独立视觉供应商参数，未填则回落全局 baseUrl/key', () => {
    expect(resolveVisionConfig({ ...baseAi, visionModel: 'glm-4v-flash' })).toEqual({
      model: 'glm-4v-flash',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'text-key',
    });
    expect(resolveVisionConfig({ ...baseAi, visionModel: 'glm-4v-flash', visionBaseUrl: 'https://open.bigmodel.cn/api/paas/v4', visionApiKey: 'vision-key' })).toEqual({
      model: 'glm-4v-flash',
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      apiKey: 'vision-key',
    });
  });

  it('预置 .gz 语言包原地解压成缓存，已有缓存不覆盖且目录不存在时自动创建', () => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ocr-cache-')), 'nested', '.ocr');
    try {
      fs.mkdirSync(dir, { recursive: true });
      const raw = Buffer.from('fake-traineddata-binary');
      fs.writeFileSync(path.join(dir, 'chi_sim.traineddata.gz'), gzipSync(raw));
      fs.writeFileSync(path.join(dir, 'eng.traineddata.gz'), gzipSync(Buffer.from('old-eng')));
      fs.writeFileSync(path.join(dir, 'eng.traineddata'), Buffer.from('keep-me'));
      prepareLanguageCache(dir);
      expect(fs.readFileSync(path.join(dir, 'chi_sim.traineddata')).toString()).toBe(raw.toString());
      expect(fs.readFileSync(path.join(dir, 'eng.traineddata')).toString()).toBe('keep-me');
    } finally {
      fs.rmSync(path.dirname(path.dirname(dir)), { recursive: true, force: true });
    }
  });
});
