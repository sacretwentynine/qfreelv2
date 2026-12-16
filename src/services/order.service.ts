import path from "node:path";
import { Api, InputFile } from "grammy";
import { env } from "../config/env.js";
import { OrderRepository } from "../repositories/order.repository.js";
import { UserRepository } from "../repositories/user.repository.js";
import { orderView } from "../bot/views/order.view.js";
import { ALL_PARSERS } from "../parsers/index.js";
import { AiFilterService } from "./ai-filter.service.js";

const STOP_WORDS = [
  "Переходите в бота ",
  "легкие подработки",
  "erid",
  "реклама в канале",
  "купить рекламу",
  "подписывайся",
  "казино",
  "ставки на спорт",
  "букмекер",
  "арбитраж",
  "криптообмен",
  "менеджер wb",
  "вайлдберриз",
  "озон",
  "халявные",
  "https://telegram.me/",
  "жесть",
  "18+",
  "ученик",
  "зарабатыва",
  "заработал",
  "в первый месяц",
  "средняя зарплата",
  "пошаговой инструкц",
  "высшего образован",
  "запустить этот бот",
  "запускают этого бота",
  "ищи клиентов",
  "не жди",
  "лидоскоп",
  "работая по",
  "давайте знакомиться",
  "мои направления",
  "чем могу быть",
  "помогаю предпринимателям",
  "запустить обучение",
  "пройти инструктаж",
  "резюме",
  "ищу работу",
  "хочешь работать",
  "гибкий график",
  "хочу в команду",
  "зарабатывать от",
  "ЧитатьБольше",
  "вакансий тут ",
  "Вам доступны",
  "Подработка",
];

const failedParsers = new Set<string>();

function matchesTag(haystack: string, tag: string): boolean {
  // const escaped = tag.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // if (!escaped) return false;
  // const regex = new RegExp(`(^|[^a-zа-яё0-9])${escaped}`, "i");
  // return regex.test(haystack);

  return haystack.toLowerCase().includes(tag.trim().toLowerCase());
}

async function runParser<T>( // генерик который принимает source и parse()
  name: string, // source
  fn: () => Promise<T[]>, // функция возвращающая массив parsedOrder // parse()
): Promise<{ name: string; orders: T[]; error?: string }> {
  // runParser всегда возвращает name, orders, error?
  try {
    const orders = await fn(); // получаем ордеры
    return { name, orders }; // возвращаем их
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`[Parser:${name}] FAILED:`, err);
    return { name, orders: [], error }; // возвращаем пустые ордеры и ошибку
  }
}

async function notifyAdminAboutParsers(
  api: Api,
  results: { name: string; orders: unknown[]; error?: string }[],
) {
  if (!env.ADMIN_ID) return;

  for (const res of results) {
    const isBroken = Boolean(res.error) || res.orders.length === 0; // если у res есть error или 0 ордеров, то сломано

    if (isBroken && !failedParsers.has(res.name)) {
      // если сломано и нету в сломанных парсерах
      failedParsers.add(res.name);
      const reason = res.error ?? "вернул 0 заказов"; // ошибка или вернул 0 заказов
      await api
        .sendMessage(
          env.ADMIN_ID,
          `Парсер <b>${res.name}</b> упал: ${reason}`,
          {
            parse_mode: "HTML",
          },
        )
        .catch(() => {
          console.error(`error admin notify about broken parser - ${res.name}`);
        }); // отправляем админу соо что парсер упал
    } else if (!isBroken && failedParsers.has(res.name)) {
      // если парсер встал
      failedParsers.delete(res.name);
      await api
        .sendMessage(
          env.ADMIN_ID,
          `Парсер <b>${res.name}</b> восстановился (найдено: ${res.orders.length})`,
          { parse_mode: "HTML" },
        )
        .catch(() => {
          console.error(
            `error admin notify about resumed parser - ${res.name}`,
          );
        });
    }
  }
}

