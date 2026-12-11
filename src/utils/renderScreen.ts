import type { Context } from "grammy";
import type { InputRichMessage } from "grammy/types";

export async function showRichScreen(
  ctx: Context,
  html: string,
  photoUrl?: string,
): Promise<number | undefined> {
  const richMessage: InputRichMessage = photoUrl
    ? {
        html,
        media: [{ id: "banner", media: { type: "photo", media: photoUrl } }],
      }
    : { html };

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
) {
  try {
    await ctx.api.raw.editMessageText({
      chat_id: chatId,
      message_id: messageId,
      rich_message: { html },
    });
  } catch (error) {
    console.error(error);
  }
}
