import http from "node:http";
import { Bot } from "grammy";
import cron from "node-cron";
import { registerMenuHandlers } from "./bot/handlers/menu.handler.js";
import { registerOrderHandlers } from "./bot/handlers/order.handler.js";
import { subscriptionMiddleware } from "./bot/middlewares/subscription.middleware.js";
import { userMiddleware } from "./bot/middlewares/user.middleware.js";
import { env } from "./config/env.js";
import { runBroadcastCycle } from "./jobs/broadcast.job.js";
import { db } from "./prisma/db.js";
import { logger } from "./utils/logger.js";
import type { MyContext } from "./utils/types.js";

const bot = new Bot<MyContext>(env.BOT_TOKEN);
bot.use(subscriptionMiddleware);
bot.use(userMiddleware);
registerMenuHandlers(bot);
registerOrderHandlers(bot);

const cronTask = cron.schedule("*/10 * * * *", () => {
  runBroadcastCycle(bot.api).catch((err) => {
    logger.error("Cron parse error", err);
  });
});

bot.catch(async (err) => {
  logger.error("Unhandled bot error", err.error, {
    userId: err.ctx.from?.id,
    updateId: err.ctx.update.update_id,
  });

  if (err.ctx.callbackQuery) {
    await err.ctx
      .answerCallbackQuery({
        text: "Что-то пошло не так, попробуй позже",
        show_alert: true,
      })
      .catch(() => {});
  } else {
    await err.ctx
      .reply("Что-то пошло не так, попробуй позже")
      .catch(() => {});
  }
});

const server = http
  .createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("OK");
  })
  .listen(env.PORT, "0.0.0.0", () => {
    logger.info(`Healthcheck server listening on port ${env.PORT}`);
  });

async function shutdown(signal: string) {
  logger.info(`Received ${signal}, shutting down...`);
  cronTask.stop();
  await bot.stop();
  await db.close().catch((err) => logger.error("DB close error", err));
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled Rejection", reason);
});
process.on("uncaughtException", (err) => {
  logger.error("Uncaught Exception", err);
});

bot.start({
  onStart: async () => {
    logger.info("🤖 Bot started!");
    await bot.api
      .setMyCommands([
        { command: "start", description: "Главное меню" },
        { command: "test", description: "Заказы без тегов" },
        { command: "add", description: "Добавить теги (/add react, бот)" },
        { command: "del", description: "Удалить теги по номерам (/del 1 2)" },
      ])
      .catch((err) => logger.error("setMyCommands error", err));
    runBroadcastCycle(bot.api).catch((err) =>
      logger.error("Initial broadcast error", err),
    );
  },
});
