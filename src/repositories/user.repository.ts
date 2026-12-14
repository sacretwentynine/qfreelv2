import { orm } from "../prisma/db.js";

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
        tags: ["бот", "telegram", "сайт"],
      },
      update: {
        username: data.username ?? null,
        firstName: data.firstName ?? null,
      },
      conflictOn: { telegramId: data.telegramId },
    });
  },
  async updateTags(telegramId: bigint, tags: string[]) {
    return await orm.User.where({ telegramId }).update({ tags });
  },

  async setActive(telegramId: bigint, isActive: boolean) {
    return await orm.User.where({ telegramId }).update({ isActive });
  },

  async updateAiProfile(
    telegramId: bigint,
    data: { aiStack?: string; aiBio?: string; aiPortfolio?: string },
  ) {
    return await orm.User.where({ telegramId }).update({
      ...(data.aiStack !== undefined ? { aiStack: data.aiStack } : {}),
      ...(data.aiBio !== undefined ? { aiBio: data.aiBio } : {}),
      ...(data.aiPortfolio !== undefined
        ? { aiPortfolio: data.aiPortfolio }
        : {}),
    });
  },

  async findActiveUsers() {
    return await orm.User.where({ isActive: true }).all();
  },

  async updateDisabledSources(telegramId: bigint, disabledSources: string[]) {
    return await orm.User.where({ telegramId }).update({ disabledSources });
  },
  async updateTestMode(telegramId: bigint, testMode: boolean) {
    return await orm.User.where({ telegramId }).update({ testMode });
  },
};
