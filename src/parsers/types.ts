export interface ParsedOrder {
  source: "kwork" | "freelancehunt" | "tg";
  externalId: string;
  url: string;
  title: string;
  description: string;
  budget: string | null;
  tags: string[];
  publishedAt: Date | null;
}

export interface OrderParser {
  readonly source: ParsedOrder["source"];
  parse(): Promise<ParsedOrder[]>;
}
