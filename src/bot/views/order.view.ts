import { icons, tableSpacer } from "../../utils/icons.js";
import { ALL_SOURCES } from "../../config/sources.js";
import { formatDate } from "../../utils/formatDate.js";

export interface OrderCardData {
  id: number;
  source: string;
  url: string;
  title: string;
  description: string;
  budget: string | null;
  publishedAt: Date | null;
  header?: string | undefined;
  main?: string | undefined;
  matchScore?: number | undefined;
}

const SOURCE_MAP = new Map<string, (typeof ALL_SOURCES)[number]>(
  ALL_SOURCES.map((s) => [s.id, s]),
);

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export const orderView = {
  renderCard(order: OrderCardData): string {
    const sourceLabel = SOURCE_MAP.get(order.source)?.label ?? order.source;
    const budgetRow = order.budget
      ? `<tr><td align="center">${icons.price} <b>Бюджет:</b> ${escapeHtml(order.budget)}</td></tr>`
      : `<tr><td align="center">${icons.price} <b>Бюджет:</b> Не указан</td></tr>`;

    return `
      <table>

      
        <tr><td align="center"><b>${formatDate(order.publishedAt)}</b></td></tr>
        <tr><td align="center">${icons.orders} <b>Новый заказ ${icons.add} ${escapeHtml(sourceLabel)}</b></td></tr>
        ${tableSpacer()}
        <tr><td align="center"><b>${escapeHtml(order.header ?? order.title)}</b></td></tr>
        ${budgetRow}
        ${tableSpacer()}
        <tr><td align="center">${escapeHtml(order.main ?? order.description)}</td></tr>
        <tr><td align="center">${order.matchScore !== undefined ? `${icons.ok} Совпадение: ${escapeHtml(String(order.matchScore))}%` : ""}</td></tr>
      </table>

      <tg-button-row align="center">
        <tg-button type="url" url="${order.url}">${icons.file} Открыть заказ</tg-button>
      </tg-button-row>

      <tg-button-row align="center">
        <tg-button type="callback_data" data="order:offer:${order.id}">${icons.add} Сгенерировать оффер</tg-button>
      </tg-button-row>

      <tg-button-row align="center">
        <tg-button type="callback_data" data="menu:main">${icons.back} В меню</tg-button>
      </tg-button-row>
    `;
  },

  renderOffer(order: OrderCardData, offer: string): string {
    return `
      <table>
        <tr><td align="center">${icons.orders} <b>AI-оффер для заказа</b></td></tr>
        ${tableSpacer()}
        <tr><td><b>${escapeHtml(order.title)}</b></td></tr>
        ${tableSpacer()}
        <tr><td><code>${escapeHtml(offer)}</code></td></tr>
      </table>

      <tg-button-row align="center">
        <tg-button type="url" url="${order.url}">${icons.file} Открыть заказ</tg-button>
      </tg-button-row>
    `;
  },

  getBanner(source: string): string {
    return SOURCE_MAP.get(source)?.banner ?? "assets/tg.jpg";
  },
};
