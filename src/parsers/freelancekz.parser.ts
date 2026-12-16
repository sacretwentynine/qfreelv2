import { load } from "cheerio";
import { ProxyAgent } from "undici";
import { OrderParser, ParsedOrder } from "./types.js";

const dispatcher = process.env.KZ_PROXY_URL
  ? new ProxyAgent(process.env.KZ_PROXY_URL)
  : undefined;

export const freelancekzParser: OrderParser = {
  source: "freelancekz",
  async parse() {
    const res = await fetch("https://freelance.kz/ru/jobs/all", {
      dispatcher,
      signal: AbortSignal.timeout(25_000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "ru-RU,ru;q=0.9,kk;q=0.8,en;q=0.7",
        "Cache-Control": "no-cache",
      },
    } as RequestInit);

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
