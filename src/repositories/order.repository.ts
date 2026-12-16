import { ParsedOrder } from "../parsers/types.js";
import { orm } from "../prisma/db.js";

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

  async createOrders(orders: ParsedOrder[]) {
    if (orders.length === 0) return [];
    return await orm.Order.createAll(orders);
  },

  async wasSentToUser(userId: number, orderId: number) {
    const row = await orm.SentOrder.where({ userId, orderId }).first();
    if (!row) return null;
    return Boolean(row);
  },

  async markAsSent(userId: number, orderId: number) {
    try {
      return await orm.SentOrder.create({ userId, orderId });
    } catch (error) {
      console.error(error);
      return null;
    }
  },

  async deleteOldOrders(days = 3): Promise<number> {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const oldOrders = await orm.Order.where((o) => o.createdAt.lt(cutoff))
      .select("id")
      .all();

    if (oldOrders.length === 0) return 0;

    const oldIds = oldOrders.map((o) => o.id);

    await orm.SentOrder.where((s) => s.orderId.in(oldIds)).delete();
    await orm.Order.where((o) => o.id.in(oldIds)).delete();

    return oldIds.length;
  },
};
