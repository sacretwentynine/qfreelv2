import type { OrderParser, ParsedOrder } from "./types.js";
import { load } from "cheerio";

export const freelancekzParser: OrderParser = {
  source: "freelancekz",
  async parse() {
    const res = await fetch("https://freelance.kz/ru/jobs/all", {
      signal: AbortSignal.timeout(15_000),
      headers: {
        "User-Agent": "Mozilla/5.0",
      },
    });
    if (!res.ok) throw new Error(`freelancekzParser error ${res.status}`);
    const html = await res.text();
    const $ = load(html);
    const orders: ParsedOrder[] = [];

    $("a.stage-card-wrapper").each((_, el) => {
      const card = $(el);

      const href = card.attr("href");
      const title = card.find(".stage-card__header-title").text().trim();

      if (!href || !title) return;
      const description = card
        .find(".stage-card__description")
        .text()
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 600);
      const tags = card
        .find(".stage-card__tag")
        .map((_, t) => $(t).text().trim())
        .get();
      orders.push({
        source: "freelancekz",
        url: `https://freelance.kz${href}`,
        externalId: href.split("/").pop() || href,
        title,
        description,
        budget: null,
        tags,
        publishedAt: null,
      });
    });
    return orders;
  },
};
