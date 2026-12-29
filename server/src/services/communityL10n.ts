import { prisma } from '../db';
import { env } from '../env';

type Target = 'zh' | 'en';

interface QuestionRow {
  id: string;
  title: string;
  body: string;
  language: string;
  altLanguage: string | null;
  altTitle: string | null;
  altBody: string | null;
}

interface AnswerRow {
  id: string;
  body: string;
  language: string;
  altBody: string | null;
}

async function callAi(system: string, user: string, maxTokens = 3500): Promise<string | null> {
  if (!env.ai.enabled) return null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    try {
      const resp = await fetch(`${env.ai.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.ai.apiKey}` },
        body: JSON.stringify({
          model: env.ai.model,
          temperature: 0.2,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        console.warn('[communityL10n] AI HTTP', resp.status, await resp.text().catch(() => ''));
        if (attempt < 2) await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      const payload = (await resp.json()) as { choices?: { message?: { content?: string } }[] };
      const content = payload.choices?.[0]?.message?.content ?? '';
      const start = content.indexOf('{');
      const end = content.lastIndexOf('}');
      if (start >= 0 && end > start) return content.slice(start, end + 1);
      console.warn('[communityL10n] AI empty', JSON.stringify(content).slice(0, 200));
    } catch (err) {
      console.warn('[communityL10n] AI error', err instanceof Error ? err.message : err);
    } finally {
      clearTimeout(timer);
    }
    if (attempt < 2) await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
  }
  return null;
}

export async function localizeQuestionsInPlace(rows: QuestionRow[], target: Target): Promise<Map<string, { title: string; body: string }>> {
  const map = new Map<string, { title: string; body: string }>();
  const need: QuestionRow[] = [];

  for (const row of rows) {
    if (row.language === target) {
      map.set(row.id, { title: row.title, body: row.body });
      continue;
    }
    if (row.altLanguage === target && row.altTitle !== null && row.altBody !== null) {
      await prisma.question
        .update({
          where: { id: row.id },
          data: {
            title: row.altTitle,
            body: row.altBody,
            language: target,
            altLanguage: row.language,
            altTitle: row.title,
            altBody: row.body,
          },
        })
        .catch(() => undefined);
      map.set(row.id, { title: row.altTitle, body: row.altBody });
      continue;
    }
    need.push(row);
  }
  if (need.length === 0) return map;

  const targetName = target === 'en' ? 'natural, concise English' : '自然简洁的简体中文';
  const system = [
    `Translate these community study questions into ${targetName}.`,
    'Translate title and body of each item completely. Keep code, error messages, identifiers and technical terms natural (explain briefly if needed).',
    'Do not add or remove meaning. Keep the same ids.',
    'Return ONLY JSON: {"questions":[{"id":"...","title":"...","body":"..."}]}',
  ].join('\n');
  const raw = await callAi(system, JSON.stringify({ questions: need.map((r) => ({ id: r.id, title: r.title, body: r.body })) }));
  const parsed = raw ? (JSON.parse(raw) as { questions?: Record<string, unknown>[] }) : null;
  const list = Array.isArray(parsed?.questions) ? parsed!.questions! : [];
  const byId = new Map<string, Record<string, unknown>>();
  for (const item of list) if (typeof item.id === 'string') byId.set(item.id, item);

  for (let i = 0; i < need.length; i += 1) {
    const row = need[i]!;
    const tr = byId.get(row.id) ?? list[i] ?? {};
    const title = typeof tr.title === 'string' && tr.title.trim() ? tr.title.trim().slice(0, 200) : row.title;
    const body = typeof tr.body === 'string' && tr.body.trim() ? tr.body.trim() : row.body;
    if (title !== row.title || body !== row.body) {
      await prisma.question
        .update({
          where: { id: row.id },
          data: {
            title,
            body,
            language: target,
            altLanguage: row.language,
            altTitle: row.title,
            altBody: row.body,
          },
        })
        .catch(() => undefined);
    }
    map.set(row.id, { title, body });
  }
  return map;
}

export async function localizeAnswersInPlace(rows: AnswerRow[], target: Target): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const need: AnswerRow[] = [];
  for (const row of rows) {
    if (row.language === target) {
      map.set(row.id, row.body);
      continue;
    }
    if (row.altBody !== null) {
      await prisma.questionAnswer
        .update({ where: { id: row.id }, data: { body: row.altBody, altBody: row.body, language: target } })
        .catch(() => undefined);
      map.set(row.id, row.altBody);
      continue;
    }
    need.push(row);
  }
  if (need.length === 0) return map;

  const targetName = target === 'en' ? 'natural, concise English' : '自然简洁的简体中文';
  const raw = await callAi(
    `Translate these community study answers into ${targetName}. Keep code and technical terms natural. Return ONLY JSON: {"answers":[{"id":"...","body":"..."}]}`,
    JSON.stringify({ answers: need.map((r) => ({ id: r.id, body: r.body })) }),
  );
  const parsed = raw ? (JSON.parse(raw) as { answers?: Record<string, unknown>[] }) : null;
  const list = Array.isArray(parsed?.answers) ? parsed!.answers! : [];
  const byId = new Map<string, Record<string, unknown>>();
  for (const item of list) if (typeof item.id === 'string') byId.set(item.id, item);

  for (let i = 0; i < need.length; i += 1) {
    const row = need[i]!;
    const tr = byId.get(row.id) ?? list[i] ?? {};
    const body = typeof tr.body === 'string' && tr.body.trim() ? tr.body.trim() : row.body;
    if (body !== row.body) {
      await prisma.questionAnswer
        .update({ where: { id: row.id }, data: { body, language: target, altBody: row.body } })
        .catch(() => undefined);
    }
    map.set(row.id, body);
  }
  return map;
}