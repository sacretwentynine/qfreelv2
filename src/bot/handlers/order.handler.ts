import type { Bot } from "grammy";
import { AiService } from "../../services/ai.service.js";
import { OrderService } from "../../services/order.service.js";
import { logger } from "../../utils/logger.js";
import type { MyContext } from "../../utils/types.js";
import { orderView } from "../views/order.view.js";

const COOLDOWN_MS = 15_000;
const offerCooldown = new Map<number, number>();

export function registerOrderHandlers(bot: Bot<MyContext>) {
  bot.callbackQuery(/^order:offer:(\d+)$/, async (ctx) => {
    if (!ctx.from) return;

    const userId = ctx.from.id;
    const now = Date.now();
    const last = offerCooldown.get(userId) ?? 0;

    if (now - last < COOLDOWN_MS) {
      const wait = Math.ceil((COOLDOWN_MS - (now - last)) / 1000);
      await ctx
        .answerCallbackQuery({
          text: `Подожди ${wait} сек. перед следующей генерацией`,
          show_alert: true,
        })
        .catch(() => {});
      return;
    }

    const orderId = Number(ctx.match[1]);
    const user = ctx.appUser;
    const order = await OrderService.getOrderById(orderId);

    if (!order || !user) {
      await ctx
        .answerCallbackQuery({
          text: "Заказ или профиль не найден",
          show_alert: true,
        })
        .catch(() => {});
      return;
    }

    offerCooldown.set(userId, now);
    await ctx.answerCallbackQuery("Генерирую оффер...").catch(() => {});

    try {
      const offer = await AiService.generateOffer(order, user);
      await ctx.replyWithRichMessage({
        html: orderView.renderOffer(order, offer),
      });
    } catch (error) {
      logger.error("Order offer error", error, { orderId, userId });
      await ctx
        .reply("Не удалось сгенерировать оффер. Попробуй чуть позже.")
        .catch(() => {});
    }
  });
}
