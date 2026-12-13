import fs from "node:fs";
import path from "node:path";
import { Api, GrammyError, InputFile } from "grammy";
import { env } from "../config/env.js";
import { OrderRepository } from "../repositories/order.repository.js";
import { UserRepository } from "../repositories/user.repository.js";
import { orderView } from "../bot/views/order.view.js";
import { ALL_PARSERS } from "../parsers/index.js";
import { escapeHtml } from "../utils/html.js";

const STOP_WORDS = [
  "переходите в бота",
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
  "читатьбольше",
  "вакансий тут",
  "вам доступны",
  "подработка",
].map((w) => w.toLowerCase().trim());

const failedParsers = new Set<string>();
const bannerCache = new Map<string, Uint8Array>();

let isRunning = false;
let lastCleanupAt = 0;
const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

function getBannerInput(bannerPath: string): InputFile {
  let bytes = bannerCache.get(bannerPath);
  if (!bytes) {
    bytes = fs.readFileSync(path.resolve(process.cwd(), bannerPath));
    bannerCache.set(bannerPath, bytes);
  }
  return new InputFile(bytes, path.basename(bannerPath));
}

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
          `Парсер <b>${escapeHtml(res.name)}</b> упал: ${escapeHtml(reason)}`,
          { parse_mode: "HTML" },
        )
        .catch(() => {});
    } else if (!isBroken && failedParsers.has(res.name)) {
      failedParsers.delete(res.name);
      await api
        .sendMessage(
          env.ADMIN_ID,
          `Парсер <b>${escapeHtml(res.name)}</b> восстановился (найдено: ${res.orders.length})`,
          { parse_mode: "HTML" },
        )
        .catch(() => {});
    }
  }
}

async function sendOrderWithRetry(
  api: Api,
  chatId: number,
  html: string,
  bannerPath: string,
): Promise<"sent" | "blocked" | "failed"> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await api.raw.sendRichMessage({
        chat_id: chatId,
        rich_message: {
          html: `<img src="tg://photo?id=banner" />\n${html}`,
          media: [
            {
              id: "banner",
              media: { type: "photo", media: getBannerInput(bannerPath) },
            },
          ],
        },
      });
      return "sent";
    } catch (error) {
      if (error instanceof GrammyError) {
        if (error.error_code === 403) {
          return "blocked";
        }
        if (error.error_code === 429 && attempt === 0) {
          const retryAfter = error.parameters?.retry_after ?? 5;
          console.warn(`[Telegram] 429 Too Many Requests, ждём ${retryAfter}с`);
          await new Promise((r) => setTimeout(r, (retryAfter + 1) * 1000));
          continue;
        }
      }
      console.error("Failed to send order:", error);
      return "failed";
    }
  }
  return "failed";
}

export const OrderService = {
  async collectAndBroadcast(api: Api) {
    if (isRunning) {
      console.warn("[Parser] Предыдущий цикл ещё идёт, пропускаем запуск.");
      return;
    }

    isRunning = true;
    try {
      if (Date.now() - lastCleanupAt > CLEANUP_INTERVAL_MS) {
        lastCleanupAt = Date.now();
        await OrderRepository.deleteOlderThan(14).catch((err) =>
          console.error("[Cleanup] Error:", err),
        );
      }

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

      // Фильтруем стоп-слова один раз на заказ, до цикла по юзерам
      const eligibleOrders: {
        order: (typeof savedOrders)[number];
        haystack: string;
      }[] = [];
      for (const order of savedOrders) {
        const haystack =
          `${order.title} ${order.description} ${order.tags.join(" ")}`.toLowerCase();
        const blockedBy = STOP_WORDS.find((w) => haystack.includes(w));
        if (blockedBy) {
          console.log(`[Filter] Срезан "${blockedBy}": ${order.title}`);
          continue;
        }
        eligibleOrders.push({ order, haystack });
      }

      if (eligibleOrders.length === 0) return;

      const [users, sentKeys] = await Promise.all([
        UserRepository.findActiveUsers(),
        OrderRepository.findSentKeys(eligibleOrders.map((e) => e.order.id)),
      ]);

      for (const user of users) {
        for (const { order, haystack } of eligibleOrders) {
          if (user.disabledSources.includes(order.source)) continue;
          if (sentKeys.has(`${user.id}:${order.id}`)) continue;

          if (!user.testMode) {
            const matched = user.tags.some((t) => matchesTag(haystack, t));
            if (!matched) continue;
          }

          const status = await sendOrderWithRetry(
            api,
            Number(user.telegramId),
            orderView.renderCard(order),
            orderView.getBanner(order.source),
          );

          if (status === "blocked") {
            console.log(
              `[Broadcast] Юзер ${user.telegramId} заблокировал бота — выключаем`,
            );
            await OrderRepository.deactivateUser(user.id).catch(() => {});
            break;
          }

          if (status === "sent") {
            sentKeys.add(`${user.id}:${order.id}`);
            await OrderRepository.markAsSent(user.id, order.id);
            await new Promise((r) => setTimeout(r, 80));
          }
        }
      }
    } finally {
      isRunning = false;
    }
  },
};
