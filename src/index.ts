import http from "node:http";
import { Bot } from "grammy";
import cron from "node-cron";
import { env } from "./config/env.js";
import { registerMenuHandlers } from "./bot/handlers/menu.handler.js";
import { registerOrderHandlers } from "./bot/handlers/order.handler.js";
import { subscriptionMiddleware } from "./bot/middlewares/subscription.middleware.js";
import { OrderService } from "./services/order.service.js";
import { OrderRepository } from "./repositories/order.repository.js";

const bot = new Bot(env.BOT_TOKEN);
bot.use(subscriptionMiddleware);
registerMenuHandlers(bot);
registerOrderHandlers(bot);

// Парсинг и рассылка каждые 10 минут
cron.schedule("*/10 * * * *", () => {
  OrderService.collectAndBroadcast(bot.api).catch((err) => {
    fetch("https://qfreelv2.onrender.com").catch(() => {});
    console.error("Cron parse error:", err);
  });
});

// Ежедневная очистка заказов старше 3 дней в 04:00
cron.schedule("0 4 * * *", async () => {
  try {
    const deletedCount = await OrderRepository.deleteOldOrders(3);
    console.log(`[Cleanup] Удалено заказов старше 3 дней: ${deletedCount}`);
  } catch (err) {
    console.error("[Cleanup] Ошибка очистки базы:", err);
  }
});

bot.catch((err) => console.error("Bot error:", err));

const port = Number(process.env.PORT) || 3000;
const server = http
  .createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("OK");
  })
  .listen(port, "0.0.0.0", () => {
    console.log(`Healthcheck server listening on port ${port}`);
  });

const shutdown = async () => {
  console.log("Stopping bot...");
  await bot.stop();
  server.close();
  process.exit(0);
};

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

function startPolling() {
  bot
    .start({
      onStart: async () => {
        console.log("🤖 Bot started!");
        await bot.api
          .setMyCommands([
            { command: "start", description: "Главное меню" },
            { command: "test", description: "Заказы без тегов" },
            { command: "add", description: "Добавить теги (/add react, бот)" },
            {
              command: "del",
              description: "Удалить теги по номерам (/del 1 2)",
            },
          ])
          .catch(console.error);

        // Очищаем старые заказы при старте, затем запускаем первый парсинг
        await OrderRepository.deleteOldOrders(3)
          .then((count) => {
            if (count > 0)
              console.log(`[Cleanup] Удалено при старте: ${count}`);
          })
          .catch(console.error);

        OrderService.collectAndBroadcast(bot.api).catch(console.error);
      },
    })
    .catch((err) => {
      console.error(
        "Polling error (перезапуск через 5с):",
        err?.description || err,
      );
      setTimeout(startPolling, 5000);
    });
}

startPolling();
