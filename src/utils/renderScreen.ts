import path from "node:path";
import { InputFile, type Context } from "grammy";
import type { InputRichMessage } from "grammy/types";

function buildRichMessage(html: string, banner?: string): InputRichMessage {
  if (!banner) return { html };

  const media = banner.startsWith("http")
    ? banner
    : new InputFile(path.resolve(process.cwd(), banner));

  return {
    html: `<img src="tg://photo?id=banner" />\n${html}`,
    media: [{ id: "banner", media: { type: "photo", media } }],
  };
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
      console.error(error);
      return undefined;
    }
  } else {
    const sent = await ctx.replyWithRichMessage(richMessage);
    return sent.message_id;
  }
}

export async function editRichById(
  ctx: Context,
  chatId: number,
  messageId: number,
  html: string,
  banner?: string,
) {
  try {
    await ctx.api.raw.editMessageText({
      chat_id: chatId,
      message_id: messageId,
      rich_message: buildRichMessage(html, banner),
    });
  } catch (error) {
    console.error(error);
  }
}
