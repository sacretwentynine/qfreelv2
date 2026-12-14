import type { OrderParser } from "./types.js";
import { freelancehuntParser } from "./freelancehunt.parser.js";
import { tgParser } from "./tg.parser.js";
import { kworkParser } from "./kwork.parser.js";
import { flParser } from "./fl.parser.js";
import { freelanceruParser } from "./freelanceru.parser.js";
import { freelancekzParser } from "./freelancekz.parser.js";

export const ALL_PARSERS: OrderParser[] = [
  freelancehuntParser,
  tgParser,
  kworkParser,
  flParser,
  freelanceruParser,
  freelancekzParser,
];
