import { XMLParser } from "fast-xml-parser";
import { load } from "cheerio";
import { OrderParser, ParsedOrder } from "./types.js";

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

function parseKzRssDate(str?: string): Date | null {
  if (!str) return null;
  const m = str.match(
    /(\d{1,2})\s+([а-яё]+)\s+(\d{4})\s+(\d{2}:\d{2}:\d{2})\s*([+-]\d{4})?/i,
  );
  if (!m) return null;
  const [, d, mon, yyyy, time, tz = "+0600"] = m;
  const mm = RU_MONTHS[mon.toLowerCase().slice(0, 3)];
  if (!mm) return null;
  const tzIso = `${tz.slice(0, 3)}:${tz.slice(3)}`;
  const dt = new Date(`${yyyy}-${mm}-${d.padStart(2, "0")}T${time}${tzIso}`);
  return isNaN(dt.getTime()) ? null : dt;
}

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
          publishedAt: parseKzRssDate(String(item.pubDate ?? "")),
        };
      })
      .filter((o) => Boolean(o.url && o.title));
  },
};
