import type { ParsedOrder } from "../parsers/types.js";
import { orm } from "../prisma/db.js";

export type OrderInsertInput = Omit<ParsedOrder, "source"> & {
  source: ParsedOrder["source"] | "tg_skip";
};

export const OrderRepository = {
  async findById(id: number) {
    return await orm.Order.where({ id }).first();
  },

  async findExistingUrls(urls: string[]) {
    if (urls.length === 0) return new Set<string>();
    const rows = await orm.Order.where((o) => o.url.in(urls))
      .select("url")
      .all();
    return new Set(rows.map((r) => r.url));
  },

  async createOrders(orders: OrderInsertInput[]) {
    if (orders.length === 0) return [];
    return await orm.Order.createAll(orders);
  },

  async findRecentOrders(hoursBack: number) {
    const cutoff = new Date(Date.now() - hoursBack * 60 * 60 * 1000);
    return await orm.Order.where((o) => o.createdAt.gte(cutoff))
      .where((o) => o.source.neq("tg_skip"))
      .orderBy((o) => o.createdAt.desc())
      .all();
  },

  async findSentKeys(orderIds: number[]) {
    if (orderIds.length === 0) return new Set<string>();
    const rows = await orm.SentOrder.where((s) => s.orderId.in(orderIds))
      .select("userId", "orderId")
      .all();
    return new Set(rows.map((r) => `${r.userId}:${r.orderId}`));
  },

  async findSentOrderIdsForUser(userId: number, orderIds: number[]) {
    if (orderIds.length === 0) return new Set<number>();
    const rows = await orm.SentOrder.where({ userId })
      .where((s) => s.orderId.in(orderIds))
      .select("orderId")
      .all();
    return new Set(rows.map((r) => r.orderId));
  },

  async markAsSent(userId: number, orderId: number) {
    try {
      return await orm.SentOrder.create({ userId, orderId });
    } catch (error) {
      console.error(error);
      return null;
    }
  },

  async deactivateUser(userId: number) {
    await orm.User.where({ id: userId }).update({ isActive: false });
  },

  async deleteOlderThan(days: number) {
    const cutoff = new Date(Date.now() - days * 86_400_000);
    return await orm.Order.where((o) => o.createdAt.lt(cutoff)).deleteAll();
  },
};
