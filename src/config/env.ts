import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BOT_TOKEN: z.string().min(1),
  SPONSOR_CHANNEL: z.string().min(1),
  GEMINI_API_KEY: z.string().optional(),
  ADMIN_ID: z.coerce.number().optional(),
});

export const env = envSchema.parse(process.env);
