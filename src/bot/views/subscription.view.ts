import { env } from "../../config/env.js";
import { icons, tableSpacer } from "../../utils/icons.js";

export const subscriptionView = {
  renderGate(): string {
    const channelUsername = env.SPONSOR_CHANNEL.replace(/^@/, "");
    const channelUrl = `https://t.me/${channelUsername}`;

    return `
      <table>
        <tr><td align="center">${icons.warn} <b>Доступ ограничен</b></td></tr>
        ${tableSpacer()}
        <tr><td>Чтобы пользоваться парсером заказов и AI-офферами, подпишись на канал спонсора.</td></tr>
        <tr><td>После подписки нажми кнопку <b>«Проверить подписку»</b> ниже.</td></tr>
      </table>

      <tg-button-row align="center">
        <tg-button type="url" url="${channelUrl}">${icons.add} Подписаться на канал</tg-button>
      </tg-button-row>

      <tg-button-row align="center">
        <tg-button type="callback_data" data="sub:check">${icons.ok} Проверить подписку</tg-button>
      </tg-button-row>
    `;
  },
};
