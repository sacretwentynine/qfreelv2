import { Api } from "grammy";
import { env } from "../config/env.js";

export const SubscriptionService = {
  async isSubscribed(api: Api, userId: number): Promise<boolean> {
    try {
      const member = await api.getChatMember(env.SPONSOR_CHANNEL, userId);
      return ["administrator", "creator", "member"].includes(member.status);
    } catch (error) {
      console.error("error in subOP", error);
      return false;
    }
  },
};