export const OrderService = {
  async collectAndBroadcast(api: Api) {
    const results = await Promise.all(
      ALL_PARSERS.map(
        (parser) => runParser(parser.source, () => parser.parse()), // вызываем парсеры
      ),
    );

    await notifyAdminAboutParsers(api, results);

    const summary = results
      .map(
        (r) =>
          `${r.name}: ${r.orders.length}${r.error ? ` (ERR: ${r.error})` : ""}`, // создает стату мол: tg | 600 | error?
      )
      .join(" | ");

    const allOrders = results.flatMap((r) => r.orders); // возвращает массив всех полученных ордеров

    const uniqueOrders = [
      ...new Map(allOrders.map((o) => [o.url, o])).values(), // маппит и фильтрует уникальные по url
    ];

    const existingUrls = await OrderRepository.findExistingUrls(
      uniqueOrders.map((o) => o.url), // передает массив урлов и сверяет их с бд
    );

    const newOrders = uniqueOrders.filter((o) => !existingUrls.has(o.url)); // массив ордеров урл которых отсутствует в бд
    const savedOrders = await OrderRepository.createOrders(newOrders); // создаем новые ордеры
    console.log(`[Parser] ${summary} | Новых: ${savedOrders.length}`);
    if (savedOrders.length === 0) return;
    const preparedOrders = savedOrders.map((order) => ({
      order,
      haystack:
        `${order.title} ${order.description} ${order.tags.join(" ")}`.toLowerCase(),
    }));
    const candidates = preparedOrders
      .filter(({ order }) => order.source === "tg")
      .map(({ order, haystack }) => ({
        id: order.id,
        title: order.title,
        description: order.description,
        tags: order.tags,
      }));
    const users = await UserRepository.findActiveUsers();

    for (const user of users) {
      const aiResult = await AiFilterService.aiFilter(user, candidates);

      const aiResultsMap = new Map(
        aiResult.results.map((order) => [order.orderId, order]),
      );

      for (const item of preparedOrders) {
        const { order, haystack } = item;
        const aiOrder =
          order.source === "tg" ? aiResultsMap.get(order.id) : undefined;
        if (order.source === "tg" && (!aiOrder || !aiOrder.isRelevant))
          continue;
        const alreadySent = await OrderRepository.wasSentToUser(
          user.id,
          order.id,
        ); // ищем юзеров которым уже были присланы ордеры
        if (alreadySent) continue; // если уже присылали то пропускаем

        if (user.disabledSources.includes(order.source)) continue; // если эта биржа отключена пропускаем

        const blockedBy = STOP_WORDS.find((w) => haystack.includes(w)); // все хейстек которые содержат банворды
        if (blockedBy) {
          console.log(`[Filter] Срезан "${blockedBy}": ${order.title}`);
          continue; // срезаем
        }

        if (!user.testMode) {
          // если юзер не в тестмоде
          const matched = user.tags.some((t) => matchesTag(haystack, t)); // схожие где теги юзера есть в ордере
          if (!matched) continue;
        }

        const pubData = {
          ...order,
          header: aiOrder?.header,
          main: aiOrder?.main,
          matchScore: aiOrder?.matchScore,
        };

        try {
          await api.raw.sendRichMessage({
            chat_id: Number(user.telegramId),
            rich_message: {
              html: `<img src="tg://photo?id=banner" />\n${orderView.renderCard(pubData)}`, // рендерим баннер и сразу после него ответ
              media: [
                {
                  id: "banner",
                  media: {
                    type: "photo",
                    media: new InputFile(
                      path.resolve(
                        process.cwd(),
                        orderView.getBanner(order.source), // грузим баннер
                      ),
                    ),
                  },
                },
              ],
            },
          });

          await OrderRepository.markAsSent(user.id, order.id); // отмечаем ордер как отправленный
          await new Promise((r) => setTimeout(r, 300)); // перед отправкой следующего ордера ждем
        } catch (error) {
          console.error("Failed to send order:", error); // если не получилось отправить ордер
        }
      }
    }
  },
};
