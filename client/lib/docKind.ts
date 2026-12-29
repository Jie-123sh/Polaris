import type { Ionicons } from '@expo/vector-icons';
import type { DocKind } from './types';

type IconName = keyof typeof Ionicons.glyphMap;

export const DOC_KIND_META: Record<
  string,
  { label: string; short: string; icon: IconName; color: string; bg: string }
> = {
  outline: { label: '学习提纲', short: '提纲', icon: 'document-text-outline', color: '#2F5BEA', bg: '#E8EEFF' },
  search: { label: '检索问答', short: '检索', icon: 'search-outline', color: '#16A34A', bg: '#E7F7EC' },
  mindmap: { label: '思维导图', short: '导图', icon: 'git-network-outline', color: '#7C3AED', bg: '#F1EBFF' },
  compare: { label: '易混对比表', short: '对比', icon: 'git-compare-outline', color: '#0891B2', bg: '#E0F7FA' },
  cheatsheet: { label: '一页速记单', short: '速记', icon: 'flash-outline', color: '#B45309', bg: '#FEF3C7' },
  podcast: { label: '音频播客', short: '播客', icon: 'headset-outline', color: '#DB2777', bg: '#FCE7F3' },
  video: { label: '讲解视频概览', short: '概览', icon: 'play-circle-outline', color: '#EA580C', bg: '#FFEDD5' },
};

export function kindMeta(kind: string) {
  return DOC_KIND_META[kind] ?? DOC_KIND_META.outline!;
}

export function isSourceDoc(kind: string): boolean {
  return kind === 'outline' || kind === 'search';
}

export const DERIVE_ITEMS: {
  type: 'mindmap' | 'compare' | 'cheatsheet' | 'podcast' | 'video';
  kind: DocKind;
  label: string;
  desc: string;
  icon: IconName;
  color: string;
  bg: string;
}[] = [
  { type: 'mindmap', kind: 'mindmap', label: '思维导图', desc: '层级分支看图谱', icon: 'git-network-outline', color: '#7C3AED', bg: '#F1EBFF' },
  { type: 'compare', kind: 'compare', label: '易混对比表', desc: '4 维对照记区别', icon: 'git-compare-outline', color: '#0891B2', bg: '#E0F7FA' },
  { type: 'cheatsheet', kind: 'cheatsheet', label: '一页速记单', desc: '结论+术语一页背', icon: 'flash-outline', color: '#B45309', bg: '#FEF3C7' },
  { type: 'podcast', kind: 'podcast', label: '音频播客', desc: '双人对谈听着学', icon: 'headset-outline', color: '#DB2777', bg: '#FCE7F3' },
  { type: 'video', kind: 'video', label: '讲解概览', desc: '配音幻灯片微课', icon: 'play-circle-outline', color: '#EA580C', bg: '#FFEDD5' },
];
