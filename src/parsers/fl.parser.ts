import { XMLParser } from "fast-xml-parser";
import type { OrderParser, ParsedOrder } from "./types.js";
import { safeDate } from "../utils/date.js";
import { htmlToText } from "../utils/html.js";

export const flParser: OrderParser = {
  source: "fl",
  async parse() {
    const res = await fetch("https://www.fl.ru/rss/all.xml", {
      signal: AbortSignal.timeout(15_000),
      headers: {
        "User-Agent": "Mozilla/5.0",
      },
    });
    if (!res.ok) throw new Error(`flParser error: ${res.status}`);

    const xml = await res.text();
    const data = new XMLParser().parse(xml) as {
      rss?: { channel?: { item?: unknown } };
    };
    const rawItems = data?.rss?.channel?.item ?? [];
    const items = (Array.isArray(rawItems) ? rawItems : [rawItems]) as Array<
      Record<string, unknown>
    >;

    return items
      .map((item): ParsedOrder => ({
        source: "fl",
        url: String(item["link"] ?? "").trim(),
        externalId: String(item["guid"] ?? item["link"] ?? ""),
        title: String(item["title"] ?? "").trim(),
        description: htmlToText(String(item["description"] ?? "")).slice(0, 600),
        budget: null,
        tags: [],
        publishedAt: safeDate(item["pubDate"]),
      }))
      .filter((o) => Boolean(o.url && o.title));
  },
};
