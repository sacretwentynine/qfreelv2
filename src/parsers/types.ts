export interface ParsedOrder {
  source:
    | "kwork"
    | "freelancehunt"
    | "tg"
    | "fl"
    | "freelancekz"
    | "freelanceru"
    | "allfreelancekz"
    | "kadrof"
    | "workspace";
  externalId: string;
  url: string;
  title: string;
  description: string;
  budget: string | null;
  tags: string[];
  publishedAt: Date | null;
}

export interface JsonOrder {
  data?: {
    wants?: {
      id: number;
      name: string;
      description: string;
      priceLimit: number | null;
      date_create: string;
    }[];
  };
}

export interface OrderParser {
  readonly source: ParsedOrder["source"];
  parse(): Promise<ParsedOrder[]>;
}
