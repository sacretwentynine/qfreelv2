import { Bot, type Context } from "grammy";
import { UserService } from "../../services/user.service.js";
import { userView } from "../views/menu.view.js";
import { icons } from "../../utils/icons.js";
import { editRichById, showRichScreen } from "../../utils/renderScreen.js";

export function registerMenuHandlers(bot: Bot) {
  type EditableField = "aiStack" | "aiBio" | "aiPortfolio";
  const pendingEdit = new Map<number, EditableField>();
  const lastMenuMessageId = new Map<number, number>();

  function rememberMenu(ctx: Context) {
    if (ctx.from && ctx.callbackQuery?.message?.message_id) {
      lastMenuMessageId.set(ctx.from.id, ctx.callbackQuery.message.message_id);
    }
  }

  async function updateMenuScreen(
    ctx: Context,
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

    const msgId = await showRichScreen(
      ctx,
      userView.renderMainMenu(user),
      "assets/main.jpg",
    );
    if (msgId) lastMenuMessageId.set(ctx.from.id, msgId);
  });

  bot.command("add", async (ctx) => {
    if (!ctx.from) return;
    await ctx.deleteMessage().catch(() => {});

    const tags = ctx.match
      .trim()
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (tags.length === 0) return;

    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;

    const updatedUser = await UserService.addTags(user.telegramId, tags);
    if (!updatedUser) return;

    await updateMenuScreen(
      ctx,
      ctx.from.id,
      userView.renderTagsMenu(updatedUser),
      "assets/profile.jpg",
    );
  });

  bot.command("del", async (ctx) => {
    if (!ctx.from) return;
    await ctx.deleteMessage().catch(() => {});

    const numbers = ctx.match
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0);

    if (numbers.length === 0) return;

    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;

    const updatedUser = await UserService.removeTagsByNumbers(
      user.telegramId,
      numbers,
    );
    if (!updatedUser) return;

    await updateMenuScreen(
      ctx,
      ctx.from.id,
      userView.renderTagsMenu(updatedUser),
      "assets/profile.jpg",
    );
  });

  bot.callbackQuery("menu:main", async (ctx) => {
    pendingEdit.delete(ctx.from.id);
    rememberMenu(ctx);

    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;

    await ctx.answerCallbackQuery();
    const id = await showRichScreen(
      ctx,
      userView.renderMainMenu(user),
      "assets/main.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery("menu:profile", async (ctx) => {
    pendingEdit.delete(ctx.from.id);
    rememberMenu(ctx);

    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;

    await ctx.answerCallbackQuery();
    const id = await showRichScreen(
      ctx,
      userView.renderProfileSetting(user),
      "assets/profile.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery("menu:toggle_active", async (ctx) => {
    rememberMenu(ctx);
    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;

    const updatedUser = await UserService.toggleActive(user.telegramId);
    if (!updatedUser) return;

    await ctx.answerCallbackQuery("Успешно");
    const id = await showRichScreen(
      ctx,
      userView.renderMainMenu(updatedUser),
      "assets/main.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery("edit:tags", async (ctx) => {
    pendingEdit.delete(ctx.from.id);
    rememberMenu(ctx);

    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;

    await ctx.answerCallbackQuery();
    const id = await showRichScreen(
      ctx,
      userView.renderTagsMenu(user),
      "assets/profile.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery(/^edit:(aiStack|aiBio|aiPortfolio)$/, async (ctx) => {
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

    await ctx.answerCallbackQuery();
    const id = await showRichScreen(ctx, html, "assets/profile.jpg");
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.on("message:text", async (ctx) => {
    if (ctx.message.text.startsWith("/")) return;

    const field = pendingEdit.get(ctx.from.id);
    if (!field) return;

    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;

    const updatedUser = await UserService.updateAiField(
      user.telegramId,
      field,
      ctx.message.text.trim(),
    );

    pendingEdit.delete(ctx.from.id);
    if (!updatedUser) return;

    await ctx.deleteMessage().catch(() => {});
    await updateMenuScreen(
      ctx,
      ctx.from.id,
      userView.renderProfileSetting(updatedUser),
      "assets/profile.jpg",
    );
  });

  bot.callbackQuery("edit:sources", async (ctx) => {
    pendingEdit.delete(ctx.from.id);
    rememberMenu(ctx);

    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;

    await ctx.answerCallbackQuery();
    const id = await showRichScreen(
      ctx,
      userView.renderSourcesMenu(user),
      "assets/profile.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery(/^source:toggle:([a-z0-9_]+)$/, async (ctx) => {
    rememberMenu(ctx);
    const sourceId = ctx.match[1];
    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;

    const updated = await UserService.toggleSource(user.telegramId, sourceId);
    if (!updated) return;

    await ctx.answerCallbackQuery();
    const id = await showRichScreen(
      ctx,
      userView.renderSourcesMenu(updated),
      "assets/profile.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.callbackQuery("menu:toggle_test", async (ctx) => {
    rememberMenu(ctx);
    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;

    const updated = await UserService.toggleTestMode(user.telegramId);
    if (!updated) return;

    await ctx.answerCallbackQuery(
      updated.testMode ? "Тест-режим включён" : "Тест-режим выключен",
    );
    const id = await showRichScreen(
      ctx,
      userView.renderProfileSetting(updated),
      "assets/profile.jpg",
    );
    if (id) lastMenuMessageId.set(ctx.from.id, id);
  });

  bot.command("test", async (ctx) => {
    if (!ctx.from) return;
    await ctx.deleteMessage().catch(() => {});

    const user = await UserService.syncFromTelegram(ctx.from);
    if (!user) return;

    const updated = await UserService.toggleTestMode(user.telegramId);
    if (!updated) return;

    await updateMenuScreen(
      ctx,
      ctx.from.id,
      userView.renderMainMenu(updated),
      "assets/main.jpg",
    );
  });
}
