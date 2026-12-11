import path from "node:path";
import { Api, InputFile } from "grammy";
import { freelancehuntParser } from "../parsers/freelancehunt.parser.js";
import { tgParser } from "../parsers/tg.parser.js";
import { kworkParser } from "../parsers/kwork.parser.js";
import { OrderRepository } from "../repositories/order.repository.js";
import { UserRepository } from "../repositories/user.repository.js";
import { orderView } from "../bot/views/order.view.js";

const STOP_WORDS = [
  "erid",
  "реклам",
  "подписывайся",
  "казино",
  "ставк",
  "арбитраж",
  "крипт",
  "менеджер wb",
  "вайлдберриз",
  "озон",
  "халявные",
  "https://telegram.me/",
  "подработка",
  "жесть",
  "18+",
  "заходи",
  "ученик",
  "зарабатыва",
  "заработал",
  "в первый месяц",
  "средняя зарплата",
  "пошаговой инструкц",
  "высшего образован",
  "запустить этот бот",
  "запускают этого бота",
  "ищи клиентов",
  "не жди",
  "лидоскоп",
  "работая по",
  "давайте знакомиться",
  "мои направления",
  "чем могу быть",
  "помогаю предпринимателям",
  "запустить обучение",
  "пройти инструктаж",
  "резюме",
  "ищу работу",
  "хочешь работать",
  "Гибкий график",
  "Хочу в команду",
  " зарабатывать от",
];

function matchesTag(haystack: string, tag: string): boolean {
  const escaped = tag.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escaped) return false;
  const regex = new RegExp(`(^|[^a-zа-яё0-9])${escaped}`, "i");
  return regex.test(haystack);
}

export const OrderService = {
  async collectAndBroadcast(api: Api) {
    const results = await Promise.all([
      freelancehuntParser.parse(),
      tgParser.parse(),
      kworkParser.parse(),
    ]);

    const allOrders = results.flat();

    const uniqueOrders = [
      ...new Map(allOrders.map((o) => [o.url, o])).values(),
    ];

    const existingUrls = await OrderRepository.findExistingUrls(
      uniqueOrders.map((o) => o.url),
    );

    const newOrders = uniqueOrders.filter((o) => !existingUrls.has(o.url));

    const savedOrders = await OrderRepository.createOrders(newOrders);
    console.log(
      `[Parser] Найдено: ${allOrders.length}, Новых: ${savedOrders.length}`,
    );
    if (savedOrders.length === 0) return;

    const users = await UserRepository.findActiveUsers();

    for (const user of users) {
      for (const order of savedOrders) {
        const alreadySent = await OrderRepository.wasSentToUser(
          user.id,
          order.id,
        );

        if (alreadySent) continue;

        const haystack = `${order.title} ${order.description}`.toLowerCase();
        if (STOP_WORDS.some((w) => haystack.includes(w))) continue;

        const matched = user.tags.some((t) => matchesTag(haystack, t));
        if (!matched) continue;
        try {
          await api.raw.sendRichMessage({
            chat_id: Number(user.telegramId),
            rich_message: {
              html: `<img src="tg://photo?id=banner" />\n${orderView.renderCard(order)}`,
              media: [
                {
                  id: "banner",
                  media: {
                    type: "photo",
                    media: new InputFile(
                      path.resolve(
                        process.cwd(),
                        orderView.getBanner(order.source),
                      ),
                    ),
                  },
                },
              ],
            },
          });

          await OrderRepository.markAsSent(user.id, order.id);
          await new Promise((r) => setTimeout(r, 60));
        } catch (error) {
          console.error("Failed to send order:", error);
        }
      }
    }
  },
};
