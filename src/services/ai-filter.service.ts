import "dotenv/config";
import { env } from "node:process";

const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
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

interface FilterOrders {
  results: {
    orderId: number;
    isRelevant: boolean;
    matchScore: number;
    reason: string;
    header: string;
    main: string;
  }[];
}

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
9. Если вконце нормального фриланс заказа существует реклама фриланс биржи или спам-рекламу канала, просто обрежь ее и не порть maxScore.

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
    }
  ]
}

Верни результат для каждого переданного заказа.
Не изменяй orderId.
Не добавляй заказы, которых нет во входных данных.
`;
}

export const AiFilterService = {
  async aiFilter(
    user: UserProfile,
    candidates: Candidate[],
  ): Promise<FilterOrders> {
    let lastError: unknown;

    if (!env.GEMINI_API_KEY) {
      throw new Error("Не настроен GEMINI_API_KEY в .env.");
    }
    const prompt = buildPrompt(user, candidates);

    for (const model of GEMINI_MODELS) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`;
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            generationConfig: {
              responseMimeType: "application/json",
            },
            contents: [{ parts: [{ text: prompt }] }],
          }),
        });
        if (!res.ok) throw new Error(`${model} HTTP ${res.status}`);

        if (res.status === 503 || res.status === 429) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }

        const json = (await res.json()) as any;
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        const candidate = json?.candidates?.[0];

        console.log("Finish reason:", candidate?.finishReason);

        if (text) {
          try {
            return JSON.parse(text) as FilterOrders;
          } catch (error) {
            console.error(`Некорректный JSON от ${model}:`);
            console.error(text);
            throw error;
          }
        }
      } catch (error) {
        lastError = error;
        console.error(`Gemini error (${model}):`, error);
      }
    }
    throw new Error("Не удалось выполнить AI-фильтрацию.", {
      cause: lastError,
    });
  },
};

const testUser: UserProfile = {
  tags: ["typescript", "node.js", "telegram bots", "тг-бот", "чат-бот"],
};

const testCandidates: Candidate[] = [
  {
    id: 101,
    title: "",
    description: "Нужен бот с PostgreSQL и TypeScript.",
    tags: ["TypeScript", "Node.js"],
  },
  {
    id: 102,
    title: "Разработка бота",
    description:
      "Требуется опытный python-разработчик. сделать бота на пайтоне с помощью aiogram",
    tags: ["Python", "aiogram"],
  },
  {
    id: 103,
    title: "Курс по заработку на маркетплейсах",
    description: "Покупайте обучение и зарабатывайте.",
    tags: [],
  },

  {
    id: 105,
    title: "Нужен бот",
    description:
      "Ищу программиста на простую разовую задачу: собрать небольшого бота, который проверяет подписку на канал и после этого скидывает пользователю текстовый файл или ссылку. РАЗМЕСТИТЬ ВАКАНСИЮ ИЛИ РЕЗЮМЕ ТУТ: 50ВАКАНСИЙ ЕЖЕДНЕВНО",
    tags: [],
  },
  {
    id: 104,
    title: "[Свежий фильтр]",
    description: `Привет, дорогие.

Сегодня поговорим про то, как в интернет-маркетинге бесследно исчезают клики, как боты превращают весь трафик в пыль, а ещё про атаки клонов.

Если вы занимаетесь настройкой рекламы или сами активно ведёте сайты с реальным трафиком — вы знаете, что сейчас ботов стало больше, чем когда-либо.

Причин полно: и ИИ-боты, и недобросовестная конкуренция, и хакерская активность.

Как в таких условиях защищать свои рекламные кампании и сайты? Можно попробовать самому напилить антифрод-фильтр или подключить Shield-click.ru.

Это сервис комплексной Web-защиты. Внутри:
- Лог ботов и верификаций.
- DNS и серверная защита сайта.
- Трекинг-ссылки для рекламы с защитой от ботов.
- Защита API.
- Фильтр по ИИ-ботам.
- GEO-защита.
- Фрод-скоринг в Яндекс.Директе.
- Чёрный список доменов.
- B2B-фид данных о ботах и фрод-кликах.

Сейчас тариф «Бизнес» на 90 дней бесплатный, поскольку сервис находится в бета-версии.

Если хотите развиваться в контекстной рекламе — изучайте Shield-click.ru. Также предлагается приглашать заказчиков с интернет-магазинами и сайтами.`,
    tags: [],
  },
];

const result = await AiFilterService.aiFilter(testUser, testCandidates);

console.log(JSON.stringify(result, null, 2));
