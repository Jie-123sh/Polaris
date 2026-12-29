export type CardType = 'mc' | 'blank';

export interface User {
  id: string;
  account?: string | null;
  email: string;
  nickname: string;
  createdAt: string;
  guest: boolean;
  reviewPreset?: string;
  reviewTypes?: string[];
  dailyMinutes?: number;
  reviewMindmapRecall?: boolean;
  reviewCompareMask?: boolean;
  reviewCheatsheetMask?: boolean;
  reviewPodcastPause?: boolean;
  preferredLanguage?: 'zh' | 'en';
  uiPrefs?: Record<string, unknown>;
}

export interface Card {
  id: string;
  type: CardType;
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
  dueAt: string;
  intervalDays: number;
  repetitions: number;
  easiness: number;
}

export interface DeckSummary {
  id: string;
  title: string;
  language?: 'zh' | 'en';
  cardCount: number;
  dueCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Deck extends Omit<DeckSummary, 'cards'> {
  cards: Card[];
}

export interface ReviewCard {
  id: string;
  deckId: string;
  deckTitle: string;
  type: CardType;
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
  dueAt: string;
}

export interface WrongItem {
  id: string;
  wrongCount: number;
  lastWrongAt: string;
  resolved: boolean;
  card: Pick<Card, 'id' | 'type' | 'prompt' | 'options' | 'answer' | 'explanation'>;
  deck: { id: string; title: string; language?: 'zh' | 'en' };
}

export interface Stats {
  decks: number;
  cards: number;
  dueToday: number;
  attempts: number;
  accuracy: number;
  openWrongItems: number;
  last7Days: { date: string; answered: number; correct: number }[];
}

export interface AttemptItemResult {
  cardId: string;
  prompt: string;
  given: string;
  correct: boolean;
  answer: string;
  explanation: string;
  nextDueAt: string;
  intervalDays: number;
}

export interface AttemptResult {
  attempt: {
    id: string;
    deckId: string;
    score: number;
    total: number;
    accuracy: number;
    finishedAt: string | null;
  };
  items: AttemptItemResult[];
  skippedCount?: number; // 本次主动跳过未判分的题数
}

/** 社区问答 */
export interface QuestionSummary {
  id: string;
  title: string;
  body: string;
  resolved: boolean;
  createdAt: string;
  author: { id: string; nickname: string };
  answerCount: number;
  mine: boolean;
}

export interface QuestionAnswerItem {
  id: string;
  body: string;
  accepted: boolean;
  createdAt: string;
  author: { id: string; nickname: string };
  mine: boolean;
}

export interface QuestionDetail extends Omit<QuestionSummary, 'answerCount'> {
  answers: QuestionAnswerItem[];
}

/** AI 检索：在自己账号下的卡组材料里找，配了模型才有归纳答案 */
export interface SearchHit {
  index: number;
  kind: 'outline' | 'material' | 'card';
  documentId: string | null;
  deckId: string | null;
  label: string;
  snippet: string;
  score: number;
}

export interface SearchResult {
  query: string;
  answer: string | null;
  citations: number[];
  hits: SearchHit[];
  mode?: 'material-ai' | 'general-ai' | 'search-only' | 'fallback';
  provider: 'ai' | 'fallback';
  tookMs: number;
}

/** 存下来的提纲 / 检索问答 */
export type DocKind = 'outline' | 'search' | 'mindmap' | 'compare' | 'cheatsheet' | 'podcast' | 'video';

export interface DocumentSummary {
  id: string;
  title: string;
  originalTitle?: string;
  kind: DocKind;
  subject: string | null;
  preview: string;
  charCount: number;
  createdAt: string;
  updatedAt: string;
  deck: { id: string; title: string } | null;
  language?: 'zh' | 'en';
}

export interface DocumentDetail {
  id: string;
  title: string;
  kind: DocKind;
  subject: string | null;
  content: string;
  createdAt: string;
  updatedAt: string;
  deck: { id: string; title: string } | null;
  language?: 'zh' | 'en';
}

/** 个人提纲库：库里每篇都带自己的练习数据 */
export interface LibraryDoc {
  id: string;
  title: string;
  kind: DocKind;
  subject: string | null;
  charCount: number;
  updatedAt: string;
  deckId: string | null;
  cardCount: number;
  dueCards: number;
  attemptCount: number;
  accuracy: number | null;
  lastPracticedAt: string | null;
  daysSince: number | null;
  mastery: number | null;
}

export interface LibraryDeck {
  id: string;
  title: string;
  cardCount: number;
  dueCards: number;
  accuracy: number | null;
}

export interface LibrarySubject {
  name: string;
  count: number;
  dueCards: number;
  documents: LibraryDoc[];
  decks?: LibraryDeck[];
}

export interface Library {
  subjects: LibrarySubject[];
  summary: {
    documents: number;
    subjects: number;
    practiced: number;
    dueCards: number;
    untested: number;
    avgAccuracy: number | null;
  };
}

/** 复习方向：按本人数据算出来的「今天该看什么」，具体到错在哪、哪几节 */
export interface FocusItem {
  documentId: string;
  title: string;
  subject: string | null;
  reason: string;
  short: string;
  action: 'read' | 'practice';
  priority: number;
  mastery: number | null;
  accuracy: number | null;
  dueCards: number;
  cardCount: number;
  daysSince: number | null;
  sections: string[];
  weakPoints: string[];
}

export type ReviewPresetId = 'balanced' | 'light' | 'intensive';
export type ReviewStepType = 'quiz' | 'mindmap' | 'podcast' | 'compare' | 'cheatsheet' | 'feynman';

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

export interface FocusPlan {
  headline: string;
  items: FocusItem[];
  summary: {
    documents: number;
    dueCards: number;
    untested: number;
  };
  profile?: LearnerProfile;
  presets?: ReviewPreset[];
}

/** 知识点级学习状态画像（后端 BKT 评估汇总） */
export interface LearnerProfile {
  kpCount: number;
  overallMastery: number;
  testedMastery: number | null;
  distribution: { mastered: number; consolidating: number; weak: number; untested: number };
  weakKps: { id: string; name: string; masteryScore: number; level: string }[];
}

export interface PlanTaskItem {
  id: string;
  knowledgePointId: string;
  kpName: string;
  documentId: string;
  documentTitle: string;
  deckId: string | null;
  type: 'review' | 'relearn' | 'practice' | 'diagnose';
  typeLabel: string;
  title: string;
  reason: string;
  estMinutes: number;
}

export interface StudyPlanResponse {
  plan: { id: string; dailyMinutes: number; days: number };
  headline: string;
  days: { dayIndex: number; date: string; totalMinutes: number; items: PlanTaskItem[] }[];
}
