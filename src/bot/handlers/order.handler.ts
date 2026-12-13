import { Bot } from "grammy";
import { OrderRepository } from "../../repositories/order.repository.js";
import { UserService } from "../../services/user.service.js";
import { AiService } from "../../services/ai.service.js";
import { orderView } from "../views/order.view.js";

const COOLDOWN_MS = 15_000;
const offerCooldown = new Map<number, number>();

export function registerOrderHandlers(bot: Bot) {
  bot.callbackQuery(/^order:offer:(\d+)$/, async (ctx) => {
    if (!ctx.from) return;

    const userId = ctx.from.id;
    const now = Date.now();
    const last = offerCooldown.get(userId) ?? 0;

    if (now - last < COOLDOWN_MS) {
      const wait = Math.ceil((COOLDOWN_MS - (now - last)) / 1000);
      await ctx.answerCallbackQuery({
        text: `Подожди ${wait} сек. перед следующей генерацией`,
        show_alert: true,
      });
      return;
    }

    const orderId = Number(ctx.match[1]);
    const [order, user] = await Promise.all([
      OrderRepository.findById(orderId),
      UserService.getByTelegramId(BigInt(userId)),
    ]);

    if (!order || !user) {
      await ctx.answerCallbackQuery({
        text: "Заказ или профиль не найден",
        show_alert: true,
      });
      return;
    }

    offerCooldown.set(userId, now);
    await ctx.answerCallbackQuery("Генерирую оффер...");

    try {
      const offer = await AiService.generateOffer(order, user);
      await ctx.replyWithRichMessage({
        html: orderView.renderOffer(order, offer),
      });
    } catch (error) {
      console.error("Order offer error:", error);
      await ctx.reply("Не удалось сгенерировать оффер. Попробуй чуть позже.");
    }
  });
}
