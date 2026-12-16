import { load } from "cheerio";
import { OrderParser, ParsedOrder } from "./types.js";

function parseRuDate(str?: string): Date | null {
  if (!str) return null;
  const m = str.match(/(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, dd, mm, yyyy, hh, min] = m;
  return new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:00+03:00`);
}

export const freelanceruParser: OrderParser = {
  source: "freelanceru",
  async parse() {
    const res = await fetch("https://freelance.ru/task", {
      signal: AbortSignal.timeout(15_000),
      headers: {
        "User-Agent": "Mozilla/5.0",
      },
    });
    if (!res.ok) throw new Error(`freelanceruParser error ${res.status}`);
    const html = await res.text();
    const $ = load(html);
    const orders: ParsedOrder[] = [];

    $("article.task-card").each((_, el) => {
      const card = $(el);
      const href = card.find("a.task-card__title-link").attr("href");
      const title = card.find("a.task-card__title-link").attr("title")?.trim();
      if (!href || !title) return;
      const description = card
        .find(".task-card__desc")
        .text()
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 600);
      const tags = card
        .find(".task-chip")
        .map((_, t) => $(t).text().trim())
        .get();

      const budget =
        card.find(".task-card__budget").text().replace(/\s+/g, " ").trim() ||
        null;

      const rawDate = card.find(".task-card__foot-item[title]").attr("title");
      const ruDate = parseRuDate(rawDate);

      orders.push({
        source: "freelanceru",
        url: `https://freelance.ru${href}`,
        externalId: href.split("/").pop() || href,
        title,
        description,
        budget,
        tags,
        publishedAt: ruDate && !isNaN(ruDate.getTime()) ? ruDate : null,
      });
    });
    return orders;
  },
};
