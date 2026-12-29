// 预设复习方案（Review Mix Presets）：
// 系统按本人真实数据（错题、到期卡、距上次练习天数、掌握情况）把材料填进三套固定配方，
// 用户三选一即可开始，也可微调步骤；具体材料动态生成、不硬编码。

export type ReviewPresetId = 'balanced' | 'light' | 'intensive';
export type ReviewStepType = 'quiz' | 'mindmap' | 'podcast' | 'compare' | 'cheatsheet' | 'feynman';

export const REVIEW_STEP_TYPES: ReviewStepType[] = [
  'quiz',
  'mindmap',
  'podcast',
  'compare',
  'cheatsheet',
  'feynman',
];

export interface ReviewSourceInput {
  documentId: string;
  title: string;
  subject: string | null;
  deckId: string | null;
  dueCards: number;
  cardCount: number;
  accuracy: number | null;
  daysSince: number | null;
  weakCount: number;
  priority: number;
}

export interface DerivedDocLite {
  id: string;
  kind: string;
  title: string;
}

export interface ReviewStep {
  key: string;
  type: ReviewStepType;
  typeLabel: string;
  actionLabel: string;
  documentId: string;
  documentTitle: string;
  subject: string | null;
  targetDocId: string | null;
  deckId: string | null;
  reason: string;
  estMinutes: number;
  count: number;
}

export interface ReviewPreset {
  id: ReviewPresetId;
  name: string;
  tagline: string;
  badge: string | null;
  recommended: boolean;
  estMinutes: number;
  steps: ReviewStep[];
}

const DERIVE_SUFFIX: Partial<Record<ReviewStepType, string>> = {
  mindmap: '思维导图',
  compare: '易混对比表',
  cheatsheet: '速记单',
  podcast: '音频播客',
};

const SUFFIX_RE = /\s*·\s*(思维导图|易混对比表|对比表|速记单|音频播客|播客|讲解概览|讲解视频)\s*$/;

export function stripDeriveSuffix(title: string): string {
  return title.replace(SUFFIX_RE, '').trim();
}

function cleanTitle(title: string): string {
  const t = stripDeriveSuffix(title);
  return t.length > 22 ? `${t.slice(0, 22)}…` : t;
}

