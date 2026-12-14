import type { Bot } from "grammy";
import { sendCatchupOrdersForUser } from "../../jobs/broadcast.job.js";
import { UserService } from "../../services/user.service.js";
import { icons } from "../../utils/icons.js";
import { logger } from "../../utils/logger.js";
import { editRichById, showRichScreen } from "../../utils/renderScreen.js";
import type { MyContext } from "../../utils/types.js";
import { setCachedUser } from "../middlewares/user.middleware.js";
import { userView } from "../views/menu.view.js";

export function registerMenuHandlers(bot: Bot<MyContext>) {
  type EditableField = "aiStack" | "aiBio" | "aiPortfolio";
  const pendingEdit = new Map<number, EditableField>();
  const lastMenuMessageId = new Map<number, number>();

  function rememberMenu(ctx: MyContext) {
    if (ctx.from && ctx.callbackQuery?.message?.message_id) {
      lastMenuMessageId.set(ctx.from.id, ctx.callbackQuery.message.message_id);
    }
  }

  async function updateMenuScreen(
    ctx: MyContext,
    userId: number,
    html: string,
    banner?: string,
  ) {
    const msgId = lastMenuMessageId.get(userId);
    if (msgId && ctx.chat) {
      const updatedId = await editRichById(
        ctx,
        ctx.chat.id,
        msgId,
        html,
        banner,
      );
      if (updatedId) lastMenuMessageId.set(userId, updatedId);
    } else {
      const newId = await showRichScreen(ctx, html, banner);
      if (newId) lastMenuMessageId.set(userId, newId);
    }
  }

  bot.command("start", async (ctx) => {
    if (!ctx.from) return;
    pendingEdit.delete(ctx.from.id);

    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;
    setCachedUser(user);
    ctx.appUser = user;

    const msgId = await showRichScreen(
      ctx,
      userView.renderMainMenu(user),
      "assets/main.jpg",
    );
    if (msgId) lastMenuMessageId.set(ctx.from.id, msgId);
  });

  bot.command("add", async (ctx) => {
    if (!ctx.from || !ctx.appUser) return;
    await ctx.deleteMessage().catch(() => {});

    const tags = ctx.match
      .trim()
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (tags.length === 0) return;

    const updatedUser = await UserService.addTags(ctx.appUser.telegramId, tags);
    if (!updatedUser) return;
    setCachedUser(updatedUser);

    await updateMenuScreen(
      ctx,
      ctx.from.id,
      userView.renderTagsMenu(updatedUser),
      "assets/profile.jpg",
    );
  });

  bot.command("del", async (ctx) => {
    if (!ctx.from || !ctx.appUser) return;
    await ctx.deleteMessage().catch(() => {});

    const numbers = ctx.match
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0);

    if (numbers.length === 0) return;

    const updatedUser = await UserService.removeTagsByNumbers(
      ctx.appUser.telegramId,
      numbers,
    );
    if (!updatedUser) return;
    setCachedUser(updatedUser);

    await updateMenuScreen(
      ctx,
      ctx.from.id,
      userView.renderTagsMenu(updatedUser),
      "assets/profile.jpg",
    );
  });

  bot.callbackQuery("menu:main", async (ctx) => {
    if (!ctx.from || !ctx.appUser) return;
    pendingEdit.delete(ctx.from.id);
    rememberMenu(ctx);

    await ctx.answerCallbackQuery().catch(() => {});
    const id = await showRichScreen(
      ctx,
      userView.renderMainMenu(ctx.appUser),
      "assets/main.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery("menu:profile", async (ctx) => {
    if (!ctx.from || !ctx.appUser) return;
    pendingEdit.delete(ctx.from.id);
    rememberMenu(ctx);

    await ctx.answerCallbackQuery().catch(() => {});
    const id = await showRichScreen(
      ctx,
      userView.renderProfileSetting(ctx.appUser),
      "assets/profile.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery("menu:toggle_active", async (ctx) => {
    if (!ctx.from || !ctx.appUser) return;
    rememberMenu(ctx);

    const updatedUser = await UserService.toggleActive(ctx.appUser.telegramId);
    if (!updatedUser) return;
    setCachedUser(updatedUser);

    await ctx.answerCallbackQuery("Успешно").catch(() => {});
    const id = await showRichScreen(
      ctx,
      userView.renderMainMenu(updatedUser),
      "assets/main.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery("edit:tags", async (ctx) => {
    if (!ctx.from || !ctx.appUser) return;
    pendingEdit.delete(ctx.from.id);
    rememberMenu(ctx);

    await ctx.answerCallbackQuery().catch(() => {});
    const id = await showRichScreen(
      ctx,
      userView.renderTagsMenu(ctx.appUser),
      "assets/profile.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery(/^edit:(aiStack|aiBio|aiPortfolio)$/, async (ctx) => {
    if (!ctx.from) return;
    const field = ctx.match[1] as EditableField;
    pendingEdit.set(ctx.from.id, field);
    rememberMenu(ctx);

    const prompts: Record<EditableField, string> = {
      aiStack:
        "Опиши свой стек технологий (например: TypeScript, grammY, PostgreSQL):",
      aiBio: "Напиши пару предложений о себе и опыте для AI-офферов:",
      aiPortfolio: "Пришли ссылки на свои кейсы или портфолио:",
    };

    const html = `
      <table><tr><td>${prompts[field]}</td></tr></table>
      <tg-button-row align="center">
        <tg-button type="callback_data" data="menu:profile">${icons.back} Назад</tg-button>
      </tg-button-row>
    `;

    await ctx.answerCallbackQuery().catch(() => {});
    const id = await showRichScreen(ctx, html, "assets/profile.jpg");
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.on("message:text", async (ctx) => {
    if (!ctx.from || !ctx.appUser) return;
    if (ctx.message.text.startsWith("/")) return;

    const field = pendingEdit.get(ctx.from.id);
    if (!field) return;

    const updatedUser = await UserService.updateAiField(
      ctx.appUser.telegramId,
      field,
      ctx.message.text.trim(),
    );

    pendingEdit.delete(ctx.from.id);
    if (!updatedUser) return;
    setCachedUser(updatedUser);

    await ctx.deleteMessage().catch(() => {});
    await updateMenuScreen(
      ctx,
      ctx.from.id,
      userView.renderProfileSetting(updatedUser),
      "assets/profile.jpg",
    );
  });

  bot.callbackQuery("edit:sources", async (ctx) => {
    if (!ctx.from || !ctx.appUser) return;
    pendingEdit.delete(ctx.from.id);
    rememberMenu(ctx);

    await ctx.answerCallbackQuery().catch(() => {});
    const id = await showRichScreen(
      ctx,
      userView.renderSourcesMenu(ctx.appUser),
      "assets/profile.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery(/^source:toggle:([a-z0-9_]+)$/, async (ctx) => {
    if (!ctx.from || !ctx.appUser) return;
    rememberMenu(ctx);
    const sourceId = ctx.match[1];
    if (!sourceId) return;

    const updated = await UserService.toggleSource(
      ctx.appUser.telegramId,
      sourceId,
    );
    if (!updated) return;
    setCachedUser(updated);

    await ctx.answerCallbackQuery().catch(() => {});
    const id = await showRichScreen(
      ctx,
      userView.renderSourcesMenu(updated),
      "assets/profile.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery("menu:toggle_test", async (ctx) => {
    if (!ctx.from || !ctx.appUser) return;
    rememberMenu(ctx);

    const updated = await UserService.toggleTestMode(ctx.appUser.telegramId);
    if (!updated) return;
    setCachedUser(updated);

    await ctx
      .answerCallbackQuery(
        updated.testMode ? "Тест-режим включён" : "Тест-режим выключен",
      )
      .catch(() => {});
    const id = await showRichScreen(
      ctx,
      userView.renderProfileSetting(updated),
      "assets/profile.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);

    if (updated.testMode) {
      sendCatchupOrdersForUser(ctx.api, updated, 3).catch((err) =>
        logger.error("Test catchup error", err),
      );
    }
  });

  bot.command("test", async (ctx) => {
    if (!ctx.from || !ctx.appUser) return;
    await ctx.deleteMessage().catch(() => {});

    const updated = await UserService.toggleTestMode(ctx.appUser.telegramId);
    if (!updated) return;
    setCachedUser(updated);

    await updateMenuScreen(
      ctx,
      ctx.from.id,
      userView.renderMainMenu(updated),
      "assets/main.jpg",
    );

    if (updated.testMode) {
      sendCatchupOrdersForUser(ctx.api, updated, 3).catch((err) =>
        logger.error("Test catchup error", err),
      );
    }
  });
}
