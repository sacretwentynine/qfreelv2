import { load } from "cheerio";
import { OrderParser, ParsedOrder } from "./types.js";

const RU_FULL_MONTHS: Record<string, string> = {
  января: "01",
  февраля: "02",
  марта: "03",
  апреля: "04",
  мая: "05",
  июня: "06",
  июля: "07",
  августа: "08",
  сентября: "09",
  октября: "10",
  ноября: "11",
  декабря: "12",
};

function parseWorkspaceDate(str?: string): Date | null {
  if (!str) return null;
  // Формат: "16 декабря 2026"
  const m = str.trim().match(/(\d{1,2})\s+([а-яё]+)\s+(\d{4})/i);
  if (!m) return null;
  const [, d, mon, yyyy] = m;
  const mm = RU_FULL_MONTHS[mon.toLowerCase()];
  if (!mm) return null;
  const dt = new Date(`${yyyy}-${mm}-${d.padStart(2, "0")}T00:00:00+03:00`);
  return isNaN(dt.getTime()) ? null : dt;
}

export const workspaceParser: OrderParser = {
  source: "workspace",
  async parse() {
    const res = await fetch("https://workspace.ru/tenders/", {
      signal: AbortSignal.timeout(15_000),
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!res.ok) throw new Error(`workspaceParser error: ${res.status}`);

    const html = await res.text();
    const $ = load(html);
    const orders: ParsedOrder[] = [];

    $(".vacancies__card._tender[data-tender-card]").each((_, el) => {
      const card = $(el);
      const linkEl = card.find(".b-tender__title a");
      const href = linkEl.attr("href")?.trim();
      const title = linkEl.text().trim();
      if (!href || !title) return;

      const externalId = linkEl.attr("data-analytics-id") || href;
      const budgetRaw = card
        .find(".b-tender__block--title .b-tender__info-item-text")
        .text()
        .replace(/\s+/g, " ")
        .trim();
      const budget = budgetRaw ? `${budgetRaw} ₽` : null;

      let pubDateStr = "";
      card.find(".b-tender__info-item").each((_, infoEl) => {
        const label = $(infoEl)
          .find(".b-tender__info-item-title")
          .text()
          .trim();
        if (label.includes("Опубликован")) {
          pubDateStr = $(infoEl)
            .find(".b-tender__info-item-text")
            .text()
            .trim();
        }
      });

      orders.push({
        source: "workspace",
        url: `https://workspace.ru${href}`,
        externalId,
        title,
        description: "",
        budget,
        tags: [],
        publishedAt: parseWorkspaceDate(pubDateStr),
      });
    });

    return orders;
  },
};
