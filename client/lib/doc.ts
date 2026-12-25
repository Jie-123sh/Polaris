import { Platform, Share } from 'react-native';
import { api } from './api';
import type { SearchResult } from './types';

export type ExportFormat = 'md' | 'docx' | 'pdf' | 'txt';

// 与后端 export.ts 同步的五色语义色（来源：《AI 提示词模板 · 图解提纲》）
export const POINT_TAG_COLORS: Record<string, string> = {
  术语: '#1D4ED8',
  要点: '#047857',
  易错: '#B91C1C',
  数字: '#5B21B6',
  考点: '#B45309',
};

export function splitPointTag(text: string): { tag: string | null; rest: string } {
  const m = text.match(/^\[(术语|要点|易错|数字|考点)\]\s*/);
  if (!m) return { tag: null, rest: text };
  return { tag: m[1]!, rest: text.slice(m[0].length) };
}

// 提纲与检索结果统一存成 Markdown：App 里能读，导出也是同一种格式

export interface OutlineLike {
  title: string;
  sections: { heading: string; points: string[] }[];
  provider?: 'ai' | 'fallback';
}

export function outlineToMarkdown(outline: OutlineLike, meta: { deckTitle?: string; date?: Date } = {}): string {
  const date = meta.date ?? new Date();
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;

  const lines = [`# ${outline.title}`, ''];
  lines.push(`> ${meta.deckTitle ? `来源卡组：${meta.deckTitle} · ` : ''}生成时间：${stamp}`);
  if (outline.provider === 'fallback') {
    lines.push('> 生成方式：规则归纳（未配置模型）');
  }
  const hasTag = outline.sections.some((s) => s.points.some((p) => splitPointTag(p).tag !== null));
  if (hasTag) {
    lines.push('> 标签颜色：蓝=术语 · 绿=要点 · 红=易错 · 紫=数字 · 橙=考点');
  }
  lines.push('');

  outline.sections.forEach((section, i) => {
    lines.push(`## ${i + 1}. ${section.heading}`, '');
    for (const point of section.points) lines.push(`- ${point}`);
    lines.push('');
  });

  return lines.join('\n').trimEnd() + '\n';
}

export function searchToMarkdown(result: SearchResult): string {
  const stamp = new Date();
  const time = `${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())} ${pad(stamp.getHours())}:${pad(stamp.getMinutes())}`;

  const lines = [`# ${result.query}`, ''];
  const scopeLabel = result.mode === 'general-ai' ? 'AI 直接问答' : result.mode === 'material-ai' ? '我的材料 + AI' : '我的材料检索';
  lines.push(`> 检索范围：${scopeLabel} · ${time} · 命中 ${result.hits.length} 条`);
  lines.push('');

  if (result.answer) {
    lines.push('## 回答', '', result.answer, '');
  } else {
    lines.push('## 回答', '', '（未配置模型，这里只列出命中的原文片段）', '');
  }

  if (result.hits.length > 0) {
    lines.push('## 出处', '');
    for (const hit of result.hits) {
      lines.push(`### [${hit.index}] ${hit.label}`, '', `> ${hit.snippet}`, '');
    }
  }

  return lines.join('\n').trimEnd() + '\n';
}

/** Web 直接下载 .md；真机走系统分享面板（发微信/邮件/存文件都行） */
export async function exportMarkdown(title: string, markdown: string): Promise<'downloaded' | 'shared'> {
  const filename = `${sanitize(title)}.md`;

  if (Platform.OS === 'web') {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  }

  await Share.share({ message: markdown, title: filename });
  return 'shared';
}

/** 从后端下载指定格式的导出文件；Web 直接保存到下载目录，真机退到文本分享 */
export async function exportDocument(
  doc: { id: string; title: string; content: string },
  format: ExportFormat,
): Promise<'downloaded' | 'shared'> {
  if (Platform.OS === 'web') {
    const res = await api.raw(`/documents/${doc.id}/export?format=${format}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${sanitize(doc.title)}.${format}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  }

  // 真机没装 expo-file-system / expo-sharing，二进制文件走系统分享时退为文本
  if (format === 'md') return exportMarkdown(doc.title, doc.content);
  const res = await api.raw(`/documents/${doc.id}/export?format=${format === 'docx' || format === 'pdf' ? 'txt' : format}`);
  const text = (await res.text()).replace(/^﻿/, '');
  await Share.share({ message: text, title: `${sanitize(doc.title)}` });
  return 'shared';
}

export function sanitize(name: string): string {
  return name.replace(/[\\/:*?"<>|\n\r]/g, '_').trim().slice(0, 60) || 'document';
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
