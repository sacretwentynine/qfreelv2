import { z } from "zod";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

const geminiResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({
          parts: z.array(z.object({ text: z.string().optional() })).min(1),
        }),
      }),
    )
    .optional(),
});

const cleanedOrderItemSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(700),
  budget: z.string().trim().max(60).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
});

const cleanedBatchItemSchema = z.object({
  idx: z.number().int().nonnegative(),
  isOrder: z.boolean(),
  items: z.array(cleanedOrderItemSchema).max(5).optional(),
});

const cleanedBatchSchema = z.array(cleanedBatchItemSchema);

export type CleanedBatchResult = z.infer<typeof cleanedBatchItemSchema>;

export interface OfferOrderInput {
  source: string;
  title: string;
  description: string;
  budget: string | null;
}

export interface OfferUserInput {
  aiStack: string | null;
  aiBio: string | null;
  aiPortfolio: string | null;
}

let aiCooldownUntil = 0;

function stripJsonFences(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

async function callGemini(
  prompt: string,
  options?: { json?: boolean; temperature?: number },
): Promise<{ text: string | null; rateLimited: boolean }> {
  if (!env.GEMINI_API_KEY) {
    return { text: null, rateLimited: false };
  }

  for (const model of GEMINI_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(url, {
        method: "POST",
        signal: AbortSignal.timeout(20_000),
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          ...(options?.json
            ? {
                generationConfig: {
                  temperature: options.temperature ?? 0.1,
                  responseMimeType: "application/json",
                },
              }
            : {}),
        }),
      });

      if (res.status === 429 || res.status === 503) {
        logger.warn(`Gemini rate/capacity limit (${model})`, {
          status: res.status,
        });
        return { text: null, rateLimited: true };
      }

      if (!res.ok) throw new Error(`${model} HTTP ${res.status}`);

      const parsed = geminiResponseSchema.safeParse(await res.json());
      if (!parsed.success) {
        logger.warn("Unexpected Gemini payload", { model });
        continue;
      }

      const text = parsed.data.candidates?.[0]?.content.parts[0]?.text?.trim();
      if (text) return { text, rateLimited: false };
    } catch (error) {
      logger.error(`Gemini error (${model})`, error);
    }
  }

  return { text: null, rateLimited: false };
}

function buildOfferPrompt(
  order: OfferOrderInput,
  user: OfferUserInput,
): string {
  const profileLines = [
    user.aiStack ? `Навыки и инструменты: ${user.aiStack}` : null,
    user.aiBio ? `О себе и опыте: ${user.aiBio}` : null,
    user.aiPortfolio ? `Портфолио: ${user.aiPortfolio}` : null,
  ].filter(Boolean);

  return [
    "Ты опытный фрилансер. Напиши живой отклик на заказ так, как пишут в личной переписке на бирже или в Telegram (до 450 символов).",
    "Жёсткие правила:",
    "- НЕ пересказывай ТЗ заказчика (запрещены фразы вроде «Задача понятна, нужно сделать...»).",
    "- НЕ пиши нумерованные планы («План работы: 1... 2...»).",
    "- Избегай канцеляризмов («готов заняться», «для реализации», «данный», «осуществить») и длинных тире.",
    "- Сразу начни с короткого приветствия (именно «шалом»), раздели задачу, упомяни подходящий стек или 1–2 реальных кейса из профиля (НЕ выдумывай кейсы, сроки и цены), напиши, что первые 24 часа мелкие исправления бесплатно, а дальше всё, что не по ТЗ — за отдельную плату, и задай 1 конкретный уточняющий вопрос по ТЗ/дедлайну/ценнику.",
    "- Пиши простыми человеческими словами на русском от первого лица.",
    "",
    `Заказ (${order.source}): ${order.title}`,
    `Бюджет: ${order.budget ?? "не указан"}`,
    `Описание: ${order.description}`,
    "",
    profileLines.length > 0
      ? `Профиль исполнителя:\n${profileLines.join("\n")}`
      : "Профиль исполнителя: не заполнен.",
  ].join("\n");
}

function buildBatchCleanPrompt(
  posts: readonly { idx: number; text: string }[],
): string {
  return [
    "Ты фильтр и редактор фриланс-заказов из Telegram-каналов.",
    "Проанализируй массив постов и верни ТОЛЬКО валидный JSON-массив (без markdown) по схеме:",
    '[{"idx": number, "isOrder": boolean, "items": [{"title": string, "description": string, "budget": string | null, "tags": string[]}]}]',
    "",
    "Правила:",
    "1. Если пост — НЕ заказ/вакансия на фриланс (реклама канала, курсы, резюме «ищу работу», новости, мемы, казино/арбитраж), поставь isOrder: false и items: [].",
    "2. Если внутри реального заказа есть рекламный хвост («подпишись», «купить рекламу», erid, ссылки на рекламных ботов) — ВЫРЕЖИ рекламу, оставь только суть заказа.",
    "3. Если в одном посте-дайджесте сразу несколько разных заказов — нарежь его на отдельные элементы в items (до 5 штук).",
    "4. title — краткая суть задачи (до 90 символов, без воды и «СРОЧНО»). description — чистое описание задачи (до 500 символов). budget — сумма если указана, иначе null. tags — 2–6 ключевых слов/навыков в нижнем регистре (например: [\"telegram\", \"бот\", \"python\"]).",
    "",
    `Посты:\n${JSON.stringify(posts)}`,
  ].join("\n");
}

export const AiService = {
  async generateOffer(
    order: OfferOrderInput,
    user: OfferUserInput,
  ): Promise<string> {
    if (!env.GEMINI_API_KEY) {
      return "Не настроен GEMINI_API_KEY в .env.";
    }

    const { text } = await callGemini(buildOfferPrompt(order, user));
    return text ?? "Не удалось сгенерировать оффер. Попробуй ещё раз.";
  },

  async cleanTgPostsBatch(
    posts: readonly { idx: number; text: string }[],
  ): Promise<{ results: Map<number, CleanedBatchResult>; rateLimited: boolean }> {
    const results = new Map<number, CleanedBatchResult>();
    if (!env.GEMINI_API_KEY || posts.length === 0) {
      return { results, rateLimited: false };
    }
    if (Date.now() < aiCooldownUntil) {
      return { results, rateLimited: true };
    }

    const { text, rateLimited } = await callGemini(
      buildBatchCleanPrompt(posts),
      { json: true, temperature: 0.1 },
    );

    if (rateLimited) {
      aiCooldownUntil = Date.now() + 15 * 60 * 1000;
      return { results, rateLimited: true };
    }
    if (!text) {
      return { results, rateLimited: false };
    }

    try {
      const json: unknown = JSON.parse(stripJsonFences(text));
      const parsed = cleanedBatchSchema.safeParse(json);
      if (!parsed.success) {
        logger.warn("AI batch JSON failed zod validation", {
          issueCount: parsed.error.issues.length,
        });
        return { results, rateLimited: false };
      }
      for (const item of parsed.data) {
        results.set(item.idx, item);
      }
    } catch (error) {
      logger.warn("AI batch JSON parse error", {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    return { results, rateLimited: false };
  },
};
