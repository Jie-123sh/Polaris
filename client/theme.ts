// 全站视觉 token，页面里不写死色值和间距
// 改这里就能整体换肤，也是报告 UI/UX 一节的设计依据
// 2026-12 换肤：新中式疗愈 / 草本风（暖米白底 + 鼠尾草绿主色 + 暖驼强调 + 大圆角白卡）

export const colors = {
  bg: '#F9F8F5',
  surface: '#FFFFFF',
  surfaceAlt: '#F2F1EC',
  primary: '#8EAD88',
  primaryDeep: '#6A8A66',
  primarySoft: '#EAF2E7',
  primaryPressed: '#DEE9DA',
  accent: '#C3B39B',
  accentDeep: '#A8967E',
  accentSoft: '#F1ECE3',
  text: '#2B2A26',
  textMuted: '#8A8780',
  border: '#ECE9E2',
  success: '#6A8A66',
  successSoft: '#EAF2E7',
  danger: '#C06057',
  dangerDeep: '#A44E45',
  dangerSoft: '#FAECEA',
  warning: '#B08543',
  warningSoft: '#F8F0E1',
  tabBg: '#FDFCFA',
  tabInactive: '#ADA9A0',
  white: '#FFFFFF',
  scrim: 'rgba(40, 38, 34, 0.35)',
  shadow: 'rgba(60, 55, 45, 0.08)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
} as const;

export const fontSize = {
  caption: 12,
  body: 15,
  title: 18,
  heading: 22,
  display: 32,
} as const;