function findDerivedId(derivedDocs: DerivedDocLite[], sourceTitle: string, type: ReviewStepType): string | null {
  const suffix = DERIVE_SUFFIX[type];
  if (!suffix) return null;
  const base = stripDeriveSuffix(sourceTitle);
  const exact = derivedDocs.find((d) => d.kind === type && d.title === `${base} · ${suffix}`);
  if (exact) return exact.id;
  // 标题被手动改过或截断时按「同 kind + 前缀包含源标题前 12 字」兜底匹配一次
  const prefix = base.slice(0, 12);
  if (prefix.length >= 4) {
    const fuzzy = derivedDocs.find((d) => d.kind === type && stripDeriveSuffix(d.title).startsWith(prefix));
    if (fuzzy) return fuzzy.id;
  }
  return null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function buildReviewPresets(input: {
  sources: ReviewSourceInput[];
  derivedDocs: DerivedDocLite[];
  dailyMinutes: number;
}): ReviewPreset[] {
  const { derivedDocs, dailyMinutes } = input;
  const sources = [...input.sources].sort((a, b) => b.priority - a.priority);
  if (sources.length === 0) return [];

  const budget = clamp(dailyMinutes, 15, 180);
  // 以 30 分钟预算为基准缩放：15–20 分钟轻量（约 0.65 倍），30 分钟标准（1 倍），60 分钟深度（约 1.6 倍封顶）
  const ratio = clamp(budget / 30, 0.6, 1.6);
  const mins = (base: number) => Math.max(1, Math.round(base * ratio));
  const count = (base: number) => Math.max(3, Math.round(base * ratio));

  const main = sources[0]!;
  const second = sources.find((s) => s.documentId !== main.documentId) ?? main;
  // 播客优先挑学过一段时间的材料（间隔 1–6 天最适合听回顾），否则用主材料
  const podcastSrc =
    sources.find((s) => s.daysSince !== null && s.daysSince >= 1 && s.daysSince <= 7) ?? main;

  const step = (
    key: string,
    type: ReviewStepType,
    meta: { typeLabel: string; actionLabel: string; estMinutes: number; reason: string; count?: number },
    src: ReviewSourceInput,
  ): ReviewStep => ({
    key,
    type,
    typeLabel: meta.typeLabel,
    actionLabel: meta.actionLabel,
    documentId: src.documentId,
    documentTitle: cleanTitle(src.title),
    subject: src.subject,
    targetDocId: type === 'quiz' || type === 'feynman' ? null : findDerivedId(derivedDocs, src.title, type),
    deckId: type === 'quiz' || type === 'feynman' ? src.deckId : null,
    reason: meta.reason,
    estMinutes: meta.estMinutes,
    count: meta.count ?? 0,
  });

  const weakTotal = sources.reduce((s, x) => s + x.weakCount, 0);
  const withAcc = sources.filter((s) => s.accuracy !== null);
  const avgAcc = withAcc.length ? withAcc.reduce((s, x) => s + (x.accuracy ?? 0), 0) / withAcc.length : null;
  const untested = sources.filter((s) => s.accuracy === null).length;

  const recommendedId: ReviewPresetId =
    weakTotal >= 3 || (avgAcc !== null && avgAcc < 65)
      ? 'intensive'
      : weakTotal === 0 && untested === 0 && avgAcc !== null && avgAcc >= 85
        ? 'light'
        : 'balanced';

  const presets: Omit<ReviewPreset, 'recommended'>[] = [
    {
      id: 'balanced',
      name: '均衡提分包',
      tagline: '先理框架再自测，日常标准复习',
      badge: '推荐搭配',
      estMinutes: 0,
      steps: [
        step('b-mindmap', 'mindmap', {
          typeLabel: '思维导图',
          actionLabel: '看结构',
          estMinutes: mins(3),
          reason: `收起细枝凭记忆展开《${cleanTitle(main.title)}》分支`,
        }, main),
        step('b-compare', 'compare', {
          typeLabel: '易混对比表',
          actionLabel: '辨易混',
          estMinutes: mins(3),
          reason: `遮住答案列辨析《${cleanTitle(second.title)}》考点`,
        }, second),
        step('b-quiz', 'quiz', {
          typeLabel: '刷题自测',
          actionLabel: '做题检验',
          estMinutes: mins(10),
          count: count(8),
          reason: main.deckId
            ? `用 ${main.dueCards > 0 ? `${main.dueCards} 张到期卡或` : ''}薄弱题检验效果，计入掌握画像`
            : `还没测过这篇，出 ${count(8)} 道题摸底`,
        }, main),
      ],
    },
    {
      id: 'light',
      name: '碎片轻松包',
      tagline: '听播客、扫速记，通勤睡前不费脑',
      badge: '碎片时间',
      estMinutes: 0,
      steps: [
        step('l-podcast', 'podcast', {
          typeLabel: '音频播客',
          actionLabel: '听回顾',
          estMinutes: mins(6),
          reason: `听《${cleanTitle(podcastSrc.title)}》双人对谈，可开提问后自动暂停思考`,
        }, podcastSrc),
        step('l-cheatsheet', 'cheatsheet', {
          typeLabel: '一页速记单',
          actionLabel: '快扫背',
          estMinutes: mins(4),
          reason: `隐藏加粗关键词默背《${cleanTitle(podcastSrc.title)}》核心点`,
        }, podcastSrc),
        step('l-quiz', 'quiz', {
          typeLabel: '迷你快测',
          actionLabel: '快验收',
          estMinutes: mins(3),
          count: 3,
          reason: '只听看不做题也可以取消勾选本步；做 3 道快速验证记忆',
        }, podcastSrc),
      ],
    },
    {
      id: 'intensive',
      name: '薄弱攻坚包',
      tagline: '辨析易混、复述讲透、重做错题',
      badge: '考前冲刺',
      estMinutes: 0,
      steps: [
        step('i-compare', 'compare', {
          typeLabel: '易混对比表',
          actionLabel: '辨易混',
          estMinutes: mins(4),
          reason: `先遮住对比列，把《${cleanTitle(main.title)}》易混点分清楚`,
        }, main),
        step('i-feynman', 'feynman', {
          typeLabel: '费曼复述',
          actionLabel: '讲出来',
          estMinutes: mins(4),
          count: Math.min(4, count(2)),
          reason: '不给选项，用自己的话把原理讲明白，再对照答案要点自评',
        }, main),
        step('i-quiz', 'quiz', {
          typeLabel: '刷题自测',
          actionLabel: '错题检验',
          estMinutes: mins(10),
          count: count(10),
          reason: weakTotal > 0 ? `优先重练 ${weakTotal} 处未消化错题，再补薄弱题` : '跨章节交错自测，找出还没吃透的点',
        }, main),
      ],
    },
  ];

  return presets.map((p) => ({
    ...p,
    recommended: p.id === recommendedId,
    estMinutes: p.steps.reduce((s, x) => s + x.estMinutes, 0),
  }));
}
