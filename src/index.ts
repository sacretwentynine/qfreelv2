import http from "node:http";
import { Bot } from "grammy";
import { env } from "./config/env.js";
import { registerMenuHandlers } from "./bot/handlers/menu.handler.js";
import { registerOrderHandlers } from "./bot/handlers/order.handler.js";
import { subscriptionMiddleware } from "./bot/middlewares/subscription.middleware.js";
import cron from "node-cron";
import { OrderService } from "./services/order.service.js";

const bot = new Bot(env.BOT_TOKEN);
bot.use(subscriptionMiddleware);
registerMenuHandlers(bot);
registerOrderHandlers(bot);
cron.schedule("*/10 * * * *", () => {
  OrderService.collectAndBroadcast(bot.api).catch((err) => {
    console.error("Cron parse error:", err);
  });
});

bot.catch((err) => console.error("Bot error:", err));

const port = Number(process.env.PORT) || 3000;
http
  .createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("OK");
  })
  .listen(port, "0.0.0.0", () => {
    console.log(`Healthcheck server listening on port ${port}`);
  });
bot.start({
  onStart: async () => {
    console.log("🤖 Bot started!");
    await bot.api
      .setMyCommands([
        { command: "start", description: "Главное меню" },
        { command: "test", description: "Прислать тестовый заказ" },
        { command: "add", description: "Добавить теги (/add react, бот)" },
        { command: "del", description: "Удалить теги по номерам (/del 1 2)" },
      ])
      .catch(console.error);
    OrderService.collectAndBroadcast(bot.api).catch(console.error);
  },
});
