import { UserRepository } from "../repositories/user.repository.js";
import { SOURCE_IDS } from "../config/sources.js";

export const UserService = {
  async syncFromTelegram(tgUser: {
    id: number;
    username?: string;
    first_name?: string;
  }) {
    return await UserRepository.upsertUser({
      telegramId: BigInt(tgUser.id),
      username: tgUser.username ?? null,
      firstName: tgUser.first_name ?? null,
    });
  },

  async getByTelegramId(telegramId: bigint) {
    return await UserRepository.findByTelegramId(telegramId);
  },
  async toggleActive(telegramId: bigint) {
    const user = await UserRepository.findByTelegramId(telegramId);
    if (!user) {
      console.error(`toggleActive error: [user not defined]`);
      return null;
    }
    return await UserRepository.setActive(telegramId, !user.isActive);
  },
  async addTags(telegramId: bigint, newTags: string[]) {
    const user = await UserRepository.findByTelegramId(telegramId);
    if (!user) {
      console.error(`addTags error: [user not defined]`);
      return null;
    }
    const merged = [...new Set([...user.tags, ...newTags])];
    return await UserRepository.updateTags(telegramId, merged);
  },
  async removeTagsByNumbers(telegramId: bigint, numbers: number[]) {
    const user = await UserRepository.findByTelegramId(telegramId);
    if (!user) {
      console.error(`removeTagsByNumbers error: [user not defined]`);
      return null;
    }

    const indexesToRemove = new Set(numbers.map((n) => n - 1));
    const updated = user.tags.filter((_, i) => !indexesToRemove.has(i));
    return await UserRepository.updateTags(telegramId, updated);
  },

  async updateTags(telegramId: bigint, tags: string[]) {
    return await UserRepository.updateTags(telegramId, tags);
  },

  async updateAiField(
    telegramId: bigint,
    field: "aiStack" | "aiBio" | "aiPortfolio",
    value: string,
  ) {
    return await UserRepository.updateAiProfile(telegramId, { [field]: value });
  },

  async toggleSource(telegramId: bigint, sourceId: string) {
    if (!SOURCE_IDS.has(sourceId)) return null;
    const user = await UserRepository.findByTelegramId(telegramId);
    if (!user) return null;

    const isDisabled = user.disabledSources.includes(sourceId);
    const next = isDisabled
      ? user.disabledSources.filter((s) => s !== sourceId)
      : [...user.disabledSources, sourceId];

    return UserRepository.updateDisabledSources(telegramId, next);
  },
  async toggleTestMode(telegramId: bigint) {
    const user = await UserRepository.findByTelegramId(telegramId);
    if (!user) return null;
    return UserRepository.updateTestMode(telegramId, !user.testMode);
  },
};
