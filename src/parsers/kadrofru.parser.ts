import { load } from "cheerio";
import { OrderParser, ParsedOrder } from "./types.js";
import { parseDate } from "../utils/parseDate.js";

export const kadrofParser: OrderParser = {
  source: "kadrof",
  async parse() {
    const res = await fetch("https://kadrof.ru/work", {
      signal: AbortSignal.timeout(15_000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
      },
    });
    if (!res.ok) throw new Error(`kadrofParser error: ${res.status}`);

    const html = await res.text();
    const $ = load(html);
    const orders: ParsedOrder[] = [];

    $(".post-list .post.project-list").each((_, el) => {
      const card = $(el);
      const linkEl = card.find(".project-title h6 a");
      const href = linkEl.attr("href")?.trim();
      const title = linkEl.text().trim();
      if (!href || !title) return;

      const budget =
        card.find(".budget").text().replace(/\s+/g, " ").trim() || null;
      const rawDate = card.find(".date").text().trim();

      // Описание лежит напрямую в .post, убираем служебные блоки
      const clone = card.clone();
      clone.find(".date, .project-title, .project-info, .clear").remove();
      const description = clone
        .text()
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 600);

      orders.push({
        source: "kadrof",
        url: `https://kadrof.ru${href}`,
        externalId: href.split("/").pop() || href,
        title,
        description,
        budget,
        tags: [],
        publishedAt: parseDate(rawDate),
      });
    });

    return orders;
  },
};
