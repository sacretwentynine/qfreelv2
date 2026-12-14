import type { NextFunction } from "grammy";
import { UserService } from "../../services/user.service.js";
import type { AppUser, MyContext } from "../../utils/types.js";

const USER_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_SIZE = 1000;

interface CacheEntry {
  user: AppUser;
  expiresAt: number;
}

const userCache = new Map<number, CacheEntry>();

export function setCachedUser(user: AppUser) {
  const tgId = Number(user.telegramId);
  if (!userCache.has(tgId) && userCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = userCache.keys().next().value;
    if (oldestKey !== undefined) {
      userCache.delete(oldestKey);
    }
  }
  userCache.set(tgId, {
    user,
    expiresAt: Date.now() + USER_CACHE_TTL_MS,
  });
}

export function invalidateUserCache(telegramId: number) {
  userCache.delete(telegramId);
}

export async function userMiddleware(ctx: MyContext, next: NextFunction) {
  if (!ctx.from) return next();

  const now = Date.now();
  const cached = userCache.get(ctx.from.id);
  if (cached && cached.expiresAt > now) {
    ctx.appUser = cached.user;
    return next();
  }
  userCache.delete(ctx.from.id);

  let user = await UserService.getByTelegramId(BigInt(ctx.from.id));
  if (!user) {
    user = await UserService.syncFromTelegram(ctx.from);
  }
  if (user) {
    setCachedUser(user);
    ctx.appUser = user;
  }

  return next();
}
