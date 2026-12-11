export type CardType = 'mc' | 'blank';

export interface User {
  id: string;
  email: string;
  nickname: string;
  createdAt: string;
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
  deck: { id: string; title: string };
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
  deckId: string;
  deckTitle: string;
  kind: 'material' | 'card';
  label: string;
  snippet: string;
  score: number;
}

export interface SearchResult {
  query: string;
  answer: string | null;
  citations: number[];
  hits: SearchHit[];
  provider: 'ai' | 'fallback';
  tookMs: number;
}

/** 存下来的提纲 / 检索问答 */
export interface DocumentSummary {
  id: string;
  title: string;
  kind: 'outline' | 'search';
  preview: string;
  charCount: number;
  createdAt: string;
  updatedAt: string;
  deck: { id: string; title: string } | null;
}

export interface DocumentDetail {
  id: string;
  title: string;
  kind: 'outline' | 'search';
  content: string;
  createdAt: string;
  updatedAt: string;
  deck: { id: string; title: string } | null;
}
