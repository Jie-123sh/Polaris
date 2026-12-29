import { prisma } from '../db';
import { env } from '../env';

export interface TitleRow {
  id: string;
  title: string;
  language: string;
  titleEn?: string | null;
  titleZh?: string | null;
}

const HAS_CJK = /[\u4e00-\u9fff]/;

/**
 * 把一组文档标题本地化成当前界面语言：正文未被翻译过的旧文档，
 * 用缓存或一次批量 AI 调用翻译标题（只翻标题，不翻正文），并把结果写回 titleEn/titleZh 复用。
 */
export interface DeckTitleRow {
  id: string;
  title: string;
  language: string;
  titleEn?: string | null;
  titleZh?: string | null;
}

async function translateTitleBatch(rows: TitleRow[], locale: 'zh' | 'en'): Promise<Map<string, string> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  try {
    const targetName = locale === 'en' ? 'English' : 'Simplified Chinese';
    const system = [
      `You translate study document titles into ${targetName}.`,
      'Keep product names, course codes, abbreviations and technical terms natural; output a short title only, no quotes.',
      'Return ONLY JSON: {"titles":{"<id>":"translated title"}}',
    ].join('\n');
    const user = JSON.stringify({ titles: rows.map((r) => ({ id: r.id, title: r.title })) });
    const resp = await fetch(`${env.ai.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.ai.apiKey}` },
      body: JSON.stringify({
        model: env.ai.model,
        temperature: 0.2,
        max_tokens: 1200,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const payload = (await resp.json()) as { choices?: { message?: { content?: string } }[] };
    const content = payload.choices?.[0]?.message?.content ?? '';
    const start = content.indexOf('{');
    const end = content.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    const parsed = JSON.parse(content.slice(start, end + 1)) as { titles?: Record<string, unknown> };
    const titles = parsed.titles ?? {};
    const result = new Map<string, string>();
    for (const row of rows) {
      const raw = titles[row.id];
      if (typeof raw === 'string' && raw.trim()) {
        const clean = raw.trim().replace(/^["'「『]+|["'」』]+$/g, '').slice(0, 80);
        if (clean) result.set(row.id, clean);
      }
    }
    return result;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function localizeDeckTitles(rows: DeckTitleRow[], locale: 'zh' | 'en'): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const need: DeckTitleRow[] = [];
  for (const row of rows) {
    const mismatch = locale === 'en' ? HAS_CJK.test(row.title) : row.language !== 'zh' || !HAS_CJK.test(row.title);
    if (!mismatch) {
      map.set(row.id, row.title);
      continue;
    }
    const cached = locale === 'en' ? row.titleEn : row.titleZh;
    if (cached && cached.trim()) {
      map.set(row.id, cached);
      continue;
    }
    need.push(row);
  }
  if (need.length === 0) return map;

  const translated = env.ai.enabled ? await translateTitleBatch(need, locale) : null;
  for (const row of need) {
    const value = translated?.get(row.id);
    if (value) {
      map.set(row.id, value);
      prisma.deck
        .update({
          where: { id: row.id },
          data: locale === 'en' ? { titleEn: value } : { titleZh: value },
        })
        .catch(() => undefined);
    } else {
      map.set(row.id, row.title);
    }
  }
  return map;
}

export async function localizeTitles(rows: TitleRow[], locale: 'zh' | 'en'): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const need: TitleRow[] = [];

  for (const row of rows) {
    const mismatch = locale === 'en' ? HAS_CJK.test(row.title) : row.language !== 'zh' || !HAS_CJK.test(row.title);
    if (!mismatch) {
      map.set(row.id, row.title);
      continue;
    }
    const cached = locale === 'en' ? row.titleEn : row.titleZh;
    if (cached && cached.trim()) {
      map.set(row.id, cached);
      continue;
    }
    need.push(row);
  }
  if (need.length === 0) return map;

  const updates: { id: string; title: string }[] = [];
  if (env.ai.enabled) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    try {
      const targetName = locale === 'en' ? 'English' : 'Simplified Chinese';
      const system = [
        `You translate study document titles into ${targetName}.`,
        'Keep product names, course codes, abbreviations and technical terms natural; output a short title only, no quotes.',
        'Return ONLY JSON: {"titles":{"<id>":"translated title"}}',
      ].join('\n');
      const user = JSON.stringify({ titles: need.map((r) => ({ id: r.id, title: r.title })) });
      const resp = await fetch(`${env.ai.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.ai.apiKey}` },
        body: JSON.stringify({
          model: env.ai.model,
          temperature: 0.2,
          max_tokens: 1200,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
        signal: controller.signal,
      });
      if (resp.ok) {
        const payload = (await resp.json()) as { choices?: { message?: { content?: string } }[] };
        const content = payload.choices?.[0]?.message?.content ?? '';
        const start = content.indexOf('{');
        const end = content.lastIndexOf('}');
        if (start >= 0 && end > start) {
          const parsed = JSON.parse(content.slice(start, end + 1)) as { titles?: Record<string, unknown> };
          const titles = parsed.titles ?? {};
          for (const row of need) {
            const raw = titles[row.id];
            if (typeof raw === 'string' && raw.trim()) {
              const clean = raw.trim().replace(/^["'「『]+|["'」』]+$/g, '').slice(0, 80);
              if (clean) {
                map.set(row.id, clean);
                updates.push({ id: row.id, title: clean });
              }
            }
          }
        }
      }
    } catch (err) {
      console.warn('[titleL10n] 标题翻译失败，使用原标题:', err instanceof Error ? err.message : err);
    } finally {
      clearTimeout(timer);
    }
  }

  for (const row of need) {
    if (!map.has(row.id)) map.set(row.id, row.title);
  }
  if (updates.length > 0) {
    await Promise.all(
      updates.map((u) =>
        prisma.document
          .update({
            where: { id: u.id },
            data: locale === 'en' ? { titleEn: u.title } : { titleZh: u.title },
          })
          .catch(() => undefined),
      ),
    );
  }
  return map;
}