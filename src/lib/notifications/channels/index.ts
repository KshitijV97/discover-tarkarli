import type { ChannelName, NotificationChannel } from "../types";
import { smsChannel } from "./sms";
import { telegramChannel } from "./telegram";
import { emailChannel } from "./email";

/** Channel registry — add new channels (push, Slack…) here. */
export const channels: Record<ChannelName, NotificationChannel> = {
  sms: smsChannel,
  telegram: telegramChannel,
  email: emailChannel,
};
