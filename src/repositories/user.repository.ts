import { db, orm } from "../prisma/db.js";

export const UserRepository = {
  async findByTelegramId(telegramId: bigint) {
    return await orm.User.where({ telegramId }).first();
  },
  async upsertUser(data: {
    telegramId: bigint;
    username?: string | null;
    firstName?: string | null;
  }) {
    return await orm.User.upsert({
      create: {
        telegramId: data.telegramId,
        username: data.username ?? null,
        firstName: data.firstName ?? null,
        tags: ["tg_bots"],
      },
      update: {
        username: data.username ?? null,
        firstName: data.firstName ?? null,
      },
      conflictOn: { telegramId: data.telegramId },
    });
  },
};
