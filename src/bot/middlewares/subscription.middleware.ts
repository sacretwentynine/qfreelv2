import type { NextFunction } from "grammy";
import { SubscriptionService } from "../../services/subscription.service.js";
import { showRichScreen } from "../../utils/renderScreen.js";
import { UserService } from "../../services/user.service.js";
import type { MyContext } from "../../utils/types.js";
import { userView } from "../views/menu.view.js";
import { subscriptionView } from "../views/subscription.view.js";
import { setCachedUser } from "./user.middleware.js";

const SUB_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_SUB_CACHE_SIZE = 2000;
const subCache = new Map<number, number>();

function cacheSubscription(userId: number) {
  if (!subCache.has(userId) && subCache.size >= MAX_SUB_CACHE_SIZE) {
    const oldestKey = subCache.keys().next().value;
    if (oldestKey !== undefined) {
      subCache.delete(oldestKey);
    }
  }
  subCache.set(userId, Date.now() + SUB_CACHE_TTL_MS);
}

export async function subscriptionMiddleware(
  ctx: MyContext,
  next: NextFunction,
) {
  if (!ctx.from) return next();

  const userId = ctx.from.id;

  if (ctx.callbackQuery?.data === "sub:check") {
    const result = await SubscriptionService.isSubscribed(ctx.api, userId);
    if (!result) {
      subCache.delete(userId);
      await ctx
        .answerCallbackQuery({
          text: "Сначала подпишись на канал!",
          show_alert: true,
        })
        .catch(() => {});
      return;
    }

    cacheSubscription(userId);
    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) {
      await ctx.answerCallbackQuery().catch(() => {});
      return;
    }
    setCachedUser(user);
    await ctx.answerCallbackQuery("Подписка подтверждена!").catch(() => {});
    await showRichScreen(ctx, userView.renderMainMenu(user), "assets/main.jpg");
    return;
  }

  const cachedUntil = subCache.get(userId) ?? 0;
  if (cachedUntil > Date.now()) {
    await next();
    return;
  }

  const subscribed = await SubscriptionService.isSubscribed(ctx.api, userId);
  if (!subscribed) {
    subCache.delete(userId);
    if (ctx.callbackQuery) {
      await ctx.answerCallbackQuery("Подпишитесь").catch(() => {});
    }
    await showRichScreen(ctx, subscriptionView.renderGate());
    return;
  }

  cacheSubscription(userId);
  await next();
}
