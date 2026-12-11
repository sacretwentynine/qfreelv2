import { icons, tableSpacer } from "../../utils/icons.js";

export interface UserProfileViewData {
  firstName: string | null;
  isActive: boolean;
  tags: readonly string[];
  aiStack: string | null;
  aiBio: string | null;
  aiPortfolio: string | null;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export const userView = {
  renderMainMenu(user: UserProfileViewData): string {
    const status = user.isActive
      ? `${icons.ok} <b>Включена</b>`
      : `${icons.cancel} <b>На паузе</b>`;
    const tagsText =
      user.tags.length > 0
        ? user.tags.map(escapeHtml).join(", ")
        : "<i>не выбраны</i>";

    return `
      <table>
        <tr><td align="center">${icons.phone} <b>Qfreelance</b></td></tr>
        ${tableSpacer()}
        <tr><td>Привет, <b>${escapeHtml(user.firstName ?? "фрилансер")}</b>!</td></tr>
        <tr><td>Рассылка заказов: ${status}</td></tr>
        <tr><td>${icons.price} Теги: ${tagsText}</td></tr>
      </table>

      <tg-button-row align="center">
        <tg-button type="callback_data" data="menu:toggle_active">${
          user.isActive
            ? `${icons.cancel} Выключить рассылку`
            : `${icons.ok} Включить рассылку`
        }</tg-button>
      </tg-button-row>

      <tg-button-row align="center">
        <tg-button type="callback_data" data="menu:profile">${icons.admin} Настройка профиля</tg-button>
      </tg-button-row>
    `;
  },

  renderProfileSetting(user: UserProfileViewData): string {
    const stack = user.aiStack ? escapeHtml(user.aiStack) : "<i>не указано</i>";
    const bio = user.aiBio ? escapeHtml(user.aiBio) : "<i>не указано</i>";
    const portfolio = user.aiPortfolio
      ? escapeHtml(user.aiPortfolio)
      : "<i>не указано</i>";
    const tagsText =
      user.tags.length > 0
        ? user.tags.map(escapeHtml).join(", ")
        : "<i>не выбраны</i>";

    return `
      <table>
        <tr><td align="center">${icons.admin} <b>Настройки профиля</b></td></tr>
        ${tableSpacer()}
        <tr><td>${icons.price} <b>Теги:</b> ${tagsText}</td></tr>
        <tr><td>${icons.catalog} <b>Стек:</b> ${stack}</td></tr>
        <tr><td>${icons.orders} <b>О себе:</b> ${bio}</td></tr>
        <tr><td>${icons.file} <b>Портфолио:</b> ${portfolio}</td></tr>
      </table>

      <tg-button-row align="center">
        <tg-button type="callback_data" data="edit:tags">${icons.price} Теги</tg-button>
        <tg-button type="callback_data" data="edit:aiStack">${icons.catalog} Стек</tg-button>
      </tg-button-row>

      <tg-button-row align="center">
        <tg-button type="callback_data" data="edit:aiBio">${icons.orders} О себе</tg-button>
        <tg-button type="callback_data" data="edit:aiPortfolio">${icons.file} Портфолио</tg-button>
      </tg-button-row>

      <tg-button-row align="center">
        <tg-button type="callback_data" data="menu:main">${icons.back} Меню</tg-button>
      </tg-button-row>
    `;
  },

  renderTagsMenu(user: UserProfileViewData): string {
    const rows =
      user.tags.length > 0
        ? user.tags
            .map(
              (tag, i) =>
                `<tr><td>${i + 1}. <code>${escapeHtml(tag)}</code></td></tr>`,
            )
            .join("")
        : `<tr><td><i>Список тегов пуст</i></td></tr>`;

    return `
      <table>
        <tr><td align="center">${icons.price} <b>Управление тегами</b></td></tr>
        ${tableSpacer()}
        ${rows}
        ${tableSpacer()}
        <tr><td>${icons.add} <code>/add тг бот, grammy</code> — добавить<br>${icons.trash} <code>/del 1 2 3</code> — удалить по номерам</td></tr>
      </table>

      <tg-button-row align="center">
        <tg-button type="callback_data" data="menu:profile">${icons.back} Назад</tg-button>
      </tg-button-row>
    `;
  },
};
