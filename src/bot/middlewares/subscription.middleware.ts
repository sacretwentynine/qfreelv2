import { Context, NextFunction } from "grammy";
import { SubscriptionService } from "../../services/subscription.service.js";
import { showRichScreen } from "../../utils/renderScreen.js";
import { UserService } from "../../services/user.service.js";
import { userView } from "../views/menu.view.js";
import { subscriptionView } from "../views/subscription.view.js";

export async function subscriptionMiddleware(ctx: Context, next: NextFunction) {
  if (!ctx.from) return next();

  if (ctx.callbackQuery?.data === "sub:check") {
    const result = await SubscriptionService.isSubscribed(ctx.api, ctx.from.id);
    if (!result) {
      await ctx.answerCallbackQuery({
        text: "Сначала подпишись на канал!",
        show_alert: true,
      });
      return;
    }
    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;
    await ctx.answerCallbackQuery("Подписка подтверждена!");
    await showRichScreen(ctx, userView.renderMainMenu(user));
    return;
  } else {
    const subscribed = await SubscriptionService.isSubscribed(
      ctx.api,
      ctx.from.id,
    );
    if (!subscribed) {
      if (ctx.callbackQuery) {
        await ctx.answerCallbackQuery("Подпишитесь");
      }
      await showRichScreen(ctx, subscriptionView.renderGate());
      return;
    }
    if (subscribed) {
      await next();
    }
  }
}
