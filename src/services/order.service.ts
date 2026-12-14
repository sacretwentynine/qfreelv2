import { ALL_PARSERS } from "../parsers/index.js";
import type { ParsedOrder } from "../parsers/types.js";
import {
  OrderRepository,
  type OrderInsertInput,
} from "../repositories/order.repository.js";
import { UserRepository } from "../repositories/user.repository.js";
import { logger } from "../utils/logger.js";
import { AiService } from "./ai.service.js";
import { findStopWord, matchesAnyTag, normalizeText } from "./matching.js";

const AI_BATCH_SIZE = 12;
const MAX_AI_TG_POSTS_PER_CYCLE = 36;
const AI_BATCH_DELAY_MS = 2000;

export interface ParserRunResult {
  name: string;
  orders: ParsedOrder[];
  error?: string;
}

async function runParser(
  name: string,
  fn: () => Promise<ParsedOrder[]>,
): Promise<ParserRunResult> {
  try {
    const orders = await fn();
    return { name, orders };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    logger.error(`[Parser:${name}] FAILED`, err);
    return { name, orders: [], error };
  }
}

function toRawOrder(order: ParsedOrder): OrderInsertInput {
  return {
    ...order,
    description: order.description.slice(0, 600),
  };
}

async function cleanTgOrdersWithAi(
  tgOrders: ParsedOrder[],
): Promise<OrderInsertInput[]> {
  if (tgOrders.length === 0) return [];

  const toProcess = tgOrders.slice(0, MAX_AI_TG_POSTS_PER_CYCLE);
  const overflow = tgOrders.slice(MAX_AI_TG_POSTS_PER_CYCLE).map(toRawOrder);
  const output: OrderInsertInput[] = [];

  let aiSkippedCount = 0;
  let aiSplitCount = 0;
  let rateLimited = false;

  for (let start = 0; start < toProcess.length; start += AI_BATCH_SIZE) {
    const slice = toProcess.slice(start, start + AI_BATCH_SIZE);

    if (rateLimited) {
      output.push(...slice.map(toRawOrder));
      continue;
    }

    if (start > 0) {
      await new Promise((r) => setTimeout(r, AI_BATCH_DELAY_MS));
    }

    const batchPayload = slice.map((o, idx) => ({
      idx,
      text: o.description,
    }));

    const aiRes = await AiService.cleanTgPostsBatch(batchPayload);
    if (aiRes.rateLimited) {
      rateLimited = true;
    }

    for (let idx = 0; idx < slice.length; idx++) {
      const raw = slice[idx];
      if (!raw) continue;

      const cleaned = aiRes.results.get(idx);
      if (!cleaned) {
        output.push(toRawOrder(raw));
        continue;
      }

      if (!cleaned.isOrder || !cleaned.items || cleaned.items.length === 0) {
        aiSkippedCount++;
        output.push({
          ...raw,
          source: "tg_skip",
          title: "[skip]",
          description: "",
          budget: null,
          tags: [],
        });
        continue;
      }

      if (cleaned.items.length > 1) {
        aiSplitCount += cleaned.items.length - 1;
      }

      cleaned.items.forEach((item, k) => {
        output.push({
          source: "tg",
          externalId: k === 0 ? raw.externalId : `${raw.externalId}#${k + 1}`,
          url: k === 0 ? raw.url : `${raw.url}#${k + 1}`,
          title: item.title.slice(0, 100),
          description: item.description.slice(0, 600),
          budget: item.budget ?? null,
          tags: item.tags ?? [],
          publishedAt: raw.publishedAt,
        });
      });
    }
  }

  if (toProcess.length > 0) {
    logger.info("[AI-Filter]", {
      processed: toProcess.length,
      overflowRaw: overflow.length,
      skipped: aiSkippedCount,
      splitExtra: aiSplitCount,
      rateLimited,
    });
  }

  return [...output, ...overflow];
}

