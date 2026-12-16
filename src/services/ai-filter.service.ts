import "dotenv/config";
import { env } from "node:process";
import { chunkArray } from "../utils/chunks.js";

const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

const BATCH_SIZE = 20;
const MAX_RETRIES = 3;

interface Candidate {
  id: number;
  title: string;
  description: string;
  tags?: readonly string[] | null;
}

interface UserProfile {
  tags?: readonly string[] | null;
  aiStack?: string | null;
  aiBio?: string | null;
  aiPortfolio?: string | null;
}

interface FilterOrderResult {
  orderId: number;
  isRelevant: boolean;
  matchScore: number;
  reason: string;
  header: string;
  main: string;
  footer?: string;
}

interface FilterOrders {
  results: FilterOrderResult[];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function buildPrompt(user: UserProfile, candidates: Candidate[]): string {
  return `
Ты — AI-фильтр заказов для фрилансера.

Твоя задача — определить, какие заказы действительно подходят пользователю.

ПРОФИЛЬ ПОЛЬЗОВАТЕЛЯ:
Теги: ${JSON.stringify(user.tags ?? [])}
Технологический стек: ${user.aiStack ?? "Не указан"}
Описание навыков: ${user.aiBio ?? "Не указано"}
Портфолио: ${user.aiPortfolio ?? "Не указано"}

ЗАКАЗЫ:
${JSON.stringify(candidates)}

ПРАВИЛА АНАЛИЗА:
1. Оценивай реальные требования заказчика, а не только совпадения ключевых слов.
2. Учитывай разницу между обязательными и желательными технологиями.
3. Если технология упоминается в контексте "не требуется", "не обязательно" или "не используется", не считай её требованием.
4. Учитывай навыки и опыт пользователя из описания и портфолио.
5. Не отклоняй заказ только из-за отсутствия одного необязательного навыка.
6. Не выдумывай навыки пользователя и требования заказчика.
7. Если информации недостаточно, оценивай заказ осторожно.
8. Не считай рекламу, обучение, вакансии и предложения заработка реальными фриланс-заказами.
9. Если в конце нормального фриланс-заказа есть реклама биржи или спам-реклама канала, просто обрежь её и не снижай matchScore.

ПРАВИЛА ФОРМИРОВАНИЯ КАРТОЧКИ:
1. header — короткий, понятный заголовок заказа.
2. main — очищенное описание заказа.
3. Удаляй рекламу, ссылки, призывы подписаться и предложения купить услуги.
4. Сохраняй реальные требования заказчика, бюджет, сроки и важные детали.
5. Не придумывай информацию, которой нет в исходном заказе.
6. footer — краткое отображение matchScore в формате "Совпадение с профилем: XX%".
7. Не меняй смысл исходного заказа.
8. Если заказ нерелевантен или является рекламой, всё равно верни его результат, но не пытайся превратить рекламу в настоящий заказ.

ОЦЕНКА:
- 80–100: отлично подходит.
- 60–79: подходит.
- 40–59: сомнительно.
- 0–39: не подходит.

Верни ТОЛЬКО валидный JSON без Markdown и дополнительных пояснений.
ФОРМАТ ОТВЕТА:
{
  "results": [
    {
      "orderId": 123,
      "isRelevant": true,
      "matchScore": 85,
      "reason": "Краткое объяснение соответствия",
      "header": "Краткий заголовок заказа",
      "main": "Описание заказа без рекламы и лишней информации",
      "footer": "Совпадение с профилем: 85%"
    }
  ]
}

Верни результат для каждого переданного заказа.
Не изменяй orderId.
Не добавляй заказы, которых нет во входных данных.
`;
}

async function processBatch(
  user: UserProfile,
  batch: Candidate[],
): Promise<FilterOrderResult[]> {
  let lastError: unknown;
  const prompt = buildPrompt(user, batch);

  for (const model of GEMINI_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(45_000),
          body: JSON.stringify({
            generationConfig: {
              responseMimeType: "application/json",
            },
            contents: [{ parts: [{ text: prompt }] }],
          }),
        });
        if (res.status === 404) {
          const errBody = await res.text();
          lastError = new Error(`${model} HTTP 404: ${errBody}`);
          console.warn(
            `Модель ${model} недоступна (404), переключаюсь на следующую...`,
          );
          break;
        }

        if (res.status === 503 || res.status === 429) {
          const delay = 2000 * attempt;
          console.warn(
            `Gemini ${model} HTTP ${res.status} (попытка ${attempt}/${MAX_RETRIES}), повтор через ${delay}мс...`,
          );
          lastError = new Error(`${model} HTTP ${res.status}`);
          await sleep(delay);
          continue;
        }

        if (!res.ok) {
          const errBody = await res.text();
          throw new Error(`${model} HTTP ${res.status}: ${errBody}`);
        }

        const json = (await res.json()) as any;
        const candidate = json?.candidates?.[0];
        const text = candidate?.content?.parts?.[0]?.text?.trim();

        if (!text) {
          throw new Error(
            `${model} вернул пустой ответ (finishReason: ${candidate?.finishReason})`,
          );
        }

        const parsed = JSON.parse(text) as FilterOrders;
        if (!Array.isArray(parsed?.results)) {
          throw new Error(`${model} вернул JSON без массива results`);
        }

        return parsed.results;
      } catch (error) {
        lastError = error;
        console.error(`Gemini error (${model}, попытка ${attempt}):`, error);
        if (attempt < MAX_RETRIES) {
          await sleep(1500 * attempt);
        }
      }
    }
  }

  throw new Error("Не удалось выполнить AI-фильтрацию пачки заказов.", {
    cause: lastError,
  });
}

export const AiFilterService = {
  async aiFilter(
    user: UserProfile,
    candidates: Candidate[],
  ): Promise<FilterOrders> {
    if (!env.GEMINI_API_KEY) {
      throw new Error("Не настроен GEMINI_API_KEY в .env.");
    }

    if (candidates.length === 0) {
      return { results: [] };
    }

    const batches = chunkArray(candidates, BATCH_SIZE);
    const allResults: FilterOrderResult[] = [];

    for (let i = 0; i < batches.length; i++) {
      try {
        const batchResults = await processBatch(user, batches[i]);
        allResults.push(...batchResults);
      } catch (err) {
        console.error(`[AI] Батч ${i + 1}/${batches.length} пропущен:`, err);
      }
      if (i < batches.length - 1) await sleep(1000);
    }

    return { results: allResults };
  },
};
