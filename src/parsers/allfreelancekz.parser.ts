import https from "node:https";
import { XMLParser } from "fast-xml-parser";
import { load } from "cheerio";
import { OrderParser, ParsedOrder } from "./types.js";
import { parseDate } from "../utils/parseDate.js";

function fetchTextIgnoreSsl(url: string, timeoutMs = 15_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        rejectUnauthorized: false,
        headers: { "User-Agent": "Mozilla/5.0" },
        timeout: timeoutMs,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          resolve(fetchTextIgnoreSsl(nextUrl, timeoutMs));
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`allfreelanceKzParser error: ${status}`));
          return;
        }
        res.setEncoding("utf8");
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve(data));
      },
    );
    req.on("timeout", () =>
      req.destroy(new Error("allfreelanceKzParser timeout")),
    );
    req.on("error", reject);
  });
}

export const allfreelanceKzParser: OrderParser = {
  source: "allfreelancekz",
  async parse() {
    const xml = await fetchTextIgnoreSsl(
      "https://allfreelance.kz/index.php?e=rss&c=projects",
      15_000,
    );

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
