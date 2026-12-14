import { type Api, GrammyError } from "grammy";
import { orderView } from "../bot/views/order.view.js";
import { env } from "../config/env.js";
import { OrderService, type ParserRunResult } from "../services/order.service.js";
import {
  cacheBannerFileId,
  getBannerMedia,
  hasCachedBannerFileId,
  invalidateBannerFileId,
} from "../utils/banner.js";
import { escapeHtml } from "../utils/html.js";
import { logger } from "../utils/logger.js";

const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
const failedParsers = new Set<string>();

let isRunning = false;
let lastCleanupAt = 0;

async function notifyAdminAboutParsers(api: Api, results: ParserRunResult[]) {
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
      const sent = await api.raw.sendRichMessage({
        chat_id: chatId,
        rich_message: {
          html: `<img src="tg://photo?id=banner" />\n${html}`,
          media: [
            {
              id: "banner",
              media: { type: "photo", media: getBannerMedia(bannerPath) },
            },
          ],
        },
      });
      cacheBannerFileId(bannerPath, sent);
      return "sent";
    } catch (error) {
      if (error instanceof GrammyError) {
        if (error.error_code === 403) {
          return "blocked";
        }
        if (error.error_code === 429 && attempt === 0) {
          const retryAfter = error.parameters?.retry_after ?? 5;
          logger.warn(`[Telegram] 429 Too Many Requests, ждём ${retryAfter}с`);
          await new Promise((r) => setTimeout(r, (retryAfter + 1) * 1000));
          continue;
        }
      }
      if (hasCachedBannerFileId(bannerPath) && attempt === 0) {
        invalidateBannerFileId(bannerPath);
        continue;
      }
      logger.error("Failed to send order", error, { chatId });
      return "failed";
    }
  }
  return "failed";
}

export async function runBroadcastCycle(api: Api) {
  if (isRunning) {
    logger.warn("[Parser] Предыдущий цикл ещё идёт, пропускаем запуск.");
    return;
  }

  isRunning = true;
  try {
    if (Date.now() - lastCleanupAt > CLEANUP_INTERVAL_MS) {
      lastCleanupAt = Date.now();
      await OrderService.cleanupOldOrders(14).catch((err) =>
        logger.error("[Cleanup] Error", err),
      );
    }

    const { parserResults } = await OrderService.collectNewOrders();
    await notifyAdminAboutParsers(api, parserResults);

    const deliveries = await OrderService.getPendingDeliveries(6, 10);
    for (const { user, orders } of deliveries) {
      for (const order of orders) {
        const status = await sendOrderWithRetry(
          api,
          Number(user.telegramId),
          orderView.renderCard(order),
          orderView.getBanner(order.source),
        );

        if (status === "blocked") {
          logger.info(
            `[Broadcast] Юзер ${user.telegramId} заблокировал бота — выключаем`,
          );
          await OrderService.deactivateUser(user.id).catch(() => {});
          break;
        }

        if (status === "sent") {
          await OrderService.markAsSent(user.id, order.id);
          await new Promise((r) => setTimeout(r, 80));
        }
      }
    }
  } finally {
    isRunning = false;
  }
}

export async function sendCatchupOrdersForUser(
  api: Api,
  user: {
    id: number;
    telegramId: bigint;
    disabledSources: readonly string[];
    tags: readonly string[];
    testMode: boolean;
  },
  limit = 3,
) {
  const orders = await OrderService.getRecentOrdersForUser(user, 12, limit);
  for (const order of orders) {
    const status = await sendOrderWithRetry(
      api,
      Number(user.telegramId),
      orderView.renderCard(order),
      orderView.getBanner(order.source),
    );
    if (status === "blocked") {
      await OrderService.deactivateUser(user.id).catch(() => {});
      break;
    }
    if (status === "sent") {
      await OrderService.markAsSent(user.id, order.id);
      await new Promise((r) => setTimeout(r, 80));
    }
  }
}
