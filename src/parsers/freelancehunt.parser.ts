import { XMLParser } from "fast-xml-parser";
import { OrderParser, ParsedOrder } from "./types.js";
import { load } from "cheerio";

export const freelancehuntParser: OrderParser = {
  source: "freelancehunt", // source
  async parse() {
    try {
      const res = await fetch("https://freelancehunt.com/projects.rss", {
        headers: { "User-Agent": "Mozilla/5.0" },
      }); // fetch to rss
      if (!res.ok) throw new Error(`Freelancehunt RSS error: ${res.status}`);

      const xml = await res.text();

      const parser = new XMLParser();
      const data = parser.parse(xml); // parse xml to object (rss => channel => item)

      const rawItems = data?.rss?.channel?.item ?? []; // use item | []
      const items = Array.isArray(rawItems) ? rawItems : [rawItems]; // only arrays
      return items
        .map((item): ParsedOrder => {
          return {
            source: "freelancehunt", // source
            url: String(item.link ?? "").trim(), // link | ""
            externalId: String(item.guid ?? item.link ?? ""), // ext id: use item guid or item link or ""
            title: String(item.title ?? "").trim(), // title | ""
            description: load(String(item.description ?? ""))
              .text()
              .trim()
              .slice(0, 600), // description  | ""
            budget: null, //
            tags: [],
            publishedAt: item.pubDate ? new Date(item.pubDate) : null, // date or null
          };
        })
        .filter((o) => Boolean(o.url && o.title));
    } catch (error) {
      console.error("Freelancehunt error:", error); //
      return [];
    }
  },
};
