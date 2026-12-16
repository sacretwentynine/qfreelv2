import path from "node:path";
import { Api, InputFile } from "grammy";
import { env } from "../config/env.js";
import { OrderRepository } from "../repositories/order.repository.js";
import { UserRepository } from "../repositories/user.repository.js";
import { orderView } from "../bot/views/order.view.js";
import { ALL_PARSERS } from "../parsers/index.js";
import { AiFilterService } from "./ai-filter.service.js";

const STOP_WORDS = [
  "Переходите в бота",
  "легкие подработки",
  "erid",
  "купить рекламу",
  "подписывайся",
  "казино",
  "ставки на спорт",
  "букмекер",
  "криптообмен",
  "менеджер wb",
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
  "хочу в команду",
  "зарабатывать от",
  "Вам доступны",
  " ищешь заказы",
  "тебе точно сюда",
].map((w) => w.toLowerCase());

const failedParsers = new Set<string>();

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function matchesTag(text: string, tag: string): boolean {
  const cleanTag = tag.trim();
  if (!cleanTag) return false;
  const regex = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])${escapeRegex(cleanTag)}`,
    "iu",
  );
  return regex.test(text);
}

async function runParser<T>(
  name: string,
  fn: () => Promise<T[]>,
): Promise<{ name: string; orders: T[]; error?: string }> {
  try {
    const orders = await fn();
    return { name, orders };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`[Parser:${name}] FAILED:`, err);
    return { name, orders: [], error };
  }
}

async function notifyAdminAboutParsers(
  api: Api,
  results: { name: string; orders: unknown[]; error?: string }[],
) {
  if (!env.ADMIN_ID) return;

  for (const res of results) {
    const isBroken = Boolean(res.error) || res.orders.length === 0;

    if (isBroken && !failedParsers.has(res.name)) {
      failedParsers.add(res.name);
      const reason = res.error ?? "вернул 0 заказов";
      await api
        .sendMessage(
          env.ADMIN_ID,
          `Парсер <b>${res.name}</b> упал: ${reason}`,
          { parse_mode: "HTML" },
        )
        .catch(() => {
          console.error(`error admin notify about broken parser - ${res.name}`);
        });
    } else if (!isBroken && failedParsers.has(res.name)) {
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
      ALL_PARSERS.map((parser) =>
        runParser(parser.source, () => parser.parse()),
      ),
    );

    await notifyAdminAboutParsers(api, results);

    const summary = results
      .map(
        (r) =>
          `${r.name}: ${r.orders.length}${r.error ? ` (ERR: ${r.error})` : ""}`,
      )
      .join(" | ");

    const allOrders = results.flatMap((r) => r.orders);
    const uniqueOrders = [
      ...new Map(allOrders.map((o) => [o.url, o])).values(),
    ];

    const existingUrls = await OrderRepository.findExistingUrls(
      uniqueOrders.map((o) => o.url),
    );

    const newOrders = uniqueOrders.filter((o) => !existingUrls.has(o.url));
    const savedOrders = await OrderRepository.createOrders(newOrders);
    console.log(`[Parser] ${summary} | Новых: ${savedOrders.length}`);
    if (savedOrders.length === 0) return;

    // 1. Сначала отсекаем стоп-слова один раз для всех заказов
    const cleanOrders = savedOrders
      .map((order) => ({
        order,
        haystack:
          `${order.title} ${order.description} ${order.tags.join(" ")}`.toLowerCase(),
      }))
      .filter(({ order, haystack }) => {
        const blockedBy = STOP_WORDS.find((w) => haystack.includes(w));
        if (blockedBy) {
          console.log(`[Filter] Срезан "${blockedBy}": ${order.title}`);
          return false;
        }
        return true;
      });

    if (cleanOrders.length === 0) return;

    const users = await UserRepository.findActiveUsers();

    for (const user of users) {
      // 2. Отбираем заказы, подходящие этому пользователю по биржам и базовым тегам
      const userOrders = cleanOrders.filter(({ order, haystack }) => {
        if (user.disabledSources.includes(order.source)) return false;
        if (!user.testMode) {
          return user.tags.some((t) => matchesTag(haystack, t));
        }
        return !STOP_WORDS.some((w) => haystack.includes(w));
      });

      if (userOrders.length === 0) continue;

      // 3. В AI отправляем ТОЛЬКО прошедшие предфильтр tg-заказы
      const tgCandidates = userOrders
        .filter(({ order }) => order.source === "tg")
        .map(({ order }) => ({
          id: order.id,
          title: order.title,
          description: order.description,
          tags: order.tags,
        }));

      const aiResultsMap = new Map<
        number,
        {
          orderId: number;
          isRelevant: boolean;
          matchScore: number;
          reason: string;
          header: string;
          main: string;
        }
      >();

      if (tgCandidates.length > 0 && !user.testMode) {
        try {
          const aiResult = await AiFilterService.aiFilter(user, tgCandidates);
          for (const item of aiResult.results) {
            aiResultsMap.set(item.orderId, item);
          }
        } catch (error) {
          console.error(
            `[AI] Ошибка фильтрации для user ${user.id}, tg-заказы пропущены:`,
            error,
          );
        }
      }

      for (const { order } of userOrders) {
        const aiOrder =
          order.source === "tg" ? aiResultsMap.get(order.id) : undefined;
        if (
          !user.testMode &&
          order.source === "tg" &&
          aiOrder &&
          !aiOrder.isRelevant
        ) {
          continue;
        }

        const alreadySent = await OrderRepository.wasSentToUser(
          user.id,
          order.id,
        );
        if (alreadySent) continue;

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
              html: `<img src="tg://photo?id=banner" />\n${orderView.renderCard(pubData)}`,
              media: [
                {
                  id: "banner",
                  media: {
                    type: "photo",
                    media: new InputFile(
                      path.resolve(
                        process.cwd(),
                        orderView.getBanner(order.source),
                      ),
                    ),
                  },
                },
              ],
            },
          });

          await OrderRepository.markAsSent(user.id, order.id);
          await new Promise((r) => setTimeout(r, 60));
        } catch (error) {
          console.error("Failed to send order:", error);
        }
      }
    }
  },
};
