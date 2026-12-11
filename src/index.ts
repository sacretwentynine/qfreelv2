import { Bot } from "grammy";
import { env } from "./config/env.js";
import { registerMenuHandlers } from "./bot/handlers/menu.handler.js";

const bot = new Bot(env.BOT_TOKEN);

registerMenuHandlers(bot);

bot.catch((err) => console.error("Bot error:", err));

bot.start({ onStart: () => console.log("🤖 Bot started!") });
