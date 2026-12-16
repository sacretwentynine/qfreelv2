import { XMLParser } from "fast-xml-parser";
import { load } from "cheerio";
import { OrderParser, ParsedOrder } from "./types.js";
import { parseDate } from "../utils/parseDate.js";

const RU_MONTHS: Record<string, string> = {
  янв: "01",
  фев: "02",
  мар: "03",
  апр: "04",
  май: "05",
  июн: "06",
  июл: "07",
  авг: "08",
  сен: "09",
  окт: "10",
  ноя: "11",
  дек: "12",
};

export const allfreelanceKzParser: OrderParser = {
  source: "allfreelancekz",
  async parse() {
    const res = await fetch(
      "https://allfreelance.kz/index.php?e=rss&c=projects",
      {
        signal: AbortSignal.timeout(15_000),
        headers: { "User-Agent": "Mozilla/5.0" },
      },
    );
    if (!res.ok) throw new Error(`allfreelanceKzParser error: ${res.status}`);

    const xml = await res.text();
    const data = new XMLParser().parse(xml);
    const rawItems = data?.rss?.channel?.item ?? [];
    const items = Array.isArray(rawItems) ? rawItems : [rawItems];

    return items
      .map((item): ParsedOrder => {
        const url = String(item.link ?? "").trim();
        const rawDesc = load(String(item.description ?? "")).text();
        const description = load(rawDesc)
          .text()
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 600);

        return {
          source: "allfreelancekz",
          url,
          externalId: url.match(/al=(\d+)/)?.[1] ?? url,
          title: String(item.title ?? "").trim(),
          description,
          budget: null,
          tags: [],
          publishedAt: parseDate(item.pubDate),
        };
      })
      .filter((o) => Boolean(o.url && o.title));
  },
};
