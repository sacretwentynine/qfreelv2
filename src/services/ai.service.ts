import { env } from "../config/env.js";

const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

interface OfferOrderInput {
  source: string;
  title: string;
  description: string;
  budget: string | null;
}

interface OfferUserInput {
  aiStack: string | null;
  aiBio: string | null;
  aiPortfolio: string | null;
}

function buildPrompt(order: OfferOrderInput, user: OfferUserInput): string {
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

export const AiService = {
  async generateOffer(
    order: OfferOrderInput,
    user: OfferUserInput,
  ): Promise<string> {
    if (!env.GEMINI_API_KEY) {
      return "Не настроен GEMINI_API_KEY в .env.";
    }

    const prompt = buildPrompt(order, user);

    for (const model of GEMINI_MODELS) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`;
        const res = await fetch(url, {
          method: "POST",
          signal: AbortSignal.timeout(20_000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        });
        if (!res.ok) throw new Error(`${model} HTTP ${res.status}`);
        const json = (await res.json()) as any;
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return text;
      } catch (error) {
        console.error(`Gemini error (${model}):`, error);
      }
    }

    return "Не удалось сгенерировать оффер. Попробуй ещё раз.";
  },
};
