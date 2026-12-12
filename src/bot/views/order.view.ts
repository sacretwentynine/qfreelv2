import { icons, tableSpacer } from "../../utils/icons.js";

export interface OrderCardData {
  id: number;
  source: string;
  url: string;
  title: string;
  description: string;
  budget: string | null;
}

const SOURCE_LABELS: Record<string, string> = {
  kwork: "Kwork",
  freelancehunt: "Freelancehunt",
  tg: "Telegram",
  fl: "FL.ru",
  freelanceru: "Freelance.ru",
  freelancekz: "Freelance.kz",
};

const SOURCE_BANNERS: Record<string, string> = {
  kwork: "assets/kwork.jpg",
  freelancehunt: "assets/freelancehunt.jpg",
  tg: "assets/tg.jpg",
  fl: "assets/fl.jpg",
  freelanceru: "assets/freelanceru.jpg",
  freelancekz: "assets/freelancekz.jpg",
};

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export const orderView = {
  renderCard(order: OrderCardData): string {
    const sourceLabel = SOURCE_LABELS[order.source] ?? order.source;
    const budgetRow = order.budget
      ? `<tr><td>${icons.price} <b>Бюджет:</b> ${escapeHtml(order.budget)}</td></tr>`
      : "";

    return `
      <table>
        <tr><td align="center">${icons.orders} <b>Новый заказ • ${escapeHtml(sourceLabel)}</b></td></tr>
        ${tableSpacer()}
        <tr><td><b>${escapeHtml(order.title)}</b></td></tr>
        ${budgetRow}
        ${tableSpacer()}
        <tr><td>${escapeHtml(order.description)}</td></tr>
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
    return SOURCE_BANNERS[source] ?? "assets/tg.jpg";
  },
};
