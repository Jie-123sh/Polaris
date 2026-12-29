import type { Ionicons } from '@expo/vector-icons';
import type { DocKind } from './types';
import { t } from './i18n';

type IconName = keyof typeof Ionicons.glyphMap;

// 莫兰迪 7 色：学习包各类衍生形态的识别色（与暖米白底同一调性）
// label / short 用 getter 按当前语言实时取值
export const DOC_KIND_META: Record<
  string,
  { label: string; short: string; icon: IconName; color: string; bg: string }
> = {
  outline: { get label() { return t('学习提纲'); }, get short() { return t('提纲'); }, icon: 'document-text-outline', color: '#6F8A78', bg: '#E7EEE2' },
  search: { get label() { return t('检索问答'); }, get short() { return t('检索'); }, icon: 'search-outline', color: '#5F7C5B', bg: '#E7EEE2' },
  mindmap: { get label() { return t('思维导图'); }, get short() { return t('导图'); }, icon: 'git-network-outline', color: '#9C8AA5', bg: '#F0EAF2' },
  compare: { get label() { return t('易混对比表'); }, get short() { return t('对比'); }, icon: 'git-compare-outline', color: '#7F9FA8', bg: '#E8F0F1' },
  cheatsheet: { get label() { return t('一页速记单'); }, get short() { return t('速记'); }, icon: 'flash-outline', color: '#A98C4E', bg: '#F5EEDD' },
  podcast: { get label() { return t('音频播客'); }, get short() { return t('播客'); }, icon: 'headset-outline', color: '#B98584', bg: '#F6E9E8' },
  video: { get label() { return t('讲解视频概览'); }, get short() { return t('概览'); }, icon: 'play-circle-outline', color: '#B8856A', bg: '#F4E9E1' },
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
  { type: 'mindmap', kind: 'mindmap', get label() { return t('思维导图'); }, get desc() { return t('层级分支看图谱'); }, icon: 'git-network-outline', color: '#9C8AA5', bg: '#F0EAF2' },
  { type: 'compare', kind: 'compare', get label() { return t('易混对比表'); }, get desc() { return t('4 维对照记区别'); }, icon: 'git-compare-outline', color: '#7F9FA8', bg: '#E8F0F1' },
  { type: 'cheatsheet', kind: 'cheatsheet', get label() { return t('一页速记单'); }, get desc() { return t('结论+术语一页背'); }, icon: 'flash-outline', color: '#A98C4E', bg: '#F5EEDD' },
  { type: 'podcast', kind: 'podcast', get label() { return t('音频播客'); }, get desc() { return t('双人对谈听着学'); }, icon: 'headset-outline', color: '#B98584', bg: '#F6E9E8' },
  { type: 'video', kind: 'video', get label() { return t('讲解概览'); }, get desc() { return t('配音幻灯片微课'); }, icon: 'play-circle-outline', color: '#B8856A', bg: '#F4E9E1' },
];