import { load } from "cheerio";
import { OrderParser, ParsedOrder } from "./types.js";

function parseKadrofDate(str?: string): Date | null {
  if (!str) return null;
  // Формат: "16.12.2026 в 11:52"
  const m = str.match(/(\d{2})\.(\d{2})\.(\d{4})\s+в\s+(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, dd, mm, yyyy, hh, min] = m;
  const dt = new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:00+03:00`);
  return isNaN(dt.getTime()) ? null : dt;
}

export const kadrofParser: OrderParser = {
  source: "kadrof",
  async parse() {
    const res = await fetch("https://kadrof.ru/work", {
      signal: AbortSignal.timeout(15_000),
      headers: { "User-Agent": "Mozilla/5.0" },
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
        publishedAt: parseKadrofDate(rawDate),
      });
    });

    return orders;
  },
};
