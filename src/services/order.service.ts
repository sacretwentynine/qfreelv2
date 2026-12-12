import path from "node:path";
import { Api, InputFile } from "grammy";
import { env } from "../config/env.js";
import { freelancehuntParser } from "../parsers/freelancehunt.parser.js";
import { tgParser } from "../parsers/tg.parser.js";
import { kworkParser } from "../parsers/kwork.parser.js";
import { OrderRepository } from "../repositories/order.repository.js";
import { UserRepository } from "../repositories/user.repository.js";
import { orderView } from "../bot/views/order.view.js";

const STOP_WORDS = [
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
  "выявить мошенника",
  "ЧитатьБольше",
  "вакансий тут ",
];

const failedParsers = new Set<string>();

function matchesTag(haystack: string, tag: string): boolean {
  const escaped = tag.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escaped) return false;
  const regex = new RegExp(`(^|[^a-zа-яё0-9])${escaped}`, "i");
  return regex.test(haystack);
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
          `⚠️ Парсер <b>${res.name}</b> упал: ${reason}`,
          {
            parse_mode: "HTML",
          },
        )
        .catch(() => {});
    } else if (!isBroken && failedParsers.has(res.name)) {
      failedParsers.delete(res.name);
      await api
        .sendMessage(
          env.ADMIN_ID,
          `✅ Парсер <b>${res.name}</b> восстановился (найдено: ${res.orders.length})`,
          { parse_mode: "HTML" },
        )
        .catch(() => {});
    }
  }
}

export const OrderService = {
  async collectAndBroadcast(api: Api) {
    const results = await Promise.all([
      runParser("freelancehunt", () => freelancehuntParser.parse()),
      runParser("tg", () => tgParser.parse()),
      runParser("kwork", () => kworkParser.parse()),
    ]);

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

    const users = await UserRepository.findActiveUsers();

    for (const user of users) {
      for (const order of savedOrders) {
        const alreadySent = await OrderRepository.wasSentToUser(
          user.id,
          order.id,
        );
        if (alreadySent) continue;

        if (user.disabledSources.includes(order.source)) continue;

        const haystack =
          `${order.title} ${order.description} ${order.tags.join(" ")}`.toLowerCase();
        const blockedBy = STOP_WORDS.find((w) => haystack.includes(w));
        if (blockedBy) {
          console.log(`[Filter] Срезан "${blockedBy}": ${order.title}`);
          continue;
        }

        const matched = user.tags.some((t) => matchesTag(haystack, t));
        if (!matched) continue;

        try {
          await api.raw.sendRichMessage({
            chat_id: Number(user.telegramId),
            rich_message: {
              html: `<img src="tg://photo?id=banner" />\n${orderView.renderCard(order)}`,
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
