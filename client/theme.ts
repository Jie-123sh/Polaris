// 全站视觉 token，页面里不写死色值和间距
// 改这里就能整体换肤，也是报告 UI/UX 一节的设计依据

export const colors = {
  bg: '#F6F7FB',
  surface: '#FFFFFF',
  primary: '#2F5BEA',
  primarySoft: '#E8EEFF',
  text: '#12172A',
  textMuted: '#6B7280',
  border: '#E4E7EF',
  success: '#16A34A',
  successSoft: '#E7F7EC',
  danger: '#DC2626',
  dangerSoft: '#FDECEC',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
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
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const fontSize = {
  caption: 12,
  body: 15,
  title: 18,
  heading: 22,
  display: 32,
} as const;
