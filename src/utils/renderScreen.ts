import path from "node:path";
import { InputFile, type Context } from "grammy";
import type { InputRichMessage } from "grammy/types";

function buildRichMessage(html: string, banner?: string): InputRichMessage {
  if (!banner) return { html };

  const media = banner.startsWith("https")
    ? banner
    : new InputFile(path.resolve(process.cwd(), banner)); // проверяет относительный ли путь

  return {
    html: `<img src="tg://photo?id=banner" />\n${html}`,
    media: [{ id: "banner", media: { type: "photo", media } }], // если есть баннер - возвращает с баннером
  };
}

export async function showRichScreen(
  ctx: Context,
  html: string,
  banner?: string,
): Promise<number | undefined> {
  const richMessage = buildRichMessage(html, banner);

  if (ctx.callbackQuery?.message && ctx.chat) {
    // проверяет есть ли чат и соо на которое нажали
    try {
      await ctx.api.raw.editMessageText({
        chat_id: ctx.chat.id,
        message_id: ctx.callbackQuery.message.message_id,
        rich_message: richMessage,
      }); // если есть - прошлое соо редактит
      return ctx.callbackQuery.message.message_id; // возвращает его айди
    } catch (error) {
      console.error(error);
      return undefined;
    }
  } else {
    const sent = await ctx.replyWithRichMessage(richMessage); // если нету - отправляет новое соо
    return sent.message_id; // возращает его айди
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
    }); // редактит прошлое соо
  } catch (error) {
    console.error(error);
  }
}
