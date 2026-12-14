import type { Context } from "grammy";
import type { InputRichMessage } from "grammy/types";
import { cacheBannerFileId, getBannerMedia } from "./banner.js";
import { logger } from "./logger.js";

function buildRichMessage(html: string, banner?: string): InputRichMessage {
  if (!banner) return { html };

  return {
    html: `<img src="tg://photo?id=banner" />\n${html}`,
    media: [{ id: "banner", media: { type: "photo", media: getBannerMedia(banner) } }],
  };
}

function isNotModifiedError(error: unknown): boolean {
  return String(error).toLowerCase().includes("message is not modified");
}

export async function showRichScreen(
  ctx: Context,
  html: string,
  banner?: string,
): Promise<number | undefined> {
  const richMessage = buildRichMessage(html, banner);

  if (ctx.callbackQuery?.message && ctx.chat) {
    try {
      await ctx.api.raw.editMessageText({
        chat_id: ctx.chat.id,
        message_id: ctx.callbackQuery.message.message_id,
        rich_message: richMessage,
      });
      return ctx.callbackQuery.message.message_id;
    } catch (error) {
      if (isNotModifiedError(error)) {
        return ctx.callbackQuery.message.message_id;
      }
      logger.warn("showRichScreen edit failed, sending new", {
        error: String(error),
      });
      const sent = await ctx.replyWithRichMessage(richMessage);
      if (banner) cacheBannerFileId(banner, sent);
      return sent.message_id;
    }
  }

  const sent = await ctx.replyWithRichMessage(richMessage);
  if (banner) cacheBannerFileId(banner, sent);
  return sent.message_id;
}

export async function editRichById(
  ctx: Context,
  chatId: number,
  messageId: number,
  html: string,
  banner?: string,
): Promise<number | undefined> {
  const richMessage = buildRichMessage(html, banner);
  try {
    await ctx.api.raw.editMessageText({
      chat_id: chatId,
      message_id: messageId,
      rich_message: richMessage,
    });
    return messageId;
  } catch (error) {
    if (isNotModifiedError(error)) return messageId;
    logger.warn("editRichById failed, sending new", { error: String(error) });
    const sent = await ctx.replyWithRichMessage(richMessage);
    if (banner) cacheBannerFileId(banner, sent);
    return sent.message_id;
  }
}
