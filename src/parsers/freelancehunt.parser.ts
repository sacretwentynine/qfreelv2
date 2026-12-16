import { XMLParser } from "fast-xml-parser";
import { OrderParser, ParsedOrder } from "./types.js";
import { load } from "cheerio";
import { parseDate } from "../utils/parseDate.js";

export const freelancehuntParser: OrderParser = {
  source: "freelancehunt",
  async parse() {
    const res = await fetch("https://freelancehunt.com/projects.rss", {
      signal: AbortSignal.timeout(15_000),
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const xml = await res.text();
    const parser = new XMLParser();
    const data = parser.parse(xml);

    const rawItems = data?.rss?.channel?.item ?? [];
    const items = Array.isArray(rawItems) ? rawItems : [rawItems];

    return items
      .map((item): ParsedOrder => ({
        source: "freelancehunt",
        url: String(item.link ?? "").trim(),
        externalId: String(item.guid ?? item.link ?? ""),
        title: String(item.title ?? "").trim(),
        description: load(String(item.description ?? ""))
          .text()
          .trim()
          .slice(0, 600),
        budget: null,
        tags: [],
        publishedAt: parseDate(item.pubDate),
      }))
      .filter((o) => Boolean(o.url && o.title));
  },
};