export const OrderService = {
  async getOrderById(orderId: number) {
    return await OrderRepository.findById(orderId);
  },

  async cleanupOldOrders(days = 14) {
    return await OrderRepository.deleteOlderThan(days);
  },

  async collectNewOrders() {
    const parserResults = await Promise.all(
      ALL_PARSERS.map((parser) =>
        runParser(parser.source, () => parser.parse()),
      ),
    );

    const summary = parserResults
      .map(
        (r) =>
          `${r.name}: ${r.orders.length}${r.error ? ` (ERR: ${r.error})` : ""}`,
      )
      .join(" | ");

    const allOrders = parserResults.flatMap((r) => r.orders);
    const uniqueOrders = [
      ...new Map(allOrders.map((o) => [o.url, o])).values(),
    ];

    const existingUrls = await OrderRepository.findExistingUrls(
      uniqueOrders.map((o) => o.url),
    );

    const newOrders = uniqueOrders.filter((o) => !existingUrls.has(o.url));
    const nonTgOrders: OrderInsertInput[] = newOrders
      .filter((o) => o.source !== "tg")
      .map(toRawOrder);
    const tgOrders = newOrders.filter((o) => o.source === "tg");

    const processedTg = await cleanTgOrdersWithAi(tgOrders);
    const toSave = [
      ...new Map(
        [...nonTgOrders, ...processedTg].map((o) => [o.url, o]),
      ).values(),
    ];

    const savedOrders = await OrderRepository.createOrders(toSave);

    logger.info(`[Parser] ${summary} | Сохранено: ${savedOrders.length}`);
    return { parserResults, savedCount: savedOrders.length };
  },

  async getPendingDeliveries(hoursBack = 6, maxPerUser = 10) {
    const recentOrders = await OrderRepository.findRecentOrders(hoursBack);
    if (recentOrders.length === 0) return [];

    const eligibleOrders: {
      order: (typeof recentOrders)[number];
      haystack: string;
    }[] = [];

    for (const order of recentOrders) {
      if (order.source === "tg_skip") continue;

      const haystack = normalizeText(
        `${order.title} ${order.description} ${order.tags.join(" ")}`,
      );
      const blockedBy = findStopWord(haystack);
      if (blockedBy) {
        logger.info(`[Filter] Срезан "${blockedBy}": ${order.title}`);
        continue;
      }
      eligibleOrders.push({ order, haystack });
    }

    if (eligibleOrders.length === 0) return [];

    const [users, sentKeys] = await Promise.all([
      UserRepository.findActiveUsers(),
      OrderRepository.findSentKeys(eligibleOrders.map((e) => e.order.id)),
    ]);

    const deliveries: {
      user: (typeof users)[number];
      orders: (typeof recentOrders)[number][];
    }[] = [];

    for (const user of users) {
      const matchedOrders: (typeof recentOrders)[number][] = [];

      for (const { order, haystack } of eligibleOrders) {
        if (user.disabledSources.includes(order.source)) continue;
        if (sentKeys.has(`${user.id}:${order.id}`)) continue;

        if (!user.testMode && !matchesAnyTag(haystack, user.tags)) {
          continue;
        }

        matchedOrders.push(order);
        if (matchedOrders.length >= maxPerUser) break;
      }

      if (matchedOrders.length > 0) {
        deliveries.push({ user, orders: matchedOrders });
      }
    }

    return deliveries;
  },

  async getRecentOrdersForUser(
    user: {
      id: number;
      disabledSources: readonly string[];
      tags: readonly string[];
      testMode: boolean;
    },
    hoursBack = 12,
    limit = 3,
  ) {
    const recentOrders = await OrderRepository.findRecentOrders(hoursBack);
    if (recentOrders.length === 0) return [];

    const sentIds = await OrderRepository.findSentOrderIdsForUser(
      user.id,
      recentOrders.map((o) => o.id),
    );

    const matched: (typeof recentOrders)[number][] = [];
    for (const order of recentOrders) {
      if (order.source === "tg_skip") continue;
      if (sentIds.has(order.id)) continue;
      if (user.disabledSources.includes(order.source)) continue;

      const haystack = normalizeText(
        `${order.title} ${order.description} ${order.tags.join(" ")}`,
      );
      if (findStopWord(haystack)) continue;
      if (!user.testMode && !matchesAnyTag(haystack, user.tags)) continue;

      matched.push(order);
      if (matched.length >= limit) break;
    }

    return matched;
  },

  async markAsSent(userId: number, orderId: number) {
    return await OrderRepository.markAsSent(userId, orderId);
  },

  async deactivateUser(userId: number) {
    await OrderRepository.deactivateUser(userId);
  },
};
