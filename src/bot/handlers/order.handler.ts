import { Bot } from "grammy";
import { OrderRepository } from "../../repositories/order.repository.js";
import { UserService } from "../../services/user.service.js";
import { AiService } from "../../services/ai.service.js";
import { orderView } from "../views/order.view.js";
export function registerOrderHandlers(bot: Bot) {
  bot.callbackQuery(/^order:offer:(\d+)$/, async (ctx) => {
    if (!ctx.from) return;
    const orderId = Number(ctx.match[1]);
    const [order, user] = await Promise.all([
      OrderRepository.findById(orderId),
      UserService.getByTelegramId(BigInt(ctx.from.id)),
    ]);
    if (!order || !user) {
      await ctx.answerCallbackQuery({
        text: "Заказ или профиль не найден",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery("Генерирую оффер...");
    const offer = await AiService.generateOffer(order, user);
    await ctx.replyWithRichMessage({
      html: orderView.renderOffer(order, offer),
    });
  });
}
