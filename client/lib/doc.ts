import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { API_BASE_URL, api, loadToken } from './api';
import type { SearchResult } from './types';

export type ExportFormat = 'md' | 'docx' | 'pdf' | 'txt';

// 与后端 export.ts 同步的五色语义色（来源：《AI 提示词模板 · 图解提纲》）
export const POINT_TAG_COLORS: Record<string, string> = {
  术语: '#5F7C5B',
  要点: '#6F8A78',
  易错: '#B5564B',
  数字: '#9C8AA5',
  考点: '#A98C4E',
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

  // 原生端把文本写成真正的 .md 文件再走系统分享
  const localUri = await writeCacheFile(filename);
  await FileSystem.writeAsStringAsync(localUri, markdown);
  await shareLocalFile(localUri, 'text/markdown', title);
  return 'shared';
}

const EXPORT_MIME: Record<ExportFormat, string> = {
  md: 'text/markdown',
  txt: 'text/plain',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
};

const EXPORT_UTI: Record<ExportFormat, string> = {
  md: 'public.plain-text',
  txt: 'public.plain-text',
  docx: 'org.openxmlformats.wordprocessingml.document',
  pdf: 'com.adobe.pdf',
};

function cacheDirOrThrow(): string {
  if (!FileSystem.cacheDirectory) throw new Error('当前设备存储目录不可用，请重启应用后重试');
  return FileSystem.cacheDirectory;
}

async function writeCacheFile(name: string): Promise<string> {
  return `${cacheDirOrThrow()}${name}`;
}

async function shareLocalFile(uri: string, mimeType: string, dialogTitle: string, format?: ExportFormat) {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('当前设备不支持系统文件分享，请使用网页版导出');
  }
  await Sharing.shareAsync(uri, {
    mimeType,
    dialogTitle,
    UTI: format ? EXPORT_UTI[format] : 'public.plain-text',
  });
}

/** 从后端下载指定格式的导出文件；Web 直接保存到下载目录，原生端下载真实文件后调系统分享 */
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

  const token = await loadToken();
  const targetUri = await writeCacheFile(`${Date.now()}-${sanitize(doc.title)}.${format}`);
  const result = await FileSystem.downloadAsync(
    `${API_BASE_URL}/documents/${doc.id}/export?format=${format}`,
    targetUri,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  );
  if (result.status !== 200) {
    throw new Error(`导出失败（服务器返回 ${result.status}）`);
  }
  await shareLocalFile(result.uri, EXPORT_MIME[format], `导出 ${doc.title}`, format);
  return 'shared';
}

export function sanitize(name: string): string {
  return name.replace(/[\\/:*?"<>|\n\r]/g, '_').trim().slice(0, 60) || 'document';
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
