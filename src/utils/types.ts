import type { Context } from "grammy";
import type { UserProfileViewData } from "../bot/views/menu.view.js";

export interface AppUser extends UserProfileViewData {
  id: number;
  telegramId: bigint;
  username: string | null;
}

export type MyContext = Context & {
  appUser?: AppUser;
};
